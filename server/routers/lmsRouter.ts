/**
 * lmsRouter.ts
 * Teachific LMS — Router Aggregator
 *
 * The lmsAdminRouter procedures are split across focused sub-routers:
 *   lmsCourseBuilderRouter    — course/section/lesson CRUD (~970 lines)
 *   lmsQuizLandingRouter      — quiz builder + landing pages (~620 lines)
 *   lmsEnrollmentAdminRouter  — enrollments, groups, analytics, orders (~1,690 lines)
 *   lmsCohortAdminRouter      — cohort sessions, assignments, recordings (~515 lines)
 */

/**
 * lmsRouter.ts
 * Teachific LMS — LMS Management
 *
 * Sub-routers:
 *   lmsPublic   — public course catalog, landing pages, instructor profiles
 *   lmsLearner  — enrollment, progress, quiz submission (protected)
 *   lmsAdmin    — full course/quiz/section/lesson CRUD, enrollment mgmt (admin only)
 *   lmsGroup    — group manager seat assignment (group_manager role)
 *   lmsAffiliate — affiliate tracking
 */

import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "../_core/context";
import { course360LaunchCorrectiveLegacyString, course360LaunchCorrectiveLegacyBoolean } from "../lib/course360LaunchCorrectiveLegacyFields";
import { course360LaunchCorrectiveCourseCheckout } from "../lib/course360LaunchCorrectiveCommerce";
import { course360LaunchLmsAssertFullEnrollment, course360LaunchLmsAssertAttempts, course360LaunchLmsAssertLessonAssessments, course360LaunchLmsGradeQuestion, course360LaunchLmsRedactBlocks, course360LaunchLmsRedactQuestion, course360LaunchLmsInlineFeedback } from "../lib/course360LaunchLms";
import { z } from "zod";
import { and, desc, eq, isNull, sql, asc, isNotNull, max, inArray, notInArray, or } from "drizzle-orm";
import { randomBytes } from "crypto";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { storagePut } from "../storage";
import { getDb, getOrCreateAccessToken, getOrgIdForUserWithFallback, requireOrgAdmin } from "../db";
import { invokeLLM } from "../_core/llm";
import { generateCertificatePdf } from "../lib/certificateGenerator";
import { sendCertificateEmail } from "../lib/certificateEmail";
import { sendEnrollmentEmail } from "../lib/enrollmentEmail";
import { buildOrderBumpCheckoutLine } from "../lib/orderBumpCheckout";
import { getOrgBaseUrl } from "../lib/orgUrl";
import { getFreePreviewCourseUrl } from "../lib/freePreviewUrl";
import { resolvePublicOrganizationScope } from "../lib/publicOrgRequestScope";
import { resolvePublicLandingEmbeddedResources, sanitizePublicLandingBlocks } from "../lib/landingEmbeddedResources";
import { listPublicCollections, getPublicCollection } from "../lib/course360Collections";
import { canPreviewNonPublicCourseInActiveOrg } from "../lib/courseVisibility";
import { canUseHiddenPrivateCourseVisibility } from "../lib/courseVisibilityEntitlement";
import { assertSchoolCanUseCourseSetting } from "../lib/courseSettingsPlanEntitlement";
import { listCourseTeamTiers, TEAM_TIER_MAX_SEATS, teamPerSeatPrice, teamTierBilling, teamTierLabel } from "../lib/courseTeamPricing";
import { ensureInlineLessonQuizSchema } from "../lib/ensureInlineLessonQuizSchema";
import { extractJson, parseLandingBlocks } from "../lib/extractJson";
import { getActiveEnrollment } from "../lib/enrollmentAccess";
import { resolveCourseTheme } from "../../shared/courseTheme";
import { assertCourse360NativeLessonCompletion } from "../lib/course360NativeCourseQuizRuntime";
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
  digitalProductPrices,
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
  funnelLeads,
  lmsCohortGroups,
  lmsCohortGroupEnrollments,
  lmsCohortStaff,
  lmsCohortMessages,
  instructorCoursePermissions,
  instructorPublishRequests,
  userRoles,
  userActivityLogs,
  organizations,
  orgThemes,
  orgSubscriptions,
  coupons,
  lmsQuizAttempts,
  lmsInlineQuizAttempts,
  lmsInlineQuizResponses,
} from "../../drizzle/schema";
import { sendEmailViaOrg, buildFreePreviewConfirmationEmail, emailWrapper } from "../_core/email";
import { notifyOwner } from "../_core/notification";
import { createStripePaymentLink, deactivateStripePaymentLink } from "../stripePaymentLinks";
import { getOrCreateOrgPaymentSettings } from "../stripeRouter";
import { couponIsRedeemableForCheckout, type CouponTargetContentType } from "../lib/couponTargeting";
import { emitEmailWorkflowEvent } from "../lib/emailWorkflowEngine";
// ─── Helpers ──────────────────────────────────────────────────────────────────
import { assertAdmin, assertCourseOwnership, generateSlug, uniqueSlug, recalcProgress, issueCertificateIfEnabled } from "./lmsHelpers";
import {
  evaluateStoredInlineLessonQuizSubmission,
  getRequiredGradedInlineQuizBlockIds,
  getRequiredCmeSurveyBlockIds,
  getStoredInlineLessonQuizBlock,
  normalizeInlineLessonSurveyResponses,
  serializeInlineLessonSurveyAnswer,
} from "../lib/inlineLessonCmeSurvey";
import {
  normalizeInlineLessonFlashcardOutcomes,
} from "../lib/inlineLessonFlashcards";
import {
  getAllowedLessonFlashcardBankCards,
  getStoredLessonFlashcardDeckConfig,
  resolveLessonFlashcardDeck,
} from "../lib/resolveLessonFlashcardDeck";
import {
  parseLessonFlashcardSourceKey,
} from "../lib/lessonFlashcardGroupDraws";
import {
  cohortLearnerContentWhere,
  selectCurrentCohortGroupId,
} from "../lib/cohortGroupScope";
import { lmsCourseBuilderRouter } from "./lmsCourseBuilderRouter";
import { lmsQuizLandingRouter } from "./lmsQuizLandingRouter";
import { lmsEnrollmentAdminRouter } from "./lmsEnrollmentAdminRouter";
import { lmsCohortAdminRouter } from "./lmsCohortAdminRouter";

/**
 * Learner-private data (notes, bookmarks, certificate availability, and quiz
 * status) must follow the same active-organization boundary as player
 * delivery. Course slugs are not globally unique enough to be an authority on
 * their own, so every procedure resolves the course and then validates its
 * organization against the server-side active organization.
 */
async function requireActiveOrganizationCourse(
  db: any,
  userId: number,
  role: string,
  courseSlug: string,
) {
  const [course] = await db
    .select({ id: lmsCourses.id, orgId: lmsCourses.orgId, slug: lmsCourses.slug })
    .from(lmsCourses)
    .where(eq(lmsCourses.slug, courseSlug))
    .limit(1);
  if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });

  const activeOrgId = await getOrgIdForUserWithFallback(userId, role);
  if (!activeOrgId || course.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This course is not available in the active organization" });
  }
  return course;
}

async function requireActiveOrganizationCourseById(
  db: any,
  userId: number,
  role: string,
  courseId: number,
) {
  const [course] = await db
    .select({ id: lmsCourses.id, orgId: lmsCourses.orgId, slug: lmsCourses.slug })
    .from(lmsCourses)
    .where(eq(lmsCourses.id, courseId))
    .limit(1);
  if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });

  const activeOrgId = await getOrgIdForUserWithFallback(userId, role);
  if (!activeOrgId || course.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This course is not available in the active organization" });
  }
  return course;
}

/** A section-owned lesson is valid only when its section belongs to the same course. */
async function requireLessonBelongsToCourse(db: any, lessonId: number, courseId: number) {
  const [lesson] = await db
    .select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId })
    .from(lmsLessons)
    .where(eq(lmsLessons.id, lessonId))
    .limit(1);
  if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });

  const lessonCourseId = lesson.courseId ?? (lesson.sectionId
    ? (await db.select({ courseId: lmsSections.courseId }).from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1))[0]?.courseId
    : null);
  if (lessonCourseId !== courseId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to this course" });
  }
}

/**
 * Public download cards use only display-safe fields. The long-lived download
 * table stores price options separately, so this query intentionally avoids
 * newer product fields that are absent from existing databases and never sends
 * file URLs or storage keys to unauthenticated visitors.
 */
async function listPublicDigitalProductCards(db: any, orgId: number, isFree?: boolean) {
  const products = await db.select({
    id: digitalProducts.id,
    slug: digitalProducts.slug,
    title: digitalProducts.title,
    description: digitalProducts.description,
    thumbnailUrl: digitalProducts.thumbnailUrl,
    createdAt: digitalProducts.createdAt,
    updatedAt: digitalProducts.updatedAt,
  }).from(digitalProducts).where(and(
    eq(digitalProducts.orgId, orgId),
    or(eq(digitalProducts.isPublished, true), eq(digitalProducts.visibility, "published")),
    notInArray(digitalProducts.visibility, ["hidden", "private", "archived"]),
  )).orderBy(desc(digitalProducts.createdAt));

  const productIds = products.map((product: { id: number }) => product.id);
  const activePrices = productIds.length > 0
    ? await db.select({
      productId: digitalProductPrices.productId,
      amount: digitalProductPrices.amount,
      createdAt: digitalProductPrices.createdAt,
    }).from(digitalProductPrices).where(and(
      inArray(digitalProductPrices.productId, productIds),
      eq(digitalProductPrices.isActive, true),
    )).orderBy(asc(digitalProductPrices.createdAt))
    : [];

  const firstActivePriceByProductId = new Map<number, typeof activePrices[number]>();
  for (const price of activePrices) {
    if (!firstActivePriceByProductId.has(price.productId)) {
      firstActivePriceByProductId.set(price.productId, price);
    }
  }

  return products.map((product: typeof products[number]) => {
    const priceAmount = firstActivePriceByProductId.get(product.id)?.amount ?? "0";
    const productIsFree = Number(priceAmount) === 0;
    return {
      id: product.id,
      slug: product.slug,
      title: product.title,
      subtitle: null,
      description: product.description ?? null,
      coverImageUrl: product.thumbnailUrl ?? null,
      status: "public" as const,
      type: "download" as const,
      // Course360 prices stay decimal-dollar values; Stripe conversion happens only at checkout.
      price: priceAmount,
      isFree: productIsFree,
      isFeatured: false,
      showInLibrary: true,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      instructor: null,
      _source: "digital_product" as const,
    };
  }).filter((product: { isFree: boolean }) => isFree === undefined || product.isFree === isFree);
}

// ─── Admin Router (merged from sub-routers) ───────────────────────────────────
export const lmsAdminRouter = router({
  ...lmsCourseBuilderRouter._def.procedures,
  ...lmsQuizLandingRouter._def.procedures,
  ...lmsEnrollmentAdminRouter._def.procedures,
  ...lmsCohortAdminRouter._def.procedures,
});

// ─── Public Router ────────────────────────────────────────────────────────────

export const lmsPublicRouter = router({
  /** List all publicly visible courses */
  listCourses: publicProcedure
    .input(z.object({
      type: z.enum(["course", "quiz", "download", "cohort"]).optional(),
      isFree: z.boolean().optional(),
      search: z.string().optional(),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(50).default(12),
      // orgSlug: when on a subdomain, pass the slug to scope to that org; absent = primary org
      orgSlug: z.string().optional(),
    }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      // A verified custom learner domain or Course360 subdomain has precedence over
      // the legacy orgSlug hint. This prevents an organization-domain visitor from
      // requesting another organization's public catalog through tRPC input.
      const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, input.orgSlug);
      if (!publicScope) return { courses: [], total: 0, page: input.page, pageSize: input.pageSize };
      const scopeOrgId = publicScope.id;

      // If type is explicitly "quiz", return only organization-owned LMS quiz courses.
      // The retired sonoQuizzes table is not present in the active database contract and
      // must not be used for learner library discovery.
      if (input.type === "quiz") {
        const lmsConditions = [eq(lmsCourses.status, "public"), eq(lmsCourses.showInLibrary, true), eq(lmsCourses.type, "quiz"), eq(lmsCourses.orgId, scopeOrgId)];

        const offset = (input.page - 1) * input.pageSize;
        const [lmsQuizRows] = await Promise.all([
          db.select().from(lmsCourses).where(and(...lmsConditions)).orderBy(desc(lmsCourses.createdAt)),
        ]);
        const lmsMapped = lmsQuizRows.map(c => ({ ...c, instructor: null, _source: "lms_course" as const }));
        const combined = lmsMapped.sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        const paginated = combined.slice(offset, offset + input.pageSize);
        return { courses: paginated, total: combined.length, page: input.page, pageSize: input.pageSize };
      }

      // If type is explicitly "download", pull from digitalProducts table and return in same shape
      if (input.type === "download") {
        const offset = (input.page - 1) * input.pageSize;
        const downloads = await listPublicDigitalProductCards(db, scopeOrgId, input.isFree);
        return {
          courses: downloads.slice(offset, offset + input.pageSize),
          total: downloads.length,
          page: input.page,
          pageSize: input.pageSize,
        };
      }

      const conditions = [eq(lmsCourses.status, "public"), eq(lmsCourses.showInLibrary, true), eq(lmsCourses.orgId, scopeOrgId)];

      if (input.type) conditions.push(eq(lmsCourses.type, input.type));
      if (input.isFree !== undefined) conditions.push(eq(lmsCourses.isFree, input.isFree));

      const offset = (input.page - 1) * input.pageSize;
      // Sort: explicit library order first (asc), then fall back to newest first
      const courses = await db.select().from(lmsCourses).where(and(...conditions)).orderBy(asc(lmsCourses.libraryOrder), desc(lmsCourses.createdAt)).limit(input.pageSize).offset(offset);
      const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(lmsCourses).where(and(...conditions));

      // Batch-fetch primary instructors for all courses in 2 queries (avoids N+1)
      const courseIds = courses.map(c => c.id);
      let enriched: any[] = courses.map(c => ({ ...c, instructor: null, _source: "lms_course" as const }));
      if (courseIds.length > 0) {
        const ciRows = await db.select().from(lmsCourseInstructors)
          .where(and(
            sql`${lmsCourseInstructors.courseId} IN (${sql.join(courseIds.map(id => sql`${id}`), sql`, `)})`,
            eq(lmsCourseInstructors.isPrimary, true)
          ));
        const instructorIds = Array.from(new Set(ciRows.map(ci => ci.instructorId)));
        if (instructorIds.length > 0) {
          const insRows = await db.select().from(lmsInstructors)
            .where(sql`${lmsInstructors.id} IN (${sql.join(instructorIds.map(id => sql`${id}`), sql`, `)})`);
          const insMap = new Map(insRows.map(i => [i.id, i]));
          const ciMap = new Map(ciRows.map(ci => [ci.courseId, ci]));
          enriched = courses.map(c => {
            const ci = ciMap.get(c.id);
            return { ...c, instructor: ci ? (insMap.get(ci.instructorId) ?? null) : null, _source: "lms_course" as const };
          });
        }
      }

      // When no type filter (All Types), also include organization-owned digital products.
      if (!input.type) {
        const dpMapped = await listPublicDigitalProductCards(db, scopeOrgId, input.isFree);
        // Merge all, sort by createdAt desc, then paginate
        const combined = [...enriched, ...dpMapped].sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        const totalCombined = Number(count) + dpMapped.length;
        const paginated = combined.slice(offset, offset + input.pageSize);
        return { courses: paginated, total: totalCombined, page: input.page, pageSize: input.pageSize };
      }

      return { courses: enriched, total: Number(count), page: input.page, pageSize: input.pageSize };
    }),

  /** List featured courses for LMS home page */
  listFeatured: publicProcedure
    .input(z.object({ orgSlug: z.string().optional() }).optional())
    .query(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, input?.orgSlug);
    if (!publicScope) return [];
    const courses = await db.select().from(lmsCourses)
      .where(and(eq(lmsCourses.status, "public"), eq(lmsCourses.isFeatured, true), eq(lmsCourses.orgId, publicScope.id)))
      .orderBy(desc(lmsCourses.updatedAt))
      .limit(8);
    // Batch-fetch primary instructors (avoids N+1)
    const courseIds = courses.map(c => c.id);
    let enriched: any[] = courses.map(c => ({ ...c, instructor: null }));
    if (courseIds.length > 0) {
      const ciRows = await db.select().from(lmsCourseInstructors)
        .where(and(
          sql`${lmsCourseInstructors.courseId} IN (${sql.join(courseIds.map(id => sql`${id}`), sql`, `)})`,
          eq(lmsCourseInstructors.isPrimary, true)
        ));
      const instructorIds = Array.from(new Set(ciRows.map(ci => ci.instructorId)));
      if (instructorIds.length > 0) {
        const insRows = await db.select().from(lmsInstructors)
          .where(sql`${lmsInstructors.id} IN (${sql.join(instructorIds.map(id => sql`${id}`), sql`, `)})`);

        const insMap = new Map(insRows.map(i => [i.id, i]));
        const ciMap = new Map(ciRows.map(ci => [ci.courseId, ci]));
        enriched = courses.map(c => {
          const ci = ciMap.get(c.id);
          return { ...c, instructor: ci ? (insMap.get(ci.instructorId) ?? null) : null };
        });
      }
    }
    return enriched;
  }),

  /** Get a single course by slug (public or preview) */
  getCourse: publicProcedure
    .input(z.object({ slug: z.string(), preview: z.boolean().optional(), orgSlug: z.string().optional() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, input.orgSlug);
      if (!publicScope) throw new TRPCError({ code: "NOT_FOUND" });
      const [course] = await db.select().from(lmsCourses)
        .where(and(eq(lmsCourses.slug, input.slug), eq(lmsCourses.orgId, publicScope.id))).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      // Draft, archived, and private courses are never exposed publicly. An
      // administrator may preview one only from the active organization that
      // owns it; a platform role does not bypass the selected-org boundary.
      // Hidden courses intentionally remain available by their direct URL.
      const isNonPublicCourse = course.status === "draft"
        || course.status === "archived"
        || course.status === "private";
      if (isNonPublicCourse) {
        const activeOrgId = ctx.user
          ? await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role)
          : null;
        if (!canPreviewNonPublicCourseInActiveOrg({
          role: ctx.user?.role,
          activeOrgId,
          courseOrgId: course.orgId,
        })) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }
      }

      // Sections + preview lessons
      // Batch all sub-queries in parallel to avoid sequential round-trips
      const [sections, allLessonsRaw, cis, landingPageRow, pricingOptions, cohortSessions, cohortGroupsRaw, organizationTheme] = await Promise.all([
        db.select().from(lmsSections).where(eq(lmsSections.courseId, course.id)).orderBy(asc(lmsSections.position)),
        db.select({
          id: lmsLessons.id, title: lmsLessons.title, type: lmsLessons.type,
          position: lmsLessons.position, isPreview: lmsLessons.isPreview, previewMode: lmsLessons.previewMode,
          durationMinutes: lmsLessons.durationMinutes, sectionId: lmsLessons.sectionId,
          lessonStatus: lmsLessons.lessonStatus,
        }).from(lmsLessons)
          .innerJoin(lmsSections, eq(lmsLessons.sectionId, lmsSections.id))
          .where(and(eq(lmsSections.courseId, course.id), eq(lmsLessons.lessonStatus, "published")))
          .orderBy(asc(lmsLessons.position)),
        db.select().from(lmsCourseInstructors).where(eq(lmsCourseInstructors.courseId, course.id)),
        db.select().from(lmsLandingPages).where(eq(lmsLandingPages.courseId, course.id)).limit(1),
        db.select().from(lmsPricingOptions)
          .where(and(eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true), eq(lmsPricingOptions.isTeamPricing, false)))
          .orderBy(asc(lmsPricingOptions.sortOrder)),
        // Cohort sessions — only published, ordered by date (for cohort_sessions_auto landing block)
        db.select({
          id: lmsCohortSessions.id,
          title: lmsCohortSessions.title,
          description: lmsCohortSessions.description,
          sessionDate: lmsCohortSessions.sessionDate,
          durationMinutes: lmsCohortSessions.durationMinutes,
          timezone: lmsCohortSessions.timezone,
          status: lmsCohortSessions.status,
        }).from(lmsCohortSessions)
          .where(and(eq(lmsCohortSessions.courseId, course.id), eq(lmsCohortSessions.status, "published")))
          .orderBy(asc(lmsCohortSessions.sessionDate)),
        // Enrollment choices are derived from the course-owned groups. Counts and
        // capacity remain server-only so public learners never see peer data.
        db.select({
          id: lmsCohortGroups.id,
          name: lmsCohortGroups.name,
          description: lmsCohortGroups.description,
          startDate: lmsCohortGroups.startDate,
          endDate: lmsCohortGroups.endDate,
          status: lmsCohortGroups.status,
          isFeaturedOnLanding: lmsCohortGroups.isFeaturedOnLanding,
          enrollmentCloseDate: lmsCohortGroups.enrollmentCloseDate,
          maxStudents: lmsCohortGroups.maxStudents,
          enrollmentCount: sql<number>`(SELECT COUNT(*) FROM lms_cohort_group_enrollments WHERE cohort_group_id = ${lmsCohortGroups.id})`,
        }).from(lmsCohortGroups)
          .where(and(
            eq(lmsCohortGroups.courseId, course.id),
            eq(lmsCohortGroups.orgId, publicScope.id),
            sql`${lmsCohortGroups.status} NOT IN ('archived', 'draft')`,
          )),
        db.select({
          primaryColor: orgThemes.primaryColor,
          accentColor: orgThemes.accentColor,
          buttonColor: orgThemes.buttonColor,
          studentPrimaryColor: orgThemes.studentPrimaryColor,
          studentAccentColor: orgThemes.studentAccentColor,
          studentTheme: orgThemes.studentTheme,
        }).from(orgThemes).where(eq(orgThemes.orgId, publicScope.id)).limit(1).then((rows) => rows[0] ?? null),
      ]);

      // Group lessons by sectionId
      const lessonsBySectionId = new Map<number, typeof allLessonsRaw>();
      for (const lesson of allLessonsRaw) {
        const sid = lesson.sectionId ?? 0;
        const arr = lessonsBySectionId.get(sid) ?? [];
        arr.push(lesson);
        lessonsBySectionId.set(sid, arr);
      }
      // Filter out sections that have no published lessons
      const sectionsWithLessons = sections
        .map(s => ({ ...s, lessons: lessonsBySectionId.get(s.id) ?? [] }))
        .filter(s => s.lessons.length > 0);

      // Instructors — batch fetch
      let instructors: any[] = [];
      if (cis.length > 0) {
        const instructorIds = cis.map(ci => ci.instructorId);
        const insRows = await db.select().from(lmsInstructors)
          .where(sql`${lmsInstructors.id} IN (${sql.join(instructorIds.map(id => sql`${id}`), sql`, `)})`);
        const insMap = new Map(insRows.map(i => [i.id, i]));
        instructors = cis.map(ci => {
          const ins = insMap.get(ci.instructorId);
          return ins ? { ...ins, revenueSharePct: ci.revenueSharePct, isPrimary: ci.isPrimary } : null;
        }).filter(Boolean);
      }

      const storedLandingPageRow = landingPageRow[0] ?? null;
      // The landing page editor saves blocks as a JSON string. Parse it here:
      // the helpers below expect an array, and a string used to come out as
      // "no blocks", so the public page fell back to the course-settings layout
      // (settings cover image, description) instead of the editor's page.
      const parseStoredBlocks = (raw: unknown): unknown[] => {
        if (Array.isArray(raw)) return raw;
        if (typeof raw !== "string" || !raw.trim()) return [];
        try { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
      };
      const storedLandingPage = storedLandingPageRow
        ? { ...storedLandingPageRow, blocks: parseStoredBlocks(storedLandingPageRow.blocks) }
        : null;
      const [publicOrganization] = await db.select({
        slug: organizations.slug,
        customDomain: organizations.customDomain,
        domainVerificationStatus: organizations.domainVerificationStatus,
      }).from(organizations).where(eq(organizations.id, publicScope.id)).limit(1);
      const landingEmbeddedResources = storedLandingPage && publicOrganization
        ? await resolvePublicLandingEmbeddedResources(db, {
            blocks: storedLandingPage.blocks,
            organizationId: publicScope.id,
            organization: publicOrganization,
            sourceCourseId: course.id,
          })
        : { courses: {}, courseCards: {}, quizzes: {}, socialProof: {} };
      const landingPage = storedLandingPage
        ? { ...storedLandingPage, blocks: sanitizePublicLandingBlocks(storedLandingPage.blocks) }
        : null;

      // Course groups and sessions are historical records after their end time,
      // but must disappear from public enrollment choices. Keep their capacity
      // calculations server-only and expose only the public lifecycle state.
      const now = new Date();
      const visibleCohortGroups = cohortGroupsRaw.filter((group) => {
        const end = group.endDate ?? group.startDate;
        return !end || new Date(end) >= now;
      });
      const isCohortGroupOnSale = (group: typeof cohortGroupsRaw[0]) => {
        if (group.status !== "open") return false;
        if (group.enrollmentCloseDate && new Date(group.enrollmentCloseDate) < now) return false;
        return group.maxStudents == null || Number(group.enrollmentCount ?? 0) < group.maxStudents;
      };
      const isCohortGroupSoldOut = (group: typeof cohortGroupsRaw[0]) =>
        group.status === "open"
        && (!group.enrollmentCloseDate || new Date(group.enrollmentCloseDate) >= now)
        && group.maxStudents != null
        && Number(group.enrollmentCount ?? 0) >= group.maxStudents;
      const nextUpcomingOpen = visibleCohortGroups
        .filter((group) => group.status === "open" && group.startDate && new Date(group.startDate) > now)
        .sort((a, b) => new Date(a.startDate!).getTime() - new Date(b.startDate!).getTime())[0] ?? null;
      const featuredGroup = visibleCohortGroups.find((group) => Boolean(group.isFeaturedOnLanding))
        ?? nextUpcomingOpen
        ?? visibleCohortGroups[0]
        ?? null;
      const toPublicCohortGroup = <T extends { maxStudents?: unknown; enrollmentCount?: unknown }>(group: T) => {
        const { maxStudents: _maxStudents, enrollmentCount: _enrollmentCount, ...publicGroup } = group;
        return publicGroup;
      };
      const visibleCohortSessions = cohortSessions.filter((session) => !session.sessionDate || new Date(session.sessionDate) >= now);

      return {
        ...course,
        resolvedCourseTheme: resolveCourseTheme(course, organizationTheme),
        sections: sectionsWithLessons,
        instructors: instructors.filter(Boolean),
        landingPage,
        landingEmbeddedResources,
        pricingOptions,
        cohortSessions: visibleCohortSessions,
        featuredGroup: featuredGroup ? toPublicCohortGroup(featuredGroup) : null,
        hasOpenGroup: visibleCohortGroups.some(isCohortGroupOnSale),
        soldOutGroups: visibleCohortGroups.filter(isCohortGroupSoldOut).map(toPublicCohortGroup),
        cohortGroups: visibleCohortGroups.map(toPublicCohortGroup),
      };
    }),

  /** Get instructor public profile */
  getInstructor: publicProcedure
    .input(z.object({ id: z.number(), orgSlug: z.string().optional() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, input.orgSlug);
      if (!publicScope) throw new TRPCError({ code: "NOT_FOUND" });
      const [instructor] = await db.select().from(lmsInstructors)
        .where(and(eq(lmsInstructors.id, input.id), eq(lmsInstructors.orgId, publicScope.id), eq(lmsInstructors.isActive, true)))
        .limit(1);
      if (!instructor) throw new TRPCError({ code: "NOT_FOUND" });
      // Courses taught
      const cis = await db.select({ courseId: lmsCourseInstructors.courseId }).from(lmsCourseInstructors)
        .where(and(eq(lmsCourseInstructors.instructorId, input.id), eq(lmsCourseInstructors.orgId, publicScope.id)));
      const courseIds = cis.map(c => c.courseId);
      const courses = courseIds.length > 0
        ? await db.select({ id: lmsCourses.id, slug: lmsCourses.slug, title: lmsCourses.title, coverImageUrl: lmsCourses.coverImageUrl, status: lmsCourses.status })
            .from(lmsCourses).where(and(eq(lmsCourses.status, "public"), eq(lmsCourses.orgId, publicScope.id), sql`${lmsCourses.id} IN (${sql.join(courseIds.map(id => sql`${id}`), sql`, `)})`))
        : [];
      return { ...instructor, courses };
    }),

  /** List all active instructors */
  listInstructors: publicProcedure
    .input(z.object({ orgSlug: z.string().optional() }).optional())
    .query(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, input?.orgSlug);
    if (!publicScope) return [];
    return db.select().from(lmsInstructors)
      .where(and(eq(lmsInstructors.orgId, publicScope.id), eq(lmsInstructors.isActive, true)))
      .orderBy(asc(lmsInstructors.name));
  }),

  /** Directory discovery: exact host school, published and listed only. */
  listCollections: publicProcedure
    .input(z.object({ orgSlug: z.string().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const scope = await resolvePublicOrganizationScope(db as any, ctx.req, input?.orgSlug);
      if (!scope) return [];
      return listPublicCollections(db, scope.id);
    }),

  /** Published hidden collections remain available by direct link, never drafts. */
  getCollection: publicProcedure
    .input(z.object({ id: z.number().int().positive(), orgSlug: z.string().optional() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const scope = await resolvePublicOrganizationScope(db as any, ctx.req, input.orgSlug);
      if (!scope) throw new TRPCError({ code: "NOT_FOUND", message: "Collection not found" });
      return getPublicCollection(db, scope.id, input.id);
    }),

  /** Fetch course title + sections + lessons by course ID — used by curriculum_auto block on funnel pages */
  getCurriculumById: publicProcedure
    .input(z.object({ courseId: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return null;
      const [course] = await db.select({ id: lmsCourses.id, title: lmsCourses.title, slug: lmsCourses.slug, status: lmsCourses.status })
        .from(lmsCourses).where(eq(lmsCourses.id, input.courseId)).limit(1);
      if (!course) return null;
      const sections = await db.select().from(lmsSections)
        .where(eq(lmsSections.courseId, course.id)).orderBy(asc(lmsSections.position));
      const sectionsWithLessons = await Promise.all(sections.map(async (s) => {
        const lessons = await db.select({
          id: lmsLessons.id, title: lmsLessons.title, type: lmsLessons.type,
          position: lmsLessons.position, isPreview: lmsLessons.isPreview,
          previewMode: lmsLessons.previewMode, durationMinutes: lmsLessons.durationMinutes,
        }).from(lmsLessons).where(eq(lmsLessons.sectionId, s.id)).orderBy(asc(lmsLessons.position));
        return { ...s, lessons };
      }));
      return { id: course.id, title: course.title, slug: course.slug, sections: sectionsWithLessons };
    }),

  /** Resolve a course/download ID to its slug (used for opt-out link redirect) */
  getSlugById: publicProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return null;
      const [c] = await db.select({ slug: lmsCourses.slug }).from(lmsCourses)
        .where(eq(lmsCourses.id, input.id)).limit(1);
      return c?.slug ?? null;
    }),

  /**
   * Guest free-preview enrollment — no login required.
   * Captures name + email, creates a free_preview_enrollments row, returns an access token.
   */
  registerFreePreview: publicProcedure
    .input(z.object({
      courseId: z.number(),
      email: z.string().email(),
      firstName: z.string().min(1).max(100),
      lastName: z.string().max(100).optional(),
      source: z.string().max(128).optional(),
      utmSource: z.string().max(128).optional(),
      utmMedium: z.string().max(128).optional(),
      utmCampaign: z.string().max(128).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req);
      if (!publicScope) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found." });
      const [course] = await db
        .select({ title: lmsCourses.title, slug: lmsCourses.slug, orgId: lmsCourses.orgId })
        .from(lmsCourses)
        .where(and(eq(lmsCourses.id, input.courseId), eq(lmsCourses.orgId, publicScope.id)))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found." });
      // Check if already registered for this course+email
      const [existing] = await db
        .select({ id: freePreviewEnrollments.id, accessToken: freePreviewEnrollments.accessToken, accessExpiresAt: freePreviewEnrollments.accessExpiresAt })
        .from(freePreviewEnrollments)
        .where(and(eq(freePreviewEnrollments.courseId, input.courseId), eq(freePreviewEnrollments.email, input.email.toLowerCase())))
        .limit(1);
      if (existing) {
        // Already registered — return existing token (refresh expiry)
        const newExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        await db.update(freePreviewEnrollments)
          .set({ accessExpiresAt: newExpiry, updatedAt: new Date() })
          .where(eq(freePreviewEnrollments.id, existing.id));
        return { accessToken: existing.accessToken, isNew: false };
      }
      const accessToken = randomBytes(32).toString("hex");
      const accessExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await db.insert(freePreviewEnrollments).values({
        courseId: input.courseId,
        email: input.email.toLowerCase(),
        firstName: input.firstName,
        lastName: input.lastName ?? null,
        source: input.source ?? "course_landing",
        utmSource: input.utmSource ?? null,
        utmMedium: input.utmMedium ?? null,
        utmCampaign: input.utmCampaign ?? null,
        accessToken,
        accessExpiresAt,
      });
      try {
        const [organization] = await db
          .select({
            slug: organizations.slug,
            customDomain: organizations.customDomain,
            domainVerificationStatus: organizations.domainVerificationStatus,
          })
          .from(organizations)
          .where(eq(organizations.id, course.orgId))
          .limit(1);
        if (!organization) throw new Error("Course organization is unavailable");
        const previewUrl = getFreePreviewCourseUrl(organization, course.slug, accessToken);
        const emailData = buildFreePreviewConfirmationEmail({
          firstName: input.firstName,
          courseTitle: course.title,
          previewUrl,
          accessExpiresAt,
        });
        await sendEmailViaOrg({
          to: { name: input.firstName + (input.lastName ? ` ${input.lastName}` : ""), email: input.email.toLowerCase() },
          subject: emailData.subject,
          htmlBody: emailData.htmlBody,
          previewText: emailData.previewText,
        }, course.orgId);
      } catch (emailErr) {
        // Non-fatal — log but don't fail the registration
        console.error("[FreePreview] Failed to send confirmation email:", emailErr);
      }
      return { accessToken, isNew: true };
    }),

  /** Check if an access token is valid for a given course (used by player to gate preview lessons). */
  checkFreePreviewToken: publicProcedure
    .input(z.object({ courseId: z.number(), accessToken: z.string() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return { valid: false };
      const [row] = await db
        .select({ id: freePreviewEnrollments.id, accessExpiresAt: freePreviewEnrollments.accessExpiresAt })
        .from(freePreviewEnrollments)
        .where(and(
          eq(freePreviewEnrollments.courseId, input.courseId),
          eq(freePreviewEnrollments.accessToken, input.accessToken),
        ))
        .limit(1);
      if (!row) return { valid: false };
      if (row.accessExpiresAt < new Date()) return { valid: false, expired: true };
      return { valid: true };
    }),
});

