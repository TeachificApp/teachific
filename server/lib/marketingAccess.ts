import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { organizations, orgSubscriptions, userActiveOrg, userActivityLogs } from "../../drizzle/schema";
import { getDb, getOrgMember, getUserById, getOrgIdForUserWithFallback } from "../db";
import { canAdministerMarketingSchool, marketingSchoolEntitlement } from "../../shared/marketingAccess";

/** Saved selection wins; only its absence permits the existing persisted-identity resolver. */
export async function requireCurrentMarketingSchool(actor: { id: number; role: string }, requestedOrgId?: number) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "School marketing access is unavailable. Please retry." });
  const [selected] = await db.select({ orgId: userActiveOrg.orgId }).from(userActiveOrg).where(eq(userActiveOrg.userId, actor.id)).limit(1);
  const identity = await getUserById(actor.id);
  const orgId = selected?.orgId ?? (identity ? await getOrgIdForUserWithFallback(actor.id, identity.role) : null);
  if (!orgId || (requestedOrgId !== undefined && requestedOrgId !== orgId)) throw new TRPCError({ code: "FORBIDDEN", message: "Select the current school before managing marketing." });
  const [[school], membership] = await Promise.all([
    db.select({ isActive: organizations.isActive }).from(organizations).where(eq(organizations.id, orgId)).limit(1),
    getOrgMember(orgId, actor.id),
  ]);
  if (!school?.isActive || !canAdministerMarketingSchool(actor.id, orgId, identity, membership)) throw new TRPCError({ code: "FORBIDDEN", message: "Administrator access to this current school is required." });
  if (identity && ["site_owner", "site_admin"].includes(identity.role)) await db.insert(userActivityLogs).values({ userId: actor.id, eventType: "course360_email_support_scope", description: "Persisted platform support used exact-school email administration", metadata: { orgId, permission: "persisted-platform-role" } });
  return { orgId, db };
}

export async function getCurrentMarketingAccess(actor: { id: number; role: string }, requestedOrgId?: number) {
  const { orgId, db } = await requireCurrentMarketingSchool(actor, requestedOrgId);
  const [subscription] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
  return { orgId, actorId: actor.id, canManage: true as const, ...marketingSchoolEntitlement(subscription) };
}
