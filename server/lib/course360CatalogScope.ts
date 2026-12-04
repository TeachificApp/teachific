import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { organizations, orgMembers, orgSubscriptions, orgThemes, users, userActiveOrg, lmsCourses, pageBuilderPages } from "../../drizzle/schema";
import { getEffectiveSchoolSubscriptionPlan, hasUsableSchoolSubscription } from "../../shared/subscriptionEntitlement";
import { canUseAiCourseGenerator } from "./aiCourseGeneratorEntitlement";
import { funnel360SchoolOrigin } from "./funnel360Scope";
import type { getDb } from "../db";

export type Course360CatalogDb = NonNullable<Awaited<ReturnType<typeof getDb>>>;
export type Course360CatalogReader = Pick<Course360CatalogDb, "select">;
export const catalogDigest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const catalogScopeDenied = () => { throw new TRPCError({ code: "FORBIDDEN", message: "Select the expected active school with current administrator access and a usable paid school plan." }); };

/** Every invocation reads persisted identity, exact saved selection and paid authority.
 * No ctx role, owner inference, primary-school fallback or cached guard is used.
 * Write transactions pass lock=true and hold these rows through content insertion. */
export async function requireCourse360CatalogScope(db: Course360CatalogReader, actorId: number, expectedOrgId: number, lock = false) {
  if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new TRPCError({ code: "UNAUTHORIZED" });
  const identityQuery = db.select({ id: users.id, role: users.role, updatedAt: users.updatedAt }).from(users).where(eq(users.id, actorId)).limit(1);
  const [identity] = await (lock ? identityQuery.for("update") : identityQuery);
  if (!identity) throw new TRPCError({ code: "UNAUTHORIZED", message: "Current account identity is unavailable." });
  const selectionQuery = db.select({ orgId: userActiveOrg.orgId, updatedAt: userActiveOrg.updatedAt }).from(userActiveOrg).where(eq(userActiveOrg.userId, actorId)).limit(1);
  const [selection] = await (lock ? selectionQuery.for("update") : selectionQuery);
  if (!selection || selection.orgId !== expectedOrgId) return catalogScopeDenied();
  const schoolQuery = db.select({ id: organizations.id, name: organizations.name, slug: organizations.slug, isActive: organizations.isActive, customDomain: organizations.customDomain, domainVerificationStatus: organizations.domainVerificationStatus, updatedAt: organizations.updatedAt }).from(organizations).where(and(eq(organizations.id, expectedOrgId), eq(organizations.isActive, true))).limit(1);
  const [school] = await (lock ? schoolQuery.for("update") : schoolQuery);
  if (!school?.isActive || school.id !== expectedOrgId) return catalogScopeDenied();
  const membershipQuery = db.select({ id: orgMembers.id, orgId: orgMembers.orgId, userId: orgMembers.userId, role: orgMembers.role, memberSubRole: orgMembers.memberSubRole, joinedAt: orgMembers.joinedAt }).from(orgMembers).where(and(eq(orgMembers.orgId, expectedOrgId), eq(orgMembers.userId, actorId))).orderBy(asc(orgMembers.id)).limit(2);
  const memberships = await (lock ? membershipQuery.for("update") : membershipQuery);
  const support = ["site_owner", "site_admin"].includes(identity.role);
  if (!support && (memberships.length !== 1 || memberships[0].orgId !== expectedOrgId || memberships[0].userId !== actorId || !["org_super_admin", "org_admin", "sub_admin"].includes(memberships[0].role))) return catalogScopeDenied();
  const subscriptionQuery = db.select({ id: orgSubscriptions.id, orgId: orgSubscriptions.orgId, plan: orgSubscriptions.plan, status: orgSubscriptions.status, rawStripeStatus: orgSubscriptions.rawStripeStatus, stripeSubscriptionId: orgSubscriptions.stripeSubscriptionId, assignedByUserId: orgSubscriptions.assignedByUserId, currentPeriodEnd: orgSubscriptions.currentPeriodEnd, trialEndsAt: orgSubscriptions.trialEndsAt, cancelAtPeriodEnd: orgSubscriptions.cancelAtPeriodEnd, updatedAt: orgSubscriptions.updatedAt }).from(orgSubscriptions).where(eq(orgSubscriptions.orgId, expectedOrgId)).limit(1);
  const [subscription] = await (lock ? subscriptionQuery.for("update") : subscriptionQuery);
  const plan = getEffectiveSchoolSubscriptionPlan(subscription);
  if (subscription?.orgId !== expectedOrgId || !hasUsableSchoolSubscription(subscription) || !canUseAiCourseGenerator(plan, subscription.status, subscription)) return catalogScopeDenied();
  const themeQuery = db.select({ schoolName: orgThemes.schoolName, accentColor: orgThemes.accentColor, studentAccentColor: orgThemes.studentAccentColor }).from(orgThemes).where(eq(orgThemes.orgId, expectedOrgId)).limit(1);
  const [theme] = await (lock ? themeQuery.for("update") : themeQuery);
  const accentColor = [theme?.studentAccentColor, theme?.accentColor].find(color => /^#[0-9a-f]{6}$/i.test(color ?? "")) ?? "#24abbc";
  return { orgId: expectedOrgId, schoolName: theme?.schoolName?.trim() || school.name, baseUrl: funnel360SchoolOrigin(school), accentColor,
    canCreateStandalone: ["pro", "enterprise"].includes(plan),
    authorityRevision: catalogDigest({ identity, selection, school, memberships, subscription }) };
}
export type Course360CatalogScope = Awaited<ReturnType<typeof requireCourse360CatalogScope>>;
export function assertCourse360CatalogScopeUnchanged(before: Course360CatalogScope, after: Course360CatalogScope) {
  if (before.authorityRevision !== after.authorityRevision) throw new TRPCError({ code: "CONFLICT", message: "School selection or administrator/paid authority changed. Generate and review again." });
}
export async function validateCourse360CatalogTargets(db: Course360CatalogReader, orgId: number, targetCourseId?: number, targetPageId?: number, lock = false) {
  if (targetCourseId !== undefined) {
    const query = db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId }).from(lmsCourses).where(and(eq(lmsCourses.id, targetCourseId), eq(lmsCourses.orgId, orgId))).limit(1);
    const [course] = await (lock ? query.for("update") : query);
    if (!course || course.orgId !== orgId) return catalogScopeDenied();
  }
  if (targetPageId !== undefined) {
    const query = db.select({ id: pageBuilderPages.id, orgId: pageBuilderPages.orgId, courseId: pageBuilderPages.courseId }).from(pageBuilderPages).where(and(eq(pageBuilderPages.id, targetPageId), eq(pageBuilderPages.orgId, orgId))).limit(1);
    const [page] = await (lock ? query.for("update") : query);
    if (!page || page.orgId !== orgId || (targetCourseId !== undefined && page.courseId !== targetCourseId)) return catalogScopeDenied();
    if (page.courseId != null) await validateCourse360CatalogTargets(db, orgId, page.courseId, undefined, lock);
  }
}
