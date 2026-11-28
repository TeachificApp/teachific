import { randomBytes, createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb, getUserById } from "../db";
import { orgMembers, userActivityLogs } from "../../drizzle/schema";
import { sendEmailViaOrg } from "../_core/email";
import { getOrgBaseUrl } from "./orgUrl";
import { course360LaunchTenantExactAdmin, course360LaunchTenantPlatform, type Course360LaunchTenantActor } from "./course360LaunchTenantSecurity";
import { course360LaunchCorrectiveLockUsers, course360LaunchCorrectiveSchoolAuthority } from "./course360LaunchCorrectiveSecurity";
const PENDING = "course360_member_invitation";
const ACCEPTED = "course360_member_invitation_accepted";
const digestPath = (raw: string) => `course360-member-invite:${createHash("sha256").update(raw).digest("hex")}`;
const escaped = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));

type Invitation = { orgId: number; invitedBy: number; role: "org_super_admin" | "org_admin" | "member" | "user"; memberSubRole?: "basic_member" | "instructor" | "group_manager" | "group_member"; expiresAt: number };
function invitationMetadata(value: unknown): Invitation {
  let metadata: Invitation;
  try { metadata = (typeof value === "string" ? JSON.parse(value) : value) as Invitation; }
  catch { throw new TRPCError({ code: "BAD_REQUEST", message: "The invitation is invalid. Ask the school administrator for a new invitation." }); }
  if (!metadata || !Number.isInteger(metadata.orgId) || metadata.orgId <= 0 || !Number.isInteger(metadata.invitedBy) || metadata.invitedBy <= 0 || !Number.isFinite(metadata.expiresAt) || metadata.expiresAt <= Date.now() || !["org_super_admin", "org_admin", "member", "user"].includes(metadata.role) || (metadata.memberSubRole !== undefined && !["basic_member", "instructor", "group_manager", "group_member"].includes(metadata.memberSubRole))) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "The invitation has expired or is invalid. Ask the school administrator for a new invitation." });
  }
  return metadata;
}
function superAdminAuthority(role: Invitation["role"], inviter: Course360LaunchTenantActor, membershipRole?: string) {
  if (role === "org_super_admin" && !course360LaunchTenantPlatform(inviter.role) && membershipRole !== "org_super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "The inviting administrator no longer has super admin authority." });
}

/** An existing identity is never attached or modified merely because an admin knows its email. */
export async function course360LaunchTenantInviteExisting(actor: Course360LaunchTenantActor, input: {
  orgId: number; userId: number; role: Invitation["role"]; memberSubRole?: Invitation["memberSubRole"];
}) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const raw = randomBytes(32).toString("hex");
  const result = await db.transaction(async tx => {
    const locked = await course360LaunchCorrectiveLockUsers(tx, [actor.id, input.userId]);
    const inviter = locked.get(actor.id)!, target = locked.get(input.userId)!;
    const authority = await course360LaunchCorrectiveSchoolAuthority(tx, inviter, input.orgId, target.id);
    superAdminAuthority(input.role, inviter, authority.callerMembership?.role);
    if (!target.email) throw new TRPCError({ code: "BAD_REQUEST", message: "An existing identity with an email address is required." });
    if (authority.targetMemberships.some(row => row.orgId === input.orgId)) return { org: authority.org, target, invitationPending: false };
    const metadata: Invitation = { orgId: input.orgId, invitedBy: inviter.id, role: input.role, memberSubRole: input.memberSubRole, expiresAt: Date.now() + 7 * 86400000 };
    await tx.insert(userActivityLogs).values({ userId: target.id, eventType: PENDING, path: digestPath(raw), description: "School membership invitation awaiting identity-owner consent", metadata });
    return { org: authority.org, target, invitationPending: true };
  });
  const { org, target } = result;
  if (!result.invitationPending) return { success: true, invitationPending: false, userId: target.id };
  const url = `${getOrgBaseUrl(org.slug, org.customDomain, org.domainVerificationStatus)}/dashboard?schoolInvitation=${encodeURIComponent(raw)}`;
  const sent = await sendEmailViaOrg({
    to: { name: target.name || "Member", email: target.email! },
    subject: `Invitation to join ${org.name}`,
    htmlBody: `<p>You have been invited to join ${escaped(org.name)}. Your existing email and password will not change, and your other schools will remain separate.</p><p><a href="${escaped(url)}">Sign in and review your school invitation</a></p><p>Accept only if you recognize this school. This invitation expires in seven days.</p>`,
  }, input.orgId);
  if (!sent) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The invitation was saved but email delivery failed. Check this school's email settings and send the invitation again. No membership or password was changed." });
  return { success: true, invitationPending: true, userId: target.id };
}

