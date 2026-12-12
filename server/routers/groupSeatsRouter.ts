/**
 * groupSeats router — group management, group admins ("team managers") and
 * group admin sign-up for each school. Ported from ultrasound-app's
 * lmsTeamManagerRouter / lmsEnrollmentAdmin teams / createFreeGroup and
 * rebuilt so every read and write is bound to one school.
 *
 *   admin.*   school administrators of the active school
 *   team.*    active group admins of a group, or that school's administrators
 *   invite.*  people accepting a seat or group-admin invite
 *   signup.*  the public group admin sign-up page on the school's own site
 *
 * Groups are a Pro-and-above feature: creating, approving, handing out seats,
 * adding group admins and signing up all need a Pro or Enterprise school.
 * Existing seats keep their access after a downgrade.
 */
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { getDb, getOrgIdForUserWithFallback, requireOrgAdmin } from "../db";
import { lmsCourses, lmsEnrollments, lmsPricingOptions, orgMembers, users } from "../../drizzle/schema";
import { MAX_GROUP_MANAGERS } from "../../shared/groupSeatsPlan";
import {
  course360GroupCourses,
  course360GroupManagers,
  course360Groups,
  course360GroupSeats,
  course360GroupSignupSettings,
  type Course360Group,
} from "../lib/groupSeats/tables";
import {
  activateManager,
  activateSeat,
  assertSchoolCourses,
  assertSchoolHasGroupSeats,
  claimPendingManagerInvites,
  ensureGroupSeatTables,
  getGroupCourses,
  getSchool,
  grantSeatAccess,
  newInviteToken,
  normalizeEmail,
  provisionMissingTeamGroupsForUser,
  removeSeatAccess,
  schoolHasGroupSeats,
  schoolPlanHasGroupSeats,
  sendGroupEmail,
  sendManagerInviteEmail,
  sendSeatInviteEmail,
  syncGroupAccess,
  teamPurchaseAccess,
  usedSeatCount,
} from "../lib/groupSeats/service";

type Ctx = { user: { id: number; role: string; email?: string | null; name?: string | null }; req?: any };

async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  await ensureGroupSeatTables(db);
  return db;
}

/** The school the administrator is working in (their selected school). */
async function requireAdminSchool(ctx: Ctx) {
  const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Choose a school first." });
  await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
  return orgId;
}

async function loadGroup(db: any, groupId: number, orgId?: number): Promise<Course360Group> {
  const [group] = await db.select().from(course360Groups).where(orgId
    ? and(eq(course360Groups.id, groupId), eq(course360Groups.orgId, orgId))
    : eq(course360Groups.id, groupId)).limit(1);
  if (!group) throw new TRPCError({ code: "NOT_FOUND", message: "Group not found" });
  return group;
}

async function isSchoolAdmin(ctx: Ctx, orgId: number) {
  try {
    await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
    return true;
  } catch {
    return false;
  }
}

/** Group admins of this group, or administrators of the group's school. */
async function requireGroupAccess(db: any, ctx: Ctx, groupId: number) {
  const group = await loadGroup(db, groupId);
  const [manager] = await db.select().from(course360GroupManagers).where(and(
    eq(course360GroupManagers.groupId, group.id), eq(course360GroupManagers.orgId, group.orgId),
    eq(course360GroupManagers.userId, ctx.user.id), eq(course360GroupManagers.status, "active"),
  )).limit(1);
  if (manager) return { group, isAdmin: false };
  // School admins reach a group through their selected school, never across schools.
  const activeOrg = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role).catch(() => null);
  if (activeOrg === group.orgId && await isSchoolAdmin(ctx, group.orgId)) return { group, isAdmin: true };
  throw new TRPCError({ code: "FORBIDDEN", message: "You are not a group admin for this group." });
}

async function groupSummary(db: any, group: Course360Group) {
  const [seats, managers, courses] = await Promise.all([
    db.select().from(course360GroupSeats).where(and(eq(course360GroupSeats.groupId, group.id), eq(course360GroupSeats.orgId, group.orgId))).orderBy(asc(course360GroupSeats.assignedAt)),
    db.select().from(course360GroupManagers).where(and(eq(course360GroupManagers.groupId, group.id), eq(course360GroupManagers.orgId, group.orgId), ne(course360GroupManagers.status, "revoked"))).orderBy(asc(course360GroupManagers.createdAt)),
    getGroupCourses(db, group),
  ]);
  const used = usedSeatCount(seats);
  return {
    ...group,
    courses,
    managers: managers.map((m: any) => ({ id: m.id, email: m.email, name: m.managerName, status: m.status, userId: m.userId, lastInviteSentAt: m.lastInviteSentAt })),
    seatCounts: {
      total: group.seats,
      active: seats.filter((s: any) => s.status === "active").length,
      pending: seats.filter((s: any) => s.status === "pending").length,
      revoked: seats.filter((s: any) => s.status === "revoked").length,
      available: Math.max(0, group.seats - used),
    },
    seatList: seats.map((s: any) => ({
      id: s.id, email: s.email, name: s.memberName, status: s.status, userId: s.userId, isPurchaser: !!s.isPurchaser,
      assignedAt: s.assignedAt, acceptedAt: s.acceptedAt, lastInviteSentAt: s.lastInviteSentAt,
    })),
  };
}

