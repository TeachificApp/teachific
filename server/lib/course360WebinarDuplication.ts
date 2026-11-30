import { randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  digitalProducts, lmsCourses, organizations, orgMembers, userActiveOrg,
  users, webinarFunnelSteps, webinars,
} from "../../drizzle/schema";

export const course360WebinarDuplicateInput = z.object({
  webinarId: z.number().int().positive().safe(),
  title: z.string().trim().min(1).max(255).optional(),
}).strict();
export type Course360WebinarDuplicateInput = z.infer<typeof course360WebinarDuplicateInput>;
export type Course360DuplicatedWebinar = { id: number; slug: string; title: string; isPublished: false };
// Structural transaction interface keeps this helper independently testable without
// a connection or provider. Production supplies the existing Drizzle database.
type DuplicationDb = { transaction<T>(work: (tx: any) => Promise<T>): Promise<T> };
const deny = () => { throw new TRPCError({ code: "FORBIDDEN", message: "Select an active school where you currently have webinar administrator access." }); };

/** Current reads only, inside the copy transaction. Bounded exact-identity locks:
 * user -> saved selection -> selected school -> at most two exact memberships.
 * Never use a session role, browser school ID, primary-school fallback or owner
 * inference to restore revoked membership. Existing platform-admin roles remain
 * lawful only with an explicitly persisted active-school selection. */
async function currentWebinarAdmin(tx: any, userId: number): Promise<number> {
  const [user] = await tx.select({ id: users.id, role: users.role }).from(users)
    .where(eq(users.id, userId)).for("update").limit(1);
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Current account identity is unavailable." });
  const [selection] = await tx.select({ orgId: userActiveOrg.orgId }).from(userActiveOrg)
    .where(eq(userActiveOrg.userId, userId)).for("update").limit(1);
  if (!selection?.orgId) return deny();
  const [school] = await tx.select({ id: organizations.id, isActive: organizations.isActive }).from(organizations)
    .where(eq(organizations.id, selection.orgId)).for("update").limit(1);
  if (!school?.isActive) return deny();
  const members = await tx.select({ role: orgMembers.role }).from(orgMembers)
    .where(and(eq(orgMembers.orgId, school.id), eq(orgMembers.userId, userId)))
    .for("update").limit(2);
  // Same administrator role predicate as requireOrgAdmin, but using freshly
  // locked persisted roles rather than its nontransactional session argument.
  if (!["site_owner", "site_admin", "admin"].includes(user.role)
    && (members.length !== 1 || !["org_super_admin", "org_admin", "sub_admin"].includes(members[0].role))) return deny();
  return school.id;
}

/** Explicit reusable columns: future provider bindings/credentials and new
 * operational fields are NOT inherited merely because a row gains a column. */
const reusableFields = [
  "description", "type", "durationMinutes", "timezone", "replayDelayMinutes",
  "aiViewersEnabled", "aiViewersMin", "aiViewersMax", "aiViewersPeakAt",
  "salesPageBlocksJson", "thumbnailUrl", "requireRegistration", "registrationFormFields",
  "postWebinarAction", "postWebinarUrl", "postWebinarMessage", "postWebinarDelaySeconds",
  "price", "currency", "pricingType", "purchaseTermsAgreement", "purchaseTermsLink1Label",
  "purchaseTermsLink1Url", "purchaseTermsLink2Label", "purchaseTermsLink2Url", "enrollmentClosed",
] as const satisfies readonly (keyof typeof webinars.$inferSelect)[];

function reusableContent(source: typeof webinars.$inferSelect) {
  const result: Partial<typeof webinars.$inferInsert> = {};
  for (const key of reusableFields) {
    // Clone JSON as well as scalar values: neither a driver nor a test adapter
    // may share mutable content objects between the original and the copy.
    if (source[key] !== undefined) Object.assign(result, { [key]: structuredClone(source[key]) });
  }
  return result;
}

async function sameSchoolReference(tx: any, table: typeof lmsCourses | typeof digitalProducts, id: number, orgId: number) {
  const [row] = await tx.select({ id: table.id }).from(table)
    .where(and(eq(table.id, id), eq(table.orgId, orgId))).for("update").limit(1);
  return !!row;
}

async function newSlug(tx: any, orgId: number, title: string) {
  const stem = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 220).replace(/-+$/g, "") || "webinar";
  // Selected-school row lock serializes copies within this school. Randomness
  // also avoids collisions with existing create flows; check persisted slugs and
  // fail closed after bounded retries (schema has no slug unique constraint).
  for (let attempt = 0; attempt < 8; attempt++) {
    const slug = `${stem}-copy-${randomBytes(12).toString("hex")}`;
    const [collision] = await tx.select({ id: webinars.id }).from(webinars)
      .where(and(eq(webinars.orgId, orgId), eq(webinars.slug, slug))).limit(1);
    if (!collision) return slug;
  }
  throw new TRPCError({ code: "CONFLICT", message: "Unable to allocate a new webinar URL. Please try again." });
}

