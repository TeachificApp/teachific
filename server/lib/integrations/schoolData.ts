/**
 * School-scoped reads and writes shared by the public REST API (Zapier app),
 * the Claude/MCP connector and the Canva importer. Every query is filtered by
 * the school (orgId) the caller authenticated for.
 */
import { and, asc, desc, eq, gte, inArray, isNotNull, like, or, sql } from "drizzle-orm";
import { randomBytes } from "crypto";
import {
  lmsCourses, lmsEnrollments, lmsLandingPages, lmsLessons, lmsSections, organizations, orgMembers, platformSettings, users,
} from "../../../drizzle/schema";
import { addOrgMember, getOrCreateAccessToken, getOrCreateUserByEmail } from "../../db";
import { generateSlug, uniqueSlug } from "../../routers/lmsHelpers";
import type { Database } from "./scope";

export type LessonBlock = { id: string; type: string; data: Record<string, unknown> };

export const blockId = (prefix: string) => `${prefix}-${Date.now()}-${randomBytes(4).toString("hex")}`;

export function htmlEscape(value: string) {
  return value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

/** Minimal clean-up for HTML written by an assistant: drop scripts, event handlers and javascript: links. */
export function sanitizeLessonHtml(html: string) {
  return html
    .replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, "$1=\"#\"");
}

export function textBlock(html: string): LessonBlock {
  return { id: blockId("text"), type: "text", data: { html: sanitizeLessonHtml(html), align: "left", bgColor: "#ffffff", textColor: "#1f2937" } };
}

export function imageBlock(url: string, alt: string): LessonBlock {
  return { id: blockId("image"), type: "image", data: { url, alt, caption: "", align: "center", maxWidth: "100%", showShadow: false } };
}

export async function schoolSummary(db: Database, orgId: number) {
  const [org] = await db.select({ id: organizations.id, name: organizations.name, slug: organizations.slug }).from(organizations).where(eq(organizations.id, orgId)).limit(1);
  const [courseCount] = await db.select({ n: sql<number>`COUNT(*)` }).from(lmsCourses).where(eq(lmsCourses.orgId, orgId));
  const [studentCount] = await db.select({ n: sql<number>`COUNT(DISTINCT ${lmsEnrollments.userId})` }).from(lmsEnrollments).where(eq(lmsEnrollments.orgId, orgId));
  const [enrollmentCount] = await db.select({ n: sql<number>`COUNT(*)` }).from(lmsEnrollments).where(eq(lmsEnrollments.orgId, orgId));
  const since = new Date(Date.now() - 30 * 86400_000);
  const [recent] = await db.select({ n: sql<number>`COUNT(*)` }).from(lmsEnrollments).where(and(eq(lmsEnrollments.orgId, orgId), gte(lmsEnrollments.enrolledAt, since)));
  const [completed] = await db.select({ n: sql<number>`COUNT(*)` }).from(lmsEnrollments).where(and(eq(lmsEnrollments.orgId, orgId), isNotNull(lmsEnrollments.completedAt)));
  return {
    school_id: orgId, name: org?.name ?? "", slug: org?.slug ?? "",
    courses: Number(courseCount?.n ?? 0), students: Number(studentCount?.n ?? 0), enrollments: Number(enrollmentCount?.n ?? 0),
    enrollments_last_30_days: Number(recent?.n ?? 0), completions: Number(completed?.n ?? 0),
  };
}

