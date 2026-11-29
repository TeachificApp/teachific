import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { organizations, orgMembers, users } from "../../drizzle/schema";
import type { Course360AuthDb } from "./course360LaunchAuth";
import { course360LaunchCorrectiveLockUsers, course360LaunchCorrectiveSchoolAuthority } from "./course360LaunchCorrectiveSecurity";
import { course360LaunchTenantOwnerGuard, course360LaunchTenantPlatform } from "./course360LaunchTenantSecurity";

/** Same corrective order/current-read contract, lock before limit remains a
 * Drizzle query chain rather than depending on a Promise returned by fixtures. */
export async function course360LaunchContinuationLockIdentities(tx: Course360AuthDb, ids: number[]) {
  const locked = new Map<number, typeof users.$inferSelect>();
  for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
    const [user] = await tx.select().from(users).where(eq(users.id, id)).for("update").limit(1);
    if (!user) throw new Error("Normal authenticated, verified account identity unavailable");
    locked.set(id, user);
  }
  return locked;
}

export type Course360ImportProvider = "thinkific" | "teachable" | "kajabi";
/** Immutable provider + school + external identity; email is not attachment proof. */
export function course360LaunchContinuationImportKey(provider: Course360ImportProvider, orgId: number, externalId: string | number) {
  if (!Number.isSafeInteger(orgId) || orgId <= 0 || !/^[A-Za-z0-9-]+$/.test(String(externalId))) throw new TRPCError({ code: "BAD_REQUEST", message: "Valid school/provider identity required" });
  return `import_${createHash("sha256").update(`${provider}:${orgId}:${externalId}`).digest("hex").slice(0, 56)}`;
}
export async function course360LaunchContinuationImportLookup(db: Course360AuthDb, provider: Course360ImportProvider, orgId: number, externalId: string | number) {
  const key = course360LaunchContinuationImportKey(provider, orgId, externalId);
  const candidates = await db.select().from(users).where(or(eq(users.openId, key), sql`${users.openId} LIKE ${`${provider}_${externalId}_%`}`));
  const scoped = [];
  for (const user of candidates) {
    // SQL LIKE underscores are wildcards: accept only the exact former format.
    if (user.openId !== key && !new RegExp(`^${provider}_${externalId}_[0-9]+$`).test(user.openId)) continue;
    if (user.loginMethod !== `${provider}_import`) continue;
    const [member] = await db.select().from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, user.id))).limit(1);
    if (member) scoped.push(user);
  }
  if (scoped.length > 1) throw new TRPCError({ code: "CONFLICT", message: "Ambiguous imported identity requires reviewed reconciliation" });
  return { key, user: scoped[0], candidates };
}
export async function course360LaunchContinuationImportUser(db: Course360AuthDb, input: { actorId: number; orgId: number; provider: Course360ImportProvider; externalId: string | number; email: string; name: string }) {
  const email = input.email.trim().toLowerCase();
  const discovered = await course360LaunchContinuationImportLookup(db, input.provider, input.orgId, input.externalId);
  if (discovered.user && discovered.user.loginMethod !== `${input.provider}_import`) throw new TRPCError({ code: "CONFLICT", message: "Imported identity login binding requires reviewed reconciliation" });
  return db.transaction(async tx => {
    const locked = await course360LaunchCorrectiveLockUsers(tx, [input.actorId, ...(discovered.user ? [discovered.user.id] : [])]);
    const actor = locked.get(input.actorId)!;
    await course360LaunchCorrectiveSchoolAuthority(tx, actor, input.orgId, discovered.user?.id ?? actor.id);
    if (discovered.user) {
      const target = locked.get(discovered.user.id)!;
      if (target.openId !== discovered.user.openId || target.loginMethod !== `${input.provider}_import`) throw new TRPCError({ code: "CONFLICT", message: "Imported identity changed; refresh import" });
      // Removed memberships are never restored by a provider replay.
      const [member] = await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, target.id))).limit(1).for("update");
      if (!member) throw new TRPCError({ code: "CONFLICT", message: "Imported membership was removed; invitation consent is required" });
      return { userId: target.id, created: false };
    }
    const [bound] = await tx.select().from(users).where(eq(users.openId, discovered.key)).limit(1);
    if (bound || discovered.candidates.some(user => user.openId === discovered.key)) throw new TRPCError({ code: "CONFLICT", message: "Imported membership was removed; invitation consent is required" });
    if (discovered.candidates.some(user => new RegExp(`^${input.provider}_${input.externalId}_[0-9]+$`).test(user.openId))) throw new TRPCError({ code: "CONFLICT", message: "Legacy imported identity needs scoped reconciliation; replay cannot restore membership" });
    const [collision] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (collision) throw new TRPCError({ code: "CONFLICT", message: "Existing email cannot be attached by import; use recipient-consented invitation" });
    const [header] = await tx.insert(users).values({ openId: discovered.key, email, name: input.name || email, loginMethod: `${input.provider}_import`, role: "member", emailVerified: false });
    const userId = Number(header.insertId);
    if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error("Import user persistence identity unavailable");
    await tx.insert(orgMembers).values({ orgId: input.orgId, userId, role: "member", invitedBy: actor.id });
    return { userId, created: true };
  });
}

