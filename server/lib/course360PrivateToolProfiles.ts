import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull, or } from "drizzle-orm";
import { userActiveOrg, userActivityLogs } from "../../drizzle/schema";
import { COURSE360_PRIVATE_TOOL_PROFILE_SOURCE, COURSE360_PRIVATE_TOOL_PAYMENT_REQUIRED_SOURCE, course360IsPrivateTool, type Course360PrivateTool, type Course360PrivateToolProfileMode } from "../../shared/course360PublicOffering";
import { getDb } from "../db";
import type { Course360AuthDb } from "./course360LaunchAuth";
import { course360LaunchCorrectiveLockUsers, course360LaunchCorrectiveSchoolAuthority } from "./course360LaunchCorrectiveSecurity";
import { course360PaymentManualGrants } from "./course360PaymentTables";

export { COURSE360_PRIVATE_TOOL_PAYMENT_REQUIRED_SOURCE, type Course360PrivateToolProfileMode } from "../../shared/course360PublicOffering";
export type Course360PrivateToolProfileAccess = {
  orgId: number;
  orgName: string;
  targetUserId: number;
  /** Approval switches: true does not imply payment or effective author access. */
  studioEnabled: boolean;
  creatorWebEnabled: boolean;
  studioMode: Course360PrivateToolProfileMode;
  creatorWebMode: Course360PrivateToolProfileMode;
};

function validId(id: number) {
  if (!Number.isSafeInteger(id) || id < 1) throw new TRPCError({ code: "BAD_REQUEST", message: "A valid school and user identity is required." });
}
async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Private tool access persistence is unavailable. Retry when the service is available." });
  return db;
}

/** These two exact reserved sources only: no broad prefix matching and no legacy
 * paid, school-plan, desktop/bundle or other manual source may initialize approval. */
function grantScope(orgId: number, userId: number, product?: Course360PrivateTool) {
  return and(
    eq(course360PaymentManualGrants.orgId, orgId),
    eq(course360PaymentManualGrants.userId, userId),
    or(eq(course360PaymentManualGrants.source, COURSE360_PRIVATE_TOOL_PROFILE_SOURCE), eq(course360PaymentManualGrants.source, COURSE360_PRIVATE_TOOL_PAYMENT_REQUIRED_SOURCE)),
    eq(course360PaymentManualGrants.tier, "web"),
    product === undefined ? undefined : eq(course360PaymentManualGrants.product, product),
  );
}
function currentGrant(grant: typeof course360PaymentManualGrants.$inferSelect, now: Date) {
  return grant.revokedAt === null && (grant.expiresAt === null || grant.expiresAt > now);
}
function policy(grants: Array<typeof course360PaymentManualGrants.$inferSelect>, product: Course360PrivateTool, now: Date): Course360PrivateToolProfileMode {
  const current = grants.filter(row => row.product === product && currentGrant(row, now));
  // Conflicting historical/corrupt rows must never turn payment approval into free activation.
  if (current.some(row => row.source === COURSE360_PRIVATE_TOOL_PAYMENT_REQUIRED_SOURCE)) return "payment_required";
  return current.some(row => row.source === COURSE360_PRIVATE_TOOL_PROFILE_SOURCE) ? "complimentary" : "disabled";
}
function profileAccess(orgId: number, orgName: string, targetUserId: number, grants: Array<typeof course360PaymentManualGrants.$inferSelect>, now: Date): Course360PrivateToolProfileAccess {
  const studioMode = policy(grants, "studio", now), creatorWebMode = policy(grants, "creator", now);
  return { orgId, orgName, targetUserId, studioMode, creatorWebMode, studioEnabled: studioMode !== "disabled", creatorWebEnabled: creatorWebMode !== "disabled" };
}

/** Current locking reads inside the owned transaction, not session role or org fallbacks.
 * Membership rows have no status column: presence in the active school is membership.
 * Identity locks share the corrective writers' order; the selection lock also fences
 * school switching until the grant and its audit record commit together. */
