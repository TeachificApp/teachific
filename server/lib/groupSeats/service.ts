/**
 * Group seats service (ported from ultrasound-app lmsTeamManagerRouter +
 * acceptGroupInvite + createFreeGroup, rebuilt per school).
 *
 * Course access rule: an active seat gives the seat holder a full enrollment
 * in each of the group's courses. Those enrollments are tagged with
 * source = "course360_group:<groupId>" so revoking a seat only removes access
 * the group gave, never access the person bought or was given another way.
 */
import { randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import {
  groupMembers,
  groups as legacyGroups,
  lmsCourses,
  lmsEnrollments,
  orgMembers,
  orgSubscriptions,
  organizations,
  users,
} from "../../../drizzle/schema";
import { getEffectiveSubscriptionPlan } from "../../../shared/subscriptionEntitlement";
import { GROUP_SEATS_UPGRADE_MESSAGE, planIncludesGroupSeats } from "../../../shared/groupSeatsPlan";
import { getOrgBaseUrl } from "../orgUrl";
import {
  GROUP_SEAT_TABLE_DDL,
  course360GroupCourses,
  course360GroupManagers,
  course360Groups,
  course360GroupSeats,
  type Course360Group,
} from "./tables";

type Db = any;

// ─── Schema ──────────────────────────────────────────────────────────────────
let ensured: Promise<void> | null = null;
export function ensureGroupSeatTables(db: Db): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      for (const ddl of GROUP_SEAT_TABLE_DDL) await db.execute(sql.raw(ddl));
      await importLegacyGroups(db).catch((error) => {
        console.error("[GroupSeats] Legacy group import skipped:", error instanceof Error ? error.message : error);
      });
    })().catch((error) => {
      ensured = null;
      throw error;
    });
  }
  return ensured;
}
export function resetGroupSeatTablesForTests() { ensured = null; }

// ─── Small helpers ───────────────────────────────────────────────────────────
export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const newInviteToken = () => randomBytes(32).toString("hex");
export const groupEnrollmentSource = (groupId: number) => `course360_group:${groupId}`;
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));

/** Seats that count against the group's seat limit. */
export function usedSeatCount(seats: Array<{ status: string }>) {
  return seats.filter((seat) => seat.status !== "revoked").length;
}

function isPlatformAdministrator(role: string | null | undefined) {
  return role === "site_owner" || role === "site_admin" || role === "admin";
}

// ─── Plan gate (Pro and above) ───────────────────────────────────────────────
export async function schoolHasGroupSeats(db: Db, orgId: number, role?: string | null): Promise<boolean> {
  if (isPlatformAdministrator(role)) return true;
  const [subscription] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status, subscription ?? null);
  return planIncludesGroupSeats(plan);
}
/** Public pages check the school's own plan; a visitor's role never unlocks it. */
export async function schoolPlanHasGroupSeats(db: Db, orgId: number) {
  return schoolHasGroupSeats(db, orgId, null);
}
export async function assertSchoolHasGroupSeats(db: Db, orgId: number, role?: string | null) {
  if (!(await schoolHasGroupSeats(db, orgId, role))) {
    throw new TRPCError({ code: "FORBIDDEN", message: GROUP_SEATS_UPGRADE_MESSAGE });
  }
}

// ─── School info / email ─────────────────────────────────────────────────────
export async function getSchool(db: Db, orgId: number) {
  const [org] = await db.select({
    id: organizations.id, name: organizations.name, slug: organizations.slug,
    customDomain: organizations.customDomain, domainVerificationStatus: organizations.domainVerificationStatus,
  }).from(organizations).where(eq(organizations.id, orgId)).limit(1);
  if (!org) throw new TRPCError({ code: "NOT_FOUND", message: "School not found" });
  const baseUrl = (getOrgBaseUrl(org.slug, org.customDomain, org.domainVerificationStatus) || "https://course360.app").replace(/\/$/, "");
  return { ...org, baseUrl };
}