/** Discovery is only a lock set hint. A newly acquired owner/member makes the
 * operation retry rather than locking another identity after school locks. */
export async function course360LaunchContinuationDiscoverSchools(db: Course360AuthDb, orgIds: number[], actorIds: number[] = []) {
  const ids = new Set(actorIds);
  for (const orgId of [...new Set(orgIds)].sort((a, b) => a - b)) {
    const [org] = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1);
    if (org?.ownerId) ids.add(org.ownerId);
    for (const row of await db.select().from(orgMembers).where(eq(orgMembers.orgId, orgId))) ids.add(row.userId);
  }
  return [...ids].sort((a, b) => a - b);
}
export async function course360LaunchContinuationLockSchools(tx: Course360AuthDb, orgIds: number[], identityIds: number[]) {
  const locked = await course360LaunchCorrectiveLockUsers(tx, identityIds);
  const schools = new Map<number, typeof organizations.$inferSelect>();
  for (const id of [...new Set(orgIds)].sort((a, b) => a - b)) {
    const [school] = await tx.select().from(organizations).where(eq(organizations.id, id)).limit(1).for("update");
    if (!school) throw new TRPCError({ code: "NOT_FOUND", message: "Organization not found" });
    if (!locked.has(school.ownerId)) throw new TRPCError({ code: "CONFLICT", message: "School ownership changed; refresh and retry" });
    schools.set(id, school);
  }
  const memberships = [];
  for (const id of [...schools.keys()]) {
    const rows = await tx.select().from(orgMembers).where(eq(orgMembers.orgId, id)).orderBy(asc(orgMembers.id)).for("update");
    if (rows.some(row => !locked.has(row.userId))) throw new TRPCError({ code: "CONFLICT", message: "School membership changed; refresh and retry" });
    memberships.push(...rows);
  }
  return { locked, schools, memberships };
}
export function course360LaunchContinuationPlatformSchoolWriter(actor: typeof users.$inferSelect, targets: Iterable<typeof users.$inferSelect>) {
  if (!course360LaunchTenantPlatform(actor.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Current platform administrator authority required" });
  for (const target of targets) course360LaunchTenantOwnerGuard(actor, target.role);
}
export async function course360LaunchContinuationLeaveSchool(tx: Course360AuthDb, actorId: number, orgId: number) {
  const actor = (await course360LaunchCorrectiveLockUsers(tx, [actorId])).get(actorId)!;
  const [school] = await tx.select().from(organizations).where(eq(organizations.id, orgId)).limit(1).for("update");
  const [member] = await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, actor.id))).limit(1).for("update");
  if (!member) throw new TRPCError({ code: "NOT_FOUND", message: "Membership not found" });
  if (school?.ownerId === actorId || ["org_super_admin", "org_admin"].includes(member.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Org admins cannot self-remove. Transfer ownership first." });
  await tx.delete(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, actorId)));
}