// ─── Learner Router ───────────────────────────────────────────────────────────

async function requireLearnerCohortAssignmentAccess(
  ctx: { user: { id: number; role: string } },
  assignment: { courseId: number | null; cohortGroupId: number | null },
) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  if (!assignment.courseId) throw new TRPCError({ code: "NOT_FOUND", message: "Assignment course not found" });

  const enrollment = await requireActiveCohortEnrollment(ctx, assignment.courseId);

  if (assignment.cohortGroupId != null) {
    const [groupEnrollment] = await db
      .select({ id: lmsCohortGroupEnrollments.id })
      .from(lmsCohortGroupEnrollments)
      .where(and(
        eq(lmsCohortGroupEnrollments.userId, ctx.user.id),
        eq(lmsCohortGroupEnrollments.courseId, assignment.courseId),
        eq(lmsCohortGroupEnrollments.cohortGroupId, assignment.cohortGroupId),
      ))
      .limit(1);
    if (!groupEnrollment) {
      throw new TRPCError({ code: "FORBIDDEN", message: "This assignment belongs to a different cohort group" });
    }
  }
  return enrollment;
}

async function requireActiveCohortEnrollment(
  ctx: { user: { id: number; role: string } },
  courseId: number,
) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "An active organization is required" });
  const [course] = await db
    .select({ id: lmsCourses.id })
    .from(lmsCourses)
    .where(and(eq(lmsCourses.id, courseId), eq(lmsCourses.orgId, activeOrgId)))
    .limit(1);
  if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Cohort course not found in the active organization" });
  const enrollment = await getActiveEnrollment(db, ctx.user.id, courseId);
  if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Not enrolled in this cohort" });
  return enrollment;
}

// ─── Learner Router ───────────────────────────────────────────────────────────

async function course360LaunchLmsCompleteLesson({ ctx, input }: { ctx: any; input: { lessonId: number; courseSlug: string } }): Promise<{ success: boolean }> {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId || activeOrgId !== course.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "This course is not available in the active organization" });
      }
      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks, lessonStatus: lmsLessons.lessonStatus, previewMode: lmsLessons.previewMode })
        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson || lesson.lessonStatus !== "published" || lesson.previewMode === "preview_hide_after_purchase") throw new TRPCError({ code: "NOT_FOUND", message: "Published lesson not found" });
      let lessonCourseId = lesson.courseId;
      if (!lessonCourseId && lesson.sectionId) {
        const [section] = await db.select({ courseId: lmsSections.courseId })
          .from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1);
        lessonCourseId = section?.courseId ?? null;
      }
      if (lessonCourseId !== course.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to this course" });
      }
      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Enrollment required" });
      course360LaunchLmsAssertFullEnrollment(enrollment);

      await assertCourse360NativeLessonCompletion(db, ctx.user.id, course.id, input.lessonId, enrollment.id, { user: ctx.user, req: ctx.req, courseSlug: input.courseSlug });

      const [organization] = await db.select({ cmeEnabled: organizations.cmeEnabled })
        .from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
      await course360LaunchLmsAssertLessonAssessments(db, { orgId: course.orgId, userId: ctx.user.id, courseId: course.id, enrollmentId: enrollment.id }, lesson, !!organization?.cmeEnabled);
      const requiredQuizBlockIds = getRequiredGradedInlineQuizBlockIds(lesson.contentBlocks);
      if (requiredQuizBlockIds.length > 0) {
        const passedQuizAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })
          .from(lmsInlineQuizAttempts)
          .where(and(
            eq(lmsInlineQuizAttempts.orgId, course.orgId),
            eq(lmsInlineQuizAttempts.userId, ctx.user.id),
            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),
            eq(lmsInlineQuizAttempts.courseId, course.id),
            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),
            eq(lmsInlineQuizAttempts.passed, true),
            inArray(lmsInlineQuizAttempts.quizBlockId, requiredQuizBlockIds),
          ));
        const passedQuizBlockIds = new Set(passedQuizAttempts.map((attempt) => attempt.quizBlockId));
        if (requiredQuizBlockIds.some((blockId) => !passedQuizBlockIds.has(blockId))) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Pass each required lesson quiz before marking this lesson complete.",
          });
        }
      }
      const requiredSurveyBlockIds = organization?.cmeEnabled
        ? getRequiredCmeSurveyBlockIds(lesson.contentBlocks)
        : [];
      if (requiredSurveyBlockIds.length > 0) {
        const completedSurveyAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })
          .from(lmsInlineQuizAttempts)
          .where(and(
            eq(lmsInlineQuizAttempts.orgId, course.orgId),
            eq(lmsInlineQuizAttempts.userId, ctx.user.id),
            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),
            eq(lmsInlineQuizAttempts.courseId, course.id),
            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),
            eq(lmsInlineQuizAttempts.passed, true),
            inArray(lmsInlineQuizAttempts.quizBlockId, requiredSurveyBlockIds),
          ));
        const completedBlockIds = new Set(completedSurveyAttempts.map((attempt) => attempt.quizBlockId));
        if (requiredSurveyBlockIds.some((blockId) => !completedBlockIds.has(blockId))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Please complete the required survey before marking this lesson complete" });
        }
      }

      const [existing] = await db.select().from(lmsLessonProgress)
        .where(and(eq(lmsLessonProgress.enrollmentId, enrollment.id), eq(lmsLessonProgress.lessonId, input.lessonId))).limit(1);
      let wasAlreadyComplete = false;
      if (existing) {
        wasAlreadyComplete = !!existing.completedAt;
        if (!existing.completedAt) {
          await db.update(lmsLessonProgress).set({ status: "completed", completedAt: new Date() }).where(eq(lmsLessonProgress.id, existing.id));
        }
      } else {
        await db.insert(lmsLessonProgress).values({
          orgId: course.orgId,
          enrollmentId: enrollment.id,
          lessonId: input.lessonId,
          status: "completed",
          completedAt: new Date(),
          lastAccessedAt: new Date(),
        }).onDuplicateKeyUpdate({
          // A concurrent open or completion write must retain the first
          // completion timestamp instead of creating a duplicate row.
          set: {
            status: "completed",
            completedAt: sql`COALESCE(${lmsLessonProgress.completedAt}, VALUES(${lmsLessonProgress.completedAt}))`,
          },
        });
      }
      await recalcProgress(db, enrollment.id);
      // Log lesson completion to unified activity log (fire-and-forget)
      if (!wasAlreadyComplete) {
        const [lesson] = await db.select({ title: lmsLessons.title }).from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
        db.insert(userActivityLogs).values({
          userId: ctx.user.id,
          eventType: 'lesson_complete',
          description: `Completed lesson: ${lesson?.title ?? `Lesson #${input.lessonId}`} in ${course.title}`,
          courseId: course.id,
          lessonId: input.lessonId,
          contentTitle: lesson?.title ?? null,
          metadata: { courseSlug: input.courseSlug, courseTitle: course.title },
        }).catch(() => {});
        // Workflow evaluation always receives the server-resolved course organization
        // and authenticated learner identity. The engine's idempotency key makes this
        // safe even if two completion writes arrive concurrently.
        void emitEmailWorkflowEvent({
          orgId: course.orgId,
          eventType: "lesson_completed",
          sourceType: "lms_lesson",
          sourceId: input.lessonId,
          idempotencyKey: `lesson_completed:${course.orgId}:${enrollment.id}:${input.lessonId}`,
          recipientEmail: ctx.user.email,
          recipientName: ctx.user.name,
          recipientUserId: ctx.user.id,
          payload: { courseId: course.id, courseSlug: course.slug, lessonId: input.lessonId, lessonTitle: lesson?.title ?? null },
        }).catch(() => {});

        const [completedEnrollment] = await db.select({ completedAt: lmsEnrollments.completedAt })
          .from(lmsEnrollments).where(eq(lmsEnrollments.id, enrollment.id)).limit(1);
        if (completedEnrollment?.completedAt) {
          void emitEmailWorkflowEvent({
            orgId: course.orgId,
            eventType: "course_completed",
            sourceType: "lms_enrollment",
            sourceId: enrollment.id,
            idempotencyKey: `course_completed:${course.orgId}:${enrollment.id}`,
            recipientEmail: ctx.user.email,
            recipientName: ctx.user.name,
            recipientUserId: ctx.user.id,
            payload: { courseId: course.id, courseSlug: course.slug, courseTitle: course.title, enrollmentId: enrollment.id },
          }).catch(() => {});
        }
      }
      return { success: true };
}