export async function sendGroupEmail(orgId: number, to: { email: string; name?: string | null }, subject: string, heading: string, paragraphs: string[], button?: { label: string; url: string }) {
  try {
    const { sendEmailViaOrg } = await import("../../_core/email");
    const body = [
      `<h2 style="margin:0 0 12px;font-family:Arial,sans-serif;color:#111827">${escapeHtml(heading)}</h2>`,
      ...paragraphs.map((p) => `<p style="font-family:Arial,sans-serif;color:#374151;line-height:1.5">${p}</p>`),
      button ? `<p style="margin:24px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#189aa1;color:#fff;padding:10px 22px;border-radius:6px;text-decoration:none;font-weight:600;font-family:Arial,sans-serif">${escapeHtml(button.label)}</a></p>` : "",
      button ? `<p style="font-family:Arial,sans-serif;color:#6b7280;font-size:12px">Or open this link: ${escapeHtml(button.url)}</p>` : "",
    ].join("\n");
    return await sendEmailViaOrg({ to: { email: to.email, name: to.name ?? to.email }, subject, htmlBody: body }, orgId);
  } catch (error) {
    console.error("[GroupSeats] Email failed:", error instanceof Error ? error.message : error);
    return false;
  }
}

export async function sendSeatInviteEmail(db: Db, group: Course360Group, seat: { email: string; memberName?: string | null; inviteToken: string | null }) {
  if (!seat.inviteToken) return false;
  const school = await getSchool(db, group.orgId);
  const courses = await getGroupCourses(db, group);
  const courseLine = courses.length
    ? `Your seat includes: <strong>${courses.map((c: any) => escapeHtml(c.title)).join(", ")}</strong>.`
    : "Your group admin will add courses to your seat.";
  return sendGroupEmail(group.orgId, { email: seat.email, name: seat.memberName }, `You've been given a seat in ${group.name}`, `You're invited to join ${group.name}`, [
    `${escapeHtml(school.name)} has reserved a seat for you in the group <strong>${escapeHtml(group.name)}</strong>.`,
    courseLine,
    "Sign in or create an account with this email address to accept your seat.",
  ], { label: "Accept my seat", url: `${school.baseUrl}/group-invite?token=${encodeURIComponent(seat.inviteToken)}` });
}

export async function sendManagerInviteEmail(db: Db, group: Course360Group, manager: { email: string; managerName?: string | null; inviteToken: string | null }) {
  const school = await getSchool(db, group.orgId);
  const url = manager.inviteToken
    ? `${school.baseUrl}/group-invite?token=${encodeURIComponent(manager.inviteToken)}`
    : `${school.baseUrl}/my-team`;
  return sendGroupEmail(group.orgId, { email: manager.email, name: manager.managerName }, `You're a group admin for ${group.name}`, "You're now a group admin", [
    `You've been added as a group admin for <strong>${escapeHtml(group.name)}</strong> at ${escapeHtml(school.name)}.`,
    "As a group admin you can hand out seats, resend invites, take seats back and follow your group's progress.",
  ], { label: "Go to My Team", url });
}

// ─── Membership ──────────────────────────────────────────────────────────────
/** Adds the person to the school as a learner if they aren't in it yet. Never changes an existing role. */
export async function ensureSchoolMembership(db: Db, orgId: number, userId: number, subRole: "group_member" | "group_manager") {
  const [existing] = await db.select().from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId))).limit(1);
  if (existing) {
    if (subRole === "group_manager" && existing.role === "member" && (existing.memberSubRole ?? "basic_member") !== "group_manager") {
      await db.update(orgMembers).set({ memberSubRole: "group_manager" }).where(eq(orgMembers.id, existing.id));
    }
    return;
  }
  const { addOrgMember } = await import("../../db");
  await addOrgMember(orgId, userId, "member", undefined, subRole);
}

