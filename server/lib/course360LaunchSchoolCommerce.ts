import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { organizations, orgMembers, permissions, courseLessons, courses, courseEnrollments, lmsCourses, lmsLessons } from "../../drizzle/schema";
import { getOrgIdForUserWithFallback, requireOrgAdmin } from "../db";
import { assertPublicQuizDeliveryHost } from "./publicQuizDeliveryScope";
import { configureCourse360SchoolStripeGateway } from "./course360SchoolStripeGateway";
import { hasCourse360SourceEntitlement } from "./course360HostedCheckoutEntitlements";

let runtime: { ready: boolean; reason: string } = { ready: false, reason: "protected_configuration_required" };
/** Local secret bootstrap only: no merchant enumeration, DB writes, or provider endpoint provisioning. */
export function bootstrapCourse360LaunchSchoolCommerce(env: Record<string, string | undefined> = process.env) {
  try {
    const encoded = env.COURSE360_SCHOOL_GATEWAY_ENCRYPTION_KEY;
    if (!encoded || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) throw new Error("invalid");
    const encryptionKey = Buffer.from(encoded, "base64");
    if (encryptionKey.length !== 32 || encryptionKey.toString("base64") !== encoded) throw new Error("invalid");
    configureCourse360SchoolStripeGateway({ encryptionKey, connectApiKey: env.STRIPE_SECRET_KEY });
    runtime = { ready: true, reason: "per_school_registry_and_schema_required" };
  } catch { runtime = { ready: false, reason: "protected_configuration_required" }; }
  return getCourse360LaunchSchoolCommerceReadiness();
}
export function getCourse360LaunchSchoolCommerceReadiness() { return { ...runtime, providerVerified: false, endpointsProvisioned: false }; }

/** Host is a routing constraint, never membership or email ownership authority. */
export async function assertCourse360LaunchSchoolCommerceHost(db: any, req: any, orgId: number) {
  const [school] = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1);
  if (!school?.isActive) throw new TRPCError({ code: "FORBIDDEN", message: "This school is unavailable." });
  assertPublicQuizDeliveryHost(req, school);
  return school;
}
export async function requireCourse360LaunchSchoolCommerceLearner(db: any, ctx: any, orgId: number) {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in to access your purchase." });
  await assertCourse360LaunchSchoolCommerceHost(db, ctx.req, orgId);
  const selected = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (selected !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select the school serving this purchase, then try again." });
  const [member] = await db.select().from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, ctx.user.id))).limit(1);
  if (!member) throw new TRPCError({ code: "FORBIDDEN", message: "School membership is required. Ask the school owner to help recover access." });
}
export function course360LaunchSchoolCommerceFinancialPolicy(eventType: string) {
  return { decision: "owner_policy_required" as const, mutateEntitlements: false as const, eventType,
    choices: ["full_refund", "partial_refund", "subscription_refund", "dispute_opened", "dispute_resolved"] as const };
}

function validFuture(value: any, now: number) { return value == null || Number.isFinite(new Date(value).getTime()) && new Date(value).getTime() > now; }
/** Preserve explicit public/embed configuration and standalone private library membership.
 * Package-backed course delivery also consumes the exact legacy enrollment; do not adopt it into payment ledgers.
 */
export async function assertCourse360LaunchSchoolCommercePackage(db: any, ctx: any, pkg: any, now = Date.now()) {
  if (!pkg || pkg.status !== "ready") throw new TRPCError({ code: "NOT_FOUND", message: "Package not available." });
  await assertCourse360LaunchSchoolCommerceHost(db, ctx.req, pkg.orgId);
  const [config] = await db.select().from(permissions).where(eq(permissions.packageId, pkg.id)).limit(1);
  if (!validFuture(config?.playExpiresAt, now)) throw new TRPCError({ code: "FORBIDDEN", message: "This content has expired." });
  if (pkg.isPublic === true || config?.requiresAuth === false && config?.allowEmbed === true) return;
  await requireCourse360LaunchSchoolCommerceLearner(db, ctx, pkg.orgId);
  try { await requireOrgAdmin(ctx.user.id, ctx.user.role, pkg.orgId); return; } catch (error: any) { if (error?.code !== "FORBIDDEN" && error?.code !== "UNAUTHORIZED") throw error; }
  const lessons = await db.select().from(courseLessons).where(eq(courseLessons.packageId, pkg.id));
  let nativeAssigned = false;
  const nativeCourses = await db.select().from(lmsCourses).where(eq(lmsCourses.orgId, pkg.orgId));
  for (const native of nativeCourses) {
    const nativeLessons = await db.select().from(lmsLessons).where(eq(lmsLessons.courseId, native.id));
    const assigned = nativeLessons.filter((lesson: any) => {
      try {
        const url = new URL(lesson.embedUrl ?? "", "https://course360.app");
        return new RegExp(`^/api/(?:content|embed)/${pkg.id}(?:/|$)`).test(url.pathname);
      } catch { return false; }
    });
    if (!assigned.length) continue;
    nativeAssigned = true;
    if (!["public", "hidden", "private"].includes(native.status)) continue;
    if (native.isFree === true || assigned.some((lesson: any) => lesson.isPreview === true || ["preview", "preview_hide_after_purchase"].includes(lesson.previewMode))) return;
    if (await hasCourse360SourceEntitlement(db, { orgId: pkg.orgId, userId: ctx.user.id, family: "course", resourceId: native.id }, now)) return;
  }
  if (!lessons.length && !nativeAssigned) return; // Existing standalone private library feature: exact-school members retain access.
  for (const lesson of lessons) {
    const [course] = await db.select().from(courses).where(and(eq(courses.id, lesson.courseId), eq(courses.orgId, pkg.orgId))).limit(1);
    if (!course || lesson.isPublished === false || !["published", "hidden"].includes(course.status)) continue;
    if (lesson.isFreePreview === true || course.isFree === true) return;
    const enrollments = await db.select().from(courseEnrollments).where(and(eq(courseEnrollments.courseId, course.id), eq(courseEnrollments.orgId, pkg.orgId), eq(courseEnrollments.userId, ctx.user.id)));
    if (enrollments.some((row: any) => row.isActive === true && validFuture(row.expiresAt, now))) return;
  }
  throw new TRPCError({ code: "FORBIDDEN", message: "Current course access is required. Sign in to the owning school or contact its owner for recovery." });
}
