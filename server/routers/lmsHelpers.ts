/**
 * lmsRouter.ts
 * Teachific™ LMS — LMS Management
 *
 * Sub-routers:
 *   lmsPublic   — public course catalog, landing pages, instructor profiles
 *   lmsLearner  — enrollment, progress, quiz submission (protected)
 *   lmsAdmin    — full course/quiz/section/lesson CRUD, enrollment mgmt (admin only)
 *   lmsGroup    — group manager seat assignment (group_manager role)
 *   lmsAffiliate — affiliate tracking
 */

import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { and, desc, eq, isNull, sql, asc, isNotNull, max, inArray, or } from "drizzle-orm";
import { randomBytes } from "crypto";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { storagePut } from "../storage";
import { getDb, getOrCreateAccessToken, getOrgIdForUser, getOrgIdForUserWithFallback, requireOrgAdmin } from "../db";
import { invokeLLM } from "../_core/llm";
import { generateCertificatePdf } from "../lib/certificateGenerator";
import { overlayLearnerData } from "../lib/certificatePdfOverlay";
import { sendCertificateEmail } from "../lib/certificateEmail";
import { sendEnrollmentEmail } from "../lib/enrollmentEmail";
import { buildOrderBumpCheckoutLine } from "../lib/orderBumpCheckout";
import { extractJson, parseLandingBlocks } from "../lib/extractJson";
import {
  lmsCourses,
  lmsSections,
  lmsLessons,
  lmsQuizzes,
  lmsQuizQuestions,
  lmsEnrollments,
  lmsLessonProgress,
  lmsGroups,
  lmsGroupSeats,
  lmsInstructors,
  lmsCourseInstructors,
  lmsAffiliates,
  lmsAffiliateConversions,
  lmsLandingPages,
  lmsPageTemplates,
  lmsOrders,
  lmsCertificates,
  lmsLessonNotes,
  lmsLessonBookmarks,
  lmsCollections,
  lmsCollectionCourses,
  users,
  mediaAssets,
  mediaVersions,
  lmsPricingOptions,
  platformSettings,
  digitalProducts,
  lmsThinkificImports,
  lmsArchive,
  sonoQuizzes,
  physicalProducts,
  lmsCertificateTemplates,
  orderBumps,
  freePreviewEnrollments,
  lmsSectionTemplates,
  lessonTemplates,
  lmsCohortSessions,
  lmsCohortAssignments,
  lmsCohortRecordings,
  lmsCohortSubmissions,
  mediaUploadFolders,
  mediaUploadResponses,
  orgMembers,
  organizations,
} from "../../drizzle/schema";
import { sendEmail, buildFreePreviewConfirmationEmail } from "../_core/email";
import { assertCourse360NativeCourseCompletion } from "../lib/course360NativeCompletionGate";
import { course360LaunchLmsAssertFullEnrollment, course360LaunchLmsAssertLessonAssessments, course360LaunchLmsCertificateNumber } from "../lib/course360LaunchLms";

// ─── Helpers ──────────────────────────────────────────────────────────────────

// ─── Shared helpers (used by all LMS sub-routers) ────────────────────────────

// Roles that have LMS admin access (matches the users table enum)
const ADMIN_ROLES = ["site_owner", "site_admin", "org_super_admin", "org_admin"] as const;

export async function assertAdmin(ctx: { user: { id: number; role: string } }) {
  const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Choose your school before opening administration." });
  await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
}

export function generateSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export async function uniqueSlug(db: Awaited<ReturnType<typeof getDb>>, base: string): Promise<string> {
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  let slug = base;
  let attempt = 0;
  while (true) {
    const [existing] = await db.select({ id: lmsCourses.id }).from(lmsCourses).where(eq(lmsCourses.slug, slug)).limit(1);
    if (!existing) return slug;
    attempt++;
    slug = `${base}-${attempt}`;
  }
}