// ─── Courses ─────────────────────────────────────────────────────────────────
export async function getGroupCourses(db: Db, group: Pick<Course360Group, "id" | "orgId">) {
  const rows = await db.select({ id: lmsCourses.id, title: lmsCourses.title, slug: lmsCourses.slug, status: lmsCourses.status })
    .from(course360GroupCourses)
    .innerJoin(lmsCourses, and(eq(lmsCourses.id, course360GroupCourses.courseId), eq(lmsCourses.orgId, group.orgId)))
    .where(and(eq(course360GroupCourses.groupId, group.id), eq(course360GroupCourses.orgId, group.orgId)));
  return rows as Array<{ id: number; title: string; slug: string; status: string }>;
}

export async function assertSchoolCourses(db: Db, orgId: number, courseIds: number[]) {
  const unique = [...new Set(courseIds)];
  if (!unique.length) return unique;
  const rows = await db.select({ id: lmsCourses.id }).from(lmsCourses).where(and(eq(lmsCourses.orgId, orgId), inArray(lmsCourses.id, unique)));
  if (rows.length !== unique.length) throw new TRPCError({ code: "FORBIDDEN", message: "Group courses must belong to this school." });
  return unique;
}

// ─── Team purchase state ─────────────────────────────────────────────────────
/**
 * A group made by a team purchase follows the buyer's purchase: refunds,
 * disputes and ended subscriptions pause every seat; a renewal moves the
 * seats' paid-through date along with the buyer's.
 */
export async function teamPurchaseAccess(db: Db, group: Course360Group): Promise<{ active: boolean; cutoff: Date | null } | null> {
  if (group.source !== "team_purchase" || !group.purchaseId) return null;
  const { course360EntitlementSources } = await import("../course360HostedCheckoutTables");
  const { hostedSourceAccess } = await import("../course360HostedCheckoutEntitlements");
  const rows = await db.select().from(course360EntitlementSources).where(and(
    eq(course360EntitlementSources.purchaseId, group.purchaseId),
    eq(course360EntitlementSources.orgId, group.orgId),
    eq(course360EntitlementSources.family, "course"),
  ));
  if (!rows.length) return { active: true, cutoff: null };
  const live = rows.filter((row: any) => hostedSourceAccess(row));
  if (!live.length) return { active: false, cutoff: null };
  const unlimited = live.some((row: any) => row.cutoff == null);
  const cutoff = unlimited ? null : new Date(Math.max(...live.map((row: any) => new Date(row.cutoff).getTime())));
  return { active: true, cutoff };
}

// ─── Seat access ─────────────────────────────────────────────────────────────
/** True when the person also bought this course (an active checkout source), so the row must stay. */
async function hasIndependentCourseAccess(db: Db, orgId: number, userId: number, courseId: number) {
  try {
    const { course360EntitlementSources } = await import("../course360HostedCheckoutTables");
    const { hostedSourceAccess } = await import("../course360HostedCheckoutEntitlements");
    const rows = await db.select().from(course360EntitlementSources).where(and(
      eq(course360EntitlementSources.orgId, orgId), eq(course360EntitlementSources.userId, userId),
      eq(course360EntitlementSources.family, "course"), eq(course360EntitlementSources.resourceId, courseId),
    ));
    return rows.some((row: any) => hostedSourceAccess(row));
  } catch {
    return false;
  }
}

