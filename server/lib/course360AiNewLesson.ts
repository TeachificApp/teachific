import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { z } from "zod";
import { users, userActiveOrg, organizations, orgMembers, lmsCourses, lmsSections, orgSubscriptions } from "../../drizzle/schema";
import { getDb } from "../db";
import { requireCourse360BuilderSchool, assertCourse360BuilderCourse, assertCourse360BuilderSection } from "./course360BuilderSchoolScope";
import { canUseAiCourseGenerator } from "./aiCourseGeneratorEntitlement";
import { getEffectiveSchoolSubscriptionPlan } from "../../shared/subscriptionEntitlement";

const id = z.number().int().positive().safe();
export const course360AiNewLessonTarget = z.object({ orgId: id, courseId: id, sectionId: id.optional() }).strict();
export type Course360AiNewLessonTarget = z.infer<typeof course360AiNewLessonTarget>;
type Reader = Pick<NonNullable<Awaited<ReturnType<typeof getDb>>>, "select">;

/** Opt-in only. Legacy manual/copy/content-block calls do not use this guard.
 * Re-read persisted identity/selection and existing builder membership checks;
 * transaction callers lock authority and target rows through the insert. */
export async function requireCourse360AiNewLessonTarget(db: Reader, actorId: number, target: Course360AiNewLessonTarget, lock = false) {
  const read = async <T extends { for: (strength: "update") => unknown }>(query: T): Promise<any> => await (lock ? query.for("update") : query);
  const [identity] = await read(db.select({ id: users.id, role: users.role, updatedAt: users.updatedAt }).from(users).where(eq(users.id, actorId)).limit(1));
  if (!identity) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in again before generating a lesson." });
  const [selection] = await read(db.select({ orgId: userActiveOrg.orgId, updatedAt: userActiveOrg.updatedAt }).from(userActiveOrg).where(eq(userActiveOrg.userId, actorId)).limit(1));
  if (selection?.orgId !== target.orgId) throw new TRPCError({ code: "CONFLICT", message: "The selected organization changed. Reopen Add Lesson in the correct organization." });
  const [organization] = await read(db.select({ id: organizations.id, isActive: organizations.isActive }).from(organizations).where(and(eq(organizations.id, target.orgId), eq(organizations.isActive, true))).limit(1));
  if (!organization?.isActive) throw new TRPCError({ code: "FORBIDDEN", message: "The organization is unavailable." });
  const memberships = await read(db.select({ id: orgMembers.id, role: orgMembers.role, orgId: orgMembers.orgId, userId: orgMembers.userId }).from(orgMembers).where(and(eq(orgMembers.orgId, target.orgId), eq(orgMembers.userId, actorId))).limit(2));
  const support = identity.role === "site_admin" || identity.role === "site_owner";
  if (!support && (memberships.length !== 1 || memberships[0].orgId !== target.orgId || memberships[0].userId !== actorId || !["org_admin", "org_super_admin"].includes(memberships[0].role))) throw new TRPCError({ code: "FORBIDDEN", message: "Current organization administrator access is required." });
  const fresh = { user: { id: identity.id, role: identity.role } };
  const school = await requireCourse360BuilderSchool(fresh);
  if (school.orgId !== target.orgId) throw new TRPCError({ code: "CONFLICT", message: "The selected organization changed." });
  await assertCourse360BuilderCourse(fresh, target.courseId);
  if (target.sectionId !== undefined) await assertCourse360BuilderSection(fresh, target.sectionId, target.courseId);
  const [course] = await read(db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId, title: lmsCourses.title, description: lmsCourses.description }).from(lmsCourses).where(and(eq(lmsCourses.id, target.courseId), eq(lmsCourses.orgId, target.orgId))).limit(1));
  if (!course) throw new TRPCError({ code: "FORBIDDEN", message: "The course is unavailable in this organization." });
  if (target.sectionId !== undefined) {
    const [section] = await read(db.select({ id: lmsSections.id, courseId: lmsSections.courseId }).from(lmsSections).where(and(eq(lmsSections.id, target.sectionId), eq(lmsSections.courseId, target.courseId))).limit(1));
    if (!section) throw new TRPCError({ code: "FORBIDDEN", message: "The section is unavailable in this course." });
  }
  const [subscription] = await read(db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, target.orgId)).limit(1));
  if (!support && !canUseAiCourseGenerator(getEffectiveSchoolSubscriptionPlan(subscription), subscription?.status, subscription ?? null)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "AI lesson generation requires an active Starter, Builder, Pro, or Enterprise organization plan." });
  }
  return {
    revision: createHash("sha256").update(JSON.stringify({ identity, selection, organization, memberships, subscription, target, course })).digest("hex"),
    context: `Course context (reference only):\nTitle: ${String(course.title).slice(0, 300)}\nDescription: ${String(course.description ?? "").replace(/<[^>]+>/g, " ").slice(0, 1800)}`,
  };
}

export function assertCourse360AiNewLessonUnchanged(before: { revision: string }, after: { revision: string }) {
  if (before.revision !== after.revision) throw new TRPCError({ code: "CONFLICT", message: "The school, course, or account changed during generation. Generate again in the current context." });
}