export async function recalcProgress(db: Awaited<ReturnType<typeof getDb>>, enrollmentId: number) {
  if (!db) return;
  const [enrollRow] = await db.select().from(lmsEnrollments).where(eq(lmsEnrollments.id, enrollmentId)).limit(1);
  if (!enrollRow) return;
  const courseId = enrollRow.courseId;
  if (!["active", "completed"].includes(enrollRow.status) || [enrollRow.expiresAt, enrollRow.accessExpiresAt].some(value => value != null && (!Number.isFinite(new Date(value).getTime()) || new Date(value).getTime() <= Date.now()))) throw new TRPCError({ code: "FORBIDDEN", message: "Active course access is required to save progress." });

  // Get all section IDs for this course
  const courseSections = await db.select({ id: lmsSections.id }).from(lmsSections).where(eq(lmsSections.courseId, courseId));
  const sectionIds = courseSections.map(s => s.id);

  // Count lessons that count toward progress:
  // 1. Exclude free-preview lessons hidden after purchase (not visible to enrolled students)
  // 2. Exclude draft lessons (lessonStatus = 'draft' — hidden from learners)
  // 3. Exclude lessons explicitly marked as not counting toward completion
  let totalCount = 0;
  const excludeHiddenPreview = sql`(${lmsLessons.previewMode} != 'preview_hide_after_purchase' OR ${lmsLessons.previewMode} IS NULL) AND ${lmsLessons.lessonStatus} = 'published' AND ${lmsLessons.countTowardCompletion} = 1`;
  if (sectionIds.length > 0) {
    const [totalRows] = await db.select({ count: sql<number>`count(*)` }).from(lmsLessons).where(
      and(
        sql`(${lmsLessons.courseId} = ${courseId} OR (${lmsLessons.courseId} IS NULL AND ${lmsLessons.sectionId} IN (${sql.join(sectionIds.map(id => sql`${id}`), sql`, `)})))`,
        excludeHiddenPreview
      )
    );
    totalCount = Number(totalRows?.count ?? 0);
  } else {
    const [totalRows] = await db.select({ count: sql<number>`count(*)` }).from(lmsLessons).where(
      and(eq(lmsLessons.courseId, courseId), excludeHiddenPreview)
    );
    totalCount = Number(totalRows?.count ?? 0);
  }
  const total = totalCount;
  if (total === 0) return;

  // Guard: if this enrollment has NO lesson_progress records at all, it was likely synced
  // from Thinkific with a direct progress_pct value. Do not override it — only recalc
  // when the learner has actually interacted with lessons in this platform.
  const [{ anyProgress }] = await db.select({ anyProgress: sql<number>`count(*)` })
    .from(lmsLessonProgress)
    .where(eq(lmsLessonProgress.enrollmentId, enrollmentId));
  if (Number(anyProgress) === 0) return;

  // Count completed lessons — also exclude hidden preview lessons from the completed count
  // so that any stale progress records for those lessons don't inflate the percentage
  const countableIds = await db
    .select({ id: lmsLessons.id })
    .from(lmsLessons)
    .where(
      sectionIds.length > 0
        ? and(
            sql`(${lmsLessons.courseId} = ${courseId} OR (${lmsLessons.courseId} IS NULL AND ${lmsLessons.sectionId} IN (${sql.join(sectionIds.map(id => sql`${id}`), sql`, `)})))`,
            excludeHiddenPreview
          )
        : and(eq(lmsLessons.courseId, courseId), excludeHiddenPreview)
    );
  const countableIdSet = countableIds.map(r => r.id);
  const completedRows = countableIdSet.length > 0
    ? await db.select({ count: sql<number>`count(distinct ${lmsLessonProgress.lessonId})` }).from(lmsLessonProgress).where(
        and(
          eq(lmsLessonProgress.enrollmentId, enrollmentId),
          isNotNull(lmsLessonProgress.completedAt),
          inArray(lmsLessonProgress.lessonId, countableIdSet)
        )
      )
    : [{ count: 0 }];
  const completed = Number(completedRows[0]?.count ?? 0);
  const pct = Math.min(100, Math.round((completed / total) * 100));

  // Stored lesson progress alone must not release a course with an ungraded or
  // unpassed assigned native quiz. Keep every existing progress row intact.
  if (pct >= 100) {
    await assertCourse360NativeCourseCompletion(db, enrollRow.userId, courseId, enrollmentId, countableIdSet);
    course360LaunchLmsAssertFullEnrollment(enrollRow);
    const [course] = await db.select({ orgId: lmsCourses.orgId }).from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);
    if (!course || course.orgId !== enrollRow.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Enrollment school ownership needs review." });
    const [school] = await db.select({ cmeEnabled: organizations.cmeEnabled }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
    const lessons = await db.select().from(lmsLessons).where(inArray(lmsLessons.id, countableIdSet));
    for (const lesson of lessons) await course360LaunchLmsAssertLessonAssessments(db, { orgId: course.orgId, userId: enrollRow.userId, courseId, enrollmentId }, lesson, !!school?.cmeEnabled);
  }

  await db.update(lmsEnrollments).set({
    progressPercent: String(pct),
    completedAt: pct >= 100 ? sql`COALESCE(${lmsEnrollments.completedAt}, NOW())` : null,
  }).where(eq(lmsEnrollments.id, enrollmentId));

  // Issue certificate if newly completed and course has hasCertificate enabled
  if (pct >= 100) {
    // Awaited and retryable: repeating completion retries a missing certificate.
    // Progress remains saved if external generation fails; the caller sees recovery.
    await issueCertificateIfEnabled(db, enrollmentId, enrollRow.userId, courseId, enrollRow.enrollmentType);
  }
}

export async function issueCertificateIfEnabled(
  db: Awaited<ReturnType<typeof getDb>>,
  enrollmentId: number,
  userId: number,
  courseId: number,
  enrollmentType?: string,
  forceReissue?: boolean
) {
  if (!db) return;
  // Check course has certificate enabled
  const [course] = await db.select({ orgId: lmsCourses.orgId, hasCertificate: lmsCourses.hasCertificate, title: lmsCourses.title, certificateTemplateId: lmsCourses.certificateTemplateId, creditHours: lmsCourses.creditHours, certificateTitleOverride: lmsCourses.certificateTitleOverride }).from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);
  if (!course?.hasCertificate) return;

  // Check if certificate already issued
  const [existing] = await db.select().from(lmsCertificates)
    .where(and(eq(lmsCertificates.orgId, course.orgId), eq(lmsCertificates.enrollmentId, enrollmentId), eq(lmsCertificates.userId, userId), eq(lmsCertificates.courseId, courseId))).orderBy(desc(lmsCertificates.id)).limit(1);
  if (existing && !forceReissue) return { certificateUrl: existing.certificateUrl, certificateNumber: existing.certificateNumber, alreadyExisted: true };
  await assertCourse360NativeCourseCompletion(db, userId, courseId, enrollmentId);
  const [enrollment] = await db.select().from(lmsEnrollments).where(and(eq(lmsEnrollments.id, enrollmentId), eq(lmsEnrollments.orgId, course.orgId), eq(lmsEnrollments.userId, userId), eq(lmsEnrollments.courseId, courseId))).limit(1);
  course360LaunchLmsAssertFullEnrollment(enrollment);
  if (!enrollment.completedAt || Number(enrollment.progressPercent) < 100 || !["active", "completed"].includes(enrollment.status) || [enrollment.expiresAt, enrollment.accessExpiresAt].some(value => value != null && (!Number.isFinite(new Date(value).getTime()) || new Date(value).getTime() <= Date.now()))) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Complete the active course and required assessments before requesting a certificate." });
  }
  const [school] = await db.select({ cmeEnabled: organizations.cmeEnabled }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
  const sections = await db.select({ id: lmsSections.id }).from(lmsSections).where(eq(lmsSections.courseId, courseId));
  const lessons = await db.select().from(lmsLessons).where(sections.length ? or(eq(lmsLessons.courseId, courseId), inArray(lmsLessons.sectionId, sections.map(s => s.id))) : eq(lmsLessons.courseId, courseId));
  for (const lesson of lessons.filter(l => l.lessonStatus === "published" && l.countTowardCompletion && l.previewMode !== "preview_hide_after_purchase")) {
    const [progress] = await db.select({ completedAt: lmsLessonProgress.completedAt }).from(lmsLessonProgress).where(and(eq(lmsLessonProgress.orgId, course.orgId), eq(lmsLessonProgress.enrollmentId, enrollmentId), eq(lmsLessonProgress.lessonId, lesson.id))).limit(1);
    if (!progress?.completedAt) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Required lesson completion must be saved before requesting a certificate." });
    await course360LaunchLmsAssertLessonAssessments(db, { orgId: course.orgId, userId, courseId, enrollmentId }, lesson, !!school?.cmeEnabled);
  }
  const certificateNumber = course360LaunchLmsCertificateNumber(course.orgId, enrollmentId, forceReissue ? existing?.certificateNumber : undefined);

  // Get user info
  const [user] = await db.select({ name: users.name, email: users.email, displayName: users.displayName, credentials: users.credentials }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user?.email) return;

  const learnerName = user.displayName || user.name || "Learner";
  const issuedAt = new Date();
  const [organization] = await db.select({
    name: organizations.name,
    logoUrl: organizations.logoUrl,
    customSenderEmail: organizations.customSenderEmail,
    customSenderName: organizations.customSenderName,
    senderDomainVerified: organizations.senderDomainVerified,
  }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);

  // Fetch certificate template if assigned
  let template: any = null;
  if (course.certificateTemplateId) {
    const [tmpl] = await db.select().from(lmsCertificateTemplates).where(and(
      eq(lmsCertificateTemplates.id, course.certificateTemplateId),
      or(eq(lmsCertificateTemplates.orgId, course.orgId), isNull(lmsCertificateTemplates.orgId)),
    )).limit(1);
    template = tmpl ?? null;
  }
  if (!template) {
    // Prefer the owning organization’s default, then an intentional platform-global default.
    const [organizationDefault] = await db.select().from(lmsCertificateTemplates).where(and(
      eq(lmsCertificateTemplates.orgId, course.orgId),
      eq(lmsCertificateTemplates.isDefault, true),
    )).limit(1);
    if (organizationDefault) {
      template = organizationDefault;
    } else {
      const [platformDefault] = await db.select().from(lmsCertificateTemplates).where(and(
        isNull(lmsCertificateTemplates.orgId),
        eq(lmsCertificateTemplates.isDefault, true),
      )).limit(1);
      template = platformDefault ?? null;
    }
  }

  // Generate PDF — if the template has a custom uploaded PDF, fetch it and
  // overlay the real learner data (replacing {{LEARNER_NAME}} etc.);
  // otherwise generate one programmatically from the template settings.
  let pdfBuffer: Buffer;
  if (template?.pdfTemplateUrl) {
    // Fetch the pre-uploaded custom PDF from S3
    // Stored uploads can be app paths (/storage/<key>); read those through a signed URL.
    const { storageKeyFromAppPath, storageGet } = await import("../storage");
    const storedKey = storageKeyFromAppPath(template.pdfTemplateUrl);
    const pdfUrl = storedKey ? (await storageGet(storedKey)).url : template.pdfTemplateUrl;
    const res = await fetch(pdfUrl);
    if (!res.ok) throw new Error(`Failed to fetch custom PDF template: ${res.status}`);
    const rawBuffer = Buffer.from(await res.arrayBuffer());
    // Replace placeholder strings with real learner data
    const certTitle = (course.certificateTitleOverride && course.certificateTitleOverride.trim()) ? course.certificateTitleOverride.trim() : course.title;
    pdfBuffer = await overlayLearnerData(rawBuffer, {
      learnerName: learnerName,
      courseTitle: certTitle,
      issuedAt,
      creditHours: course.creditHours ?? null,
    });
  } else {
    const certTitle = (course.certificateTitleOverride && course.certificateTitleOverride.trim()) ? course.certificateTitleOverride.trim() : course.title;
    pdfBuffer = await generateCertificatePdf({
      learnerName,
      courseTitle: certTitle,
      issuedAt,
      credentials: user.credentials,
      creditHours: course.creditHours ?? null,
      template: {
        ...(template ?? {}),
        organizationName: organization?.name ?? null,
      },
    });
  }

  // Upload PDF to S3
  const suffix = randomBytes(6).toString("hex");
  const fileKey = `certificates/cert-${userId}-${courseId}-${suffix}.pdf`;
  const { url: certificateUrl } = await storagePut(fileKey, pdfBuffer, "application/pdf");

  // Save certificate record
  // Append validated reissues; old numbers, PDFs and records remain downloadable.
  await db.insert(lmsCertificates).values({ orgId: course.orgId, userId, courseId, enrollmentId, certificateNumber, certificateUrl, templateId: template?.id ?? null, issuedAt })
    .onDuplicateKeyUpdate({ set: { certificateNumber } });
  const [persisted] = await db.select().from(lmsCertificates).where(eq(lmsCertificates.certificateNumber, certificateNumber)).limit(1);
  if (!persisted || persisted.orgId !== course.orgId || persisted.enrollmentId !== enrollmentId || persisted.userId !== userId || persisted.courseId !== courseId) throw new TRPCError({ code: "CONFLICT", message: "Certificate persistence needs owner review. Your previous certificate has been preserved." });
  if (persisted.certificateUrl !== certificateUrl) return { certificateUrl: persisted.certificateUrl, certificateNumber, alreadyExisted: true };

  // Send email — skip for admin_preview enrollments (test runs should not send real emails)
  if (enrollmentType !== "admin_preview") {
    const certTitleForEmail = (course.certificateTitleOverride && course.certificateTitleOverride.trim()) ? course.certificateTitleOverride.trim() : course.title;
    await sendCertificateEmail({
      to: { name: learnerName, email: user.email },
      courseTitle: certTitleForEmail,
      certificateUrl,
      pdfBuffer,
      issuedAt,
      organizationName: organization?.name,
      organizationLogoUrl: organization?.logoUrl,
      senderEmail: organization?.senderDomainVerified ? organization.customSenderEmail : null,
      senderName: organization?.senderDomainVerified ? organization.customSenderName : null,
    });
  }

  return { certificateUrl, certificateNumber, alreadyExisted: false };
}