/** Gives one seat holder full access to the given group courses. */
export async function grantSeatAccess(db: Db, group: Course360Group, userId: number, courseIds?: number[], cutoff?: Date | null) {
  if (group.status !== "active") return;
  const ids = courseIds ?? (await getGroupCourses(db, group)).map((c) => c.id);
  if (!ids.length) return;
  const purchase = cutoff !== undefined ? { active: true, cutoff } : await teamPurchaseAccess(db, group);
  if (purchase && !purchase.active) return;
  const accessExpiresAt = purchase?.cutoff ?? null;
  const source = groupEnrollmentSource(group.id);
  for (const courseId of ids) {
    const [row] = await db.select().from(lmsEnrollments).where(and(
      eq(lmsEnrollments.orgId, group.orgId), eq(lmsEnrollments.userId, userId), eq(lmsEnrollments.courseId, courseId),
    )).limit(1);
    if (!row) {
      await db.insert(lmsEnrollments).values({ orgId: group.orgId, userId, courseId, status: "active", enrollmentType: "full", source, accessExpiresAt });
      continue;
    }
    const expired = row.accessExpiresAt && new Date(row.accessExpiresAt).getTime() <= Date.now();
    const hasAccess = row.enrollmentType === "full" && ["active", "completed"].includes(row.status) && !expired;
    if (row.source === source) {
      // Our own row: keep it in step with the group (re-activation, new paid-through date).
      await db.update(lmsEnrollments).set({ status: row.status === "completed" ? "completed" : "active", enrollmentType: "full", accessExpiresAt })
        .where(and(eq(lmsEnrollments.id, row.id), eq(lmsEnrollments.orgId, group.orgId)));
    } else if (!hasAccess) {
      await db.update(lmsEnrollments).set({ status: row.status === "completed" ? "completed" : "active", enrollmentType: "full", source, accessExpiresAt })
        .where(and(eq(lmsEnrollments.id, row.id), eq(lmsEnrollments.orgId, group.orgId)));
    }
    // Access the person already had from elsewhere stays exactly as it is.
  }
}

/** Takes back only the access this group gave. */
export async function removeSeatAccess(db: Db, group: Pick<Course360Group, "id" | "orgId">, userId: number, courseIds?: number[], status: "cancelled" | "suspended" = "cancelled") {
  const source = groupEnrollmentSource(group.id);
  const rows = await db.select().from(lmsEnrollments).where(and(
    eq(lmsEnrollments.orgId, group.orgId), eq(lmsEnrollments.userId, userId), eq(lmsEnrollments.source, source),
    ...(courseIds ? [courseIds.length ? inArray(lmsEnrollments.courseId, courseIds) : sql`1 = 0`] : []),
  ));
  for (const row of rows) {
    if (await hasIndependentCourseAccess(db, group.orgId, userId, row.courseId)) continue;
    await db.update(lmsEnrollments).set({ status }).where(and(eq(lmsEnrollments.id, row.id), eq(lmsEnrollments.orgId, group.orgId)));
  }
}

export async function activeSeatHolders(db: Db, group: Pick<Course360Group, "id" | "orgId">) {
  const seats = await db.select().from(course360GroupSeats).where(and(
    eq(course360GroupSeats.groupId, group.id), eq(course360GroupSeats.orgId, group.orgId), eq(course360GroupSeats.status, "active"),
  ));
  return seats.filter((seat: any) => seat.userId);
}

/** Re-applies course access for every active seat (after courses or status change). */
export async function syncGroupAccess(db: Db, group: Course360Group) {
  const holders = await activeSeatHolders(db, group);
  const purchase = await teamPurchaseAccess(db, group);
  let current = group;
  if (purchase) {
    if (!purchase.active && group.status === "active") {
      await db.update(course360Groups).set({ status: "payment_hold" }).where(eq(course360Groups.id, group.id));
      current = { ...group, status: "payment_hold" };
    } else if (purchase.active && group.status === "payment_hold") {
      await db.update(course360Groups).set({ status: "active" }).where(eq(course360Groups.id, group.id));
      current = { ...group, status: "active" };
    }
  }
  for (const seat of holders) {
    if (seat.isPurchaser) continue; // the buyer's own access follows their purchase directly
    if (current.status === "active") await grantSeatAccess(db, current, seat.userId, undefined, purchase ? purchase.cutoff : null);
    else await removeSeatAccess(db, current, seat.userId, undefined, "suspended");
  }
  return current;
}

// ─── Seat acceptance ─────────────────────────────────────────────────────────
export async function activateSeat(db: Db, group: Course360Group, seat: any, user: { id: number; name?: string | null }) {
  await ensureSchoolMembership(db, group.orgId, user.id, "group_member");
  await db.update(course360GroupSeats).set({
    status: "active", userId: user.id, acceptedAt: new Date(), inviteToken: null,
    memberName: seat.memberName ?? user.name ?? null,
  }).where(and(eq(course360GroupSeats.id, seat.id), eq(course360GroupSeats.orgId, group.orgId)));
  await grantSeatAccess(db, group, user.id);
}

