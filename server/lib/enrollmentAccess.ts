/** Enrollment access helpers — expiry-aware active enrollment checks. */
import { and, eq, or, isNull, gt, inArray, getTableColumns } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../drizzle/schema";
import { lmsEnrollments, lmsCourses, membershipSubscriptions, membershipPlanAccess } from "../../drizzle/schema";

export type EnrollmentRow = typeof lmsEnrollments.$inferSelect;
/** Preview is a limited content entitlement, never an expiry or completion bypass. */
export function isEnrollmentAccessActive(enrollment: {
  enrollmentType?: string;
  status?: string;
  accessExpiresAt?: Date | null;
  expiresAt?: Date | null;
}): boolean {
  if (enrollment.status != null && !["active", "completed"].includes(enrollment.status)) return false;
  return [enrollment.accessExpiresAt, enrollment.expiresAt].every(value => value == null || Number.isFinite(new Date(value).getTime()) && new Date(value).getTime() > Date.now());
}
export function activeEnrollmentCondition() {
  const now = new Date();
  return and(
    or(isNull(lmsEnrollments.accessExpiresAt), gt(lmsEnrollments.accessExpiresAt, now)),
    or(isNull(lmsEnrollments.expiresAt), gt(lmsEnrollments.expiresAt, now)),
  );
}
export async function getActiveEnrollment(db: MySql2Database<typeof schema>, userId: number, courseId: number): Promise<EnrollmentRow | null> {
  // Return the authoritative schema row: player, assessment and dashboard consumers
  // need the same orgId/progressPercent/completedAt/status, not a partial projection.
  const [row] = await db.select(getTableColumns(lmsEnrollments)).from(lmsEnrollments).innerJoin(lmsCourses, and(eq(lmsCourses.id, lmsEnrollments.courseId), eq(lmsCourses.orgId, lmsEnrollments.orgId))).where(and(
    eq(lmsEnrollments.userId, userId), eq(lmsEnrollments.courseId, courseId),
    inArray(lmsEnrollments.status, ["active", "completed"]), activeEnrollmentCondition(),
  )).limit(1);
  return row && isEnrollmentAccessActive(row) ? row : null;
}
export async function userHasActiveMembershipPlan(db: MySql2Database<typeof schema>, userId: number, planId: number): Promise<boolean> {
  const [sub] = await db.select().from(membershipSubscriptions).where(and(
    eq(membershipSubscriptions.userId, userId), eq(membershipSubscriptions.planId, planId),
    inArray(membershipSubscriptions.status, ["active", "trialing"]),
  )).limit(1);
  if (!sub) return false;
  if (sub.currentPeriodEnd != null && sub.currentPeriodEnd < Date.now()) return false;
  return true;
}
/** Block checkout when user already has active membership or non-expired enrollment for plan content. */
export async function userHasActivePlanAccess(db: MySql2Database<typeof schema>, userId: number, planId: number): Promise<{ hasAccess: boolean; reason: string | null }> {
  if (await userHasActiveMembershipPlan(db, userId, planId)) return { hasAccess: true, reason: "active_membership_subscription" };
  const items = await db.select().from(membershipPlanAccess).where(eq(membershipPlanAccess.planId, planId));
  for (const item of items) {
    if ((item.itemType === "course" || item.itemType === "quiz") && item.itemId) {
      const active = await getActiveEnrollment(db, userId, item.itemId);
      if (active && active.enrollmentType === "full") return { hasAccess: true, reason: `active_enrollment_course_${item.itemId}` };
    }
  }
  return { hasAccess: false, reason: null };
}