/**
 * Verify that a course belongs to the calling admin's org.
 * Platform admins (site_owner/site_admin/admin) bypass the check.
 */
export async function assertCourseOwnership(
  ctx: { user: { id: number; role: string } },
  courseId: number
): Promise<void> {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [course] = await db
    .select({ orgId: lmsCourses.orgId })
    .from(lmsCourses)
    .where(eq(lmsCourses.id, courseId))
    .limit(1);
  if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!activeOrgId || activeOrgId !== course.orgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This course does not belong to the active organization" });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, course.orgId);
}

/**
 * Verify that a section belongs to the calling admin's org (via its course).
 */
export async function assertSectionOwnership(
  ctx: { user: { id: number; role: string } },
  sectionId: number
): Promise<void> {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [section] = await db
    .select({ courseId: lmsSections.courseId })
    .from(lmsSections)
    .where(eq(lmsSections.id, sectionId))
    .limit(1);
  if (!section) throw new TRPCError({ code: "NOT_FOUND", message: "Section not found" });
  await assertCourseOwnership(ctx, section.courseId);
}

/**
 * Verify that a lesson belongs to the calling admin's org (via its section → course).
 */
export async function assertLessonOwnership(
  ctx: { user: { id: number; role: string } },
  lessonId: number
): Promise<void> {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [lesson] = await db
    .select({ sectionId: lmsLessons.sectionId, courseId: lmsLessons.courseId })
    .from(lmsLessons)
    .where(eq(lmsLessons.id, lessonId))
    .limit(1);
  if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
  const courseId = lesson.courseId ?? (lesson.sectionId
    ? (await db.select({ courseId: lmsSections.courseId }).from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1))[0]?.courseId
    : undefined);
  if (!courseId) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found for lesson" });
  await assertCourseOwnership(ctx, courseId);
}

// ─── Public Router ────────────────────────────────────────────────────────────
