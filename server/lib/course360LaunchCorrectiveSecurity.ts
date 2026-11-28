import { TRPCError } from "@trpc/server";
import { and, asc, eq, gt, or } from "drizzle-orm";
import { organizations, orgMembers, orgLinks, users, type User } from "../../drizzle/schema";
import type { Course360AuthDb } from "./course360LaunchAuth";
import { course360LaunchTenantAdminRoles, course360LaunchTenantIdentityPolicy, course360LaunchTenantOwnerGuard, course360LaunchTenantPlatform, type Course360LaunchTenantActor } from "./course360LaunchTenantSecurity";

/** All participating writers acquire identities in numeric order before school,
 * membership, invitation and auth-state locks. Never trust a request's stale role. */
export async function course360LaunchCorrectiveLockUsers(tx: Course360AuthDb, ids: number[]) {
  const locked = new Map<number, User>();
  for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
    const [user] = await tx.select().from(users).where(eq(users.id, id)).limit(1).for("update");
    if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
    locked.set(id, user);
  }
  return locked;
}

export function course360LaunchCorrectivePlatformTarget(actor: Course360LaunchTenantActor, target: { role: string }, nextRole?: string) {
  if (!course360LaunchTenantPlatform(actor.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Platform admin access required" });
  course360LaunchTenantOwnerGuard(actor, target.role, nextRole);
}

/** Current locking reads, on the caller's mutation transaction only. Identity
 * locks serialize membership insertion even when no membership row exists. */
export async function course360LaunchCorrectiveSchoolAuthority(tx: Course360AuthDb, actor: User, orgId: number, targetId: number, lockedOrg?: typeof organizations.$inferSelect) {
  const org = lockedOrg ?? (await tx.select().from(organizations).where(eq(organizations.id, orgId)).limit(1).for("update"))[0];
  if (!org?.isActive) throw new TRPCError({ code: "NOT_FOUND", message: "Active organization not found" });
  const memberships = new Map<number, Array<typeof orgMembers.$inferSelect>>();
  for (const id of [...new Set([actor.id, targetId])].sort((a, b) => a - b)) {
    memberships.set(id, await tx.select().from(orgMembers).where(eq(orgMembers.userId, id)).orderBy(asc(orgMembers.id)).for("update"));
  }
  const callerMembership = memberships.get(actor.id)!.find(row => row.orgId === orgId);
  if (!course360LaunchTenantPlatform(actor.role) && !course360LaunchTenantAdminRoles.includes(callerMembership?.role ?? "")) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Exact admin denied: current school administrator authority required." });
  }
  return { org, callerMembership, targetMemberships: memberships.get(targetId)! };
}

export async function course360LaunchCorrectiveIdentityGuard(tx: Course360AuthDb, actorId: number, targetId: number, orgId: number, operation: "password" | "profile" | "email", requireTargetMembership = true) {
  const locked = await course360LaunchCorrectiveLockUsers(tx, [actorId, targetId]);
  const actor = locked.get(actorId)!, target = locked.get(targetId)!;
  // Lock owned-school predicates before membership rows; this is a current read,
  // not a snapshot captured before bcrypt or before waiting for the identity.
  const schools = await tx.select().from(organizations).where(or(eq(organizations.ownerId, targetId), eq(organizations.id, orgId))).orderBy(asc(organizations.id)).for("update");
  const org = schools.find(row => row.id === orgId);
  if (!org) throw new TRPCError({ code: "NOT_FOUND", message: "Active organization not found" });
  const authority = await course360LaunchCorrectiveSchoolAuthority(tx, actor, orgId, targetId, org);
  if ((requireTargetMembership || !course360LaunchTenantPlatform(actor.role)) && !authority.targetMemberships.some(row => row.orgId === orgId)) throw new TRPCError({ code: "NOT_FOUND", message: "User is not a member of this organization" });
  course360LaunchTenantIdentityPolicy(actor, target, orgId, authority.targetMemberships, schools.some(row => row.ownerId === targetId), operation);
  return { actor, target, ...authority };
}

/** Branding-link consent must not rely on pretransaction source/recipient
 * authority either. Discovery fields are hints, revalidated after locks. */
export async function course360LaunchCorrectiveAcceptLink(tx: Course360AuthDb, actorId: number, candidate: typeof orgLinks.$inferSelect) {
  const locked = await course360LaunchCorrectiveLockUsers(tx, [actorId, candidate.initiatedByUserId]);
  const schools = new Map<number, typeof organizations.$inferSelect>();
  for (const id of [...new Set([candidate.primaryOrgId, candidate.linkedOrgId])].sort((a, b) => a - b)) {
    const [org] = await tx.select().from(organizations).where(eq(organizations.id, id)).limit(1).for("update");
    if (!org?.isActive) throw new TRPCError({ code: "FORBIDDEN", message: "Active school authority is required to accept this link." });
    schools.set(id, org);
  }
  const memberships = new Map<number, Array<typeof orgMembers.$inferSelect>>();
  for (const id of [...locked.keys()].sort((a, b) => a - b)) memberships.set(id, await tx.select().from(orgMembers).where(eq(orgMembers.userId, id)).orderBy(asc(orgMembers.id)).for("update"));
  const recipientOrg = schools.get(candidate.linkedOrgId)!;
  const recipientMembership = memberships.get(actorId)!.find(row => row.orgId === recipientOrg.id);
  if (recipientOrg.ownerId !== actorId && !course360LaunchTenantAdminRoles.includes(recipientMembership?.role ?? "")) throw new TRPCError({ code: "FORBIDDEN", message: "The invitation recipient must own or administer the exact target organization." });
  const inviter = locked.get(candidate.initiatedByUserId)!;
  const inviterMembership = memberships.get(inviter.id)!.find(row => row.orgId === candidate.primaryOrgId);
  if (!course360LaunchTenantPlatform(inviter.role) && !course360LaunchTenantAdminRoles.includes(inviterMembership?.role ?? "")) throw new TRPCError({ code: "FORBIDDEN", message: "Source exact admin denied: current school authority is required." });
  const [link] = await tx.select().from(orgLinks).where(eq(orgLinks.id, candidate.id)).limit(1).for("update");
  if (!link || link.status !== "pending" || link.primaryOrgId !== candidate.primaryOrgId || link.linkedOrgId !== candidate.linkedOrgId || link.initiatedByUserId !== inviter.id || link.inviteToken !== candidate.inviteToken || link.inviteTokenExpiry <= new Date()) throw new TRPCError({ code: "CONFLICT", message: "This invitation has already changed or expired. Refresh the link list." });
  const recipient = /^sha256:r([1-9][0-9]*):[a-f0-9]{64}$/.exec(link.inviteToken);
  if (recipient && Number(recipient[1]) !== actorId) throw new TRPCError({ code: "FORBIDDEN", message: "Sign in as the invitation recipient to accept this link." });
  const result = await tx.update(orgLinks).set({ status: "accepted", acceptedByUserId: actorId }).where(and(eq(orgLinks.id, link.id), eq(orgLinks.status, "pending"), eq(orgLinks.inviteToken, link.inviteToken), gt(orgLinks.inviteTokenExpiry, new Date())));
  if (Number((result as any)[0]?.affectedRows ?? 0) !== 1) throw new TRPCError({ code: "CONFLICT", message: "This invitation has already changed or expired. Refresh the link list." });
  return { ok: true };
}