export async function listCourses(db: Database, orgId: number, opts: { query?: string; status?: string; limit?: number } = {}) {
  const conditions = [eq(lmsCourses.orgId, orgId)];
  if (opts.query?.trim()) conditions.push(like(lmsCourses.title, `%${opts.query.trim()}%`));
  if (opts.status) conditions.push(eq(lmsCourses.status, opts.status as any));
  const rows = await db.select({ id: lmsCourses.id, title: lmsCourses.title, slug: lmsCourses.slug, status: lmsCourses.status, subtitle: lmsCourses.subtitle, price: lmsCourses.price, isFree: lmsCourses.isFree, createdAt: lmsCourses.createdAt })
    .from(lmsCourses).where(and(...conditions)).orderBy(desc(lmsCourses.createdAt)).limit(Math.min(Math.max(opts.limit ?? 50, 1), 200));
  return rows.map(r => ({ id: r.id, title: r.title, slug: r.slug, status: r.status, subtitle: r.subtitle ?? "", price: Number(r.price ?? 0), is_free: !!r.isFree, created_at: r.createdAt }));
}

export async function requireSchoolCourse(db: Database, orgId: number, courseId: number) {
  const [course] = await db.select().from(lmsCourses).where(and(eq(lmsCourses.id, courseId), eq(lmsCourses.orgId, orgId))).limit(1);
  if (!course) throw new Error(`Course ${courseId} was not found in this school.`);
  return course;
}