export const lmsLearnerRouter = router({
  /** Resolve a lesson flashcard deck's authored cards and active-org Question Bank folder draws. */
  getInlineLessonFlashcardDeck: protectedProcedure
    .input(z.object({
      lessonId: z.number().int().positive(),
      courseSlug: z.string().min(1).max(255),
      flashcardBlockId: z.string().min(1).max(128),
      isAdminPreview: z.boolean().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "An active organization is required" });
      const [course] = await db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId })
        .from(lmsCourses)
        .where(and(eq(lmsCourses.slug, input.courseSlug), eq(lmsCourses.orgId, activeOrgId)))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found in the active organization" });
      const isPlatformAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
      const enrollment = await getActiveEnrollment(db, ctx.user.id, course.id);
      if (!enrollment && !(input.isAdminPreview && isPlatformAdmin)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "An active enrollment is required" });
      }

      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks, lessonStatus: lmsLessons.lessonStatus })
        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson || lesson.lessonStatus !== "published") throw new TRPCError({ code: "NOT_FOUND", message: "Published lesson not found" });
      const lessonCourseId = lesson.courseId ?? (lesson.sectionId
        ? (await db.select({ courseId: lmsSections.courseId }).from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1))[0]?.courseId
        : null);
      if (lessonCourseId !== course.id) throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to this course" });

      const deck = getStoredLessonFlashcardDeckConfig(lesson.contentBlocks, input.flashcardBlockId);
      if (!deck) throw new TRPCError({ code: "NOT_FOUND", message: "This lesson does not contain the selected flashcard deck" });
      return { cards: await resolveLessonFlashcardDeck(db, course.orgId, deck) };
    }),

  /** Get all enrollments for the current user */
  getMyCourses: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
    if (!orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select a school to view your courses." });
    const enrollments = await db.select().from(lmsEnrollments).where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.orgId, orgId))).orderBy(desc(lmsEnrollments.enrolledAt));
    if (enrollments.length === 0) return [];
    const courseIds = [...new Set(enrollments.map(e => e.courseId))];
    const coursesRaw = await db.select({ id: lmsCourses.id, slug: lmsCourses.slug, title: lmsCourses.title, coverImageUrl: lmsCourses.coverImageUrl, type: lmsCourses.type })
      .from(lmsCourses)
      .where(sql`${lmsCourses.id} IN (${sql.join(courseIds.map(id => sql`${id}`), sql`, `)})`);
    const courseMap = new Map(coursesRaw.map(c => [c.id, c]));
    return enrollments.map(e => ({ ...e, progressPct: Number(e.progressPercent ?? 0), course: courseMap.get(e.courseId) ?? null }));
  }),

  /** Get full course content for enrolled user (or preview lessons) */
  getCoursePlayer: protectedProcedure
    .input(z.object({ slug: z.string(), preview: z.boolean().optional() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "No active organization context." });
      const [course] = await db.select().from(lmsCourses)
        .where(and(eq(lmsCourses.slug, input.slug), eq(lmsCourses.orgId, activeOrgId)))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      const [organizationTheme] = await db.select({
        primaryColor: orgThemes.primaryColor,
        accentColor: orgThemes.accentColor,
        buttonColor: orgThemes.buttonColor,
        studentPrimaryColor: orgThemes.studentPrimaryColor,
        studentAccentColor: orgThemes.studentAccentColor,
        studentTheme: orgThemes.studentTheme,
      }).from(orgThemes).where(eq(orgThemes.orgId, course.orgId)).limit(1);
      // Check enrollment first — must happen before isAdminPreview check
      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);

      // Admin preview mode: only active when admin is NOT enrolled AND explicitly requested preview.
      // If the admin IS enrolled, treat them as a regular enrolled user so progress is tracked.
      const isAdminPreview = input.preview && ["site_owner","site_admin","admin","org_super_admin","org_admin","sub_admin"].includes(ctx.user.role) && !enrollment;

      // Include lessons owned through a section; legacy imports can leave courseId null
      // on section-owned rows. Heavy lesson content is fetched by getLesson.
      // Select only lightweight columns for the sidebar — heavy content (contentBlocks, content, videoContent)
      // is fetched on-demand by getLesson when the student opens a specific lesson.
      const sections = await db.select().from(lmsSections)
        .where(eq(lmsSections.courseId, course.id)).orderBy(asc(lmsSections.position));
      const sectionIds = sections.map(section => section.id);
      const lessonScope = sectionIds.length > 0
        ? or(eq(lmsLessons.courseId, course.id), inArray(lmsLessons.sectionId, sectionIds))
        : eq(lmsLessons.courseId, course.id);
      const allCourseLessons = await db.select({
          id: lmsLessons.id,
          courseId: lmsLessons.courseId,
          sectionId: lmsLessons.sectionId,
          title: lmsLessons.title,
          type: lmsLessons.type,
          position: lmsLessons.position,
          isPreview: lmsLessons.isPreview,
          previewMode: lmsLessons.previewMode,
          dripDays: lmsLessons.dripDays,
          durationMinutes: lmsLessons.durationMinutes,
          requireVideoCompletion: lmsLessons.requireVideoCompletion,
          requireManualComplete: lmsLessons.requireManualComplete,
          prerequisiteLessonId: lmsLessons.prerequisiteLessonId,
          isPrerequisite: lmsLessons.isPrerequisite,
          showInstructor: lmsLessons.showInstructor,
          effectEnabled: lmsLessons.effectEnabled,
          effectTrigger: lmsLessons.effectTrigger,
          effectBannerText: lmsLessons.effectBannerText,
          effectBannerBgColor: lmsLessons.effectBannerBgColor,
          effectBannerTextColor: lmsLessons.effectBannerTextColor,
          effectSound: lmsLessons.effectSound,
          effectSoundUrl: lmsLessons.effectSoundUrl,
          effectConfetti: lmsLessons.effectConfetti,
          effectConfettiColors: lmsLessons.effectConfettiColors,
          effectConfettiMode: lmsLessons.effectConfettiMode,
          effectBannerDuration: lmsLessons.effectBannerDuration,
          lessonStatus: lmsLessons.lessonStatus,
          createdAt: lmsLessons.createdAt,
          updatedAt: lmsLessons.updatedAt,
        }).from(lmsLessons).where(
          // Admins (in preview mode) see all lessons; enrolled learners only see published lessons.
          isAdminPreview ? lessonScope : and(lessonScope, eq(lmsLessons.lessonStatus, "published"))
        ).orderBy(asc(lmsLessons.position));
      // Group lessons by sectionId in JS — no extra round-trips
      const lessonsBySectionId = new Map<number, typeof allCourseLessons>();
      const topLevelLessons: typeof allCourseLessons = [];
      for (const lesson of allCourseLessons) {
        if (lesson.sectionId) {
          if (!lessonsBySectionId.has(lesson.sectionId)) lessonsBySectionId.set(lesson.sectionId, []);
          lessonsBySectionId.get(lesson.sectionId)!.push(lesson);
        } else {
          topLevelLessons.push(lesson);
        }
      }
      const sectionsWithLessons = sections.map(s => ({ ...s, lessons: lessonsBySectionId.get(s.id) ?? [] }));

      // Progress
      let progress: typeof lmsLessonProgress.$inferSelect[] = [];
      if (enrollment) {
        progress = await db.select().from(lmsLessonProgress).where(eq(lmsLessonProgress.enrollmentId, enrollment.id));
      }

      // For admin preview, provide a synthetic enrollment so the player renders
      const effectiveEnrollment = enrollment ?? (isAdminPreview ? { id: -1, userId: ctx.user.id, courseId: course.id, enrolledAt: new Date(), progressPct: 0, completedAt: null, lastAccessedAt: new Date(), certificateIssuedAt: null } as any : null);

      // Track IP access for paid content monitoring (non-blocking)
      if (enrollment && !course.isFree && !["admin", "site_owner", "site_admin", "org_super_admin", "org_admin", "sub_admin"].includes(ctx.user.role)) {
        const { logIpAccess } = await import("../jobs/sharingMonitor");
        const fwd = ctx.req?.headers?.["x-forwarded-for"];
        const ip = typeof fwd === "string" ? fwd.split(",")[0].trim() : ctx.req?.socket?.remoteAddress || "unknown";
        logIpAccess({ userId: ctx.user.id, ipAddress: ip, userAgent: ctx.req?.headers?.["user-agent"] || undefined, contentType: "course", contentId: course.id }).catch(() => {});
      }

      // Return only active, same-organization instructor display fields. This
      // remains fail-closed even if a historic course-instructor link is ever
      // malformed or created outside the current organization boundary.
      const courseInstructorLinks = await db.select({
        instructorId: lmsCourseInstructors.instructorId,
        role: lmsCourseInstructors.role,
      }).from(lmsCourseInstructors).where(and(
        eq(lmsCourseInstructors.courseId, course.id),
        eq(lmsCourseInstructors.orgId, course.orgId),
      ));
      const instructorIds = [...new Set(courseInstructorLinks.map((link) => link.instructorId))];
      let instructors: Array<{
        id: number;
        name: string;
        title: string | null;
        bio: string | null;
        avatarUrl: string | null;
        role: "primary" | "secondary";
      }> = [];
      if (instructorIds.length > 0) {
        const instructorRows = await db.select({
          id: lmsInstructors.id,
          name: lmsInstructors.displayName,
          title: lmsInstructors.title,
          bio: lmsInstructors.bio,
          avatarUrl: lmsInstructors.profileImageUrl,
        }).from(lmsInstructors).where(and(
          eq(lmsInstructors.orgId, course.orgId),
          eq(lmsInstructors.isActive, true),
          inArray(lmsInstructors.id, instructorIds),
        ));
        const instructorsById = new Map(instructorRows.map((instructor) => [instructor.id, instructor]));
        instructors = courseInstructorLinks
          .sort((left, right) => (left.role === "primary" ? -1 : 0) - (right.role === "primary" ? -1 : 0))
          .flatMap((link) => {
            const instructor = instructorsById.get(link.instructorId);
            return instructor ? [{
              id: instructor.id,
              name: instructor.name?.trim() || "Instructor",
              title: instructor.title,
              bio: instructor.bio,
              avatarUrl: instructor.avatarUrl,
              role: link.role as "primary" | "secondary",
            }] : [];
          });
      }

      const enrollmentWithAlias = effectiveEnrollment ? { ...effectiveEnrollment, progressPct: Number((effectiveEnrollment as any).progressPercent ?? (effectiveEnrollment as any).progressPct ?? 0) } : null;

      // Compute drip-out expiry for each lesson (based on enrollment date)
      const enrolledAtMs = enrollment?.enrolledAt ? new Date(enrollment.enrolledAt).getTime() : null;
      const addExpiryInfo = (lesson: any) => {
        if (lesson.dripOutDays != null && enrolledAtMs) {
          const expiresAtMs = enrolledAtMs + lesson.dripOutDays * 24 * 60 * 60 * 1000;
          return { ...lesson, isExpired: Date.now() > expiresAtMs, expiresAt: new Date(expiresAtMs).toISOString() };
        }
        return { ...lesson, isExpired: false, expiresAt: null };
      };
      const enrichedSections = sectionsWithLessons.map(s => ({ ...s, lessons: s.lessons.map(addExpiryInfo) }));
      const enrichedTopLevel = topLevelLessons.map(addExpiryInfo);

      return {
        course,
        resolvedCourseTheme: resolveCourseTheme(course, organizationTheme ?? null),
        enrollment: enrollmentWithAlias,
        sections: enrichedSections,
        topLevelLessons: enrichedTopLevel,
        progress,
        isAdminPreview: !!isAdminPreview && !enrollment,
        instructors,
      };
    }),

  /** Get a single lesson (must be enrolled or lesson is preview) */
  getLesson: protectedProcedure
    .input(z.object({ lessonId: z.number(), isAdminPreview: z.boolean().optional() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [lesson] = await db.select().from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson) throw new TRPCError({ code: "NOT_FOUND" });

      // Resolve courseId: from lesson directly, or via section
      let resolvedCourseId: number | null = lesson.courseId ?? null;
      if (!resolvedCourseId && lesson.sectionId) {
        const [section] = await db.select().from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1);
        if (section) resolvedCourseId = section.courseId;
      }
      if (!resolvedCourseId) throw new TRPCError({ code: "NOT_FOUND" });
      const [course] = await db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId })
        .from(lmsCourses).where(eq(lmsCourses.id, resolvedCourseId)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId || activeOrgId !== course.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "This lesson is not available in the active organization" });
      }
      const isAdmin = ["site_owner","site_admin","admin","org_super_admin","org_admin","sub_admin"].includes(ctx.user.role);
      let authorizedAuthorPreview = false;
      if (input.isAdminPreview) {
        await requireOrgAdmin(ctx.user.id, ctx.user.role, course.orgId);
        authorizedAuthorPreview = true;
      }
      // Block draft lessons from non-admin learners
      if (!authorizedAuthorPreview && lesson.lessonStatus !== "published") {
        throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
      }
      const pm = lesson.previewMode ?? (lesson.isPreview ? "preview" : "none");
      if (pm !== "preview" && !isAdmin) {
        // Expired, suspended, and cancelled enrollments cannot load protected media.
        const enrollment = await getActiveEnrollment(db as any, ctx.user.id, resolvedCourseId);
        if (pm === "preview_hide_after_purchase" && enrollment && enrollment.enrollmentType !== "free_preview") {
          // Purchased (full access) — hide this lesson (it was a pre-purchase teaser)
          throw new TRPCError({ code: "FORBIDDEN", message: "This preview lesson is no longer available after purchase" });
        }
        if (pm === "none" && !enrollment) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Enrollment required" });
        }
        // Free preview enrollees can only access preview lessons
        if (pm === "none" && enrollment?.enrollmentType === "free_preview") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Full course enrollment required to access this lesson" });
        }
        // Drip-out: block access after dripOutDays from enrollment
        if ((lesson as any).dripOutDays != null && enrollment) {
          const enrolledAt = enrollment.enrolledAt ? new Date(enrollment.enrolledAt).getTime() : null;
          if (enrolledAt) {
            const expiresAt = enrolledAt + ((lesson as any).dripOutDays as number) * 24 * 60 * 60 * 1000;
            if (Date.now() > expiresAt) {
              const expiryDate = new Date(expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
              throw new TRPCError({ code: "FORBIDDEN", message: `This lesson expired on ${expiryDate}` });
            }
          }
        }
      }

      // Quiz data if quiz lesson
      let quiz = null;
      if (lesson.type === "quiz") {
        const [q] = await db.select().from(lmsQuizzes).where(eq(lmsQuizzes.lessonId, lesson.id)).limit(1);
        if (q) {
          const questions = await db.select().from(lmsQuizQuestions).where(eq(lmsQuizQuestions.quizId, q.id)).orderBy(asc(lmsQuizQuestions.position));
          if (q.orgId !== course.orgId || q.courseId !== course.id) throw new TRPCError({ code: "FORBIDDEN", message: "This quiz needs school-owner review before learner delivery." });
          quiz = { ...q, questions: authorizedAuthorPreview ? questions : course360LaunchLmsRedactQuestion(questions) };
        }
      }

      let linkedMediaAsset: { id: number; slug: string; mediaType: string | null; fileName: string | null } | null = null;
      if (lesson.mediaAssetId) {
        const [asset] = await db.select({ id: mediaAssets.id, slug: mediaAssets.slug, mediaType: mediaAssets.mediaType })
          .from(mediaAssets)
          .where(and(eq(mediaAssets.id, lesson.mediaAssetId), eq(mediaAssets.orgId, course.orgId)))
          .limit(1);
        if (asset) {
          const [version] = await db.select({ fileName: mediaVersions.fileName })
            .from(mediaVersions).where(eq(mediaVersions.assetId, asset.id)).orderBy(desc(mediaVersions.versionNumber)).limit(1);
          linkedMediaAsset = { ...asset, fileName: version?.fileName ?? null };
        }
      }

      return { ...lesson, contentBlocks: authorizedAuthorPreview ? lesson.contentBlocks : course360LaunchLmsRedactBlocks(lesson.contentBlocks), quiz, linkedMediaAsset };
    }),

  /**
   * Persist one inline lesson quiz or CME survey attempt. The caller may identify a
   * course, lesson, block, and answers only; all question text, question types,
   * scoring, required-survey state, and organization ownership are read from the
   * stored lesson and authorized enrollment.
   */
  submitInlineLessonQuiz: protectedProcedure
    .input(z.object({
      lessonId: z.number().int().positive(),
      courseSlug: z.string().min(1).max(255),
      quizBlockId: z.string().min(1).max(128),
      responses: z.array(z.object({
        questionKey: z.string().min(1).max(128),
        answerValue: z.union([
          z.string().max(20_000),
          z.number().finite(),
          z.array(z.string().max(1_000)).min(1).max(100),
          z.null(),
        ]),
      })).max(200),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [course] = await db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId })
        .from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });

      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId || activeOrgId !== course.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "This course is not available in the active organization" });
      }
      const [organization] = await db.select({ cmeEnabled: organizations.cmeEnabled })
        .from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
      if (!organization) throw new TRPCError({ code: "NOT_FOUND", message: "Organization not found" });

      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      course360LaunchLmsAssertFullEnrollment(enrollment);
      if (!enrollment || enrollment.orgId !== course.orgId || enrollment.courseId !== course.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "You are not enrolled in this course" });
      }

      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks })
        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
      let lessonCourseId = lesson.courseId;
      if (!lessonCourseId && lesson.sectionId) {
        const [section] = await db.select({ courseId: lmsSections.courseId }).from(lmsSections)
          .where(eq(lmsSections.id, lesson.sectionId)).limit(1);
        lessonCourseId = section?.courseId ?? null;
      }
      if (lessonCourseId !== course.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to this course" });
      }

      const block = getStoredInlineLessonQuizBlock(lesson.contentBlocks, input.quizBlockId);
      if (!block) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This lesson does not contain the selected built-in lesson quiz" });
      }
      const submittedResponses = normalizeInlineLessonSurveyResponses(block.data.questions, input.responses);
      if (!submittedResponses) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Responses must match the visible questions in this lesson quiz" });
      }
      const result = evaluateStoredInlineLessonQuizSubmission({
        block,
        responses: submittedResponses,
        cmeEnabled: organization.cmeEnabled,
      });
      if (result.requiresSurveyCompletion && !result.surveyCompleted) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Please answer every required visible survey question before continuing" });
      }

      // Migration 0088 normally creates these append-only tables. If a replica
      // is temporarily behind during a mixed-version deployment, make a bounded
      // post-authorization assurance attempt rather than exposing a raw SQL error
      // or writing an unscoped learner record.
      try {
        await ensureInlineLessonQuizSchema(db);
      } catch (error) {
        console.error("[InlineLessonQuiz] Schema assurance failed", error);
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Lesson survey storage is temporarily unavailable. Please try again shortly.",
        });
      }

      const [attempt] = await db.transaction(async (tx) => {
        const [created] = await tx.insert(lmsInlineQuizAttempts).values({
          orgId: course.orgId,
          userId: ctx.user.id,
          enrollmentId: enrollment.id,
          courseId: course.id,
          lessonId: lesson.id,
          quizBlockId: block.id,
          score: result.score,
          passed: result.passed,
        }).$returningId();
        await tx.insert(lmsInlineQuizResponses).values(submittedResponses.map((response) => ({
          orgId: course.orgId,
          attemptId: created.id,
          questionKey: response.questionKey,
          questionText: response.question.question,
          questionType: String(response.question.type ?? "mcq"),
          answerValue: serializeInlineLessonSurveyAnswer(response.answerValue),
        })));
        return [created];
      });

      return {
        attemptId: attempt.id,
        score: result.score,
        passed: result.passed,
        nonScoringSurvey: result.nonScoringSurvey,
        requiresSurveyCompletion: result.requiresSurveyCompletion,
        surveyCompleted: result.surveyCompleted,
        passingScore: block.data.passingScore,
        feedback: submittedResponses.map(response => ({ questionKey: response.questionKey, correctAnswer: result.nonScoringSurvey ? undefined : response.question.correctAnswer, explanation: course360LaunchLmsInlineFeedback(lesson.contentBlocks, block.id, response.questionKey, result.nonScoringSurvey).explanation })),
      };
    }),

  /** Restore the authenticated learner's latest saved answers for one authorized inline lesson quiz block. */
  getInlineLessonQuizAttempt: protectedProcedure
    .input(z.object({
      lessonId: z.number().int().positive(),
      courseSlug: z.string().min(1).max(255),
      quizBlockId: z.string().min(1).max(128),
    }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [course] = await db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId })
        .from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId || activeOrgId !== course.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "This course is not available in the active organization" });
      }

      const [enrollment] = await db.select({ id: lmsEnrollments.id, orgId: lmsEnrollments.orgId, courseId: lmsEnrollments.courseId })
        .from(lmsEnrollments)
        .where(and(
          eq(lmsEnrollments.userId, ctx.user.id),
          eq(lmsEnrollments.orgId, course.orgId),
          eq(lmsEnrollments.courseId, course.id),
        ))
        .limit(1);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "You are not enrolled in this course" });

      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks, lessonStatus: lmsLessons.lessonStatus, previewMode: lmsLessons.previewMode })
        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson || lesson.lessonStatus !== "published" || lesson.previewMode === "preview_hide_after_purchase") throw new TRPCError({ code: "NOT_FOUND", message: "Published lesson not found" });
      let lessonCourseId = lesson.courseId;
      if (!lessonCourseId && lesson.sectionId) {
        const [section] = await db.select({ courseId: lmsSections.courseId })
          .from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1);
        lessonCourseId = section?.courseId ?? null;
      }
      if (lessonCourseId !== course.id || !getStoredInlineLessonQuizBlock(lesson.contentBlocks, input.quizBlockId)) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Inline lesson quiz not found" });
      }

      const [attempt] = await db.select({
        id: lmsInlineQuizAttempts.id,
        passed: lmsInlineQuizAttempts.passed,
        score: lmsInlineQuizAttempts.score,
        submittedAt: lmsInlineQuizAttempts.submittedAt,
      }).from(lmsInlineQuizAttempts).where(and(
        eq(lmsInlineQuizAttempts.orgId, course.orgId),
        eq(lmsInlineQuizAttempts.userId, ctx.user.id),
        eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),
        eq(lmsInlineQuizAttempts.courseId, course.id),
        eq(lmsInlineQuizAttempts.lessonId, input.lessonId),
        eq(lmsInlineQuizAttempts.quizBlockId, input.quizBlockId),
      )).orderBy(desc(lmsInlineQuizAttempts.submittedAt)).limit(1);
      if (!attempt) return null;

      const responses = await db.select({
        questionKey: lmsInlineQuizResponses.questionKey,
        questionType: lmsInlineQuizResponses.questionType,
        answerValue: lmsInlineQuizResponses.answerValue,
      }).from(lmsInlineQuizResponses).where(and(
        eq(lmsInlineQuizResponses.orgId, course.orgId),
        eq(lmsInlineQuizResponses.attemptId, attempt.id),
      ));
      const block = getStoredInlineLessonQuizBlock(lesson.contentBlocks, input.quizBlockId);
      const feedback = responses.map(response => ({ questionKey: response.questionKey, ...course360LaunchLmsInlineFeedback(lesson.contentBlocks, input.quizBlockId, response.questionKey, !!block?.data.isSurvey || !!block?.data.requireSurveyCompletion) }));
      return { attempt, responses, feedback };
    }),

  /** Record a completed embedded flashcard deck using the learner's private Got It/Missed outcomes. */
  submitInlineLessonFlashcards: protectedProcedure
    .input(z.object({
      lessonId: z.number().int().positive(),
      courseSlug: z.string().min(1).max(255),
      flashcardBlockId: z.string().min(1).max(128),
      outcomes: z.array(z.object({
        cardKey: z.string().regex(/^(\d+|(manual|bank):\d+)$/).max(32),
        gotIt: z.boolean(),
      })).min(1).max(200),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [course] = await db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId })
        .from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId || activeOrgId !== course.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "This course is not available in the active organization" });
      }

      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "An active enrollment is required" });

      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks })
        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
      const lessonCourseId = lesson.courseId ?? (lesson.sectionId
        ? (await db.select({ courseId: lmsSections.courseId }).from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1))[0]?.courseId
        : null);
      if (lessonCourseId !== course.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to this course" });
      }

      const deckConfig = getStoredLessonFlashcardDeckConfig(lesson.contentBlocks, input.flashcardBlockId);
      if (!deckConfig) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This lesson does not contain the selected flashcard deck" });
      }
      const usesResolvedCardKeys = deckConfig.groupDraws.length > 0 || input.outcomes.some((outcome) => outcome.cardKey.includes(":"));
      const studyResult = usesResolvedCardKeys
        ? await (async () => {
          const resolvedCards = await resolveLessonFlashcardDeck(db, course.orgId, deckConfig);
          const dynamicCardsById = await getAllowedLessonFlashcardBankCards(db, course.orgId, deckConfig);
          const manualCardsByKey = new Map(deckConfig.cards.map((card) => [card.sourceKey, card]));
          const received = new Map<string, boolean>();
          const normalized: Array<{ cardKey: string; questionText: string; gotIt: boolean }> = [];
          for (const outcome of input.outcomes) {
            const source = parseLessonFlashcardSourceKey(outcome.cardKey);
            const manualCard = source?.kind === "manual" ? manualCardsByKey.get(`manual:${source.index}`) : undefined;
            const dynamicFront = source?.kind === "bank" ? dynamicCardsById.get(source.questionBankId) : undefined;
            if (!source || received.has(outcome.cardKey) || (!manualCard && !dynamicFront)) return null;
            received.set(outcome.cardKey, outcome.gotIt);
            normalized.push({ cardKey: outcome.cardKey, questionText: manualCard?.front ?? dynamicFront!, gotIt: outcome.gotIt });
          }
          if (resolvedCards.length === 0 || received.size !== resolvedCards.length) return null;
          const gotItCount = normalized.filter((outcome) => outcome.gotIt).length;
          return { outcomes: normalized, gotItCount, score: Math.round((gotItCount / resolvedCards.length) * 100), cardCount: resolvedCards.length };
        })()
        : normalizeInlineLessonFlashcardOutcomes(deckConfig.cards, input.outcomes);
      if (!studyResult) throw new TRPCError({ code: "BAD_REQUEST", message: "Mark every flashcard Got It or Missed before saving this deck result" });

      try {
        await ensureInlineLessonQuizSchema(db);
      } catch (error) {
        console.error("[InlineLessonFlashcards] Schema assurance failed", error);
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Flashcard study storage is temporarily unavailable. Please try again shortly.",
        });
      }

      const [attempt] = await db.transaction(async (tx) => {
        const [created] = await tx.insert(lmsInlineQuizAttempts).values({
          orgId: course.orgId,
          userId: ctx.user.id,
          enrollmentId: enrollment.id,
          courseId: course.id,
          lessonId: lesson.id,
          quizBlockId: deckConfig.id,
          score: studyResult.score,
          // This is completion of a self-reported study activity, not a graded pass.
          passed: true,
        }).$returningId();
        await tx.insert(lmsInlineQuizResponses).values(studyResult.outcomes.map((outcome) => ({
          orgId: course.orgId,
          attemptId: created.id,
          questionKey: outcome.cardKey,
          questionText: outcome.questionText,
          questionType: "flashcard",
          answerValue: outcome.gotIt ? "got_it" : "missed",
        })));
        return [created];
      });

      return {
        attemptId: attempt.id,
        score: studyResult.score,
        gotItCount: studyResult.gotItCount,
        cardCount: studyResult.cardCount,
      };
    }),

  /** Return the signed-in learner's own embedded quiz and flashcard attempts for the active organization only. */
  getMyInlineModuleAttempts: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
    if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "An active organization is required" });

    const rows = await db.select({
      id: lmsInlineQuizAttempts.id,
      score: lmsInlineQuizAttempts.score,
      passed: lmsInlineQuizAttempts.passed,
      submittedAt: lmsInlineQuizAttempts.submittedAt,
      quizBlockId: lmsInlineQuizAttempts.quizBlockId,
      lessonId: lmsLessons.id,
      lessonTitle: lmsLessons.title,
      contentBlocks: lmsLessons.contentBlocks,
      courseSlug: lmsCourses.slug,
      courseTitle: lmsCourses.title,
    }).from(lmsInlineQuizAttempts)
      .innerJoin(lmsLessons, eq(lmsInlineQuizAttempts.lessonId, lmsLessons.id))
      .innerJoin(lmsCourses, and(eq(lmsInlineQuizAttempts.courseId, lmsCourses.id), eq(lmsCourses.orgId, activeOrgId)))
      .where(and(eq(lmsInlineQuizAttempts.orgId, activeOrgId), eq(lmsInlineQuizAttempts.userId, ctx.user.id)))
      .orderBy(desc(lmsInlineQuizAttempts.submittedAt));

    return rows.flatMap((row): Array<{
      attempt: { id: number; score: number; passed: boolean; completedAt: Date };
      quizTitle: string;
      quizType: "quiz" | "flashcards";
      courseSlug: string;
      courseTitle: string;
      lessonId: number;
      isLessonModule: boolean;
    }> => {
      const deck = getStoredLessonFlashcardDeckConfig(row.contentBlocks, row.quizBlockId);
      if (deck) {
        return [{
          attempt: { id: row.id, score: row.score, passed: row.passed, completedAt: row.submittedAt },
          quizTitle: deck.title || `${row.lessonTitle} Flashcards`,
          quizType: "flashcards" as const,
          courseSlug: row.courseSlug,
          courseTitle: row.courseTitle,
          lessonId: row.lessonId,
          isLessonModule: true,
        }];
      }
      const quizBlock = getStoredInlineLessonQuizBlock(row.contentBlocks, row.quizBlockId);
      if (!quizBlock || quizBlock.data.isSurvey === true || quizBlock.data.requireSurveyCompletion === true) return [];
      return [{
        attempt: { id: row.id, score: row.score, passed: row.passed, completedAt: row.submittedAt },
        quizTitle: `${row.lessonTitle} Quiz`,
        quizType: "quiz" as const,
        courseSlug: row.courseSlug,
        courseTitle: row.courseTitle,
        lessonId: row.lessonId,
        isLessonModule: true,
      }];
    });
  }),

  /** Revalidate required graded quiz and CME survey attempts before lesson completion. */
  getRequiredInlineLessonSurveyCompletion: protectedProcedure
    .input(z.object({
      lessonId: z.number().int().positive(),
      courseSlug: z.string().min(1).max(255),
    }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId })
        .from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId || activeOrgId !== course.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "This course is not available in the active organization" });
      }
      const [organization] = await db.select({ cmeEnabled: organizations.cmeEnabled })
        .from(organizations).where(eq(organizations.id, course.orgId)).limit(1);

      const [enrollment] = await db.select({ id: lmsEnrollments.id, orgId: lmsEnrollments.orgId, courseId: lmsEnrollments.courseId })
        .from(lmsEnrollments)
        .where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.courseId, course.id)))
        .limit(1);
      if (!enrollment || enrollment.orgId !== course.orgId || enrollment.courseId !== course.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "You are not enrolled in this course" });
      }
      const [lesson] = await db.select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks })
        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
      let lessonCourseId = lesson.courseId;
      if (!lessonCourseId && lesson.sectionId) {
        const [section] = await db.select({ courseId: lmsSections.courseId }).from(lmsSections)
          .where(eq(lmsSections.id, lesson.sectionId)).limit(1);
        lessonCourseId = section?.courseId ?? null;
      }
      if (lessonCourseId !== course.id) throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to this course" });

      const requiredQuizBlockIds = getRequiredGradedInlineQuizBlockIds(lesson.contentBlocks);
      const requiredSurveyBlockIds = organization?.cmeEnabled
        ? getRequiredCmeSurveyBlockIds(lesson.contentBlocks)
        : [];
      const requiredBlockIds = [...new Set([...requiredQuizBlockIds, ...requiredSurveyBlockIds])];
      if (requiredBlockIds.length === 0) {
        return {
          required: false,
          complete: true,
          completedBlockIds: [] as string[],
          requiredBlockIds: [] as string[],
          requiredQuizBlockIds,
          requiredSurveyBlockIds,
          requiredQuizComplete: true,
          requiredSurveyComplete: true,
        };
      }
      const completedAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })
        .from(lmsInlineQuizAttempts)
        .where(and(
          eq(lmsInlineQuizAttempts.orgId, course.orgId),
          eq(lmsInlineQuizAttempts.userId, ctx.user.id),
          eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),
          eq(lmsInlineQuizAttempts.courseId, course.id),
          eq(lmsInlineQuizAttempts.lessonId, input.lessonId),
          eq(lmsInlineQuizAttempts.passed, true),
          inArray(lmsInlineQuizAttempts.quizBlockId, requiredBlockIds),
        ));
      const completedBlockIds = [...new Set(completedAttempts.map((attempt) => attempt.quizBlockId))];
      return {
        required: true,
        complete: requiredBlockIds.every((blockId) => completedBlockIds.includes(blockId)),
        completedBlockIds,
        requiredBlockIds,
        requiredQuizBlockIds,
        requiredSurveyBlockIds,
        requiredQuizComplete: requiredQuizBlockIds.every((blockId) => completedBlockIds.includes(blockId)),
        requiredSurveyComplete: requiredSurveyBlockIds.every((blockId) => completedBlockIds.includes(blockId)),
      };
    }),

  /** Mark a lesson complete */
  recordLessonOpened: protectedProcedure
    .input(z.object({ lessonId: z.number(), courseSlug: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId || activeOrgId !== course.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "This course is not available in the active organization" });
      }
      const [lesson] = await db.select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId })
        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
      const lessonCourseId = lesson.courseId ?? (lesson.sectionId
        ? (await db.select({ courseId: lmsSections.courseId }).from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1))[0]?.courseId
        : null);
      if (lessonCourseId !== course.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to this course" });
      }
      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Enrollment required" });

      const openedAt = new Date();
      await db.insert(lmsLessonProgress).values({
        orgId: course.orgId,
        enrollmentId: enrollment.id,
        lessonId: input.lessonId,
        status: "in_progress",
        lastAccessedAt: openedAt,
      }).onDuplicateKeyUpdate({
        // Do not overwrite an authoritative completion during a concurrent open.
        set: {
          status: sql`IF(${lmsLessonProgress.status} = 'not_started', 'in_progress', ${lmsLessonProgress.status})`,
          lastAccessedAt: openedAt,
        },
      });
      return { success: true };
    }),

  /** Mark a lesson complete */
  markLessonComplete: protectedProcedure
    .input(z.object({ lessonId: z.number(), courseSlug: z.string() }))
    .mutation(course360LaunchLmsCompleteLesson),

  /** Submit quiz answers */
  submitQuiz: protectedProcedure
    .input(z.object({
      lessonId: z.number(),
      courseSlug: z.string(),
      answers: z.record(z.string(), z.string()), // questionId -> answer
    }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId || activeOrgId !== course.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "This course is not available in the active organization" });
      }
      const [lesson] = await db.select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId })
        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
      const lessonCourseId = lesson.courseId ?? (lesson.sectionId
        ? (await db.select({ courseId: lmsSections.courseId }).from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1))[0]?.courseId
        : null);
      if (lessonCourseId !== course.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to this course" });
      }
      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Enrollment required" });

      course360LaunchLmsAssertFullEnrollment(enrollment);
      const [publishedLesson] = await db.select().from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!publishedLesson || publishedLesson.lessonStatus !== "published" || publishedLesson.previewMode === "preview_hide_after_purchase") throw new TRPCError({ code: "NOT_FOUND", message: "Published assessment not found." });
      const submission = await db.transaction(async tx => {
        // Serialize attempt limits for this exact persisted entitlement, across workers.
        const [locked] = await tx.select().from(lmsEnrollments).where(and(eq(lmsEnrollments.id, enrollment.id), eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.orgId, course.orgId), eq(lmsEnrollments.courseId, course.id))).for("update");
        if (!locked || !["active", "completed"].includes(locked.status) || [locked.accessExpiresAt, locked.expiresAt].some(value => value != null && (!Number.isFinite(new Date(value).getTime()) || new Date(value).getTime() <= Date.now()))) throw new TRPCError({ code: "FORBIDDEN", message: "Current course access is required." });
        const [quiz] = await tx.select().from(lmsQuizzes).where(and(eq(lmsQuizzes.lessonId, input.lessonId), eq(lmsQuizzes.courseId, course.id), eq(lmsQuizzes.orgId, course.orgId))).limit(1);
        if (!quiz) throw new TRPCError({ code: "NOT_FOUND" });
        const [progress] = await tx.select().from(lmsLessonProgress).where(and(eq(lmsLessonProgress.enrollmentId, enrollment.id), eq(lmsLessonProgress.lessonId, input.lessonId))).limit(1);
        course360LaunchLmsAssertAttempts(quiz, Number(progress?.attempts ?? 0));
        const questions = await tx.select().from(lmsQuizQuestions).where(and(eq(lmsQuizQuestions.quizId, quiz.id), eq(lmsQuizQuestions.orgId, course.orgId)));
        if (!questions.length) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This quiz needs questions before submission. Ask the school owner for help." });
        const knownIds = new Set(questions.map(question => String(question.id)));
        if (Object.keys(input.answers).some(id => !knownIds.has(id))) throw new TRPCError({ code: "BAD_REQUEST", message: "Answers must belong to this assessment." });
        let earned = 0, possible = 0;
        const results = questions.map(question => {
          const correct = course360LaunchLmsGradeQuestion(question, input.answers[String(question.id)] ?? "");
          const points = Math.max(0, Number(question.points ?? 1)); possible += points; if (correct) earned += points;
          const releaseAnswers = quiz.showAnswers && quiz.showCorrectAnswers && !quiz.showOnlyPercentage;
          return { questionId: question.id, correct: quiz.showPerQuestionResult && !quiz.showOnlyPercentage ? correct : undefined, correctAnswer: releaseAnswers ? question.correctAnswer : undefined, explanation: releaseAnswers ? question.explanation : undefined };
        });
        const score = possible > 0 ? Math.round(earned / possible * 100) : 0;
        const passed = possible > 0 && score >= quiz.passingScore;
        // Assessment success alone must not bypass native/inline/CME completion gates.
        await tx.insert(lmsLessonProgress).values({ orgId: course.orgId, enrollmentId: enrollment.id, lessonId: input.lessonId, status: "in_progress", lastAccessedAt: new Date(), quizScore: score, quizPassed: passed, completedAt: null, attempts: 1 }).onDuplicateKeyUpdate({ set: {
          lastAccessedAt: new Date(), quizScore: score,
          quizPassed: passed ? true : sql`${lmsLessonProgress.quizPassed}`,
          attempts: sql`${lmsLessonProgress.attempts} + 1`,
        } });
        const limit = quiz.allowRetakes === false ? 1 : Number(quiz.attemptsAllowed);
        return { score, passed, passingScore: quiz.passingScore, results, attemptsRemaining: limit > 0 ? Math.max(0, limit - Number(progress?.attempts ?? 0) - 1) : null };
      });
      let completionRequired: string | null = null;
      if (submission.passed) {
        try { await course360LaunchLmsCompleteLesson({ ctx, input: { lessonId: input.lessonId, courseSlug: input.courseSlug } }); }
        catch (error) { if (error instanceof TRPCError && ["PRECONDITION_FAILED", "BAD_REQUEST"].includes(error.code)) completionRequired = error.message; else throw error; }
      }
      return { ...submission, completionRequired };
    }),

  /** Enroll in a free course */
  enrollFree: protectedProcedure
    .input(z.object({ courseSlug: z.string(), affiliateCode: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      const selectedOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req);
      if (selectedOrgId !== course.orgId || !publicScope || publicScope.id !== course.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Open this course in its school and select that school before enrolling." });
      if (!course.isFree || Number(course.price) !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "This course requires payment" });
      if (course.status !== "public" || course.enrollmentClosed || (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate).getTime() <= Date.now())) throw new TRPCError({ code: "FORBIDDEN", message: "Enrollment is not open for this course." });

      const [existing] = await db.select().from(lmsEnrollments)
        .where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.courseId, course.id))).limit(1);
      if (existing) {
        const active = await getActiveEnrollment(db as any, ctx.user.id, course.id);
        if (!active || active.enrollmentType !== "full" || existing.orgId !== course.orgId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Ask the school owner to review your existing enrollment before retrying." });
        return { enrollmentId: existing.id, alreadyEnrolled: true };
      }

      const [result] = await db.insert(lmsEnrollments).values({
        orgId: course.orgId, userId: ctx.user.id, courseId: course.id,
        affiliateCode: input.affiliateCode ?? null,
      }).$returningId();
      // Log free enrollment to unified activity log (fire-and-forget)
      db.insert(userActivityLogs).values({
        userId: ctx.user.id,
        eventType: 'course_enroll',
        description: `Enrolled in free course: ${course.title}`,
        courseId: course.id,
        contentTitle: course.title,
        metadata: { courseSlug: input.courseSlug, enrollmentType: 'free', affiliateCode: input.affiliateCode ?? null },
      }).catch(() => {});
      void emitEmailWorkflowEvent({
        orgId: course.orgId,
        eventType: "course_enrolled",
        sourceType: "lms_enrollment",
        sourceId: result.id,
        idempotencyKey: `course_enrolled:${course.orgId}:${result.id}`,
        recipientEmail: ctx.user.email,
        recipientName: ctx.user.name,
        recipientUserId: ctx.user.id,
        payload: { courseId: course.id, courseSlug: course.slug, courseTitle: course.title, enrollmentType: "free" },
      }).catch(() => {});
      return { enrollmentId: result.id, alreadyEnrolled: false };
    }),

  /** Create Stripe checkout session for paid course */
  createCheckout: protectedProcedure
    .input(z.object({
      courseSlug: z.string(),
      affiliateCode: z.string().optional(),
      seats: z.number().int().min(1).default(1),
      origin: z.string(),
      orderBumpId: z.number().optional(),
      // Optional: ID of a secondary pricing option (from lms_pricing_options)
      // When provided, the checkout uses that option's price/type instead of the course primary price
      pricingOptionId: z.number().optional(),
      promoCode: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      // Live compatibility delegates to the durable, school-owned purchase path.
      const { lmsCheckoutLearnerRouter } = await import("./lmsCheckoutRouter");
      return course360LaunchCorrectiveCourseCheckout(ctx, input, value => lmsCheckoutLearnerRouter.createCaller(ctx).createHostedCheckoutSession(value));
      // Retained former implementation is explicit and never an authority or fallback.
    }),

  /**
   * Guest checkout — creates/finds account, signs in via session cookie, saves lead, returns Stripe checkout URL.
   * Used when an unauthenticated user clicks a CTA on a course landing page.
   */
  guestCheckoutRegister: publicProcedure
    .input(z.object({
      courseSlug: z.string(),
      name: z.string().min(1).max(200),
      email: z.string().email(),
      pricingOptionId: z.number().optional(),
      orderBumpId: z.number().optional(),
      promoCode: z.string().optional(),
      origin: z.string(),
      referrer: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      // An entered email never proves identity; no user/session writes occur here.
      const { lmsCheckoutLearnerRouter } = await import("./lmsCheckoutRouter");
      return lmsCheckoutLearnerRouter.createCaller(ctx).course360LaunchSchoolCommerceGuestCheckout(input);
      // Retained former implementation is explicit and never called or used as fallback.
    }),

  /** Upgrade-prompt checkout — supports course / download / physical product with optional promo code */
  upgradePromptCheckout: protectedProcedure
    .input(z.object({
        productType: z.enum(["course", "download", "product"]),
        productSlug: z.string().optional(),
        productId: z.number().optional(),
        promoCode: z.string().optional(),
      }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const Stripe = (await import("stripe")).default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-06-20" as any });
      const resolveOrganizationBaseUrl = async (organizationId: number) => {
        const [organization] = await db.select({
          slug: organizations.slug,
          customDomain: organizations.customDomain,
          domainVerificationStatus: organizations.domainVerificationStatus,
        }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
        if (!organization) throw new TRPCError({ code: "NOT_FOUND", message: "Product organization not found" });
        return getOrgBaseUrl(
          organization.slug,
          organization.customDomain,
          organization.domainVerificationStatus,
        );
      };

      const createScopedDiscount = async (target: {
        orgId: number;
        contentType: CouponTargetContentType;
        productId: number;
        currency: string;
      }): Promise<Array<{ coupon: string }> | undefined> => {
        if (!input.promoCode?.trim()) return undefined;
        const normalizedCode = input.promoCode.trim().toUpperCase();
        const [coupon] = await db.select().from(coupons)
          .where(and(eq(coupons.orgId, target.orgId), eq(coupons.code, normalizedCode)))
          .limit(1);
        if (!coupon || !couponIsRedeemableForCheckout(coupon, target)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "This discount code is not available for this item." });
        }
        const stripeCoupon = await stripe.coupons.create({
          ...(coupon.discountType === "percentage"
            ? { percent_off: Number(coupon.discountValue) }
            : { amount_off: Math.round(Number(coupon.discountValue) * 100), currency: target.currency }),
          duration: "once",
          name: `Course360 ${normalizedCode}`,
        });
        return [{ coupon: stripeCoupon.id }];
      };

      if (input.productType === "course") {
        const slug = input.productSlug;
        if (!slug) throw new TRPCError({ code: "BAD_REQUEST", message: "productSlug required for course" });
        const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, slug)).limit(1);
        if (!course) throw new TRPCError({ code: "NOT_FOUND" });
        const [existing] = await db.select().from(lmsEnrollments)
          .where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.courseId, course.id))).limit(1);
        if (existing) return { checkoutUrl: null, alreadyEnrolled: true };
        if (course.isFree || !course.price) {
          await db.insert(lmsEnrollments).values({ userId: ctx.user.id, courseId: course.id });
          return { checkoutUrl: null, alreadyEnrolled: false, free: true };
        }
        const organizationBaseUrl = await resolveOrganizationBaseUrl(course.orgId);
        const discounts = await createScopedDiscount({
          orgId: course.orgId,
          contentType: "course",
          productId: course.id,
          currency: course.currency ?? "usd",
        });
        const session = await stripe.checkout.sessions.create({
          mode: "payment",
          customer_email: ctx.user.email ?? undefined,
          client_reference_id: ctx.user.id.toString(),
          ...(discounts ? { discounts } : {}),
          line_items: [{ price_data: { currency: course.currency ?? "usd", product_data: { name: course.title, images: course.coverImageUrl ? [course.coverImageUrl] : undefined }, unit_amount: Math.round(Number(course.price) * 100) }, quantity: 1 }],
          metadata: { type: "lms_course", course_id: course.id.toString(), user_id: ctx.user.id.toString(), customer_email: ctx.user.email ?? "", source: "upgrade_prompt" },
          success_url: `${organizationBaseUrl}/courses/${encodeURIComponent(course.slug)}?success=1`,
          cancel_url: `${organizationBaseUrl}/courses/${encodeURIComponent(course.slug)}`,
        });
        return { checkoutUrl: session.url, alreadyEnrolled: false };
      }

      if (input.productType === "download") {
        const id = input.productId;
        const slug = input.productSlug;
        if (!id && !slug) throw new TRPCError({ code: "BAD_REQUEST", message: "productId or productSlug required" });
        const [product] = await db.select().from(digitalProducts)
          .where(id ? eq(digitalProducts.id, id) : eq(digitalProducts.slug, slug!)).limit(1);
        if (!product) throw new TRPCError({ code: "NOT_FOUND" });
        if (product.isFree || !product.price) {
          const { digitalPurchases } = await import("../../drizzle/schema");
          await db.insert(digitalPurchases).values({ userId: ctx.user.id, productId: product.id });
          return { checkoutUrl: null, alreadyEnrolled: false, free: true };
        }
        const organizationBaseUrl = await resolveOrganizationBaseUrl(product.orgId);
        const discounts = await createScopedDiscount({
          orgId: product.orgId,
          contentType: "download",
          productId: product.id,
          currency: product.currency,
        });
        const session = await stripe.checkout.sessions.create({
          mode: "payment",
          customer_email: ctx.user.email ?? undefined,
          client_reference_id: ctx.user.id.toString(),
          ...(discounts ? { discounts } : {}),
          line_items: [{ price_data: { currency: product.currency, product_data: { name: product.title, images: product.thumbnailUrl ? [product.thumbnailUrl] : undefined }, unit_amount: Math.round(Number(product.price) * 100) }, quantity: 1 }],
          metadata: { type: "digital_download", product_id: product.id.toString(), user_id: ctx.user.id.toString(), customer_email: ctx.user.email ?? "", source: "upgrade_prompt" },
          success_url: `${organizationBaseUrl}/downloads/${encodeURIComponent(product.slug)}/files?success=1`,
          cancel_url: `${organizationBaseUrl}/downloads/${encodeURIComponent(product.slug)}`,
        });
        return { checkoutUrl: session.url, alreadyEnrolled: false };
      }

      if (input.productType === "product") {
        const id = input.productId;
        const slug = input.productSlug;
        if (!id && !slug) throw new TRPCError({ code: "BAD_REQUEST", message: "productId or productSlug required" });
        const [product] = await db.select().from(physicalProducts)
          .where(id ? eq(physicalProducts.id, id) : eq(physicalProducts.slug, slug!)).limit(1);
        if (!product) throw new TRPCError({ code: "NOT_FOUND" });
        if (product.isFree || !product.price) return { checkoutUrl: null, alreadyEnrolled: false, free: true };
        const allowedCountries = product.shippingCountries ? (JSON.parse(product.shippingCountries) as string[]) : ["US", "CA", "GB", "AU", "NZ"];
        const organizationBaseUrl = await resolveOrganizationBaseUrl(product.orgId);
        const discounts = await createScopedDiscount({
          orgId: product.orgId,
          contentType: "physical_product",
          productId: product.id,
          currency: product.currency,
        });
        const session = await stripe.checkout.sessions.create({
          mode: "payment",
          customer_email: ctx.user.email ?? undefined,
          client_reference_id: ctx.user.id.toString(),
          ...(discounts ? { discounts } : {}),
          shipping_address_collection: { allowed_countries: allowedCountries as any },
          line_items: [{ price_data: { currency: product.currency, product_data: { name: product.title, images: product.thumbnailUrl ? [product.thumbnailUrl] : undefined }, unit_amount: Math.round(Number(product.price) * 100) }, quantity: 1 }],
          metadata: { type: "physical_product", product_id: product.id.toString(), user_id: ctx.user.id.toString(), customer_email: ctx.user.email ?? "", source: "upgrade_prompt" },
          success_url: `${organizationBaseUrl}/product/${encodeURIComponent(product.slug)}?success=1`,
          cancel_url: `${organizationBaseUrl}/product/${encodeURIComponent(product.slug)}`,
        });
        return { checkoutUrl: session.url, alreadyEnrolled: false };
      }

      throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown productType" });
    }),

  /** Accept group seat invite */
  acceptGroupInvite: protectedProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [seat] = await db.select().from(lmsGroupSeats).where(eq(lmsGroupSeats.inviteToken, input.token)).limit(1);
      if (!seat) throw new TRPCError({ code: "NOT_FOUND", message: "Invalid invite token" });
      if (seat.acceptedAt) throw new TRPCError({ code: "BAD_REQUEST", message: "Invite already accepted" });

      const [group] = await db.select().from(lmsGroups).where(eq(lmsGroups.id, seat.groupId)).limit(1);
      if (!group) throw new TRPCError({ code: "NOT_FOUND" });

      // Verify email matches
      const userEmail = ctx.user.email?.toLowerCase();
      if (userEmail !== seat.email.toLowerCase()) {
        throw new TRPCError({ code: "FORBIDDEN", message: "This invite was sent to a different email address" });
      }

      // Check not already enrolled
      const [existing] = await db.select().from(lmsEnrollments)
        .where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.courseId, group.courseId))).limit(1);
      if (existing) {
        await db.update(lmsGroupSeats).set({ acceptedAt: new Date(), enrollmentId: existing.id }).where(eq(lmsGroupSeats.id, seat.id));
        return { enrollmentId: existing.id };
      }

      const [result] = await db.insert(lmsEnrollments).values({
        userId: ctx.user.id, courseId: group.courseId, groupId: group.id,
      }).$returningId();
      await db.update(lmsGroupSeats).set({ acceptedAt: new Date(), enrollmentId: result.id }).where(eq(lmsGroupSeats.id, seat.id));
      return { enrollmentId: result.id };
    }),

  // ── Certificates ──────────────────────────────────────────────────────────

  /** Get all certificates for the current user */
  getMyCertificates: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
    if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "No active organization selected" });
    const certs = await db.select({
      id: lmsCertificates.id,
      courseId: lmsCertificates.courseId,
      certificateUrl: lmsCertificates.certificateUrl,
      issuedAt: lmsCertificates.issuedAt,
      courseTitle: lmsCourses.title,
      courseCoverImageUrl: lmsCourses.coverImageUrl,
    })
      .from(lmsCertificates)
      .innerJoin(lmsCourses, eq(lmsCertificates.courseId, lmsCourses.id))
      .where(and(
        eq(lmsCertificates.userId, ctx.user.id),
        eq(lmsCertificates.orgId, activeOrgId),
        eq(lmsCourses.orgId, activeOrgId),
      ))
      .orderBy(desc(lmsCertificates.issuedAt));
    return certs;
  }),

  /** Get certificate for a specific course (if issued) */
  getCourseCertificate: protectedProcedure
    .input(z.object({ courseSlug: z.string() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const course = await requireActiveOrganizationCourse(db, ctx.user.id, ctx.user.role, input.courseSlug);
      const [cert] = await db.select().from(lmsCertificates)
        .where(and(
          eq(lmsCertificates.userId, ctx.user.id),
          eq(lmsCertificates.courseId, course.id),
          eq(lmsCertificates.orgId, course.orgId),
        )).orderBy(desc(lmsCertificates.id)).limit(1);
      return cert ?? null;
    }),

  /** Get the quiz pass status for a specific lesson (used by CertificatePreviewBlock gate) */
  getLessonQuizPassStatus: protectedProcedure
    .input(z.object({ lessonId: z.number().int(), courseSlug: z.string() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const course = await requireActiveOrganizationCourse(db, ctx.user.id, ctx.user.role, input.courseSlug);
      await requireLessonBelongsToCourse(db, input.lessonId, course.id);
      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Active enrollment required" });
      const [progress] = await db.select({
        quizPassed: lmsLessonProgress.quizPassed,
        quizScore: lmsLessonProgress.quizScore,
        attempts: lmsLessonProgress.attempts,
      })
        .from(lmsLessonProgress)
        .where(and(
          eq(lmsLessonProgress.enrollmentId, enrollment.id),
          eq(lmsLessonProgress.lessonId, input.lessonId),
        ))
        .limit(1);
      if (!progress) return { passed: false, score: null, attempts: 0 };
      return {
        passed: progress.quizPassed ?? false,
        score: progress.quizScore ?? null,
        attempts: progress.attempts ?? 0,
      };
    }),

  // ── Lesson Notes ──────────────────────────────────────────────────────────

  /** Get all notes for a course (grouped by lesson) */
  getCourseNotes: protectedProcedure
    .input(z.object({ courseSlug: z.string() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const course = await requireActiveOrganizationCourse(db, ctx.user.id, ctx.user.role, input.courseSlug);
      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Active enrollment required" });
      const notes = await db.select({
        id: lmsLessonNotes.id,
        lessonId: lmsLessonNotes.lessonId,
        note: lmsLessonNotes.noteContent,
        createdAt: lmsLessonNotes.createdAt,
        updatedAt: lmsLessonNotes.updatedAt,
        lessonTitle: lmsLessons.title,
      })
        .from(lmsLessonNotes)
        .innerJoin(lmsLessons, eq(lmsLessonNotes.lessonId, lmsLessons.id))
        .where(and(
          eq(lmsLessonNotes.orgId, course.orgId),
          eq(lmsLessonNotes.enrollmentId, enrollment.id),
        ))
        .orderBy(desc(lmsLessonNotes.updatedAt));
      return notes;
    }),

  /** Save (create or update) a note for a lesson */
  saveNote: protectedProcedure
    .input(z.object({
      lessonId: z.number(),
      courseSlug: z.string(),
      note: z.string().max(10000),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const course = await requireActiveOrganizationCourse(db, ctx.user.id, ctx.user.role, input.courseSlug);
      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Active enrollment required" });
      await requireLessonBelongsToCourse(db, input.lessonId, course.id);
      const [existing] = await db.select({ id: lmsLessonNotes.id }).from(lmsLessonNotes)
        .where(and(
          eq(lmsLessonNotes.lessonId, input.lessonId),
          eq(lmsLessonNotes.enrollmentId, enrollment.id),
          eq(lmsLessonNotes.orgId, course.orgId),
        )).limit(1);
      if (existing) {
        await db.update(lmsLessonNotes).set({ noteContent: input.note }).where(eq(lmsLessonNotes.id, existing.id));
        return { id: existing.id };
      }
      const [result] = await db.insert(lmsLessonNotes).values({
        orgId: course.orgId,
        enrollmentId: enrollment.id,
        lessonId: input.lessonId,
        noteContent: input.note,
      }).$returningId();
      return { id: result.id };
    }),

  /** Delete a note */
  deleteNote: protectedProcedure
    .input(z.object({ noteId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [note] = await db.select({ orgId: lmsLessonNotes.orgId, enrollmentId: lmsLessonNotes.enrollmentId })
        .from(lmsLessonNotes).where(eq(lmsLessonNotes.id, input.noteId)).limit(1);
      if (!note) throw new TRPCError({ code: "NOT_FOUND", message: "Note not found" });
      const [enrollment] = await db.select({ courseId: lmsEnrollments.courseId })
        .from(lmsEnrollments)
        .where(and(
          eq(lmsEnrollments.id, note.enrollmentId),
          eq(lmsEnrollments.userId, ctx.user.id),
          eq(lmsEnrollments.orgId, note.orgId),
        ))
        .limit(1);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN" });
      const course = await requireActiveOrganizationCourseById(db, ctx.user.id, ctx.user.role, enrollment.courseId);
      if (course.orgId !== note.orgId) throw new TRPCError({ code: "FORBIDDEN" });
      await db.delete(lmsLessonNotes).where(eq(lmsLessonNotes.id, input.noteId));
      return { success: true };
    }),

  // ── Bookmarks ─────────────────────────────────────────────────────────────

  /** Get all bookmarks for a course */
  getCourseBookmarks: protectedProcedure
    .input(z.object({ courseSlug: z.string() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const course = await requireActiveOrganizationCourse(db, ctx.user.id, ctx.user.role, input.courseSlug);
      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Active enrollment required" });
      const bookmarks = await db.select({
        id: lmsLessonBookmarks.id,
        lessonId: lmsLessonBookmarks.lessonId,
        createdAt: lmsLessonBookmarks.bookmarkedAt,
        lessonTitle: lmsLessons.title,
        lessonType: lmsLessons.type,
      })
        .from(lmsLessonBookmarks)
        .innerJoin(lmsLessons, eq(lmsLessonBookmarks.lessonId, lmsLessons.id))
        .where(and(
          eq(lmsLessonBookmarks.orgId, course.orgId),
          eq(lmsLessonBookmarks.enrollmentId, enrollment.id),
        ))
        .orderBy(desc(lmsLessonBookmarks.bookmarkedAt));
      return bookmarks;
    }),

  /** Toggle bookmark for a lesson */
  toggleBookmark: protectedProcedure
    .input(z.object({ lessonId: z.number(), courseSlug: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const course = await requireActiveOrganizationCourse(db, ctx.user.id, ctx.user.role, input.courseSlug);
      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);
      if (!enrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Active enrollment required" });
      await requireLessonBelongsToCourse(db, input.lessonId, course.id);
      const [existing] = await db.select({ id: lmsLessonBookmarks.id }).from(lmsLessonBookmarks)
        .where(and(
          eq(lmsLessonBookmarks.lessonId, input.lessonId),
          eq(lmsLessonBookmarks.enrollmentId, enrollment.id),
          eq(lmsLessonBookmarks.orgId, course.orgId),
        )).limit(1);
      if (existing) {
        await db.delete(lmsLessonBookmarks).where(eq(lmsLessonBookmarks.id, existing.id));
        return { bookmarked: false };
      }
      await db.insert(lmsLessonBookmarks).values({
        orgId: course.orgId,
        enrollmentId: enrollment.id,
        lessonId: input.lessonId,
      });
      return { bookmarked: true };
    }),

  /** Get course overview page data (enrolled or admin) */
  getCourseOverview: protectedProcedure
    .input(z.object({ slug: z.string(), preview: z.boolean().optional() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "No active organization context." });
      const [course] = await db.select().from(lmsCourses)
        .where(and(eq(lmsCourses.slug, input.slug), eq(lmsCourses.orgId, activeOrgId)))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      const [organizationTheme] = await db.select({
        primaryColor: orgThemes.primaryColor,
        accentColor: orgThemes.accentColor,
        buttonColor: orgThemes.buttonColor,
        studentPrimaryColor: orgThemes.studentPrimaryColor,
        studentAccentColor: orgThemes.studentAccentColor,
        studentTheme: orgThemes.studentTheme,
      }).from(orgThemes).where(eq(orgThemes.orgId, activeOrgId)).limit(1);

      // Check enrollment first — must happen before isAdminPreview check
      const [enrollment] = await db.select().from(lmsEnrollments)
        .where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.courseId, course.id))).limit(1);

      // Admin preview mode: only active when admin is NOT enrolled AND explicitly requested preview.
      // If the admin IS enrolled, treat them as a regular enrolled user so progress is tracked.
      const isAdminPreview = input.preview && ["site_owner","site_admin","admin","org_super_admin","org_admin","sub_admin"].includes(ctx.user.role) && !enrollment;
      if (!enrollment && !isAdminPreview) throw new TRPCError({ code: "FORBIDDEN", message: "Enrollment required" });

      // Fetch sections + lessons
      const [sections, allLessons] = await Promise.all([
        db.select().from(lmsSections).where(eq(lmsSections.courseId, course.id)).orderBy(asc(lmsSections.position)),
        db.select().from(lmsLessons).where(
          // Admins in preview mode see all lessons; enrolled learners only see published lessons
          isAdminPreview
            ? eq(lmsLessons.courseId, course.id)
            : and(eq(lmsLessons.courseId, course.id), eq(lmsLessons.lessonStatus, "published"))
        ).orderBy(asc(lmsLessons.position)),
      ]);
      const lessonsBySectionId = new Map<number, typeof allLessons>();
      const topLevelLessons: typeof allLessons = [];
      for (const lesson of allLessons) {
        if (lesson.sectionId) {
          if (!lessonsBySectionId.has(lesson.sectionId)) lessonsBySectionId.set(lesson.sectionId, []);
          lessonsBySectionId.get(lesson.sectionId)!.push(lesson);
        } else {
          topLevelLessons.push(lesson);
        }
      }
      const sectionsWithLessons = sections.map(s => ({ ...s, lessons: lessonsBySectionId.get(s.id) ?? [] }));

      // Progress
      let progress: typeof lmsLessonProgress.$inferSelect[] = [];
      const effectiveEnrollment = enrollment ?? (isAdminPreview ? { id: -1, userId: ctx.user.id, courseId: course.id, enrolledAt: new Date(), progressPct: 0, completedAt: null, lastAccessedAt: new Date(), certificateIssuedAt: null } as any : null);
      if (effectiveEnrollment && effectiveEnrollment.id !== -1) {
        progress = await db.select().from(lmsLessonProgress).where(eq(lmsLessonProgress.enrollmentId, effectiveEnrollment.id));
      }

      // Instructors
      const courseInstructorLinks = await db.select().from(lmsCourseInstructors)
        .where(and(eq(lmsCourseInstructors.courseId, course.id), eq(lmsCourseInstructors.orgId, activeOrgId)));
      const instructorIds = courseInstructorLinks.map(l => l.instructorId);
      let instructors: typeof lmsInstructors.$inferSelect[] = [];
      if (instructorIds.length > 0) {
        instructors = await db.select().from(lmsInstructors)
          .where(and(
            eq(lmsInstructors.orgId, activeOrgId),
            eq(lmsInstructors.isActive, true),
            sql`${lmsInstructors.id} IN (${sql.join(instructorIds.map(id => sql`${id}`), sql`, `)})`,
          ));
      }

      const enrollmentWithAlias2 = effectiveEnrollment ? { ...effectiveEnrollment, progressPct: Number((effectiveEnrollment as any).progressPercent ?? (effectiveEnrollment as any).progressPct ?? 0) } : null;
      return {
        course,
        resolvedCourseTheme: resolveCourseTheme(course, organizationTheme ?? null),
        enrollment: enrollmentWithAlias2,
        sections: sectionsWithLessons,
        topLevelLessons,
        progress,
        instructors,
        isAdminPreview: !!isAdminPreview && !enrollment,
      };
    }),

  /** Get cohort schedule (sessions + assignments) for an enrolled student */
  getCohortSchedule: protectedProcedure
    .input(z.object({
      courseId: z.number().int().positive(),
      // This supports an administrator's student preview. A learner's group
      // remains derived solely from that learner's stored enrollment.
      cohortGroupId: z.number().int().positive().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // Verify the user is enrolled (or is admin)
      const isAdmin = ["site_owner","site_admin","admin","org_super_admin","org_admin","sub_admin"].includes(ctx.user.role);
      if (isAdmin) {
        await assertCourseOwnership(ctx, input.courseId);
      } else {
        await requireActiveCohortEnrollment(ctx, input.courseId);
      }
      const [course] = await db.select({
        id: lmsCourses.id, title: lmsCourses.title, slug: lmsCourses.slug,
        description: lmsCourses.description, thumbnailUrl: lmsCourses.thumbnailUrl,
        enrollmentCloseDate: lmsCourses.enrollmentCloseDate,
        multiCohortMode: lmsCourses.multiCohortMode,
        playerColor: lmsCourses.playerColor,
      }).from(lmsCourses).where(eq(lmsCourses.id, input.courseId)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      // Get the user's cohort group assignment first (needed for filtering)
      const [myGroupEnrollment] = await db
        .select({ cohortGroupId: lmsCohortGroupEnrollments.cohortGroupId })
        .from(lmsCohortGroupEnrollments)
        .where(and(eq(lmsCohortGroupEnrollments.userId, ctx.user.id), eq(lmsCohortGroupEnrollments.courseId, input.courseId)))
        .limit(1);

      if (!isAdmin && input.cohortGroupId != null && input.cohortGroupId !== myGroupEnrollment?.cohortGroupId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "You are not enrolled in this cohort group" });
      }

      let selectedGroupId = isAdmin
        ? input.cohortGroupId
        : myGroupEnrollment?.cohortGroupId;

      if (isAdmin && selectedGroupId != null) {
        const [selectedGroup] = await db
          .select({ id: lmsCohortGroups.id })
          .from(lmsCohortGroups)
          .where(and(eq(lmsCohortGroups.id, selectedGroupId), eq(lmsCohortGroups.courseId, input.courseId)))
          .limit(1);
        if (!selectedGroup) throw new TRPCError({ code: "NOT_FOUND", message: "Cohort group not found for this course" });
      }

      // An administrator preview without a group should emulate a single
      // cohort, not combine every private group under the course.
      if (isAdmin && course.multiCohortMode && selectedGroupId == null) {
        const groups = await db
          .select({
            id: lmsCohortGroups.id,
            startDate: lmsCohortGroups.startDate,
            endDate: lmsCohortGroups.endDate,
            status: lmsCohortGroups.status,
          })
          .from(lmsCohortGroups)
          .where(eq(lmsCohortGroups.courseId, input.courseId));
        selectedGroupId = selectCurrentCohortGroupId(groups);
      }

      let myGroup = null;
      if (selectedGroupId != null) {
        const [g] = await db.select().from(lmsCohortGroups)
          .where(and(eq(lmsCohortGroups.id, selectedGroupId), eq(lmsCohortGroups.courseId, input.courseId)))
          .limit(1);
        myGroup = g ?? null;
      }
      // A learner sees shared content plus the group's own content. An
      // unassigned learner can see only shared content — never all groups.
      const groupId = myGroup?.id ?? null;
      const [sessions, assignments, recordings] = await Promise.all([
        db.select().from(lmsCohortSessions)
          .where(cohortLearnerContentWhere(
            lmsCohortSessions.courseId,
            lmsCohortSessions.cohortGroupId,
            input.courseId,
            groupId,
            eq(lmsCohortSessions.status, "published"),
          ))
          .orderBy(asc(lmsCohortSessions.sessionDate)),
        db.select().from(lmsCohortAssignments)
          .where(cohortLearnerContentWhere(
            lmsCohortAssignments.courseId,
            lmsCohortAssignments.cohortGroupId,
            input.courseId,
            groupId,
            eq(lmsCohortAssignments.status, "published"),
          ))
          .orderBy(asc(lmsCohortAssignments.position), asc(lmsCohortAssignments.dueDate)),
        db.select().from(lmsCohortRecordings)
          .where(cohortLearnerContentWhere(
            lmsCohortRecordings.courseId,
            lmsCohortRecordings.cohortGroupId,
            input.courseId,
            groupId,
            eq(lmsCohortRecordings.status, "published"),
          ))
          .orderBy(asc(lmsCohortRecordings.position), asc(lmsCohortRecordings.createdAt)),
      ]);
      const assignmentIds = assignments.map((assignment) => assignment.id);
      const mySubmissions = assignmentIds.length > 0
        ? await db.select().from(lmsCohortSubmissions)
            .where(and(
              eq(lmsCohortSubmissions.userId, ctx.user.id),
              inArray(lmsCohortSubmissions.assignmentId, assignmentIds),
            ))
        : [];
      return { course, sessions, assignments, recordings, mySubmissions, myGroup };
    }),

  /** Get the learner's assigned cohort group for a course */
  getMyCohortGroup: protectedProcedure
    .input(z.object({ courseId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return null;
      await requireActiveCohortEnrollment(ctx, input.courseId);
      const [groupEnrollment] = await db
        .select({ cohortGroupId: lmsCohortGroupEnrollments.cohortGroupId })
        .from(lmsCohortGroupEnrollments)
        .where(and(eq(lmsCohortGroupEnrollments.userId, ctx.user.id), eq(lmsCohortGroupEnrollments.courseId, input.courseId)))
        .limit(1);
      if (!groupEnrollment) return null;
      const [group] = await db.select().from(lmsCohortGroups).where(eq(lmsCohortGroups.id, groupEnrollment.cohortGroupId)).limit(1);
      return group ?? null;
    }),

  submitCohortAssignment: protectedProcedure
    .input(z.object({
      assignmentId: z.number(),
      submissionType: z.enum(["text", "file", "url", "none"]),
      textContent: z.string().optional(),
      fileUrl: z.string().optional(),
      fileKey: z.string().optional(),
      urlContent: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // Verify assignment exists and is published
      const [assignment] = await db.select().from(lmsCohortAssignments)
        .where(and(eq(lmsCohortAssignments.id, input.assignmentId), eq(lmsCohortAssignments.status, "published")))
        .limit(1);
      if (!assignment) throw new TRPCError({ code: "NOT_FOUND", message: "Assignment not found" });
      await requireLearnerCohortAssignmentAccess(ctx, assignment);
      // Upsert submission
      const existing = await db.select({ id: lmsCohortSubmissions.id })
        .from(lmsCohortSubmissions)
        .where(and(eq(lmsCohortSubmissions.assignmentId, input.assignmentId), eq(lmsCohortSubmissions.userId, ctx.user.id)))
        .limit(1);
      if (existing.length > 0) {
        await db.update(lmsCohortSubmissions).set({
          submissionType: input.submissionType,
          textContent: input.textContent ?? null,
          fileUrl: input.fileUrl ?? null,
          fileKey: input.fileKey ?? null,
          urlContent: input.urlContent ?? null,
          status: "pending",
        }).where(eq(lmsCohortSubmissions.id, existing[0].id));
        return { id: existing[0].id, updated: true };
      }
      const [result] = await db.insert(lmsCohortSubmissions).values({
        assignmentId: input.assignmentId,
        userId: ctx.user.id,
        submissionType: input.submissionType,
        textContent: input.textContent ?? null,
        fileUrl: input.fileUrl ?? null,
        fileKey: input.fileKey ?? null,
        urlContent: input.urlContent ?? null,
        status: "pending",
      }).$returningId();
      return { id: result.id, updated: false };
    }),

  /** Upload a file for an assignment submission (student-facing) */
  uploadSubmissionFile: protectedProcedure
    .input(z.object({
      dataUri: z.string().min(1).max(52_428_800), // 50 MB base64 limit
      mimeType: z.string().min(1),
      fileName: z.string().min(1).max(255),
      assignmentId: z.number().int().positive(),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // Verify the assignment is visible to this learner's cohort group before
      // accepting an upload for it.
      const [assignment] = await db.select({
        courseId: lmsCohortAssignments.courseId,
        cohortGroupId: lmsCohortAssignments.cohortGroupId,
        status: lmsCohortAssignments.status,
      })
        .from(lmsCohortAssignments).where(eq(lmsCohortAssignments.id, input.assignmentId)).limit(1);
      if (!assignment || assignment.status !== "published") throw new TRPCError({ code: "NOT_FOUND" });
      await requireLearnerCohortAssignmentAccess(ctx, assignment);
      // Decode and upload
      const b64Marker = ";base64,";
      const b64Idx = input.dataUri.indexOf(b64Marker);
      const base64Data = b64Idx >= 0 ? input.dataUri.slice(b64Idx + b64Marker.length) : input.dataUri;
      const buffer = Buffer.from(base64Data, "base64");
      if (buffer.byteLength > 40 * 1024 * 1024) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "File must be under 40 MB" });
      }
      const suffix = Math.random().toString(36).slice(2, 10);
      const sanitizedName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const fileKey = `cohort-submissions/${ctx.user.id}/${input.assignmentId}/${suffix}-${sanitizedName}`;
            const { url } = await storagePut(fileKey, buffer, input.mimeType);
      return { url, fileKey };
    }),

  getAssignmentDetail: protectedProcedure
    .input(z.object({ assignmentId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [assignment] = await db.select().from(lmsCohortAssignments)
        .where(eq(lmsCohortAssignments.id, input.assignmentId)).limit(1);
      if (!assignment) throw new TRPCError({ code: "NOT_FOUND" });
      const isAdmin = ["admin", "site_owner", "site_admin", "org_super_admin", "org_admin", "sub_admin"].includes(ctx.user.role);
      if (isAdmin) {
        if (!assignment.courseId) throw new TRPCError({ code: "NOT_FOUND", message: "Assignment course not found" });
        await assertCourseOwnership(ctx, assignment.courseId);
      } else {
        if (assignment.status !== "published") throw new TRPCError({ code: "NOT_FOUND" });
        await requireLearnerCohortAssignmentAccess(ctx, assignment);
      }
      const [mySubmission] = await db.select().from(lmsCohortSubmissions)
        .where(and(eq(lmsCohortSubmissions.assignmentId, input.assignmentId), eq(lmsCohortSubmissions.userId, ctx.user.id)))
        .limit(1);
      return { assignment, mySubmission: mySubmission ?? null };
    }),

  // ── Student Cohort Discussions ────────────────────────────────────────────────

  /** Get discussion messages for the student's cohort group */
  getCohortDiscussions: protectedProcedure
    .input(z.object({ courseId: z.number(), limit: z.number().default(100), offset: z.number().default(0) }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await requireActiveCohortEnrollment(ctx, input.courseId);
      // Find the student's cohort group for this course
      const [groupEnrollment] = await db.select({ cohortGroupId: lmsCohortGroupEnrollments.cohortGroupId })
        .from(lmsCohortGroupEnrollments)
        .where(and(
          eq(lmsCohortGroupEnrollments.userId, ctx.user.id),
          eq(lmsCohortGroupEnrollments.courseId, input.courseId),
        ))
        .limit(1);
      if (!groupEnrollment) return { messages: [], cohortGroupId: null };
      const { lmsCohortMessages } = await import("../../drizzle/schema");
      const messages = await db.select({
        id: lmsCohortMessages.id,
        cohortGroupId: lmsCohortMessages.cohortGroupId,
        userId: lmsCohortMessages.userId,
        body: lmsCohortMessages.body,
        mediaUrls: lmsCohortMessages.mediaUrls,
        isAdminPost: lmsCohortMessages.isAdminPost,
        isPinned: lmsCohortMessages.isPinned,
        createdAt: lmsCohortMessages.createdAt,
        userName: users.name,
        userDisplayName: users.displayName,
        userAvatar: users.avatarUrl,
      })
        .from(lmsCohortMessages)
        .innerJoin(users, eq(users.id, lmsCohortMessages.userId))
        .where(and(
          eq(lmsCohortMessages.cohortGroupId, groupEnrollment.cohortGroupId),
          eq(lmsCohortMessages.courseId, input.courseId),
          isNull(lmsCohortMessages.deletedAt),
        ))
        .orderBy(desc(lmsCohortMessages.isPinned), desc(lmsCohortMessages.createdAt))
        .limit(input.limit)
        .offset(input.offset);
      return { messages, cohortGroupId: groupEnrollment.cohortGroupId, currentUserId: ctx.user.id };
    }),

  /** Post a message in the student's cohort group discussion */
  postStudentCohortMessage: protectedProcedure
    .input(z.object({
      courseId: z.number(),
      body: z.string().optional(),
      mediaUrls: z.array(z.object({ url: z.string(), mimeType: z.string(), fileName: z.string() })).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await requireActiveCohortEnrollment(ctx, input.courseId);
      const [groupEnrollment] = await db.select({ cohortGroupId: lmsCohortGroupEnrollments.cohortGroupId })
        .from(lmsCohortGroupEnrollments)
        .where(and(
          eq(lmsCohortGroupEnrollments.userId, ctx.user.id),
          eq(lmsCohortGroupEnrollments.courseId, input.courseId),
        ))
        .limit(1);
      if (!groupEnrollment) throw new TRPCError({ code: "FORBIDDEN", message: "Not in a cohort group for this course" });
      const [result] = await db.insert(lmsCohortMessages).values({
        cohortGroupId: groupEnrollment.cohortGroupId,
        courseId: input.courseId,
        userId: ctx.user.id,
        body: input.body ?? null,
        mediaUrls: input.mediaUrls ?? null,
        isAdminPost: false,
        isPinned: false,
      }).$returningId();
      // ── Fire-and-forget notifications ──
      (async () => {
        try {
          // Get course + group name for notification context
          const [course] = await db.select({ title: lmsCourses.title, slug: lmsCourses.slug, orgId: lmsCourses.orgId })
            .from(lmsCourses).where(eq(lmsCourses.id, input.courseId)).limit(1);
          const [group] = await db.select({ name: lmsCohortGroups.name })
            .from(lmsCohortGroups).where(eq(lmsCohortGroups.id, groupEnrollment.cohortGroupId)).limit(1);
          const [poster] = await db.select({ name: users.name, displayName: users.displayName, email: users.email })
            .from(users).where(eq(users.id, ctx.user.id)).limit(1);
          const posterName = poster?.displayName || poster?.name || "A student";
          const courseName = course?.title ?? "your cohort course";
          const groupName = group?.name ?? "";
          const snippet = input.body ? (input.body.length > 200 ? input.body.slice(0, 200) + "…" : input.body) : "[media attachment]";
          // Resolve org base URL for org-scoped discussion link
          let discussionOrgBase: string | null = null;
          try {
            if (course?.orgId) {
              const [orgInfo] = await db.select({ slug: organizations.slug, customDomain: organizations.customDomain, domainVerificationStatus: organizations.domainVerificationStatus })
                .from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
              if (orgInfo?.slug) discussionOrgBase = getOrgBaseUrl(orgInfo.slug, orgInfo.customDomain, orgInfo.domainVerificationStatus);
            }
          } catch { /* Skip notifications when the owning organization domain cannot be resolved. */ }
          if (!discussionOrgBase) return;
          const discussionUrl = `${discussionOrgBase}/courses/${course?.slug ?? input.courseId}?tab=cohort&cohortTab=discussions`;
          // Collect admins + cohort staff (exclude the poster)
          const adminUsers = await db.select({ id: users.id, email: users.email, name: users.name, displayName: users.displayName, notificationPrefs: users.notificationPrefs })
            .from(users).where(eq(users.role, "admin"));
          const staffUsers = await db.select({ id: users.id, email: users.email, name: users.name, displayName: users.displayName, notificationPrefs: users.notificationPrefs })
            .from(users)
            .innerJoin(lmsCohortStaff, eq(lmsCohortStaff.userId, users.id))
            .where(and(
              eq(lmsCohortStaff.cohortGroupId, groupEnrollment.cohortGroupId),
              eq(lmsCohortStaff.courseId, input.courseId),
            ));
          // Merge and deduplicate by user id
          const allRecipients = [...adminUsers, ...staffUsers].filter((u, idx, arr) =>
            u.id !== ctx.user.id && arr.findIndex(x => x.id === u.id) === idx
          );
          // Filter by notification preference (default = enabled)
          const recipients = allRecipients.filter(u => {
            try {
              const prefs = u.notificationPrefs ? JSON.parse(u.notificationPrefs) : {};
              return prefs.cohortDiscussions !== false;
            } catch { return true; }
          });
          // Build email HTML
          const emailHtml = emailWrapper(`
            <h2 style="margin:0 0 8px;font-size:20px;color:#0e4a50;font-family:Georgia,serif;">New Cohort Discussion Post</h2>
            <p style="margin:0 0 16px;font-size:14px;color:#64748b;">${courseName}${groupName ? ` — ${groupName}` : ""}</p>
            <div style="background:#f0fbfc;border-left:4px solid #0d9488;border-radius:4px;padding:12px 16px;margin:0 0 20px;">
              <p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#0e4a50;">${posterName}</p>
              <p style="margin:0;font-size:14px;color:#374151;white-space:pre-wrap;">${snippet}</p>
            </div>
            <a href="${discussionUrl}" style="display:inline-block;background:#0d9488;color:#ffffff;text-decoration:none;padding:10px 20px;border-radius:8px;font-size:14px;font-weight:600;">View Discussion →</a>
            <p style="margin:16px 0 0;font-size:12px;color:#94a3b8;">You can manage your notification preferences in your account settings.</p>
          `);
          // Send emails
          for (const r of recipients) {
            if (r.email) {
              await sendEmailViaOrg({
                to: { name: r.displayName || r.name || r.email, email: r.email },
                subject: `New discussion post in ${courseName}`,
                htmlBody: emailHtml,
              }, course?.orgId).catch(() => {});
            }
          }
          // Platform notification to owner
          await notifyOwner({
            title: `New cohort discussion: ${courseName}`,
            content: `${posterName} posted in ${groupName || courseName}: "${snippet}"`,
          }).catch(() => {});
        } catch (e) {
          console.warn("[CohortDiscussion] Notification error:", e);
        }
      })();
      return { id: result.id };
    }),

  /** Delete own cohort message */
  deleteStudentCohortMessage: protectedProcedure
    .input(z.object({ id: z.number(), courseId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { lmsCohortMessages } = await import("../../drizzle/schema");
      const [msg] = await db.select({ userId: lmsCohortMessages.userId })
        .from(lmsCohortMessages)
        .where(eq(lmsCohortMessages.id, input.id))
        .limit(1);
      if (!msg) throw new TRPCError({ code: "NOT_FOUND" });
      if (msg.userId !== ctx.user.id && !["admin", "site_owner", "site_admin", "org_super_admin", "org_admin", "sub_admin"].includes(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
            await db.update(lmsCohortMessages).set({ deletedAt: new Date() }).where(eq(lmsCohortMessages.id, input.id));
      return { success: true };
    }),

  /** Get cohort discussion notification preference for current user */
  getCohortNotifPref: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const [u] = await db.select({ notificationPrefs: users.notificationPrefs })
      .from(users).where(eq(users.id, ctx.user.id)).limit(1);
    try {
      const prefs = u?.notificationPrefs ? JSON.parse(u.notificationPrefs) : {};
      return { cohortDiscussions: prefs.cohortDiscussions !== false };
    } catch { return { cohortDiscussions: true }; }
  }),

  /** Toggle cohort discussion notification preference for current user */
  setCohortNotifPref: protectedProcedure
    .input(z.object({ cohortDiscussions: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [u] = await db.select({ notificationPrefs: users.notificationPrefs })
        .from(users).where(eq(users.id, ctx.user.id)).limit(1);
      let prefs: Record<string, unknown> = {};
      try { prefs = u?.notificationPrefs ? JSON.parse(u.notificationPrefs) : {}; } catch {}
      prefs.cohortDiscussions = input.cohortDiscussions;
      await db.update(users).set({ notificationPrefs: JSON.stringify(prefs) }).where(eq(users.id, ctx.user.id));
      return { success: true, cohortDiscussions: input.cohortDiscussions };
    }),

  /**
   * Enroll the current user as a free_preview learner for a course (slug-based).
   * Called from CourseLanding when ?free_preview=1 is in the URL.
   */
  enrollFreePreview: protectedProcedure
    .input(z.object({ courseSlug: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db
        .select({ id: lmsCourses.id, orgId: lmsCourses.orgId, title: lmsCourses.title })
        .from(lmsCourses)
        .where(eq(lmsCourses.slug, input.courseSlug))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      // Check if already enrolled (any type)
      const [existing] = await db
        .select({ id: lmsEnrollments.id, enrollmentType: lmsEnrollments.enrollmentType })
        .from(lmsEnrollments)
        .where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.courseId, course.id)))
        .limit(1);
      if (existing) {
        return { enrollmentId: existing.id, enrollmentType: existing.enrollmentType, created: false };
      }
      const [result] = await db.insert(lmsEnrollments).values({
        orgId: course.orgId,
        userId: ctx.user.id,
        courseId: course.id,
        enrollmentType: "free_preview",
        progressPercent: 0,
      }).$returningId();
      return { enrollmentId: result.id, enrollmentType: "free_preview", created: true };
    }),
});
// ─── Group Manager Router ─────────────────────────────────────────────────

/**
 * Pricing options belong to one course; the caller must be an admin of the
 * school that owns that course (platform admins pass).
 */
async function requirePricingCourseAdmin(ctx: { user: { id: number; role: string } }, courseId: number) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [course] = await db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId, price: lmsCourses.price, title: lmsCourses.title })
    .from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);
  if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
  await requireOrgAdmin(ctx.user.id, ctx.user.role, course.orgId);
  return { db, course };
}