/** Only source webinar + exact-parent funnel content is read/copied. There are
 * no customer, payment, attendance, session, CME or provider operations. Any
 * failure, including a child insert, rolls the entire draft back. */
export async function duplicateCourse360Webinar(
  db: DuplicationDb, actorId: number, untrustedInput: Course360WebinarDuplicateInput,
): Promise<Course360DuplicatedWebinar> {
  const input = course360WebinarDuplicateInput.parse(untrustedInput);
  return db.transaction(async tx => {
    const orgId = await currentWebinarAdmin(tx, actorId);
    const [source]: (typeof webinars.$inferSelect)[] = await tx.select().from(webinars)
      .where(and(eq(webinars.id, input.webinarId), eq(webinars.orgId, orgId)))
      .for("update").limit(1);
    if (!source) throw new TRPCError({ code: "NOT_FOUND", message: "Webinar not found in the selected school." });
    const title = input.title ?? `${source.title.trim().slice(0, 248)} (copy)`;
    const slug = await newSlug(tx, orgId, title);
    const linkedCourseId = source.linkedCourseId && await sameSchoolReference(tx, lmsCourses, source.linkedCourseId, orgId)
      ? source.linkedCourseId : null;
    const postWebinarProductId = source.postWebinarProductId
      && (await sameSchoolReference(tx, lmsCourses, source.postWebinarProductId, orgId)
        || await sameSchoolReference(tx, digitalProducts, source.postWebinarProductId, orgId))
      ? source.postWebinarProductId : null;
    const staticVideo = ["upload", "youtube", "vimeo", "embed"].includes(source.videoSource ?? "");
    const now = new Date();
    const draft: typeof webinars.$inferInsert = {
      ...reusableContent(source), orgId, title, slug,
      linkedCourseId, postWebinarProductId,
      videoSource: source.videoSource,
      videoUrl: staticVideo ? source.videoUrl : null,
      videoFileUrl: staticVideo ? source.videoFileUrl : null,
      videoFileKey: staticVideo ? source.videoFileKey : null,
      meetingId: null, meetingUrl: null, scheduledAt: null,
      stripePriceId: null, stripeProductId: null, stripePaymentLinkUrl: null,
      isPublished: false, createdAt: now, updatedAt: now,
    };
    const children: (typeof webinarFunnelSteps.$inferSelect)[] = await tx.select({
      id: webinarFunnelSteps.id, webinarId: webinarFunnelSteps.webinarId,
      stepOrder: webinarFunnelSteps.stepOrder, stepType: webinarFunnelSteps.stepType,
      title: webinarFunnelSteps.title, pageBlocksJson: webinarFunnelSteps.pageBlocksJson,
      emailSubject: webinarFunnelSteps.emailSubject, emailBody: webinarFunnelSteps.emailBody,
      triggerType: webinarFunnelSteps.triggerType, triggerDelayMinutes: webinarFunnelSteps.triggerDelayMinutes,
      isActive: webinarFunnelSteps.isActive,
    }).from(webinarFunnelSteps)
      .innerJoin(webinars, eq(webinarFunnelSteps.webinarId, webinars.id))
      .where(and(eq(webinarFunnelSteps.webinarId, source.id), eq(webinars.id, source.id), eq(webinars.orgId, orgId)))
      .orderBy(asc(webinarFunnelSteps.stepOrder), asc(webinarFunnelSteps.id)).for("update");
    const result = await tx.insert(webinars).values(draft);
    const id = Number(result?.[0]?.insertId ?? result?.insertId);
    if (!Number.isSafeInteger(id) || id <= 0 || id === source.id) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "New webinar identity could not be saved." });
    }
    // Individual inserts keep IDs generated by MySQL, and work with its normal
    // tuple return shape. No source child IDs or registration/session rows enter
    // these values. Reminder, delay and scheduled automation require review.
    for (const step of children) {
      await tx.insert(webinarFunnelSteps).values({
        webinarId: id, stepOrder: step.stepOrder, stepType: step.stepType,
        title: step.title, pageBlocksJson: structuredClone(step.pageBlocksJson),
        emailSubject: step.emailSubject, emailBody: step.emailBody,
        triggerType: step.triggerType, triggerDelayMinutes: step.triggerDelayMinutes,
        isActive: step.stepType === "reminder" || step.triggerType === "delay" || step.triggerType === "scheduled" ? false : step.isActive,
      } satisfies typeof webinarFunnelSteps.$inferInsert);
    }
    return { id, slug, title, isPublished: false };
  });
}