async function memberProgress(db: any, group: Course360Group, courseIds: number[]) {
  const seats = await db.select().from(course360GroupSeats).where(and(
    eq(course360GroupSeats.groupId, group.id), eq(course360GroupSeats.orgId, group.orgId), eq(course360GroupSeats.status, "active"),
  ));
  const userIds = seats.map((s: any) => s.userId).filter(Boolean) as number[];
  if (!userIds.length || !courseIds.length) return seats.map((s: any) => ({ seatId: s.id, email: s.email, name: s.memberName, userId: s.userId, courses: [] as any[] }));
  const enrollments = await db.select({
    userId: lmsEnrollments.userId, courseId: lmsEnrollments.courseId, status: lmsEnrollments.status,
    progressPercent: lmsEnrollments.progressPercent, enrolledAt: lmsEnrollments.enrolledAt,
    completedAt: lmsEnrollments.completedAt, lastAccessedAt: lmsEnrollments.lastAccessedAt,
  }).from(lmsEnrollments).where(and(
    eq(lmsEnrollments.orgId, group.orgId), inArray(lmsEnrollments.userId, userIds), inArray(lmsEnrollments.courseId, courseIds),
  ));
  return seats.map((s: any) => ({
    seatId: s.id, email: s.email, name: s.memberName, userId: s.userId,
    courses: enrollments.filter((e: any) => e.userId === s.userId).map((e: any) => ({
      courseId: e.courseId, status: e.status, progress: Number(e.progressPercent ?? 0),
      enrolledAt: e.enrolledAt, completedAt: e.completedAt, lastAccessedAt: e.lastAccessedAt,
    })),
  }));
}

async function addSeats(db: any, ctx: Ctx, group: Course360Group, people: Array<{ email: string; name?: string }>) {
  if (group.status !== "active") throw new TRPCError({ code: "BAD_REQUEST", message: group.status === "pending" ? "This group is waiting for the school to approve it." : "This group is paused, so seats can't be handed out right now." });
  await assertSchoolHasGroupSeats(db, group.orgId, ctx.user.role);
  const seats = await db.select().from(course360GroupSeats).where(and(eq(course360GroupSeats.groupId, group.id), eq(course360GroupSeats.orgId, group.orgId)));
  const taken = new Set(seats.filter((s: any) => s.status !== "revoked").map((s: any) => s.email.toLowerCase()));
  const wanted: Array<{ email: string; name?: string }> = [];
  for (const person of people) {
    const email = normalizeEmail(person.email);
    if (!taken.has(email) && !wanted.some((w) => w.email === email)) wanted.push({ email, name: person.name?.trim() || undefined });
  }
  const available = group.seats - usedSeatCount(seats);
  if (wanted.length > available) {
    throw new TRPCError({ code: "BAD_REQUEST", message: available <= 0 ? "No seats left in this group." : `Only ${available} seat${available === 1 ? "" : "s"} left in this group.` });
  }
  let invited = 0;
  for (const person of wanted) {
    const token = newInviteToken();
    await db.insert(course360GroupSeats).values({
      orgId: group.orgId, groupId: group.id, email: person.email, memberName: person.name ?? null,
      status: "pending", inviteToken: token, assignedByUserId: ctx.user.id, lastInviteSentAt: new Date(),
    });
    await sendSeatInviteEmail(db, group, { email: person.email, memberName: person.name, inviteToken: token });
    invited++;
  }
  return { invited, skipped: people.length - invited };
}

async function addManager(db: any, ctx: Ctx, group: Course360Group, email: string, name?: string) {
  await assertSchoolHasGroupSeats(db, group.orgId, ctx.user.role);
  const normalized = normalizeEmail(email);
  const existing = await db.select().from(course360GroupManagers).where(and(
    eq(course360GroupManagers.groupId, group.id), eq(course360GroupManagers.orgId, group.orgId), ne(course360GroupManagers.status, "revoked"),
  ));
  if (existing.some((m: any) => m.email.toLowerCase() === normalized)) throw new TRPCError({ code: "BAD_REQUEST", message: "This person is already a group admin." });
  if (existing.length >= MAX_GROUP_MANAGERS) throw new TRPCError({ code: "BAD_REQUEST", message: `A group can have at most ${MAX_GROUP_MANAGERS} group admins.` });
  const [user] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.email, normalized)).limit(1);
  const token = user ? null : newInviteToken();
  await db.insert(course360GroupManagers).values({
    orgId: group.orgId, groupId: group.id, email: normalized, managerName: name?.trim() || user?.name || null,
    userId: user?.id ?? null, status: "pending", inviteToken: token, addedByUserId: ctx.user.id, lastInviteSentAt: new Date(),
  });
  const [manager] = await db.select().from(course360GroupManagers).where(and(
    eq(course360GroupManagers.groupId, group.id), eq(course360GroupManagers.email, normalized), eq(course360GroupManagers.status, "pending"),
  )).orderBy(desc(course360GroupManagers.id)).limit(1);
  if (user && manager) await activateManager(db, group, manager, user);
  await sendManagerInviteEmail(db, group, { email: normalized, managerName: manager?.managerName, inviteToken: token });
  return { status: user ? "active" : "pending" };
}