function blocksToText(contentBlocks: string | null, content: string | null, max = 4000) {
  let html = content ?? "";
  if (contentBlocks) {
    try {
      const blocks = JSON.parse(contentBlocks) as LessonBlock[];
      html = blocks.map(b => [b.data?.html, b.data?.title, b.data?.text, b.data?.body, b.data?.caption].filter(v => typeof v === "string").join("\n")).join("\n");
    } catch { /* keep content */ }
  }
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export async function getCourseOutline(db: Database, orgId: number, courseId: number, opts: { includeText?: boolean } = {}) {
  const course = await requireSchoolCourse(db, orgId, courseId);
  const sections = await db.select().from(lmsSections).where(eq(lmsSections.courseId, courseId)).orderBy(asc(lmsSections.position));
  const lessons = await db.select({ id: lmsLessons.id, title: lmsLessons.title, type: lmsLessons.type, sectionId: lmsLessons.sectionId, position: lmsLessons.position, lessonStatus: lmsLessons.lessonStatus, contentBlocks: lmsLessons.contentBlocks, content: lmsLessons.content })
    .from(lmsLessons).where(eq(lmsLessons.courseId, courseId)).orderBy(asc(lmsLessons.position));
  const lessonOut = (l: typeof lessons[number]) => ({ id: l.id, title: l.title, type: l.type, status: l.lessonStatus, ...(opts.includeText ? { text: blocksToText(l.contentBlocks, l.content) } : {}) });
  return {
    id: course.id, title: course.title, slug: course.slug, status: course.status, subtitle: course.subtitle ?? "",
    description: (course.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 4000),
    sections: sections.map(s => ({ id: s.id, title: s.title, lessons: lessons.filter(l => l.sectionId === s.id).map(lessonOut) })),
    lessons_without_section: lessons.filter(l => !l.sectionId).map(lessonOut),
  };
}

async function schoolOwnerId(db: Database, orgId: number) {
  const [org] = await db.select({ ownerId: organizations.ownerId }).from(organizations).where(eq(organizations.id, orgId)).limit(1);
  return org?.ownerId ?? 0;
}

/** New courses from integrations are always drafts; the school publishes them itself. */
export async function createDraftCourse(db: Database, orgId: number, input: { title: string; subtitle?: string; description?: string; coverImageUrl?: string; createdByUserId?: number | null }) {
  const title = input.title.trim().slice(0, 255) || "Untitled course";
  const slug = await uniqueSlug(db, generateSlug(title) || `course-${Date.now()}`);
  const [result] = await db.insert(lmsCourses).values({
    orgId, slug, title, subtitle: input.subtitle?.slice(0, 500) ?? null,
    description: input.description ? sanitizeLessonHtml(input.description) : null,
    coverImageUrl: input.coverImageUrl ?? null, status: "draft",
    createdByUserId: input.createdByUserId || await schoolOwnerId(db, orgId),
  } as any).$returningId();
  await db.insert(lmsLandingPages).values({ courseId: result.id, heroTitle: title, ctaText: "Enroll Now" } as any).catch(() => {});
  return { id: result.id, slug };
}

export async function addSection(db: Database, orgId: number, courseId: number, title: string) {
  await requireSchoolCourse(db, orgId, courseId);
  const [pos] = await db.select({ maxPos: sql<number>`MAX(${lmsSections.position})` }).from(lmsSections).where(eq(lmsSections.courseId, courseId));
  const [section] = await db.insert(lmsSections).values({ orgId, courseId, title: title.trim().slice(0, 255) || "Section", position: Number(pos?.maxPos ?? -1) + 1 }).$returningId();
  return { id: section.id };
}

export async function addLesson(db: Database, orgId: number, input: { courseId: number; sectionId?: number | null; title: string; blocks: LessonBlock[]; draft?: boolean }) {
  await requireSchoolCourse(db, orgId, input.courseId);
  if (input.sectionId) {
    const [section] = await db.select({ id: lmsSections.id }).from(lmsSections).where(and(eq(lmsSections.id, input.sectionId), eq(lmsSections.courseId, input.courseId))).limit(1);
    if (!section) throw new Error(`Section ${input.sectionId} is not part of course ${input.courseId}.`);
  }
  const [pos] = await db.select({ maxPos: sql<number>`MAX(${lmsLessons.position})` }).from(lmsLessons).where(eq(lmsLessons.courseId, input.courseId));
  const contentBlocks = JSON.stringify(input.blocks);
  if (contentBlocks.length > 4_000_000) throw new Error("Lesson content is too large.");
  const [lesson] = await db.insert(lmsLessons).values({
    orgId, courseId: input.courseId, sectionId: input.sectionId ?? null, title: input.title.trim().slice(0, 255) || "Lesson",
    type: "text", position: Number(pos?.maxPos ?? -1) + 1, contentBlocks, lessonStatus: input.draft ? "draft" : "published",
  } as any).$returningId();
  return { id: lesson.id };
}

/**
 * Enroll a student (creating their account if needed) in one of the school's courses.
 * Fires the school's enrollment email, email automations and Zapier "new enrollment".
 */
export async function enrollStudentByEmail(db: Database, orgId: number, input: { courseId: number; email: string; name?: string; source: string; sendEmail?: boolean }) {
  const course = await requireSchoolCourse(db, orgId, input.courseId);
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("A valid email address is required.");
  const { user, isNew } = await getOrCreateUserByEmail({ email, name: input.name?.trim() || undefined });
  const [membership] = await db.select({ id: orgMembers.id }).from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, user.id))).limit(1);
  if (!membership) await addOrgMember(orgId, user.id, "user").catch(() => {});
  const [existing] = await db.select({ id: lmsEnrollments.id, status: lmsEnrollments.status }).from(lmsEnrollments)
    .where(and(eq(lmsEnrollments.userId, user.id), eq(lmsEnrollments.courseId, course.id))).limit(1);
  if (existing) return { enrollment_id: existing.id, user_id: user.id, already_enrolled: true, new_account: false };
  const [created] = await db.insert(lmsEnrollments).values({ orgId, userId: user.id, courseId: course.id, source: input.source } as any).$returningId();
  void (async () => {
    try {
      const { emitEmailWorkflowEvent } = await import("../emailWorkflowEngine");
      await emitEmailWorkflowEvent({
        orgId, eventType: "course_enrolled", sourceType: "lms_enrollment", sourceId: created.id,
        idempotencyKey: `course_enrolled:${orgId}:${created.id}`, recipientEmail: email, recipientName: user.name, recipientUserId: user.id,
        payload: { courseId: course.id, courseSlug: course.slug, courseTitle: course.title, enrollmentId: created.id, source: input.source },
      });
    } catch { /* never block enrollment */ }
    if (input.sendEmail === false) return;
    try {
      const [settings] = await db.select().from(platformSettings).where(eq(platformSettings.id, 1)).limit(1) as any[];
      if (settings?.enrollmentEmailEnabled === false || (course as any).sendEnrollmentEmail === false) return;
      const { sendEnrollmentEmail } = await import("../enrollmentEmail");
      await sendEnrollmentEmail({
        to: { name: user.name || email, email }, courseTitle: course.title, courseSlug: course.slug,
        customSubject: settings?.enrollmentEmailSubject, customIntro: settings?.enrollmentEmailIntro,
        accessToken: await getOrCreateAccessToken(user.id), orgId,
      } as any);
    } catch (e) { console.warn("[integrations] enrollment email failed:", e instanceof Error ? e.message : e); }
  })();
  return { enrollment_id: created.id, user_id: user.id, already_enrolled: false, new_account: isNew };
}