/** Exact signed-in verified recipient consent; locks and CAS prevent replay or role overwrite. */
export async function course360LaunchTenantAcceptInvitation(actor: Course360LaunchTenantActor, raw: string) {
  if (!/^[a-f0-9]{64}$/.test(raw)) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid school invitation." });
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  // Discovery only: no authority is taken from this potentially stale read. It
  // identifies every user to lock in numeric order, avoiding reciprocal-invite
  // deadlocks. The exact invitation is read again under all mutation locks.
  const predicate = and(eq(userActivityLogs.userId, actor.id), eq(userActivityLogs.eventType, PENDING), eq(userActivityLogs.path, digestPath(raw)));
  const [candidate] = await db.select().from(userActivityLogs).where(predicate).limit(1);
  if (!candidate) throw new TRPCError({ code: "NOT_FOUND", message: "The invitation is unavailable or has already been accepted." });
  const hint = invitationMetadata(candidate.metadata);
  return db.transaction(async tx => {
    const locked = await course360LaunchCorrectiveLockUsers(tx, [actor.id, hint.invitedBy]);
    const recipient = locked.get(actor.id)!, inviter = locked.get(hint.invitedBy)!;
    if (!recipient.emailVerified) throw new TRPCError({ code: "FORBIDDEN", message: "Verify your own email address before accepting a school invitation." });
    const authority = await course360LaunchCorrectiveSchoolAuthority(tx, inviter, hint.orgId, recipient.id);
    const [invite] = await tx.select().from(userActivityLogs).where(predicate).limit(1).for("update");
    if (!invite) throw new TRPCError({ code: "NOT_FOUND", message: "The invitation is unavailable or has already been accepted." });
    const metadata = invitationMetadata(invite.metadata);
    if (metadata.orgId !== hint.orgId || metadata.invitedBy !== hint.invitedBy) throw new TRPCError({ code: "CONFLICT", message: "The invitation has changed. Refresh and try again." });
    superAdminAuthority(metadata.role, inviter, authority.callerMembership?.role);
    const consumed = await tx.update(userActivityLogs).set({ eventType: ACCEPTED, description: "School membership invitation accepted by identity owner" }).where(and(eq(userActivityLogs.id, invite.id), eq(userActivityLogs.eventType, PENDING), eq(userActivityLogs.userId, actor.id), eq(userActivityLogs.path, digestPath(raw))));
    if (Number((consumed as any)[0]?.affectedRows ?? 0) !== 1) throw new TRPCError({ code: "CONFLICT", message: "The invitation has changed. Refresh and try again." });
    const existing = authority.targetMemberships.find(row => row.orgId === metadata.orgId);
    if (!existing) await tx.insert(orgMembers).values({ orgId: metadata.orgId, userId: actor.id, role: metadata.role, invitedBy: metadata.invitedBy, memberSubRole: metadata.memberSubRole ?? "basic_member" });
    // No global role/password/email modification, auto-login, or paid grant.
    return { success: true, orgId: metadata.orgId, membershipCreated: !existing };
  });
}

export async function course360LaunchTenantReviewInvitation(actor: Course360LaunchTenantActor, raw: string) {
  if (!/^[a-f0-9]{64}$/.test(raw)) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid school invitation." });
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [invite] = await db.select().from(userActivityLogs).where(and(eq(userActivityLogs.userId, actor.id), eq(userActivityLogs.eventType, PENDING), eq(userActivityLogs.path, digestPath(raw)))).limit(1);
  if (!invite) throw new TRPCError({ code: "NOT_FOUND", message: "The invitation is unavailable or has already been accepted." });
  const metadata = invitationMetadata(invite.metadata);
  const inviter = await getUserById(metadata.invitedBy);
  if (!inviter) throw new TRPCError({ code: "FORBIDDEN", message: "The inviting administrator is unavailable." });
  const org = await course360LaunchTenantExactAdmin(inviter, metadata.orgId);
  return { orgId: org.id, schoolName: org.name, schoolSlug: org.slug, schoolLogoUrl: org.logoUrl, role: metadata.role, expiresAt: metadata.expiresAt, requiresVerifiedEmail: true, changesExistingCredentials: false };
}