function csvEscape(value: unknown) {
  const text = String(value ?? "");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

const personInput = z.object({ email: z.string().trim().email().max(320), name: z.string().trim().max(255).optional() });
const groupInfoInput = {
  name: z.string().trim().min(1).max(255),
  organizationName: z.string().trim().max(255).optional().nullable(),
  contactEmail: z.string().trim().email().max(320).optional().nullable().or(z.literal("")),
  contactPhone: z.string().trim().max(50).optional().nullable(),
  website: z.string().trim().max(255).optional().nullable(),
  notes: z.string().max(10_000).optional().nullable(),
};

function parseCourseIds(value: string | null | undefined): number[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((id) => Number.isSafeInteger(id) && id > 0) : [];
  } catch {
    return [];
  }
}

async function publicSchoolId(db: any, ctx: { req?: any }) {
  const { resolvePublicOrganizationScope } = await import("../lib/publicOrgRequestScope");
  const scope = await resolvePublicOrganizationScope(db, ctx.req);
  if (!scope) throw new TRPCError({ code: "NOT_FOUND", message: "School not found" });
  return scope.id as number;
}

// ─── Router ──────────────────────────────────────────────────────────────────
export const groupSeatsRouter = router({
  admin: router({
    overview: protectedProcedure.query(async ({ ctx }) => {
      const db = await database();
      const orgId = await requireAdminSchool(ctx);
      const school = await getSchool(db, orgId);
      const rows = await db.select().from(course360Groups).where(eq(course360Groups.orgId, orgId)).orderBy(desc(course360Groups.createdAt));
      const groups = [];
      for (const row of rows) groups.push(await groupSummary(db, row));
      return {
        planIncludesGroups: await schoolHasGroupSeats(db, orgId, null),
        canManage: await schoolHasGroupSeats(db, orgId, ctx.user.role),
        signupUrl: `${school.baseUrl}/group-signup`,
        groups,
      };
    }),

    courseOptions: protectedProcedure.query(async ({ ctx }) => {
      const db = await database();
      const orgId = await requireAdminSchool(ctx);
      return db.select({ id: lmsCourses.id, title: lmsCourses.title, status: lmsCourses.status }).from(lmsCourses)
        .where(and(eq(lmsCourses.orgId, orgId), ne(lmsCourses.status, "archived"))).orderBy(asc(lmsCourses.title));
    }),

    createGroup: protectedProcedure
      .input(z.object({ ...groupInfoInput, seats: z.number().int().min(1).max(100_000), courseIds: z.array(z.number().int().positive()).max(200).default([]), manager: personInput.optional() }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const orgId = await requireAdminSchool(ctx);
        await assertSchoolHasGroupSeats(db, orgId, ctx.user.role);
        const courseIds = await assertSchoolCourses(db, orgId, input.courseIds);
        const result = await db.insert(course360Groups).values({
          orgId, name: input.name, organizationName: input.organizationName || null,
          contactEmail: input.contactEmail ? normalizeEmail(input.contactEmail) : null, contactPhone: input.contactPhone || null,
          website: input.website || null, notes: input.notes || null, seats: input.seats, status: "active", source: "admin_created",
          createdByUserId: ctx.user.id,
        });
        const id = Number((result as any)[0]?.insertId ?? (result as any).insertId);
        const group = await loadGroup(db, id, orgId);
        for (const courseId of courseIds) await db.insert(course360GroupCourses).values({ orgId, groupId: id, courseId });
        if (input.manager) await addManager(db, ctx, group, input.manager.email, input.manager.name);
        return { id };
      }),

    updateGroup: protectedProcedure
      .input(z.object({
        groupId: z.number().int().positive(),
        name: groupInfoInput.name.optional(), organizationName: groupInfoInput.organizationName, contactEmail: groupInfoInput.contactEmail,
        contactPhone: groupInfoInput.contactPhone, website: groupInfoInput.website, notes: groupInfoInput.notes,
        seats: z.number().int().min(1).max(100_000).optional(),
        status: z.enum(["active", "suspended"]).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const orgId = await requireAdminSchool(ctx);
        const group = await loadGroup(db, input.groupId, orgId);
        const changes: Record<string, unknown> = {};
        for (const key of ["name", "organizationName", "contactPhone", "website", "notes"] as const) if (input[key] !== undefined) changes[key] = input[key] || null;
        if (input.contactEmail !== undefined) changes.contactEmail = input.contactEmail ? normalizeEmail(input.contactEmail) : null;
        if (input.name) changes.name = input.name;
        if (input.seats !== undefined && input.seats !== group.seats) {
          if (input.seats > group.seats) await assertSchoolHasGroupSeats(db, orgId, ctx.user.role);
          const seats = await db.select().from(course360GroupSeats).where(and(eq(course360GroupSeats.groupId, group.id), eq(course360GroupSeats.orgId, orgId)));
          const used = usedSeatCount(seats);
          if (input.seats < used) throw new TRPCError({ code: "BAD_REQUEST", message: `${used} seats are already handed out. Take some back before lowering the seat count.` });
          changes.seats = input.seats;
        }
        if (input.status && input.status !== group.status) {
          if (!["active", "suspended"].includes(group.status)) throw new TRPCError({ code: "BAD_REQUEST", message: "Approve or decline this group first." });
          if (input.status === "active") await assertSchoolHasGroupSeats(db, orgId, ctx.user.role);
          changes.status = input.status;
        }
        if (Object.keys(changes).length) await db.update(course360Groups).set(changes).where(and(eq(course360Groups.id, group.id), eq(course360Groups.orgId, orgId)));
        if (changes.status) await syncGroupAccess(db, { ...group, ...changes } as Course360Group);
        return { success: true };
      }),

    reviewSignup: protectedProcedure
      .input(z.object({ groupId: z.number().int().positive(), decision: z.enum(["approve", "decline"]), seats: z.number().int().min(1).max(100_000).optional() }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const orgId = await requireAdminSchool(ctx);
        const group = await loadGroup(db, input.groupId, orgId);
        if (group.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "This group isn't waiting for approval." });
        if (input.decision === "approve") await assertSchoolHasGroupSeats(db, orgId, ctx.user.role);
        const status = input.decision === "approve" ? "active" : "declined";
        await db.update(course360Groups).set({ status, ...(input.seats ? { seats: input.seats } : {}) }).where(and(eq(course360Groups.id, group.id), eq(course360Groups.orgId, orgId)));
        const managers = await db.select().from(course360GroupManagers).where(and(eq(course360GroupManagers.groupId, group.id), eq(course360GroupManagers.orgId, orgId), ne(course360GroupManagers.status, "revoked")));
        const school = await getSchool(db, orgId);
        for (const manager of managers) {
          await sendGroupEmail(orgId, { email: manager.email, name: manager.managerName },
            input.decision === "approve" ? `Your group ${group.name} is approved` : `Your group request for ${group.name}`,
            input.decision === "approve" ? "Your group is approved" : "Your group request wasn't approved",
            input.decision === "approve"
              ? [`${school.name} approved <strong>${group.name.replace(/[<>&]/g, "")}</strong> with ${input.seats ?? group.seats} seats. You can hand out seats now.`]
              : [`${school.name} didn't approve the group request <strong>${group.name.replace(/[<>&]/g, "")}</strong>. Reply to this email or contact the school if you have questions.`],
            input.decision === "approve" ? { label: "Hand out seats", url: `${school.baseUrl}/my-team` } : undefined);
        }
        return { success: true };
      }),

    setCourses: protectedProcedure
      .input(z.object({ groupId: z.number().int().positive(), courseIds: z.array(z.number().int().positive()).max(200) }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const orgId = await requireAdminSchool(ctx);
        const group = await loadGroup(db, input.groupId, orgId);
        const wanted = await assertSchoolCourses(db, orgId, input.courseIds);
        const current = (await db.select().from(course360GroupCourses).where(and(eq(course360GroupCourses.groupId, group.id), eq(course360GroupCourses.orgId, orgId)))).map((r: any) => r.courseId as number);
        const added = wanted.filter((id) => !current.includes(id));
        const removed = current.filter((id) => !wanted.includes(id));
        if (added.length) await assertSchoolHasGroupSeats(db, orgId, ctx.user.role);
        for (const courseId of added) await db.insert(course360GroupCourses).values({ orgId, groupId: group.id, courseId });
        if (removed.length) await db.delete(course360GroupCourses).where(and(eq(course360GroupCourses.groupId, group.id), eq(course360GroupCourses.orgId, orgId), inArray(course360GroupCourses.courseId, removed)));
        const holders = await db.select().from(course360GroupSeats).where(and(eq(course360GroupSeats.groupId, group.id), eq(course360GroupSeats.orgId, orgId), eq(course360GroupSeats.status, "active")));
        for (const seat of holders) {
          if (!seat.userId) continue;
          if (removed.length) await removeSeatAccess(db, group, seat.userId, removed);
          if (added.length) await grantSeatAccess(db, group, seat.userId, added);
        }
        return { added: added.length, removed: removed.length };
      }),

    deleteGroup: protectedProcedure
      .input(z.object({ groupId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const orgId = await requireAdminSchool(ctx);
        const group = await loadGroup(db, input.groupId, orgId);
        if (group.source === "team_purchase") throw new TRPCError({ code: "BAD_REQUEST", message: "This group came from a team purchase. Pause it instead, or refund the purchase." });
        const holders = await db.select().from(course360GroupSeats).where(and(eq(course360GroupSeats.groupId, group.id), eq(course360GroupSeats.orgId, orgId), eq(course360GroupSeats.status, "active")));
        for (const seat of holders) if (seat.userId) await removeSeatAccess(db, group, seat.userId);
        await db.delete(course360GroupSeats).where(and(eq(course360GroupSeats.groupId, group.id), eq(course360GroupSeats.orgId, orgId)));
        await db.delete(course360GroupManagers).where(and(eq(course360GroupManagers.groupId, group.id), eq(course360GroupManagers.orgId, orgId)));
        await db.delete(course360GroupCourses).where(and(eq(course360GroupCourses.groupId, group.id), eq(course360GroupCourses.orgId, orgId)));
        await db.delete(course360Groups).where(and(eq(course360Groups.id, group.id), eq(course360Groups.orgId, orgId)));
        return { success: true };
      }),

    getSignupSettings: protectedProcedure.query(async ({ ctx }) => {
      const db = await database();
      const orgId = await requireAdminSchool(ctx);
      const [row] = await db.select().from(course360GroupSignupSettings).where(eq(course360GroupSignupSettings.orgId, orgId)).limit(1);
      const school = await getSchool(db, orgId);
      return {
        enabled: !!row?.enabled, autoApprove: !!row?.autoApprove, courseIds: parseCourseIds(row?.courseIds),
        maxSeats: row?.maxSeats ?? 25, headline: row?.headline ?? "", description: row?.description ?? "",
        signupUrl: `${school.baseUrl}/group-signup`,
      };
    }),

    saveSignupSettings: protectedProcedure
      .input(z.object({
        enabled: z.boolean(), autoApprove: z.boolean(), courseIds: z.array(z.number().int().positive()).max(200),
        maxSeats: z.number().int().min(1).max(10_000), headline: z.string().max(255), description: z.string().max(20_000),
      }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const orgId = await requireAdminSchool(ctx);
        if (input.enabled) await assertSchoolHasGroupSeats(db, orgId, ctx.user.role);
        const courseIds = await assertSchoolCourses(db, orgId, input.courseIds);
        const values = {
          enabled: input.enabled, autoApprove: input.autoApprove, courseIds: JSON.stringify(courseIds),
          maxSeats: input.maxSeats, headline: input.headline.trim() || null, description: input.description.trim() || null,
        };
        await db.insert(course360GroupSignupSettings).values({ orgId, ...values }).onDuplicateKeyUpdate({ set: values });
        return { success: true };
      }),
  }),

  team: router({
    /** Groups the signed-in person is a group admin for. */
    myGroups: protectedProcedure.query(async ({ ctx }) => {
      const db = await database();
      await claimPendingManagerInvites(db, ctx.user);
      await provisionMissingTeamGroupsForUser(db, ctx.user.id).catch(() => {});
      const managerRows = await db.select().from(course360GroupManagers).where(and(eq(course360GroupManagers.userId, ctx.user.id), eq(course360GroupManagers.status, "active")));
      const ids = [...new Set(managerRows.map((m: any) => m.groupId as number))];
      if (!ids.length) return [];
      const rows = await db.select().from(course360Groups).where(and(inArray(course360Groups.id, ids), ne(course360Groups.status, "declined"))).orderBy(desc(course360Groups.createdAt));
      const out = [];
      for (const row of rows) {
        const synced = row.source === "team_purchase" ? await syncGroupAccess(db, row) : row;
        const school = await getSchool(db, row.orgId);
        out.push({ ...(await groupSummary(db, synced)), schoolName: school.name });
      }
      return out;
    }),

    detail: protectedProcedure
      .input(z.object({ groupId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const db = await database();
        const { group, isAdmin } = await requireGroupAccess(db, ctx, input.groupId);
        const summary = await groupSummary(db, group);
        const progress = await memberProgress(db, group, summary.courses.map((c) => c.id));
        const purchase = await teamPurchaseAccess(db, group);
        const courseCount = summary.courses.length;
        const completedAll = progress.filter((p: any) => courseCount > 0 && p.courses.filter((c: any) => c.status === "completed" || c.completedAt).length >= courseCount).length;
        const progressValues = progress.flatMap((p: any) => p.courses.map((c: any) => c.progress));
        return {
          ...summary, isAdmin, progress,
          paidThrough: purchase?.cutoff ?? null,
          stats: {
            averageProgress: progressValues.length ? Math.round(progressValues.reduce((a: number, b: number) => a + b, 0) / progressValues.length) : 0,
            completedAll,
          },
        };
      }),

    inviteSeats: protectedProcedure
      .input(z.object({ groupId: z.number().int().positive(), people: z.array(personInput).min(1).max(500) }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const { group } = await requireGroupAccess(db, ctx, input.groupId);
        return addSeats(db, ctx, group, input.people);
      }),

    resendSeatInvite: protectedProcedure
      .input(z.object({ seatId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const [seat] = await db.select().from(course360GroupSeats).where(eq(course360GroupSeats.id, input.seatId)).limit(1);
        if (!seat) throw new TRPCError({ code: "NOT_FOUND", message: "Seat not found" });
        const { group } = await requireGroupAccess(db, ctx, seat.groupId);
        if (seat.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "Only seats that haven't been accepted yet can be re-sent." });
        const token = newInviteToken();
        await db.update(course360GroupSeats).set({ inviteToken: token, lastInviteSentAt: new Date() }).where(and(eq(course360GroupSeats.id, seat.id), eq(course360GroupSeats.orgId, group.orgId)));
        await sendSeatInviteEmail(db, group, { email: seat.email, memberName: seat.memberName, inviteToken: token });
        return { success: true };
      }),

    revokeSeat: protectedProcedure
      .input(z.object({ seatId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const [seat] = await db.select().from(course360GroupSeats).where(eq(course360GroupSeats.id, input.seatId)).limit(1);
        if (!seat) throw new TRPCError({ code: "NOT_FOUND", message: "Seat not found" });
        const { group } = await requireGroupAccess(db, ctx, seat.groupId);
        if (seat.isPurchaser) throw new TRPCError({ code: "BAD_REQUEST", message: "This seat belongs to the person who bought the team plan." });
        await db.update(course360GroupSeats).set({ status: "revoked", inviteToken: null }).where(and(eq(course360GroupSeats.id, seat.id), eq(course360GroupSeats.orgId, group.orgId)));
        if (seat.userId) await removeSeatAccess(db, group, seat.userId);
        return { success: true };
      }),

    addManager: protectedProcedure
      .input(z.object({ groupId: z.number().int().positive(), email: z.string().trim().email().max(320), name: z.string().trim().max(255).optional() }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const { group } = await requireGroupAccess(db, ctx, input.groupId);
        return addManager(db, ctx, group, input.email, input.name);
      }),

    removeManager: protectedProcedure
      .input(z.object({ managerId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const [manager] = await db.select().from(course360GroupManagers).where(eq(course360GroupManagers.id, input.managerId)).limit(1);
        if (!manager) throw new TRPCError({ code: "NOT_FOUND", message: "Group admin not found" });
        const { group, isAdmin } = await requireGroupAccess(db, ctx, manager.groupId);
        if (!isAdmin && manager.userId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "You can't remove yourself. Ask another group admin or the school." });
        await db.update(course360GroupManagers).set({ status: "revoked", inviteToken: null }).where(and(eq(course360GroupManagers.id, manager.id), eq(course360GroupManagers.orgId, group.orgId)));
        return { success: true };
      }),

    resendManagerInvite: protectedProcedure
      .input(z.object({ managerId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const [manager] = await db.select().from(course360GroupManagers).where(eq(course360GroupManagers.id, input.managerId)).limit(1);
        if (!manager) throw new TRPCError({ code: "NOT_FOUND", message: "Group admin not found" });
        const { group } = await requireGroupAccess(db, ctx, manager.groupId);
        if (manager.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "This group admin has already accepted." });
        const token = newInviteToken();
        await db.update(course360GroupManagers).set({ inviteToken: token, lastInviteSentAt: new Date() }).where(and(eq(course360GroupManagers.id, manager.id), eq(course360GroupManagers.orgId, group.orgId)));
        await sendManagerInviteEmail(db, group, { email: manager.email, managerName: manager.managerName, inviteToken: token });
        return { success: true };
      }),

    exportCsv: protectedProcedure
      .input(z.object({ groupId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const { group } = await requireGroupAccess(db, ctx, input.groupId);
        const courses = await getGroupCourses(db, group);
        const seats = await db.select().from(course360GroupSeats).where(and(eq(course360GroupSeats.groupId, group.id), eq(course360GroupSeats.orgId, group.orgId), ne(course360GroupSeats.status, "revoked")));
        const progress = await memberProgress(db, group, courses.map((c) => c.id));
        const header = ["Name", "Email", "Seat status", "Accepted", "Course", "Progress %", "Enrolled", "Completed", "Last active"];
        const lines = [header.join(",")];
        for (const seat of seats) {
          const p = progress.find((row: any) => row.seatId === seat.id);
          const base = [csvEscape(seat.memberName), csvEscape(seat.email), csvEscape(seat.status), csvEscape(seat.acceptedAt ? new Date(seat.acceptedAt).toISOString() : "")];
          if (!courses.length || !p?.courses.length) { lines.push([...base, "", "", "", "", ""].join(",")); continue; }
          for (const course of courses) {
            const e = p.courses.find((c: any) => c.courseId === course.id);
            lines.push([...base, csvEscape(course.title), e ? Math.round(e.progress) : "", csvEscape(e?.enrolledAt ? new Date(e.enrolledAt).toISOString() : ""), csvEscape(e?.completedAt ? new Date(e.completedAt).toISOString() : ""), csvEscape(e?.lastAccessedAt ? new Date(e.lastAccessedAt).toISOString() : "")].join(","));
          }
        }
        return { csv: lines.join("\n"), filename: `${group.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "group"}-members.csv`, count: seats.length };
      }),
  }),

  invite: router({
    preview: publicProcedure
      .input(z.object({ token: z.string().min(16).max(128) }))
      .query(async ({ input }) => {
        const db = await database();
        const [seat] = await db.select().from(course360GroupSeats).where(eq(course360GroupSeats.inviteToken, input.token)).limit(1);
        const [manager] = seat ? [] : await db.select().from(course360GroupManagers).where(eq(course360GroupManagers.inviteToken, input.token)).limit(1);
        const row = seat ?? manager;
        if (!row) return { found: false as const };
        const group = await loadGroup(db, row.groupId, row.orgId);
        const school = await getSchool(db, group.orgId);
        const [local, domain] = row.email.split("@");
        return {
          found: true as const, kind: seat ? "seat" as const : "manager" as const,
          groupName: group.name, schoolName: school.name, groupStatus: group.status,
          maskedEmail: `${local.slice(0, 2)}${"•".repeat(Math.max(1, local.length - 2))}@${domain}`,
          courses: seat ? (await getGroupCourses(db, group)).map((c) => c.title) : [],
        };
      }),

    accept: protectedProcedure
      .input(z.object({ token: z.string().min(16).max(128) }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const email = normalizeEmail(ctx.user.email ?? "");
        const [seat] = await db.select().from(course360GroupSeats).where(eq(course360GroupSeats.inviteToken, input.token)).limit(1);
        const [manager] = seat ? [] : await db.select().from(course360GroupManagers).where(eq(course360GroupManagers.inviteToken, input.token)).limit(1);
        const row = seat ?? manager;
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "This invite link isn't valid any more. Ask your group admin to send a new one." });
        if (!email || row.email.toLowerCase() !== email) throw new TRPCError({ code: "FORBIDDEN", message: "This invite was sent to a different email address. Sign in with the email that received it." });
        const group = await loadGroup(db, row.groupId, row.orgId);
        const user = { id: ctx.user.id, name: ctx.user.name ?? null };
        if (seat) {
          if (seat.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "This seat has already been used or was taken back." });
          if (group.status !== "active") throw new TRPCError({ code: "BAD_REQUEST", message: "This group isn't active right now. Contact your group admin." });
          await activateSeat(db, group, seat, user);
          const courses = await getGroupCourses(db, group);
          return { kind: "seat" as const, groupName: group.name, firstCourseSlug: courses[0]?.slug ?? null };
        }
        if (manager.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "This invite has already been used." });
        await activateManager(db, group, manager, user);
        return { kind: "manager" as const, groupName: group.name, firstCourseSlug: null };
      }),
  }),

  signup: router({
    page: publicProcedure.query(async ({ ctx }) => {
      const db = await database();
      const orgId = await publicSchoolId(db, ctx);
      const school = await getSchool(db, orgId);
      const planOk = await schoolPlanHasGroupSeats(db, orgId);
      const [settings] = await db.select().from(course360GroupSignupSettings).where(eq(course360GroupSignupSettings.orgId, orgId)).limit(1);
      const allowed = parseCourseIds(settings?.courseIds);
      const courses = allowed.length
        ? await db.select({ id: lmsCourses.id, title: lmsCourses.title, slug: lmsCourses.slug, coverImageUrl: lmsCourses.coverImageUrl })
          .from(lmsCourses).where(and(eq(lmsCourses.orgId, orgId), inArray(lmsCourses.id, allowed), ne(lmsCourses.status, "archived"), ne(lmsCourses.status, "draft")))
        : [];
      const teamOffers = planOk
        ? await db.select({
          optionId: lmsPricingOptions.id, label: lmsPricingOptions.label, minSeats: lmsPricingOptions.minSeats, maxSeats: lmsPricingOptions.maxSeats,
          perSeatPrice: lmsPricingOptions.perSeatPrice, price: lmsPricingOptions.price, courseTitle: lmsCourses.title, courseSlug: lmsCourses.slug,
        }).from(lmsPricingOptions)
          .innerJoin(lmsCourses, eq(lmsCourses.id, lmsPricingOptions.courseId))
          .where(and(eq(lmsCourses.orgId, orgId), eq(lmsCourses.status, "public"), eq(lmsPricingOptions.isTeamPricing, true), eq(lmsPricingOptions.isActive, true)))
        : [];
      return {
        schoolName: school.name,
        available: planOk && !!settings?.enabled,
        headline: settings?.headline || `Sign up your group at ${school.name}`,
        description: settings?.description || "Request seats for your team, class or organization. You'll be the group admin: you hand out seats and follow everyone's progress.",
        autoApprove: !!settings?.autoApprove,
        maxSeats: settings?.maxSeats ?? 25,
        courses,
        teamOffers: teamOffers.map((offer: any) => ({ ...offer, perSeatPrice: offer.perSeatPrice != null ? Number(offer.perSeatPrice) : null, price: Number(offer.price ?? 0), checkoutPath: `/checkout/course/${encodeURIComponent(offer.courseSlug)}?option=${offer.optionId}` })),
      };
    }),

    submit: protectedProcedure
      .input(z.object({
        groupName: z.string().trim().min(1).max(255),
        organizationName: z.string().trim().max(255).optional(),
        contactPhone: z.string().trim().max(50).optional(),
        website: z.string().trim().max(255).optional(),
        seats: z.number().int().min(1).max(10_000),
        courseIds: z.array(z.number().int().positive()).min(1).max(200),
        notes: z.string().max(5_000).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const db = await database();
        const orgId = await publicSchoolId(db, ctx);
        if (!(await schoolPlanHasGroupSeats(db, orgId))) throw new TRPCError({ code: "FORBIDDEN", message: "Group sign-up isn't available at this school." });
        const [settings] = await db.select().from(course360GroupSignupSettings).where(eq(course360GroupSignupSettings.orgId, orgId)).limit(1);
        if (!settings?.enabled) throw new TRPCError({ code: "FORBIDDEN", message: "Group sign-up isn't open at this school." });
        const allowed = parseCourseIds(settings.courseIds);
        if (input.courseIds.some((id) => !allowed.includes(id))) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose from the courses this school offers to groups." });
        if (input.seats > settings.maxSeats) throw new TRPCError({ code: "BAD_REQUEST", message: `Groups can ask for up to ${settings.maxSeats} seats here. Contact the school for more.` });
        const courseIds = await assertSchoolCourses(db, orgId, input.courseIds);
        const email = normalizeEmail(ctx.user.email ?? "");
        if (!email) throw new TRPCError({ code: "BAD_REQUEST", message: "Your account needs an email address." });
        const status = settings.autoApprove ? "active" : "pending";
        const result = await db.insert(course360Groups).values({
          orgId, name: input.groupName, organizationName: input.organizationName || null, contactEmail: email,
          contactPhone: input.contactPhone || null, website: input.website || null, notes: input.notes || null,
          seats: input.seats, status, source: "self_signup", createdByUserId: ctx.user.id,
        });
        const id = Number((result as any)[0]?.insertId ?? (result as any).insertId);
        const group = await loadGroup(db, id, orgId);
        for (const courseId of courseIds) await db.insert(course360GroupCourses).values({ orgId, groupId: id, courseId });
        await db.insert(course360GroupManagers).values({ orgId, groupId: id, email, managerName: ctx.user.name ?? null, userId: ctx.user.id, status: "pending" });
        const [manager] = await db.select().from(course360GroupManagers).where(and(eq(course360GroupManagers.groupId, id), eq(course360GroupManagers.orgId, orgId))).limit(1);
        if (manager) await activateManager(db, group, manager, { id: ctx.user.id, name: ctx.user.name });

        // Tell the school's owners and admins.
        const school = await getSchool(db, orgId);
        const admins = await db.select({ email: users.email, name: users.name }).from(orgMembers)
          .innerJoin(users, eq(users.id, orgMembers.userId))
          .where(and(eq(orgMembers.orgId, orgId), inArray(orgMembers.role, ["org_super_admin", "org_admin"])));
        for (const admin of admins) {
          if (!admin.email) continue;
          await sendGroupEmail(orgId, { email: admin.email, name: admin.name }, status === "pending" ? `New group request: ${input.groupName}` : `New group signed up: ${input.groupName}`,
            status === "pending" ? "A group is waiting for your approval" : "A new group signed up", [
              `<strong>${(ctx.user.name ?? email).replace(/[<>&]/g, "")}</strong> (${email}) asked for ${input.seats} seats for <strong>${input.groupName.replace(/[<>&]/g, "")}</strong>${input.organizationName ? ` at ${input.organizationName.replace(/[<>&]/g, "")}` : ""}.`,
              status === "pending" ? "Review it in Members → Groups." : "It was approved automatically, so the group admin can hand out seats now.",
            ], { label: "Open Groups", url: `${school.baseUrl}/members/groups` });
        }
        return { id, status };
      }),
  }),
});