async function lockedScope(tx: Course360AuthDb, actorId: number, targetUserId: number, requestedOrgId?: number) {
  const locked = await course360LaunchCorrectiveLockUsers(tx, [actorId, targetUserId]);
  const actor = locked.get(actorId)!;
  if (actor.role !== "site_owner" && actor.role !== "site_admin") throw new TRPCError({ code: "FORBIDDEN", message: "Persisted platform admin access is required to manage private tools." });
  const [selection] = await tx.select().from(userActiveOrg).where(eq(userActiveOrg.userId, actorId)).limit(1).for("update");
  if (!selection?.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select an active school before managing private tool access." });
  if (requestedOrgId !== undefined && requestedOrgId !== selection.orgId) throw new TRPCError({ code: "CONFLICT", message: "The selected school changed. Reload private tool access before saving." });
  const authority = await course360LaunchCorrectiveSchoolAuthority(tx, actor, selection.orgId, targetUserId);
  if (!authority.targetMemberships.some(row => row.orgId === selection.orgId && row.userId === targetUserId)) throw new TRPCError({ code: "FORBIDDEN", message: "This user is not a member of the selected active school." });
  return { actor, org: authority.org };
}

/** Reserved-source policy only, deliberately independent of Stripe readiness.
 * payment_required is an approval record, NOT complimentary/manual activation.
 * Callers independently enforce identity, active school, author role and payment. */
export async function getCourse360PrivateToolProfilePolicy(orgId: number, userId: number, product: Course360PrivateTool): Promise<Course360PrivateToolProfileMode> {
  validId(orgId); validId(userId);
  if (!course360IsPrivateTool(product)) return "disabled";
  const db = await database();
  const grants = await db.select().from(course360PaymentManualGrants).where(grantScope(orgId, userId, product));
  return policy(grants, product, new Date());
}
export async function getCourse360PrivateToolEnabled(orgId: number, userId: number, product: Course360PrivateTool): Promise<boolean> {
  return (await getCourse360PrivateToolProfilePolicy(orgId, userId, product)) === "complimentary";
}

export async function getCourse360PrivateToolProfileAccess(actorId: number, targetUserId: number, requestedOrgId?: number): Promise<Course360PrivateToolProfileAccess> {
  validId(actorId); validId(targetUserId);
  if (requestedOrgId !== undefined) validId(requestedOrgId);
  const db = await database();
  return db.transaction(async transaction => {
    const tx = transaction as Course360AuthDb;
    const { org } = await lockedScope(tx, actorId, targetUserId, requestedOrgId);
    const grants = await tx.select().from(course360PaymentManualGrants).where(grantScope(org.id, targetUserId)).for("update");
    return profileAccess(org.id, org.name, targetUserId, grants, new Date());
  });
}

export async function setCourse360PrivateToolProfileAccess(actorId: number, targetUserId: number, requestedOrgId: number, product: Course360PrivateTool, mode: Course360PrivateToolProfileMode): Promise<Course360PrivateToolProfileAccess> {
  validId(actorId); validId(targetUserId); validId(requestedOrgId);
  if (!course360IsPrivateTool(product) || !["disabled", "complimentary", "payment_required"].includes(mode)) throw new TRPCError({ code: "BAD_REQUEST", message: "A private Web tool and valid access mode are required." });
  const db = await database();
  return db.transaction(async transaction => {
    const tx = transaction as Course360AuthDb;
    const { actor, org } = await lockedScope(tx, actorId, targetUserId, requestedOrgId);
    const before = await tx.select().from(course360PaymentManualGrants).where(grantScope(org.id, targetUserId)).for("update");
    const now = new Date(), previous = profileAccess(org.id, org.name, targetUserId, before, now);
    const current = before.filter(row => row.product === product && currentGrant(row, now));
    // An exact already-current mode is state-idempotent. Accepted duplicate saves
    // still append an audit event without rotating or extending their grant.
    const changed = policy(before, product, now) !== mode || (mode !== "disabled" && current.length !== 1) || (mode === "disabled" && before.some(row => row.product === product && row.revokedAt === null));
    let grantId: string | null = current.length === 1 ? current[0].id : null;
    if (changed) {
      // Revoke only both exact reserved-source Web families in this scope. Never
      // un-revoke history or touch other grants, subscriptions or LMS roles.
      await tx.update(course360PaymentManualGrants).set({ revokedAt: now }).where(and(grantScope(org.id, targetUserId, product), isNull(course360PaymentManualGrants.revokedAt)));
      grantId = mode === "disabled" ? null : randomUUID();
      if (grantId) await tx.insert(course360PaymentManualGrants).values({
        id: grantId, orgId: org.id, userId: targetUserId, product, tier: "web", actorId: actor.id,
        source: mode === "complimentary" ? COURSE360_PRIVATE_TOOL_PROFILE_SOURCE : COURSE360_PRIVATE_TOOL_PAYMENT_REQUIRED_SOURCE,
        reason: mode === "complimentary"
          ? "Explicit platform-admin complimentary Web access; school author permission remains separately required."
          : "Platform-admin approval to request Web payment; approval alone does not activate access. School author permission and verified payment remain required.",
        expiresAt: null, revokedAt: null,
      });
    }
    const after = changed ? await tx.select().from(course360PaymentManualGrants).where(grantScope(org.id, targetUserId)).for("update") : before;
    const result = profileAccess(org.id, org.name, targetUserId, after, now);
    await tx.insert(userActivityLogs).values({
      userId: actor.id, eventType: "course360_private_tool_profile_access",
      description: `Set ${product} Web profile policy to ${mode} for user ${targetUserId} in school ${org.id}; LMS role unchanged`,
      metadata: { actorId: actor.id, actorRole: actor.role, orgId: org.id, targetUserId, product, tier: "web", source: mode === "payment_required" ? COURSE360_PRIVATE_TOOL_PAYMENT_REQUIRED_SOURCE : COURSE360_PRIVATE_TOOL_PROFILE_SOURCE, sourceFamily: [COURSE360_PRIVATE_TOOL_PROFILE_SOURCE, COURSE360_PRIVATE_TOOL_PAYMENT_REQUIRED_SOURCE], mode, changed, grantId, before: previous, after: result },
    });
    return result;
  });
}