export async function activateManager(db: Db, group: Course360Group, manager: any, user: { id: number; name?: string | null }) {
  await ensureSchoolMembership(db, group.orgId, user.id, "group_manager");
  await db.update(course360GroupManagers).set({
    status: "active", userId: user.id, acceptedAt: new Date(), inviteToken: null,
    managerName: manager.managerName ?? user.name ?? null,
  }).where(and(eq(course360GroupManagers.id, manager.id), eq(course360GroupManagers.orgId, group.orgId)));
}

/** Pending manager invites become active once the invited person signs in with that email. */
export async function claimPendingManagerInvites(db: Db, user: { id: number; email?: string | null; name?: string | null }) {
  if (!user.email) return;
  const pending = await db.select().from(course360GroupManagers).where(and(
    eq(course360GroupManagers.email, normalizeEmail(user.email)), eq(course360GroupManagers.status, "pending"),
  ));
  for (const manager of pending) {
    const [group] = await db.select().from(course360Groups).where(and(eq(course360Groups.id, manager.groupId), eq(course360Groups.orgId, manager.orgId))).limit(1);
    if (group) await activateManager(db, group, manager, user);
  }
}

// ─── Team purchase → group ───────────────────────────────────────────────────
/**
 * Turns a completed multi-seat course purchase into a group: the buyer
 * becomes its group admin and holds one of the seats; the rest are theirs to
 * hand out. Safe to call more than once for the same purchase.
 */
export async function provisionTeamPurchaseGroup(db: Db, purchase: { id: string; orgId: number; userId: number; contentType: string; contentId: number; seats: number }) {
  if (purchase.contentType !== "course" || !(purchase.seats > 1)) return null;
  await ensureGroupSeatTables(db);
  const [existing] = await db.select().from(course360Groups).where(eq(course360Groups.purchaseId, purchase.id)).limit(1);
  if (existing) return existing;
  const [course] = await db.select({ id: lmsCourses.id, title: lmsCourses.title }).from(lmsCourses)
    .where(and(eq(lmsCourses.id, purchase.contentId), eq(lmsCourses.orgId, purchase.orgId))).limit(1);
  const [buyer] = await db.select({ id: users.id, email: users.email, name: users.name }).from(users).where(eq(users.id, purchase.userId)).limit(1);
  if (!course || !buyer?.email) return null;
  try {
    await db.insert(course360Groups).values({
      orgId: purchase.orgId,
      name: `${buyer.name?.trim() || buyer.email}'s team — ${course.title}`.slice(0, 255),
      contactEmail: normalizeEmail(buyer.email),
      seats: purchase.seats,
      status: "active",
      source: "team_purchase",
      purchaseId: purchase.id,
      createdByUserId: buyer.id,
    });
  } catch (error: any) {
    if (!/duplicate/i.test(error?.message ?? "")) throw error; // another worker made it first
  }
  const [group] = await db.select().from(course360Groups).where(eq(course360Groups.purchaseId, purchase.id)).limit(1);
  if (!group) return null;
  await db.insert(course360GroupCourses).values({ orgId: group.orgId, groupId: group.id, courseId: course.id }).onDuplicateKeyUpdate({ set: { courseId: course.id } });
  const [hasManager] = await db.select({ id: course360GroupManagers.id }).from(course360GroupManagers).where(eq(course360GroupManagers.groupId, group.id)).limit(1);
  if (!hasManager) {
    await db.insert(course360GroupManagers).values({ orgId: group.orgId, groupId: group.id, email: normalizeEmail(buyer.email), managerName: buyer.name ?? null, userId: buyer.id, status: "active", acceptedAt: new Date() });
    await db.insert(course360GroupSeats).values({ orgId: group.orgId, groupId: group.id, email: normalizeEmail(buyer.email), memberName: buyer.name ?? null, userId: buyer.id, status: "active", isPurchaser: true, acceptedAt: new Date() });
    await ensureSchoolMembership(db, group.orgId, buyer.id, "group_manager").catch(() => {});
    const school = await getSchool(db, group.orgId);
    await sendGroupEmail(group.orgId, { email: buyer.email, name: buyer.name }, `Your team seats for ${course.title} are ready`, "Your team is ready", [
      `Thanks for buying ${purchase.seats} seats for <strong>${escapeHtml(course.title)}</strong>. One seat is yours; you can hand out the other ${purchase.seats - 1} from My Team.`,
    ], { label: "Hand out seats", url: `${school.baseUrl}/my-team` });
  }
  return group;
}