export async function listEnrollments(db: Database, orgId: number, opts: { courseId?: number; completedOnly?: boolean; limit?: number } = {}) {
  const conditions = [eq(lmsEnrollments.orgId, orgId)];
  if (opts.courseId) conditions.push(eq(lmsEnrollments.courseId, opts.courseId));
  if (opts.completedOnly) conditions.push(isNotNull(lmsEnrollments.completedAt));
  const rows = await db.select({
    id: lmsEnrollments.id, userId: lmsEnrollments.userId, courseId: lmsEnrollments.courseId, status: lmsEnrollments.status,
    enrolledAt: lmsEnrollments.enrolledAt, completedAt: lmsEnrollments.completedAt, progress: lmsEnrollments.progressPercent,
    email: users.email, name: users.name, courseTitle: lmsCourses.title,
  }).from(lmsEnrollments)
    .leftJoin(users, eq(users.id, lmsEnrollments.userId))
    .leftJoin(lmsCourses, eq(lmsCourses.id, lmsEnrollments.courseId))
    .where(and(...conditions))
    .orderBy(opts.completedOnly ? desc(lmsEnrollments.completedAt) : desc(lmsEnrollments.enrolledAt))
    .limit(Math.min(Math.max(opts.limit ?? 25, 1), 200));
  return rows.map(r => ({
    id: r.id, enrollment_id: r.id, user_id: r.userId, user_email: r.email ?? "", user_name: r.name ?? "",
    course_id: r.courseId, course_title: r.courseTitle ?? "", status: r.status, progress_pct: Number(r.progress ?? 0),
    enrolled_at: r.enrolledAt, completed_at: r.completedAt,
  }));
}

export async function searchMembers(db: Database, orgId: number, opts: { query?: string; limit?: number } = {}) {
  const conditions = [eq(orgMembers.orgId, orgId)];
  if (opts.query?.trim()) {
    const q = `%${opts.query.trim()}%`;
    conditions.push(or(like(users.email, q), like(users.name, q))!);
  }
  const rows = await db.select({ userId: orgMembers.userId, role: orgMembers.role, joinedAt: orgMembers.joinedAt, email: users.email, name: users.name })
    .from(orgMembers).innerJoin(users, eq(users.id, orgMembers.userId)).where(and(...conditions))
    .orderBy(desc(orgMembers.joinedAt)).limit(Math.min(Math.max(opts.limit ?? 25, 1), 200));
  const ids = rows.map(r => r.userId);
  const counts = ids.length ? await db.select({ userId: lmsEnrollments.userId, n: sql<number>`COUNT(*)` }).from(lmsEnrollments)
    .where(and(eq(lmsEnrollments.orgId, orgId), inArray(lmsEnrollments.userId, ids))).groupBy(lmsEnrollments.userId) : [];
  const byUser = new Map(counts.map(c => [c.userId, Number(c.n)]));
  return rows.map(r => ({ id: r.userId, user_id: r.userId, email: r.email ?? "", name: r.name ?? "", role: r.role, joined_at: r.joinedAt, enrollments: byUser.get(r.userId) ?? 0 }));
}