async function requirePricingOptionAdmin(ctx: { user: { id: number; role: string } }, optionId: number) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [option] = await db.select({ courseId: lmsPricingOptions.courseId }).from(lmsPricingOptions)
    .where(eq(lmsPricingOptions.id, optionId)).limit(1);
  if (!option) throw new TRPCError({ code: "NOT_FOUND", message: "Pricing option not found" });
  return requirePricingCourseAdmin(ctx, option.courseId);
}

export const lmsGroupRouter = router({
  /** Get groups managed by the current user */
  getMyGroups: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const groups = await db.select().from(lmsGroups).where(eq(lmsGroups.managerId, ctx.user.id));
    return Promise.all(groups.map(async (g) => {
      const seats = await db.select().from(lmsGroupSeats).where(eq(lmsGroupSeats.groupId, g.id));
      const [c] = await db.select({ title: lmsCourses.title, slug: lmsCourses.slug }).from(lmsCourses).where(eq(lmsCourses.id, g.courseId)).limit(1);
      return { ...g, usedSeats: seats.filter(s => s.acceptedAt).length, course: c ?? null, seatList: seats };
    }));
  }),

  /** Group manager assigns a seat by email */
  assignSeat: protectedProcedure
    .input(z.object({ groupId: z.number(), email: z.string().email() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [group] = await db.select().from(lmsGroups).where(and(eq(lmsGroups.id, input.groupId), eq(lmsGroups.managerId, ctx.user.id))).limit(1);
      if (!group) throw new TRPCError({ code: "FORBIDDEN", message: "Not your group" });
      const seats = await db.select().from(lmsGroupSeats).where(eq(lmsGroupSeats.groupId, input.groupId));
      if (seats.length >= group.seats) throw new TRPCError({ code: "BAD_REQUEST", message: "No seats remaining" });
      const existing = seats.find(s => s.email.toLowerCase() === input.email.toLowerCase());
      if (existing) throw new TRPCError({ code: "BAD_REQUEST", message: "Email already assigned" });
      const token = randomBytes(32).toString("hex");
      const [result] = await db.insert(lmsGroupSeats).values({ groupId: input.groupId, email: input.email, inviteToken: token }).$returningId();
      return { id: result.id, token };
    }),

  revokeSeat: protectedProcedure
    .input(z.object({ seatId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [seat] = await db.select().from(lmsGroupSeats).where(eq(lmsGroupSeats.id, input.seatId)).limit(1);
      if (!seat) throw new TRPCError({ code: "NOT_FOUND" });
      const [group] = await db.select().from(lmsGroups).where(and(eq(lmsGroups.id, seat.groupId), eq(lmsGroups.managerId, ctx.user.id))).limit(1);
      if (!group) throw new TRPCError({ code: "FORBIDDEN" });
      await db.delete(lmsGroupSeats).where(eq(lmsGroupSeats.id, input.seatId));
      return { success: true };
    }),

  // ─── Pricing Options CRUD ───────────────────────────────────────────────────

  /** List all pricing options for a course (admin) */
  listPricingOptions: protectedProcedure
    .input(z.object({ courseId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const { db } = await requirePricingCourseAdmin(ctx, input.courseId);
      return db.select().from(lmsPricingOptions)
        .where(and(eq(lmsPricingOptions.courseId, input.courseId), eq(lmsPricingOptions.isTeamPricing, false)))
        .orderBy(asc(lmsPricingOptions.sortOrder));
    }),

  /** Create a new pricing option */
  createPricingOption: protectedProcedure
    .input(z.object({
      courseId: z.number().int().positive(),
      label: z.string().min(1).max(255),
      sublabel: z.string().max(500).optional(),
      pricingType: z.enum(["one_time", "subscription", "payment_plan", "free"]),
      price: z.number().min(0),
      stripePriceId: z.string().optional(),
      subscriptionInterval: z.enum(["monthly", "quarterly", "annual"]).optional(),
      downPayment: z.number().min(0).optional(),
      installmentCount: z.number().int().min(0).optional(),
      installmentAmount: z.number().min(0).optional(),
      installmentIntervalDays: z.number().int().min(1).optional(),
      ctaLabel: z.string().max(100).optional(),
      ctaUrl: z.string().url().max(2048).optional(),
      sortOrder: z.number().int().min(0).default(0),
      isActive: z.boolean().default(true),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db } = await requirePricingCourseAdmin(ctx, input.courseId);
      const [result] = await db.insert(lmsPricingOptions).values({
        courseId: input.courseId,
        label: input.label,
        sublabel: input.sublabel ?? null,
        pricingType: input.pricingType,
        price: input.price,
        stripePriceId: input.stripePriceId ?? null,
        subscriptionInterval: input.subscriptionInterval ?? null,
        downPayment: input.downPayment ?? 0,
        installmentCount: input.installmentCount ?? 0,
        installmentAmount: input.installmentAmount ?? 0,
        installmentIntervalDays: input.installmentIntervalDays ?? 30,
        ctaLabel: input.ctaLabel ?? null,
        ctaUrl: input.ctaUrl ?? null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      }).$returningId();
      const newId = result.id;
      // Generate Stripe Payment Link asynchronously
      try {
        const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.id, input.courseId)).limit(1);
        if (course) {
          const [org] = await db.select().from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
          if (org && input.pricingType !== "free" && input.price > 0) {
            // Always use org's own Stripe key when available — own_gateway is the default for all plans
            const orgStripeKey = org.ownStripeSecretKeyEncrypted ?? null;
            const linkResult = await createStripePaymentLink({
              productName: `${course.title} — ${input.label}`,
              priceAmount: input.price,
              currency: course.currency ?? "usd",
              pricingType: input.pricingType as any,
              subscriptionInterval: input.subscriptionInterval ?? null,
              orgStripeSecretKey: orgStripeKey,
              stripeConnectAccountId: org.stripeConnectAccountId ?? null,
              metadata: { courseId: String(course.id), orgId: String(org.id), pricingOptionId: String(newId) },
            });
            if (linkResult) {
              await db.update(lmsPricingOptions).set({ stripePaymentLinkUrl: linkResult.url, stripePaymentLinkId: linkResult.id }).where(eq(lmsPricingOptions.id, newId));
            }
          }
        }
      } catch (e) { console.error("[PaymentLink] create failed:", e); }
      return { id: newId };
    }),

  /** Update an existing pricing option */
  updatePricingOption: protectedProcedure
    .input(z.object({
      id: z.number().int().positive(),
      label: z.string().min(1).max(255).optional(),
      sublabel: z.string().max(500).nullable().optional(),
      pricingType: z.enum(["one_time", "subscription", "payment_plan", "free"]).optional(),
      price: z.number().min(0).optional(),
      stripePriceId: z.string().nullable().optional(),
      subscriptionInterval: z.enum(["monthly", "quarterly", "annual"]).nullable().optional(),
      downPayment: z.number().min(0).optional(),
      installmentCount: z.number().int().min(0).optional(),
      installmentAmount: z.number().min(0).optional(),
      installmentIntervalDays: z.number().int().min(1).optional(),
      ctaLabel: z.string().max(100).nullable().optional(),
      ctaUrl: z.string().url().max(2048).nullable().optional(),
      sortOrder: z.number().int().min(0).optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db } = await requirePricingOptionAdmin(ctx, input.id);
      const { id, ...fields } = input;
      const updates: Record<string, any> = {};
      for (const [k, v] of Object.entries(fields)) { if (v !== undefined) updates[k] = v; }
      if (Object.keys(updates).length > 0) {
        await db.update(lmsPricingOptions).set(updates).where(eq(lmsPricingOptions.id, id));
      }
      // Regenerate Payment Link if price or type changed
      if (input.price !== undefined || input.pricingType !== undefined || input.subscriptionInterval !== undefined) {
        try {
          const [opt] = await db.select().from(lmsPricingOptions).where(eq(lmsPricingOptions.id, id)).limit(1);
          if (opt) {
            const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.id, opt.courseId)).limit(1);
            if (course) {
              const [org] = await db.select().from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
              if (org && opt.pricingType !== "free" && Number(opt.price) > 0) {
                // Deactivate old link if exists
                if (opt.stripePaymentLinkId) { deactivateStripePaymentLink(opt.stripePaymentLinkId, org.ownStripeSecretKeyEncrypted ?? null).catch(() => {}); }
                // Always use org's own Stripe key when available — own_gateway is the default for all plans
                const orgStripeKey = org.ownStripeSecretKeyEncrypted ?? null;
                const linkResult = await createStripePaymentLink({
                  productName: `${course.title} — ${opt.label}`,
                  priceAmount: Number(opt.price),
                  currency: course.currency ?? "usd",
                  pricingType: opt.pricingType as any,
                  subscriptionInterval: opt.subscriptionInterval ?? null,
                  orgStripeSecretKey: orgStripeKey,
                  stripeConnectAccountId: org.stripeConnectAccountId ?? null,
                  metadata: { courseId: String(course.id), orgId: String(org.id), pricingOptionId: String(id) },
                });
                if (linkResult) {
                  await db.update(lmsPricingOptions).set({ stripePaymentLinkUrl: linkResult.url, stripePaymentLinkId: linkResult.id }).where(eq(lmsPricingOptions.id, id));
                }
              }
            }
          }
        } catch (e) { console.error("[PaymentLink] update failed:", e); }
      }
      return { success: true };
    }),

  /** Delete a pricing option */
  deletePricingOption: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const { db } = await requirePricingOptionAdmin(ctx, input.id);
      // Deactivate Stripe Payment Link if exists
      try {
        const [opt] = await db.select().from(lmsPricingOptions).where(eq(lmsPricingOptions.id, input.id)).limit(1);
        if (opt?.stripePaymentLinkId) {
          deactivateStripePaymentLink(opt.stripePaymentLinkId).catch(() => {});
        }
      } catch (e) { /* ignore */ }
      await db.delete(lmsPricingOptions).where(eq(lmsPricingOptions.id, input.id));
      return { success: true };
    }),

  // ─── Default Team Pricing Tiers ─────────────────────────────────────────────
  /** Volume-discount seat tiers for a course (Pro plan and up to add or change). */
  listDefaultTeamTiers: protectedProcedure
    .input(z.object({ courseId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const { db, course } = await requirePricingCourseAdmin(ctx, input.courseId);
      return listCourseTeamTiers(db, course);
    }),

  /** Add a tier, or change the discount of the tier with the same seat minimum. */
  upsertDefaultTeamTier: protectedProcedure
    .input(z.object({
      courseId: z.number().int().positive(),
      minSeats: z.number().int().min(2).max(TEAM_TIER_MAX_SEATS),
      discountPercent: z.number().min(0).max(100),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db, course } = await requirePricingCourseAdmin(ctx, input.courseId);
      await assertSchoolCanUseCourseSetting(db, course.orgId, ctx.user.role, "teamPricing");
      const [fullCourse] = await db.select({ pricingType: lmsCourses.pricingType, subscriptionInterval: lmsCourses.subscriptionInterval })
        .from(lmsCourses).where(eq(lmsCourses.id, course.id)).limit(1);
      const primaryPrice = Number(course.price ?? 0);
      if (fullCourse?.pricingType === "free" || !(primaryPrice > 0)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Set a price for the course before adding team pricing." });
      }
      if (fullCourse?.pricingType === "payment_plan") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Team pricing works with one-time or subscription pricing, not payment plans." });
      }
      const perSeat = teamPerSeatPrice(primaryPrice, input.discountPercent);
      const billing = teamTierBilling(fullCourse ?? {});
      const values = {
        label: teamTierLabel(input.minSeats),
        sublabel: `${input.discountPercent}% off per seat`,
        pricingType: billing.pricingType,
        subscriptionInterval: billing.subscriptionInterval,
        price: perSeat.toFixed(2),
        perSeatPrice: perSeat.toFixed(2),
        minSeats: input.minSeats,
        maxSeats: TEAM_TIER_MAX_SEATS,
        isTeamPricing: true,
        isActive: true,
        stripePriceId: null,
        teamStripePriceId: null,
      };
      const [existing] = await db.select({ id: lmsPricingOptions.id }).from(lmsPricingOptions)
        .where(and(eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isTeamPricing, true), eq(lmsPricingOptions.minSeats, input.minSeats)))
        .limit(1);
      if (existing) {
        await db.update(lmsPricingOptions).set(values as any).where(eq(lmsPricingOptions.id, existing.id));
        return { id: existing.id };
      }
      const [inserted] = await db.insert(lmsPricingOptions).values({ courseId: course.id, sortOrder: 1000 + input.minSeats, ...values } as any).$returningId();
      return { id: inserted.id };
    }),

  /** Remove a team tier. Removing is always allowed, whatever the plan. */
  deleteDefaultTeamTier: protectedProcedure
    .input(z.object({ tierId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const { db, course } = await requirePricingOptionAdmin(ctx, input.tierId);
      await db.delete(lmsPricingOptions).where(and(
        eq(lmsPricingOptions.id, input.tierId),
        eq(lmsPricingOptions.courseId, course.id),
        eq(lmsPricingOptions.isTeamPricing, true),
      ));
      return { success: true };
    }),

  /** Reorder pricing options */
  reorderPricingOptions: protectedProcedure
    .input(z.object({ orderedIds: z.array(z.number().int().positive()) }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      for (const optionId of input.orderedIds) await requirePricingOptionAdmin(ctx, optionId);
      await Promise.all(input.orderedIds.map((id, idx) =>
        db.update(lmsPricingOptions).set({ sortOrder: idx }).where(eq(lmsPricingOptions.id, id))
      ));
      return { success: true };
    }),

  // ─── Platform Settings ────────────────────────────────────────────────────

  /** Get platform settings (admin) */
  getPlatformSettings: protectedProcedure.query(async ({ ctx }) => {
    const _orgId = await requireOrgAdmin(ctx.user.id, ctx.user.role);
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const [settings] = await db.select().from(platformSettings).where(eq(platformSettings.id, 1)).limit(1);
    const raw = settings ?? { id: 1, enrollmentEmailEnabled: true, enrollmentEmailSubject: null, enrollmentEmailIntro: null, customDomains: null };
    return {
      ...raw,
      customDomainsList: raw.customDomains ? (JSON.parse(raw.customDomains) as string[]) : [],
    };
  }),

  /** Update platform settings (admin) */
  updatePlatformSettings: protectedProcedure
    .input(z.object({
      enrollmentEmailEnabled: z.boolean().optional(),
      enrollmentEmailSubject: z.string().max(255).nullable().optional(),
      enrollmentEmailIntro: z.string().nullable().optional(),
      funnelPublishDomain: z.string().max(255).nullable().optional(),
      downloadPublishDomain: z.string().max(255).nullable().optional(),
      productPublishDomain: z.string().max(255).nullable().optional(),
      coursePublishDomain: z.string().max(255).nullable().optional(),
      formPublishDomain: z.string().max(255).nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const _orgId = await requireOrgAdmin(ctx.user.id, ctx.user.role);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const updates: Record<string, any> = {};
      for (const [k, v] of Object.entries(input)) { if (v !== undefined) updates[k] = v; }
      if (Object.keys(updates).length > 0) {
        await db.update(platformSettings).set(updates).where(eq(platformSettings.id, 1));
      }
      return { success: true };
    }),

  /** Update course sendEnrollmentEmail toggle */
  updateCourseEnrollmentEmail: protectedProcedure
    .input(z.object({
      courseId: z.number().int().positive(),
      sendEnrollmentEmail: z.boolean(),
    }))
    .mutation(async ({ ctx, input }) => {
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "An active organization is required" });
      const orgId = await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select({ id: lmsCourses.id }).from(lmsCourses)
        .where(and(eq(lmsCourses.id, input.courseId), eq(lmsCourses.orgId, orgId)))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found in the active organization" });
      await db.update(lmsCourses).set({ sendEnrollmentEmail: input.sendEnrollmentEmail })
        .where(and(eq(lmsCourses.id, input.courseId), eq(lmsCourses.orgId, orgId)));
      return { success: true };
    }),

  /** Update course settings (slug, SEO, visibility, enrollment, certificate) */
  updateCourseSettings: protectedProcedure
    .input(z.object({
      courseId: z.number().int().positive(),
      slug: z.string().min(1).max(255).regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and hyphens only"),
      metaTitle: z.string().max(255).nullable().optional(),
      metaDescription: z.string().max(500).nullable().optional(),
      status: z.enum(["draft", "public", "hidden", "private", "archived"]).optional(),
      hasCertificate: z.boolean().optional(),
      certificateTemplateId: z.number().int().positive().nullable().optional(),
      isFeatured: z.boolean().optional(),
      isDrip: z.boolean().optional(),
      accessDurationDays: z.number().int().positive().nullable().optional(),
      publishDomain: z.string().max(255).nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "An active organization is required" });
      const orgId = await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select({ id: lmsCourses.id, status: lmsCourses.status, isDrip: lmsCourses.isDrip, hasCertificate: lmsCourses.hasCertificate }).from(lmsCourses)
        .where(and(eq(lmsCourses.id, input.courseId), eq(lmsCourses.orgId, orgId)))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found in the active organization" });
      if (input.isDrip === true && !course.isDrip) await assertSchoolCanUseCourseSetting(db, orgId, ctx.user.role, "drip");
      if (input.hasCertificate === true && !course.hasCertificate) await assertSchoolCanUseCourseSetting(db, orgId, ctx.user.role, "certificate");
      if ((input.status === "hidden" || input.status === "private")
        && course.status !== input.status
        && !["site_owner", "site_admin"].includes(ctx.user.role)) {
        const [subscription] = await db.select({
          plan: orgSubscriptions.plan,
          status: orgSubscriptions.status,
        }).from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
        if (!canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status, subscription ?? null)) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Hidden and private course visibility requires an active Pro or Enterprise organization plan.",
          });
        }
      }
      // Check slug uniqueness (excluding current course)
      const [existing] = await db.select({ id: lmsCourses.id }).from(lmsCourses)
        .where(and(eq(lmsCourses.slug, input.slug), sql`${lmsCourses.id} != ${input.courseId}`)).limit(1);
      if (existing) throw new TRPCError({ code: "CONFLICT", message: "A course with this slug already exists" });
      const { courseId, ...fields } = input;
      await db.update(lmsCourses).set(fields)
        .where(and(eq(lmsCourses.id, courseId), eq(lmsCourses.orgId, orgId)));
      return { success: true };
    }),
  // ── Certificate Templates ──────────────────────────────────────────────────
  listCertificateTemplates: protectedProcedure
    .query(async ({ ctx }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return db.select().from(lmsCertificateTemplates).orderBy(desc(lmsCertificateTemplates.createdAt));
    }),
  createCertificateTemplate: protectedProcedure
    .input(z.object({
      name: z.string().min(1).max(200),
      description: z.string().optional().nullable(),
      backgroundImageUrl: z.string().optional().nullable(),
      logoUrl: z.string().optional().nullable(),
      primaryColor: z.string().default("#189aa1"),
      accentColor: z.string().default("#c9a84c"),
      textColor: z.string().default("#0e1e2e"),
      fontFamily: z.string().default("Helvetica"),
      signatureName: z.string().optional().nullable(),
      signatureTitle: z.string().optional().nullable(),
      signatureImageUrl: z.string().optional().nullable(),
      footerText: z.string().optional().nullable(),
      organizationName: z.string().default("Teachific"),
      layout: z.enum(["classic", "modern", "minimal"]).default("classic"),
      isDefault: z.boolean().default(false),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (input.isDefault) {
        await db.update(lmsCertificateTemplates).set({ isDefault: false });
      }
      const [result] = await db.insert(lmsCertificateTemplates).values({ ...input, isActive: true });
      return { id: (result as any).insertId };
    }),
  updateCertificateTemplate: protectedProcedure
    .input(z.object({
      id: z.number().int().positive(),
      name: z.string().min(1).max(200).optional(),
      description: z.string().optional().nullable(),
      backgroundImageUrl: z.string().optional().nullable(),
      logoUrl: z.string().optional().nullable(),
      primaryColor: z.string().optional(),
      accentColor: z.string().optional(),
      textColor: z.string().optional(),
      fontFamily: z.string().optional(),
      signatureName: z.string().optional().nullable(),
      signatureTitle: z.string().optional().nullable(),
      signatureImageUrl: z.string().optional().nullable(),
      footerText: z.string().optional().nullable(),
      organizationName: z.string().optional(),
      layout: z.enum(["classic", "modern", "minimal"]).optional(),
      isDefault: z.boolean().optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { id, ...fields } = input;
      if (fields.isDefault) {
        await db.update(lmsCertificateTemplates).set({ isDefault: false });
      }
      await db.update(lmsCertificateTemplates).set(fields as any).where(eq(lmsCertificateTemplates.id, id));
      return { success: true };
    }),
  deleteCertificateTemplate: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.update(lmsCourses).set({ certificateTemplateId: null }).where(eq(lmsCourses.certificateTemplateId, input.id));
      await db.delete(lmsCertificateTemplates).where(eq(lmsCertificateTemplates.id, input.id));
      return { success: true };
    }),
  listIssuedCertificates: protectedProcedure
    .input(z.object({
      courseId: z.number().int().positive().optional(),
      userId: z.number().int().positive().optional(),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(30),
    }))
    .query(async ({ ctx, input }) => {
      const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!orgId) throw new TRPCError({ code: "BAD_REQUEST", message: "No active organization context." });
      await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const conditions: any[] = [eq(lmsCourses.orgId, orgId)];
      if (input.courseId) conditions.push(eq(lmsCertificates.courseId, input.courseId));
      if (input.userId) conditions.push(eq(lmsCertificates.userId, input.userId));
      const offset = (input.page - 1) * input.pageSize;
      const rows = await db
        .select({
          id: lmsCertificates.id,
          userId: lmsCertificates.userId,
          courseId: lmsCertificates.courseId,
          certificateUrl: lmsCertificates.certificateUrl,
          issuedAt: lmsCertificates.issuedAt,
          templateId: lmsCertificates.templateId,
          userName: users.name,
          userEmail: users.email,
          courseTitle: lmsCourses.title,
          courseType: lmsCourses.type,
        })
        .from(lmsCertificates)
        .leftJoin(users, eq(lmsCertificates.userId, users.id))
        .leftJoin(lmsCourses, eq(lmsCertificates.courseId, lmsCourses.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(lmsCertificates.issuedAt))
        .limit(input.pageSize)
        .offset(offset);
      return rows;
    }),
  /** AI: Generate quiz questions from lesson content */
  generateQuizFromLesson: protectedProcedure
    .input(z.object({
      lessonId: z.number().int().positive().optional(),
      courseId: z.number().int().positive().optional(),
      lessonIds: z.array(z.number().int().positive()).optional(),
      count: z.number().int().min(1).max(50).default(5),
      questionStyle: z.enum(["understanding", "thinking", "compliance", "thought_provoking", "reflection", "custom"]).default("understanding"),
      customPrompt: z.string().max(500).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const _orgId = await requireOrgAdmin(ctx.user.id, ctx.user.role);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      // Determine which lessons to pull content from
      let targetLessonIds: number[] = [];
      if (input.lessonIds && input.lessonIds.length > 0) {
        targetLessonIds = input.lessonIds;
      } else if (input.courseId) {
        // All published lessons in the course
        const courseLessons = await db.select({ id: lmsLessons.id })
          .from(lmsLessons)
          .where(and(eq(lmsLessons.courseId, input.courseId), eq(lmsLessons.lessonStatus, "published")))
          .orderBy(asc(lmsLessons.position));
        targetLessonIds = courseLessons.map(l => l.id);
      } else if (input.lessonId) {
        targetLessonIds = [input.lessonId];
      }
      if (targetLessonIds.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "No lessons specified." });

      // Fetch all target lessons
      const targetLessons = await db.select({
        id: lmsLessons.id,
        title: lmsLessons.title,
        content: lmsLessons.content,
        contentBlocks: lmsLessons.contentBlocks,
      }).from(lmsLessons).where(inArray(lmsLessons.id, targetLessonIds));

      // Extract text from all lessons
      const extractText = (lesson: typeof targetLessons[0]) => {
        let text = lesson.title ?? "";
        if (lesson.content) text += "\n" + lesson.content;
        if (lesson.contentBlocks) {
          try {
            const blocks = typeof lesson.contentBlocks === "string" ? JSON.parse(lesson.contentBlocks as string) : lesson.contentBlocks;
            if (Array.isArray(blocks)) {
              for (const block of blocks) {
                const d = block.data ?? {};
                if (d.text) text += "\n" + d.text;
                if (d.content) text += "\n" + d.content;
                if (d.title) text += "\n" + d.title;
                if (d.body) text += "\n" + d.body;
                if (d.caption) text += "\n" + d.caption;
              }
            }
          } catch { /* ignore */ }
        }
        return text;
      };

      let lessonText = targetLessons.map(l => `=== ${l.title} ===\n${extractText(l)}`).join("\n\n");
      if (lessonText.trim().length < 20) throw new TRPCError({ code: "BAD_REQUEST", message: "Lessons have insufficient text content to generate questions." });
      const response = await invokeLLM({
        messages: [
          { role: "system", content: `You are a medical ultrasound educator. Generate multiple-choice quiz questions based on the provided lesson content. Each question must have exactly 4 options (A, B, C, D) with one correct answer. Return only valid JSON.\n\nQuestion style guidance:\n${{
  understanding: "Focus on ensuring the learner understands core concepts, definitions, and factual recall from the lesson.",
  thinking: "Write questions that require the learner to apply knowledge, reason through scenarios, or connect concepts — not just recall facts.",
  compliance: "Focus on protocol adherence, safety requirements, regulatory standards, and correct procedural steps.",
  thought_provoking: "Write challenging, nuanced questions that push the learner to think critically, consider edge cases, or evaluate competing options.",
  reflection: "Write introspective questions that prompt the learner to connect lesson content to their own clinical practice, prior experiences, or professional development. Questions should encourage self-assessment, personal insight, and real-world application rather than pure recall.",
  custom: input.customPrompt ? `Custom style instruction: ${input.customPrompt}` : "Generate well-balanced questions covering the key points of the lesson.",
}[input.questionStyle]}` },
          { role: "user", content: `Generate ${input.count} multiple-choice quiz questions based on this lesson content:\n\n${lessonText.slice(0, 6000)}` },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "quiz_questions",
            strict: true,
            schema: {
              type: "object",
              properties: {
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      question: { type: "string", description: "The question text" },
                      options: { type: "array", items: { type: "string" }, description: "Exactly 4 answer options" },
                      correctAnswer: { type: "integer", description: "Index (0-3) of the correct option" },
                      explanation: { type: "string", description: "Brief explanation of the correct answer" },
                    },
                    required: ["question", "options", "correctAnswer", "explanation"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["questions"],
              additionalProperties: false,
            },
          },
        } as any,
      });
      const raw = response.choices?.[0]?.message?.content ?? "{}";
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return { questions: (parsed.questions ?? []).slice(0, input.count) };
    }),

  /** AI: Generate flashcards from lesson content */
  generateFlashcardsFromLesson: protectedProcedure
    .input(z.object({
      lessonId: z.number().int().positive(),
      count: z.number().int().min(1).max(30).default(10),
      cardStyle: z.enum(["understanding", "thinking", "compliance", "thought_provoking", "reflection", "custom"]).default("understanding"),
      customPrompt: z.string().max(500).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const _orgId = await requireOrgAdmin(ctx.user.id, ctx.user.role);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [lesson] = await db.select({
        id: lmsLessons.id,
        title: lmsLessons.title,
        content: lmsLessons.content,
        contentBlocks: lmsLessons.contentBlocks,
      }).from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
      let lessonText = lesson.title ?? "";
      if (lesson.content) lessonText += "\n" + lesson.content;
      if (lesson.contentBlocks) {
        try {
          const blocks = typeof lesson.contentBlocks === "string" ? JSON.parse(lesson.contentBlocks as string) : lesson.contentBlocks;
          if (Array.isArray(blocks)) {
            for (const block of blocks) {
              const d = block.data ?? {};
              if (d.text) lessonText += "\n" + d.text;
              if (d.content) lessonText += "\n" + d.content;
              if (d.title) lessonText += "\n" + d.title;
              if (d.body) lessonText += "\n" + d.body;
              if (d.caption) lessonText += "\n" + d.caption;
            }
          }
        } catch { /* ignore parse errors */ }
      }
      if (lessonText.trim().length < 20) throw new TRPCError({ code: "BAD_REQUEST", message: "Lesson has insufficient text content to generate flashcards." });
      const flashcardStylePrompts: Record<string, string> = {
        understanding: "Create straightforward recall flashcards: front = term or definition question, back = clear concise answer. Focus on key concepts, anatomy, measurements, and definitions.",
        thinking: "Create application-based flashcards that require the learner to reason or apply knowledge: front = scenario or 'why/how' question, back = reasoned explanation.",
        compliance: "Create protocol- and safety-focused flashcards: front = procedure, checklist item, or safety question, back = correct protocol step or rationale.",
        thought_provoking: "Create critical-thinking flashcards with nuanced or differential-based fronts: front = complex clinical scenario or 'what would you do' question, back = nuanced answer with key differentiators.",
        reflection: "Create introspective flashcards that prompt the learner to connect lesson content to their own clinical practice or professional development: front = reflective prompt (e.g. 'How has your scanning approach changed after learning…?'), back = suggested reflection points or self-assessment criteria.",
        custom: input.customPrompt ?? "Create helpful flashcards based on the lesson content.",
      };
      const styleInstruction = flashcardStylePrompts[input.cardStyle] ?? flashcardStylePrompts.understanding;
      const response = await invokeLLM({
        messages: [
          { role: "system", content: `You are a medical ultrasound educator. Create flashcards (question/answer pairs) based on the provided lesson content. ${styleInstruction} Each card should have a concise front and a clear back. Optionally include a hint. Return only valid JSON.` },
          { role: "user", content: `Generate ${input.count} flashcards based on this lesson content:\n\n${lessonText.slice(0, 6000)}` },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "flashcards",
            strict: true,
            schema: {
              type: "object",
              properties: {
                cards: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      front: { type: "string", description: "Term or question on the front of the card" },
                      back: { type: "string", description: "Definition or answer on the back of the card" },
                      hint: { type: "string", description: "Optional hint to help recall the answer" },
                    },
                    required: ["front", "back", "hint"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["cards"],
              additionalProperties: false,
            },
          },
        } as any,
      });
      const raw = response.choices?.[0]?.message?.content ?? "{}";
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return { cards: (parsed.cards ?? []).slice(0, input.count) };
    }),

  // ─── Instructor Course Permissions ─────────────────────────────────────────

  /** List courses this instructor is assigned to with their publish permission */
  getInstructorCourses: protectedProcedure
    .input(z.object({ instructorUserId: z.number() }))
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select({
          permId: instructorCoursePermissions.id,
          courseId: instructorCoursePermissions.courseId,
          canSelfPublish: instructorCoursePermissions.canSelfPublish,
          courseTitle: lmsCourses.title,
          courseStatus: lmsCourses.status,
        })
        .from(instructorCoursePermissions)
        .leftJoin(lmsCourses, eq(lmsCourses.id, instructorCoursePermissions.courseId))
        .where(eq(instructorCoursePermissions.instructorId, input.instructorUserId));
      return rows;
    }),

  /** Assign an instructor to a course (or update their publish permission) */
  setInstructorCoursePermission: protectedProcedure
    .input(z.object({
      instructorUserId: z.number(),
      courseId: z.number(),
      canSelfPublish: z.boolean(),
    }))
    .mutation(async ({ ctx, input }) => {
      assertAdmin(ctx);
      const db = getDb();
      const existing = await db
        .select({ id: instructorCoursePermissions.id })
        .from(instructorCoursePermissions)
        .where(and(
          eq(instructorCoursePermissions.instructorId, input.instructorUserId),
          eq(instructorCoursePermissions.courseId, input.courseId),
        ))
        .then(r => r[0]);
      if (existing) {
        await db.update(instructorCoursePermissions)
          .set({ canSelfPublish: input.canSelfPublish, grantedByAdminId: ctx.user.id })
          .where(eq(instructorCoursePermissions.id, existing.id));
      } else {
        await db.insert(instructorCoursePermissions).values({
          instructorId: input.instructorUserId,
          courseId: input.courseId,
          canSelfPublish: input.canSelfPublish,
          grantedByAdminId: ctx.user.id,
        });
      }
      return { ok: true };
    }),

  /** Remove an instructor from a course */
  removeInstructorFromCourse: protectedProcedure
    .input(z.object({ instructorUserId: z.number(), courseId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      assertAdmin(ctx);
      const db = getDb();
      await db.delete(instructorCoursePermissions)
        .where(and(
          eq(instructorCoursePermissions.instructorId, input.instructorUserId),
          eq(instructorCoursePermissions.courseId, input.courseId),
        ));
      return { ok: true };
    }),

  /** Instructor submits a publish request for a course */
  requestCoursePublish: protectedProcedure
    .input(z.object({ courseId: z.number(), note: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      // Check instructor has permission record for this course
      const perm = await db.select().from(instructorCoursePermissions)
        .where(and(
          eq(instructorCoursePermissions.instructorId, ctx.user.id),
          eq(instructorCoursePermissions.courseId, input.courseId),
        ))
        .then(r => r[0]);
      if (!perm) throw new TRPCError({ code: "FORBIDDEN", message: "You are not assigned as instructor for this course." });
      if (perm.canSelfPublish) throw new TRPCError({ code: "BAD_REQUEST", message: "You can publish this course directly." });
      // Check no pending request already exists
      const existing = await db.select().from(instructorPublishRequests)
        .where(and(
          eq(instructorPublishRequests.courseId, input.courseId),
          eq(instructorPublishRequests.instructorId, ctx.user.id),
          eq(instructorPublishRequests.status, "pending"),
        ))
        .then(r => r[0]);
      if (existing) throw new TRPCError({ code: "CONFLICT", message: "A publish request is already pending for this course." });
      await db.insert(instructorPublishRequests).values({
        courseId: input.courseId,
        instructorId: ctx.user.id,
        note: input.note ?? null,
      });
      return { ok: true };
    }),

  /** Admin lists pending publish requests */
  listPublishRequests: protectedProcedure
    .input(z.object({ status: z.enum(["pending", "approved", "rejected"]).optional() }))
    .query(async ({ ctx, input }) => {
      assertAdmin(ctx);
      const db = getDb();
      const conditions = input.status ? [eq(instructorPublishRequests.status, input.status)] : [];
      const rows = await db
        .select({
          id: instructorPublishRequests.id,
          courseId: instructorPublishRequests.courseId,
          instructorId: instructorPublishRequests.instructorId,
          status: instructorPublishRequests.status,
          note: instructorPublishRequests.note,
          reviewNote: instructorPublishRequests.reviewNote,
          requestedAt: instructorPublishRequests.requestedAt,
          reviewedAt: instructorPublishRequests.reviewedAt,
          courseTitle: lmsCourses.title,
          instructorName: users.name,
          instructorEmail: users.email,
        })
        .from(instructorPublishRequests)
        .leftJoin(lmsCourses, eq(lmsCourses.id, instructorPublishRequests.courseId))
        .leftJoin(users, eq(users.id, instructorPublishRequests.instructorId))
        .where(conditions.length > 0 ? and(...conditions) : sql`1=1`)
        .orderBy(desc(instructorPublishRequests.requestedAt));
      return rows;
    }),

  /** Admin approves or rejects a publish request */
  reviewPublishRequest: protectedProcedure
    .input(z.object({
      requestId: z.number(),
      decision: z.enum(["approved", "rejected"]),
      reviewNote: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      assertAdmin(ctx);
      const db = getDb();
      const req = await db.select().from(instructorPublishRequests)
        .where(eq(instructorPublishRequests.id, input.requestId))
        .then(r => r[0]);
      if (!req) throw new TRPCError({ code: "NOT_FOUND", message: "Publish request not found." });
      await db.update(instructorPublishRequests)
        .set({
          status: input.decision,
          reviewNote: input.reviewNote ?? null,
          reviewedByAdminId: ctx.user.id,
          reviewedAt: new Date(),
        })
        .where(eq(instructorPublishRequests.id, input.requestId));
      // If approved, publish the course
      if (input.decision === "approved") {
        await db.update(lmsCourses)
          .set({ status: "public" })
          .where(eq(lmsCourses.id, req.courseId));
      }
      return { ok: true };
    }),

  /** Instructor: get own assigned courses with revenue share and publish status */
  getMyInstructorCourses: protectedProcedure
    .query(async ({ ctx }) => {
      const db = await getDb();
      // Get all courses where this user is assigned as instructor
      const perms = await db.select({
        permId: instructorCoursePermissions.id,
        courseId: instructorCoursePermissions.courseId,
        canSelfPublish: instructorCoursePermissions.canSelfPublish,
        courseTitle: lmsCourses.title,
        courseStatus: lmsCourses.status,
        courseSlug: lmsCourses.slug,
        courseThumbnail: lmsCourses.thumbnailUrl,
      })
        .from(instructorCoursePermissions)
        .leftJoin(lmsCourses, eq(lmsCourses.id, instructorCoursePermissions.courseId))
        .where(eq(instructorCoursePermissions.instructorId, ctx.user.id));
      // Get revenue share for each course
      const enriched = await Promise.all(perms.map(async (p) => {
        const [share] = await db.select({ revenueSharePct: lmsCourseInstructors.revenueSharePct })
          .from(lmsCourseInstructors)
          .where(and(eq(lmsCourseInstructors.courseId, p.courseId!), eq(lmsCourseInstructors.instructorId, ctx.user.id)))
          .limit(1);
        // Get latest publish request status
        const [latestReq] = await db.select({
          id: instructorPublishRequests.id,
          status: instructorPublishRequests.status,
          note: instructorPublishRequests.note,
          reviewNote: instructorPublishRequests.reviewNote,
          requestedAt: instructorPublishRequests.requestedAt,
          reviewedAt: instructorPublishRequests.reviewedAt,
        })
          .from(instructorPublishRequests)
          .where(and(
            eq(instructorPublishRequests.courseId, p.courseId!),
            eq(instructorPublishRequests.instructorId, ctx.user.id),
          ))
          .orderBy(desc(instructorPublishRequests.requestedAt))
          .limit(1);
        return {
          ...p,
          revenueSharePct: share?.revenueSharePct ?? 0,
          latestPublishRequest: latestReq ?? null,
        };
      }));
      return enriched;
    }),

  /** Instructor: get own publish request history */
  getMyPublishRequests: protectedProcedure
    .query(async ({ ctx }) => {
      const db = await getDb();
      return db.select({
        id: instructorPublishRequests.id,
        courseId: instructorPublishRequests.courseId,
        status: instructorPublishRequests.status,
        note: instructorPublishRequests.note,
        reviewNote: instructorPublishRequests.reviewNote,
        requestedAt: instructorPublishRequests.requestedAt,
        reviewedAt: instructorPublishRequests.reviewedAt,
        courseTitle: lmsCourses.title,
      })
        .from(instructorPublishRequests)
        .leftJoin(lmsCourses, eq(lmsCourses.id, instructorPublishRequests.courseId))
        .where(eq(instructorPublishRequests.instructorId, ctx.user.id))
        .orderBy(desc(instructorPublishRequests.requestedAt));
    }),

  // ===== getMyQuizAttempts =====
  getMyQuizAttempts: protectedProcedure
    .input(z.object({ courseId: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const attempts = await db
        .select({
          id: lmsQuizAttempts.id,
          lessonId: lmsQuizAttempts.lessonId,
          score: lmsQuizAttempts.score,
          passed: lmsQuizAttempts.passed,
          totalQuestions: lmsQuizAttempts.totalQuestions,
          correctAnswers: lmsQuizAttempts.correctAnswers,
          timeTakenSec: lmsQuizAttempts.timeTakenSec,
          createdAt: lmsQuizAttempts.createdAt,
        })
        .from(lmsQuizAttempts)
        .where(and(eq(lmsQuizAttempts.userId, ctx.user.id), eq(lmsQuizAttempts.courseId, input.courseId)))
        .orderBy(desc(lmsQuizAttempts.createdAt));
      if (attempts.length === 0) return { byLesson: [] };
      const lessonIds = Array.from(new Set(attempts.map(a => a.lessonId)));
      const lessons = await db
        .select({ id: lmsLessons.id, title: lmsLessons.title, type: lmsLessons.type })
        .from(lmsLessons)
        .where(sql`${lmsLessons.id} IN (${sql.join(lessonIds.map(id => sql`${id}`), sql`, `)})`);
      const lessonMap = new Map(lessons.map(l => [l.id, l]));
      const grouped = new Map<number, typeof attempts>();
      for (const a of attempts) {
        if (!grouped.has(a.lessonId)) grouped.set(a.lessonId, []);
        grouped.get(a.lessonId)!.push(a);
      }
      const byLesson = Array.from(grouped.entries()).map(([lessonId, lessonAttempts]) => {
        const lesson = lessonMap.get(lessonId);
        const best = lessonAttempts.reduce((b, a) => a.score > b.score ? a : b, lessonAttempts[0]);
        const latest = lessonAttempts[0];
        return {
          lessonId,
          lessonTitle: lesson?.title ?? `Quiz (Lesson ${lessonId})`,
          lessonType: lesson?.type ?? "quiz",
          attemptCount: lessonAttempts.length,
          bestScore: best.score,
          bestPassed: best.passed,
          latestScore: latest.score,
          latestPassed: latest.passed,
          latestAt: latest.createdAt,
          attempts: lessonAttempts.map(a => ({
            id: a.id,
            score: a.score,
            passed: a.passed,
            totalQuestions: a.totalQuestions,
            correctAnswers: a.correctAnswers,
            timeTakenSec: a.timeTakenSec ?? null,
            createdAt: a.createdAt,
          })),
        };
      });
      byLesson.sort((a, b) => new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime());
      return { byLesson };
    }),
});


/** Preservation-only former checkout implementations. Never called, exported, mounted, or used as a fallback. */
type Course360RetainedCheckoutContext = TrpcContext & { user: NonNullable<TrpcContext["user"]> };
async function course360RetainedCourseCheckout(ctx: Course360RetainedCheckoutContext, input: {
  courseSlug: string; affiliateCode?: string; seats: number; origin: string;
  orderBumpId?: number; pricingOptionId?: number; promoCode?: string;
}) {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });

      // Block checkout if enrollment close date has passed
      if (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate) < new Date()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Enrollment is closed for this cohort" });
      }

      // DEBUG: log incoming pricingOptionId
      console.log(`[createCheckout] courseSlug=${input.courseSlug} pricingOptionId=${input.pricingOptionId} (type=${typeof input.pricingOptionId})`);
      // Resolve pricing: secondary option overrides primary course pricing
      let pricingType: string = course.pricingType ?? (course.isFree ? "free" : "one_time");
      let effectivePrice = Number(course.price);
      let effectiveDownPayment = Number(course.downPayment ?? 0);
      let effectiveInstallmentAmount = Number(course.installmentAmount ?? 0);
      let effectiveInstallmentCount = course.installmentCount ?? 0;
      let effectiveInstallmentIntervalDays = course.installmentIntervalDays ?? 30;
      let effectiveStripePriceId = course.stripePriceId;
      let effectiveSubscriptionInterval = course.subscriptionInterval ?? "monthly";
      let pricingOptionLabel: string | null = null;

      if (input.pricingOptionId) {
        const [opt] = await db.select().from(lmsPricingOptions)
          .where(and(eq(lmsPricingOptions.id, input.pricingOptionId), eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true)))
          .limit(1);
        if (!opt) throw new TRPCError({ code: "NOT_FOUND", message: "Pricing option not found" });
        pricingType = opt.pricingType;
        effectivePrice = Number(opt.price);
        effectiveDownPayment = Number(opt.downPayment ?? 0);
        effectiveInstallmentAmount = Number(opt.installmentAmount ?? 0);
        effectiveInstallmentCount = opt.installmentCount ?? 0;
        effectiveInstallmentIntervalDays = opt.installmentIntervalDays ?? 30;
        effectiveStripePriceId = opt.stripePriceId ?? null;
        effectiveSubscriptionInterval = opt.subscriptionInterval ?? "monthly";
        pricingOptionLabel = opt.label;
      }

      if (pricingType === "free") throw new TRPCError({ code: "BAD_REQUEST", message: "Use enrollFree for free courses" });

      // ── Duplicate charge prevention ──────────────────────────────────────────
      // If the user is already enrolled, return a special response so the
      // frontend can redirect them to the player instead of creating a new
      // Stripe session.
      const [existingEnrollment] = await db
        .select({ id: lmsEnrollments.id })
        .from(lmsEnrollments)
        .where(and(
          eq(lmsEnrollments.userId, ctx.user.id),
          eq(lmsEnrollments.courseId, course.id),
        ))
        .limit(1);
      if (existingEnrollment) {
        return { alreadyEnrolled: true as const, courseSlug: course.slug, checkoutUrl: null };
      }

      const Stripe = (await import("stripe")).default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-06-20" as any });

      // Load per-org invoice settings
      const _invoiceSettings = await getOrCreateOrgPaymentSettings(course.orgId).catch(() => null);
      const [_orgRow] = await db.select({
        name: organizations.name,
        slug: organizations.slug,
        customDomain: organizations.customDomain,
        domainVerificationStatus: organizations.domainVerificationStatus,
      }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
      if (!_orgRow) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Organization not found" });
      }
      const organizationBaseUrl = getOrgBaseUrl(
        _orgRow.slug,
        _orgRow.customDomain,
        _orgRow.domainVerificationStatus,
      );
      const _buildInvoiceOpts = (productLabel: string) => {
        const prefix = _invoiceSettings?.invoicePrefix?.trim() || "";
        const num = _invoiceSettings?.nextInvoiceNumber ?? 1;
        const invoiceNum = prefix ? `${prefix}-${String(num).padStart(5, "0")}` : String(num).padStart(5, "0");
        const descTemplate = _invoiceSettings?.purchaseDescriptionTemplate?.trim() || "";
        const studentName = ctx.user.name ?? ctx.user.email ?? "Student";
        const orgName = _orgRow?.name ?? "";
        const description = descTemplate
          ? descTemplate.replace(/\{courseName\}/g, productLabel).replace(/\{studentName\}/g, studentName).replace(/\{orgName\}/g, orgName)
          : `${productLabel} — ${studentName}`;
        return {
          payment_intent_data: { description, metadata: { invoice_number: invoiceNum } },
          invoice_creation: { enabled: true, invoice_data: { description, custom_fields: [{ name: "Invoice #", value: invoiceNum }] } },
        };
      };
      const _invoiceOpts = _buildInvoiceOpts(course.title);
      // Increment nextInvoiceNumber (fire-and-forget)
      if (_invoiceSettings) {
        const { orgPaymentSettings: _ops } = await import("../../drizzle/schema");
        db.update(_ops).set({ nextInvoiceNumber: (_invoiceSettings.nextInvoiceNumber ?? 1) + 1 }).where(eq(_ops.orgId, course.orgId)).catch(() => {});
      }

      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {
        orderBumpId: input.orderBumpId,
        triggerType: "course",
        triggerProductId: course.id,
        currency: course.currency,
      });
      const shippingOptions = orderBumpCheckout?.requiresShipping
        ? { shipping_address_collection: { allowed_countries: ["US", "CA"] as any } }
        : {};

      // Create order record (use effective pricing — may come from secondary option)
      const orderAmount = (pricingType === "payment_plan"
        ? effectiveDownPayment
        : effectivePrice * input.seats) + (orderBumpCheckout?.amount ?? 0);
      const [orderResult] = await db.insert(lmsOrders).values({
        orgId: course.orgId, userId: ctx.user.id, courseId: course.id,
        amount: orderAmount.toFixed(2),
        affiliateId: null, seats: input.seats, status: "pending",
      }).$returningId();

      const commonMeta = {
        user_id: ctx.user.id.toString(),
        course_id: course.id.toString(),
        order_id: orderResult.id.toString(),
        affiliate_code: input.affiliateCode ?? "",
        seats: input.seats.toString(),
        pricing_type: pricingType,
        trigger_order_type: "course",
        ...orderBumpCheckout?.metadata,
      };
      const coursePath = `/courses/${encodeURIComponent(course.slug)}`;
      const successUrl = `${organizationBaseUrl}${coursePath}/success?session_id={CHECKOUT_SESSION_ID}`;
      const cancelUrl = `${organizationBaseUrl}${coursePath}`;

      let session: any;

      // Resolve promo code to a Stripe promotion code ID if provided
      let discounts: Array<{ promotion_code: string }> | undefined;
      if (input.promoCode) {
        try {
          const promoCodes = await stripe.promotionCodes.list({ code: input.promoCode.toUpperCase(), active: true, limit: 1 });
          if (promoCodes.data[0]) discounts = [{ promotion_code: promoCodes.data[0].id }];
        } catch { /* ignore — checkout still works without promo */ }
      }
      const promoOpts = discounts ? { discounts } : { allow_promotion_codes: true };

      const productName = pricingOptionLabel ? `${course.title} — ${pricingOptionLabel}` : course.title;

      if (pricingType === "one_time") {
        // If the option has a pre-created Stripe Price ID, use it directly
        const lineItem = effectiveStripePriceId
          ? { price: effectiveStripePriceId, quantity: input.seats }
          : {
              price_data: {
                currency: course.currency,
                product_data: { name: productName, description: course.subtitle ?? undefined },
                unit_amount: Math.round(Number(effectivePrice) * 100),
              },
              quantity: input.seats,
            };
        session = await stripe.checkout.sessions.create({
          mode: "payment",
          customer_email: ctx.user.email ?? undefined,
          ...promoOpts,
          line_items: [lineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],
          success_url: successUrl, cancel_url: cancelUrl,
          client_reference_id: ctx.user.id.toString(),
          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? "" },
          ...shippingOptions,
        });

      } else if (pricingType === "subscription") {
        // Create or reuse a Stripe Price for this subscription option
        let stripePriceId = effectiveStripePriceId;
        if (!stripePriceId) {
          const intervalMap: Record<string, "month" | "year"> = { monthly: "month", quarterly: "month", annual: "year" };
          const intervalCountMap: Record<string, number> = { monthly: 1, quarterly: 3, annual: 1 };
          const interval = effectiveSubscriptionInterval;
          const stripeProduct = await stripe.products.create({
            name: productName,
            description: course.subtitle ?? undefined,
            metadata: { course_id: course.id.toString() },
          });
          const stripePrice = await stripe.prices.create({
            product: stripeProduct.id,
            unit_amount: Math.round(Number(effectivePrice) * 100),
            currency: course.currency,
            recurring: { interval: intervalMap[interval], interval_count: intervalCountMap[interval] },
          });
          stripePriceId = stripePrice.id;
          // Cache on the option row (or course if primary)
          if (input.pricingOptionId) {
            await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));
          } else {
            await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));
          }
        }
        session = await stripe.checkout.sessions.create({
          mode: "subscription",
          customer_email: ctx.user.email ?? undefined,
          ...promoOpts,
          line_items: [{ price: stripePriceId, quantity: 1 }, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],
          success_url: successUrl, cancel_url: cancelUrl,
          client_reference_id: ctx.user.id.toString(),
          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? "" },
          ...shippingOptions,
          ..._invoiceOpts,
        });

      } else if (pricingType === "payment_plan") {
        // Charge down payment now; installments handled via subscription
        const downPayment = effectiveDownPayment;
        const installmentAmount = effectiveInstallmentAmount;
        const installmentCount = effectiveInstallmentCount;
        const intervalDays = effectiveInstallmentIntervalDays;
        const lineItems: any[] = [];
        if (downPayment > 0) {
          lineItems.push({
            price_data: {
              currency: course.currency,
              product_data: { name: `${productName} — Down Payment` },
              unit_amount: Math.round(Number(downPayment) * 100),
            },
            quantity: 1,
          });
        }
        if (installmentAmount > 0 && installmentCount > 0) {
          let stripePriceId = effectiveStripePriceId;
          if (!stripePriceId) {
            const stripeProduct = await stripe.products.create({
              name: `${productName} — Installment`,
              metadata: { course_id: course.id.toString() },
            });
            const intervalMonths = Math.round(intervalDays / 30) || 1;
            const stripePrice = await stripe.prices.create({
              product: stripeProduct.id,
              unit_amount: Math.round(Number(installmentAmount) * 100),
              currency: course.currency,
              recurring: { interval: "month", interval_count: intervalMonths },
            });
            stripePriceId = stripePrice.id;
            if (input.pricingOptionId) {
              await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));
            } else {
              await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));
            }
          }
          lineItems.push({ price: stripePriceId, quantity: 1 });
        }
        const hasInstallments = installmentAmount > 0 && installmentCount > 0;
        session = await stripe.checkout.sessions.create({
          mode: hasInstallments ? "subscription" : "payment",
          customer_email: ctx.user.email ?? undefined,
          ...promoOpts,
          line_items: [...lineItems, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],
          success_url: successUrl, cancel_url: cancelUrl,
          client_reference_id: ctx.user.id.toString(),
          metadata: { ...commonMeta, installment_count: installmentCount.toString(), pricing_option_id: input.pricingOptionId?.toString() ?? "" },
          ...shippingOptions,
          ..._invoiceOpts,
        });
      } else {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown pricing type" });
      }

      if (!session) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to create checkout session" });
      await db.update(lmsOrders).set({ stripeSessionId: session.id }).where(eq(lmsOrders.id, orderResult.id));
      return { checkoutUrl: session.url, alreadyEnrolled: false as const };
}
async function course360RetainedGuestCheckout(ctx: TrpcContext, input: {
  courseSlug: string; name: string; email: string; origin: string; referrer?: string;
  pricingOptionId?: number; orderBumpId?: number; promoCode?: string;
}) {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      // 1. Create or find user account
      const { getOrCreateUserByEmail } = await import('../db');
      const { user } = await getOrCreateUserByEmail({
        email: input.email.trim().toLowerCase(),
        name: input.name.trim(),
      });

      // 2. Set session cookie — auto sign-in
      const { sdk } = await import('../_core/sdk');
      const { COOKIE_NAME, ONE_YEAR_MS } = await import('@shared/const');
      const { getSessionCookieOptions } = await import('../_core/cookies');
      const openId = `email:${input.email.trim().toLowerCase()}`;
      // Persist openId on user row if not set
      await db.update(users).set({ openId }).where(and(eq(users.id, user.id), isNull(users.openId)));
      const sessionToken = await sdk.createSessionToken(openId, { name: input.name, expiresInMs: ONE_YEAR_MS });
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });

      // 3. Save as lead in funnel_leads
      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      try {
        await db.insert(funnelLeads).values({
          orgId: course.orgId,
          pageId: 0,
          email: input.email.trim().toLowerCase(),
          name: input.name.trim(),
          leadData: {
            funnelId: 0, funnelPageId: 0, userId: user.id, source: "course_checkout",
            sourcePage: `/courses/${input.courseSlug}`, referrer: input.referrer ?? null,
            ipAddress: (typeof ctx.req.headers['x-forwarded-for'] === "string" ? ctx.req.headers['x-forwarded-for'].split(',')[0]?.trim() : undefined) ?? null,
            userAgent: ctx.req.headers['user-agent'] ?? null,
          },
        });
      } catch { /* non-fatal — lead capture failure should not block checkout */ }

      // 4. Create Stripe checkout session (same logic as createCheckout but with user.id)
      if (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate) < new Date()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Enrollment is closed for this cohort" });
      }

      let pricingType: string = course.pricingType ?? (course.isFree ? "free" : "one_time");
      let effectivePrice = Number(course.price);
      let effectiveDownPayment = Number(course.downPayment ?? 0);
      let effectiveInstallmentAmount = Number(course.installmentAmount ?? 0);
      let effectiveInstallmentCount = course.installmentCount ?? 0;
      let effectiveInstallmentIntervalDays = course.installmentIntervalDays ?? 30;
      let effectiveStripePriceId = course.stripePriceId;
      let effectiveSubscriptionInterval = course.subscriptionInterval ?? "monthly";
      let pricingOptionLabel: string | null = null;

      if (input.pricingOptionId) {
        const [opt] = await db.select().from(lmsPricingOptions)
          .where(and(eq(lmsPricingOptions.id, input.pricingOptionId), eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true)))
          .limit(1);
        if (!opt) throw new TRPCError({ code: "NOT_FOUND", message: "Pricing option not found" });
        pricingType = opt.pricingType;
        effectivePrice = Number(opt.price);
        effectiveDownPayment = Number(opt.downPayment ?? 0);
        effectiveInstallmentAmount = Number(opt.installmentAmount ?? 0);
        effectiveInstallmentCount = opt.installmentCount ?? 0;
        effectiveInstallmentIntervalDays = opt.installmentIntervalDays ?? 30;
        effectiveStripePriceId = opt.stripePriceId ?? null;
        effectiveSubscriptionInterval = opt.subscriptionInterval ?? "monthly";
        pricingOptionLabel = opt.label;
      }

      if (pricingType === "free") {
        // Free course — just enroll directly
        const existing = await db.select({ id: lmsEnrollments.id }).from(lmsEnrollments)
          .where(and(eq(lmsEnrollments.userId, user.id), eq(lmsEnrollments.courseId, course.id))).limit(1);
        if (!existing[0]) {
          await db.insert(lmsEnrollments).values({ orgId: course.orgId, userId: user.id, courseId: course.id, status: "active", progressPercent: "0" });
          try {
            const [settingsRow] = await db.select().from(platformSettings).limit(1);
            const settings = settingsRow ? {
              enrollmentEmailEnabled: course360LaunchCorrectiveLegacyBoolean(settingsRow, "enrollmentEmailEnabled"),
              enrollmentEmailSubject: course360LaunchCorrectiveLegacyString(settingsRow, "enrollmentEmailSubject"),
              enrollmentEmailIntro: course360LaunchCorrectiveLegacyString(settingsRow, "enrollmentEmailIntro"),
            } : undefined;
            if (settings?.enrollmentEmailEnabled !== false && course.sendEnrollmentEmail) {
              const accessToken = await getOrCreateAccessToken(user.id);
              await sendEnrollmentEmail({
                to: { name: course360LaunchCorrectiveLegacyString(user, "displayName") || user.name || "Student", email: user.email! },
                courseTitle: course.title,
                courseSlug: course.slug,
                customSubject: settings?.enrollmentEmailSubject,
                customIntro: settings?.enrollmentEmailIntro,
                accessToken,
                orgId: course.orgId ?? null,
              });
            }
          } catch {}
        }
        return { checkoutUrl: null, enrolled: true };
      }

      const Stripe = (await import("stripe")).default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-06-20" as any });

      const [organization] = await db.select({
        slug: organizations.slug,
        customDomain: organizations.customDomain,
        domainVerificationStatus: organizations.domainVerificationStatus,
      }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
      if (!organization) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Organization not found" });
      }
      const organizationBaseUrl = getOrgBaseUrl(
        organization.slug,
        organization.customDomain,
        organization.domainVerificationStatus,
      );

      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {
        orderBumpId: input.orderBumpId,
        triggerType: "course",
        triggerProductId: course.id,
        currency: course.currency,
      });
      const shippingOptions = orderBumpCheckout?.requiresShipping
        ? { shipping_address_collection: { allowed_countries: ["US", "CA"] as any } }
        : {};

      const orderAmount = (pricingType === "payment_plan"
        ? effectiveDownPayment
        : effectivePrice * 1) + (orderBumpCheckout?.amount ?? 0);
      const [orderResult] = await db.insert(lmsOrders).values({
        orgId: course.orgId, userId: user.id, courseId: course.id,
        amount: orderAmount.toFixed(2), affiliateId: null, seats: 1, status: "pending",
      }).$returningId();

      const commonMeta = {
        user_id: user.id.toString(),
        course_id: course.id.toString(),
        order_id: orderResult.id.toString(),
        affiliate_code: "",
        seats: "1",
        pricing_type: pricingType,
        trigger_order_type: "course",
        ...orderBumpCheckout?.metadata,
      };

      const coursePath = `/courses/${encodeURIComponent(course.slug)}`;
      const successUrl = `${organizationBaseUrl}${coursePath}/success?session_id={CHECKOUT_SESSION_ID}`;
      const cancelUrl = `${organizationBaseUrl}${coursePath}`;

      let discounts: Array<{ promotion_code: string }> | undefined;
      if (input.promoCode) {
        try {
          const promoCodes = await stripe.promotionCodes.list({ code: input.promoCode.toUpperCase(), active: true, limit: 1 });
          if (promoCodes.data[0]) discounts = [{ promotion_code: promoCodes.data[0].id }];
        } catch { /* ignore */ }
      }
      const promoOpts = discounts ? { discounts } : { allow_promotion_codes: true };
      const productName = pricingOptionLabel ? `${course.title} — ${pricingOptionLabel}` : course.title;

      const _invoiceOpts: Record<string, never> = {}; // No guest invoice configuration was declared in this retained block.
      let session: any;
      if (pricingType === "one_time") {
        const lineItem = effectiveStripePriceId
          ? { price: effectiveStripePriceId, quantity: 1 }
          : { price_data: { currency: course.currency, product_data: { name: productName, description: course.subtitle ?? undefined }, unit_amount: Math.round(Number(effectivePrice) * 100) }, quantity: 1 };
        session = await stripe.checkout.sessions.create({
          mode: "payment",
          customer_email: input.email,
          ...promoOpts,
          line_items: [lineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],
          success_url: successUrl, cancel_url: cancelUrl,
          client_reference_id: user.id.toString(),
          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? "" },
          ...shippingOptions,
          ..._invoiceOpts,
        });
      } else if (pricingType === "subscription") {
        let stripePriceId = effectiveStripePriceId;
        if (!stripePriceId) {
          const intervalMap: Record<string, "month" | "year"> = { monthly: "month", quarterly: "month", annual: "year" };
          const intervalCountMap: Record<string, number> = { monthly: 1, quarterly: 3, annual: 1 };
          const stripeProduct = await stripe.products.create({ name: productName, description: course.subtitle ?? undefined, metadata: { course_id: course.id.toString() } });
          const stripePrice = await stripe.prices.create({ product: stripeProduct.id, unit_amount: Math.round(Number(effectivePrice) * 100), currency: course.currency, recurring: { interval: intervalMap[effectiveSubscriptionInterval], interval_count: intervalCountMap[effectiveSubscriptionInterval] } });
          stripePriceId = stripePrice.id;
          if (input.pricingOptionId) await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));
          else await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));
        }
        session = await stripe.checkout.sessions.create({
          mode: "subscription",
          customer_email: input.email,
          ...promoOpts,
          line_items: [{ price: stripePriceId, quantity: 1 }, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],
          success_url: successUrl, cancel_url: cancelUrl,
          client_reference_id: user.id.toString(),
          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? "" },
          ...shippingOptions,
        });
      } else {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Unsupported pricing type for guest checkout" });
      }

      if (!session) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to create checkout session" });
      await db.update(lmsOrders).set({ stripeSessionId: session.id }).where(eq(lmsOrders.id, orderResult.id));
      return { checkoutUrl: session.url, enrolled: false };
}