/** Catches up any team purchase whose group wasn't made at checkout time. */
export async function provisionMissingTeamGroupsForUser(db: Db, userId: number) {
  const { course360HostedCheckoutPurchases: course360HostedPurchases } = await import("../course360HostedCheckout");
  const rows = await db.select().from(course360HostedPurchases).where(and(
    eq(course360HostedPurchases.userId, userId),
    eq(course360HostedPurchases.contentType, "course"),
    eq(course360HostedPurchases.status, "completed"),
    sql`${course360HostedPurchases.seats} > 1`,
  ));
  for (const purchase of rows) {
    await provisionTeamPurchaseGroup(db, purchase).catch((error) => {
      console.error("[GroupSeats] Team group catch-up failed:", error instanceof Error ? error.message : error);
    });
  }
}

/** Scheduler: keep team-purchase groups in step with their purchases. */
export async function syncTeamPurchaseGroups(db: Db, limit = 200) {
  await ensureGroupSeatTables(db);
  const rows = await db.select().from(course360Groups).where(and(eq(course360Groups.source, "team_purchase"), ne(course360Groups.status, "declined"))).limit(limit);
  for (const group of rows) {
    await syncGroupAccess(db, group).catch((error) => {
      console.error(`[GroupSeats] Sync of group ${group.id} failed:`, error instanceof Error ? error.message : error);
    });
  }
  return rows.length;
}

// ─── One-time copy of the older Members → Groups data ───────────────────────
async function importLegacyGroups(db: Db) {
  const legacy = await db.select().from(legacyGroups);
  for (const old of legacy) {
    const [already] = await db.select({ id: course360Groups.id }).from(course360Groups).where(eq(course360Groups.legacyGroupId, old.id)).limit(1);
    if (already) continue;
    await db.insert(course360Groups).values({
      orgId: old.orgId, name: old.name, contactEmail: old.managerEmail ? normalizeEmail(old.managerEmail) : null,
      contactPhone: old.managerPhone ?? null, notes: old.notes ?? null, seats: Math.max(1, old.seats ?? 1),
      status: "active", source: "legacy_import", legacyGroupId: old.id,
    });
    const [group] = await db.select().from(course360Groups).where(eq(course360Groups.legacyGroupId, old.id)).limit(1);
    if (!group) continue;
    if (old.managerEmail) {
      const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, old.managerEmail)).limit(1);
      await db.insert(course360GroupManagers).values({
        orgId: group.orgId, groupId: group.id, email: normalizeEmail(old.managerEmail), managerName: old.managerName ?? null,
        userId: user?.id ?? old.managerId ?? null, status: user || old.managerId ? "active" : "pending",
        inviteToken: user || old.managerId ? null : newInviteToken(),
      });
    }
    const members = await db.select().from(groupMembers).where(eq(groupMembers.groupId, old.id));
    for (const member of members) {
      if (member.status === "removed") continue;
      await db.insert(course360GroupSeats).values({
        orgId: group.orgId, groupId: group.id, email: normalizeEmail(member.email), memberName: member.name ?? null,
        userId: member.userId ?? null, status: member.status === "active" && member.userId ? "active" : "pending",
        inviteToken: member.status === "active" && member.userId ? null : newInviteToken(),
        acceptedAt: member.status === "active" && member.userId ? new Date() : null,
      });
    }
  }
}
