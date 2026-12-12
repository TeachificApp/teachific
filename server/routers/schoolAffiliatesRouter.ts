/**
 * School affiliate program (Pro and up): members, their sales, and payouts.
 *
 * Members live in the org-scoped `affiliates` table. Sales are recorded in
 * course360_affiliate_referrals by checkout fulfillment (see lib/schoolAffiliateReferrals).
 * Every procedure is scoped to one school and needs a school admin. Schools below Pro
 * can still read their history and switch members off, but can't add members, edit
 * rates or approve and pay out commission.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { affiliateCourseSettings, affiliates, lmsCourses, organizations } from "../../drizzle/schema";
import { getDb, requireOrgAdmin } from "../db";
import { getOrgBaseUrl } from "../lib/orgUrl";
import { assertSchoolCanUseCourseSetting, schoolCanUseCourseSetting } from "../lib/courseSettingsPlanEntitlement";
import { courseSettingRequiredPlan } from "../../shared/courseSettingsPlanGates";
import {
  AFFILIATE_REF_PATTERN, ensureAffiliateReferralsTable, normalizeAffiliateCode, rowsOf,
} from "../lib/schoolAffiliateReferrals";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  return db;
}

async function schoolScope(ctx: any, orgId: number) {
  const db = await requireDb();
  const scopedOrgId = await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
  if (scopedOrgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "You can only manage your own school's affiliates." });
  await ensureAffiliateReferralsTable(db);
  return { db, orgId };
}

async function memberInSchool(db: any, orgId: number, affiliateId: number) {
  const [member] = await db.select().from(affiliates).where(and(eq(affiliates.id, affiliateId), eq(affiliates.orgId, orgId))).limit(1);
  if (!member) throw new TRPCError({ code: "NOT_FOUND", message: "Affiliate not found in this school." });
  return member;
}

const money = (value: unknown) => Math.round((Number(value) || 0) * 100) / 100;

const orgInput = z.object({ orgId: z.number().int().positive() });
const memberFields = {
  name: z.string().trim().min(1).max(255),
  email: z.string().trim().email().max(320),
  commissionType: z.enum(["percentage", "fixed"]),
  commissionValue: z.number().min(0).max(100000),
};

export const schoolAffiliatesRouter = router({
  /** Plan status, program totals, affiliate-enabled courses and the school's share-link base. */
  overview: protectedProcedure.input(orgInput).query(async ({ ctx, input }) => {
    const { db, orgId } = await schoolScope(ctx, input.orgId);
    const planAllowed = await schoolCanUseCourseSetting(db, orgId, ctx.user.role, "affiliates");
    const [org] = await db.select({ slug: organizations.slug, customDomain: organizations.customDomain, domainVerificationStatus: organizations.domainVerificationStatus })
      .from(organizations).where(eq(organizations.id, orgId)).limit(1);
    const courses = await db.select({ id: lmsCourses.id, title: lmsCourses.title, slug: lmsCourses.slug, commissionPctOverride: affiliateCourseSettings.commissionPctOverride })
      .from(affiliateCourseSettings)
      .innerJoin(lmsCourses, eq(lmsCourses.id, affiliateCourseSettings.courseId))
      .where(and(eq(lmsCourses.orgId, orgId), eq(affiliateCourseSettings.affiliateEnabled, true)))
      .orderBy(lmsCourses.title);
    const [memberTotals] = await db.select({
      members: sql<number>`COUNT(*)`,
      active: sql<number>`COALESCE(SUM(${affiliates.isActive}), 0)`,
      clicks: sql<number>`COALESCE(SUM(${affiliates.totalClicks}), 0)`,
    }).from(affiliates).where(eq(affiliates.orgId, orgId));
    const ledger = rowsOf(await db.execute(sql`SELECT status, COUNT(*) AS n, COALESCE(SUM(saleAmount),0) AS sales, COALESCE(SUM(commissionAmount),0) AS commission
      FROM course360_affiliate_referrals WHERE orgId = ${orgId} GROUP BY status`));
    const by = (status: string) => ledger.find((r: any) => r.status === status) ?? { n: 0, sales: 0, commission: 0 };
    const counted = ["pending", "approved", "paid"].map(by);
    return {
      planAllowed,
      requiredPlan: courseSettingRequiredPlan("affiliates"),
      schoolBaseUrl: org ? getOrgBaseUrl(org.slug, org.customDomain, org.domainVerificationStatus) : "",
      courses,
      totals: {
        members: Number(memberTotals?.members ?? 0),
        activeMembers: Number(memberTotals?.active ?? 0),
        clicks: Number(memberTotals?.clicks ?? 0),
        sales: counted.reduce((n, r: any) => n + Number(r.n), 0),
        revenue: money(counted.reduce((n, r: any) => n + Number(r.sales), 0)),
        pending: money(by("pending").commission),
        owed: money(by("approved").commission),
        paid: money(by("paid").commission),
      },
    };
  }),

  /** Members with their sales and commission split by status. */
  listMembers: protectedProcedure.input(orgInput).query(async ({ ctx, input }) => {
    const { db, orgId } = await schoolScope(ctx, input.orgId);
    const members = await db.select().from(affiliates).where(eq(affiliates.orgId, orgId)).orderBy(desc(affiliates.createdAt));
    const ledger = rowsOf(await db.execute(sql`SELECT affiliateId, status, COUNT(*) AS n, COALESCE(SUM(saleAmount),0) AS sales, COALESCE(SUM(commissionAmount),0) AS commission
      FROM course360_affiliate_referrals WHERE orgId = ${orgId} GROUP BY affiliateId, status`));
    return members.map((m: any) => {
      const rows = ledger.filter((r: any) => Number(r.affiliateId) === m.id);
      const sum = (status: string, key: "n" | "sales" | "commission") => rows.filter((r: any) => r.status === status).reduce((n: number, r: any) => n + Number(r[key]), 0);
      const live = ["pending", "approved", "paid"];
      return {
        id: m.id, name: m.name, email: m.email, code: m.code, userId: m.userId,
        commissionType: m.commissionType, commissionValue: Number(m.commissionValue), isActive: !!m.isActive,
        clicks: Number(m.totalClicks ?? 0), createdAt: m.createdAt,
        sales: live.reduce((n, s) => n + sum(s, "n"), 0),
        revenue: money(live.reduce((n, s) => n + sum(s, "sales"), 0)),
        pending: money(sum("pending", "commission")),
        owed: money(sum("approved", "commission")),
        paid: money(sum("paid", "commission")),
      };
    });
  }),

  createMember: protectedProcedure
    .input(orgInput.extend({ ...memberFields, code: z.string().trim().regex(AFFILIATE_REF_PATTERN, "Use 2-64 letters, numbers, dashes or underscores").optional() }))
    .mutation(async ({ ctx, input }) => {
      const { db, orgId } = await schoolScope(ctx, input.orgId);
      await assertSchoolCanUseCourseSetting(db, orgId, ctx.user.role, "affiliates");
      if (input.commissionType === "percentage" && input.commissionValue > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "A percentage commission can't be over 100%." });
      const code = normalizeAffiliateCode(input.code) ?? nanoid(8).replace(/[^A-Za-z0-9]/g, "X").toUpperCase();
      const [taken] = await db.select({ id: affiliates.id }).from(affiliates).where(eq(affiliates.code, code)).limit(1);
      if (taken) throw new TRPCError({ code: "CONFLICT", message: "That referral code is already in use. Pick another." });
      await db.insert(affiliates).values({ orgId, name: input.name, email: input.email, code, commissionType: input.commissionType, commissionValue: input.commissionValue, isActive: true });
      return { code };
    }),

  updateMember: protectedProcedure
    .input(orgInput.extend({
      affiliateId: z.number().int().positive(),
      name: memberFields.name.optional(),
      email: memberFields.email.optional(),
      commissionType: memberFields.commissionType.optional(),
      commissionValue: memberFields.commissionValue.optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db, orgId } = await schoolScope(ctx, input.orgId);
      const member = await memberInSchool(db, orgId, input.affiliateId);
      const changes: Record<string, unknown> = {};
      if (input.name !== undefined) changes.name = input.name;
      if (input.email !== undefined) changes.email = input.email;
      if (input.commissionType !== undefined) changes.commissionType = input.commissionType;
      if (input.commissionValue !== undefined) changes.commissionValue = input.commissionValue;
      if (input.isActive !== undefined) changes.isActive = input.isActive;
      // Switching a member off is always allowed; anything else needs the plan.
      const onlyDeactivating = Object.keys(changes).length === 1 && changes.isActive === false;
      if (!onlyDeactivating) await assertSchoolCanUseCourseSetting(db, orgId, ctx.user.role, "affiliates");
      const type = (changes.commissionType ?? member.commissionType) as string;
      const value = Number(changes.commissionValue ?? member.commissionValue);
      if (type === "percentage" && value > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "A percentage commission can't be over 100%." });
      if (Object.keys(changes).length) await db.update(affiliates).set(changes).where(and(eq(affiliates.id, member.id), eq(affiliates.orgId, orgId)));
      return { ok: true };
    }),

  /** Members with sales history are switched off instead of deleted, so payouts stay traceable. */
  removeMember: protectedProcedure
    .input(orgInput.extend({ affiliateId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const { db, orgId } = await schoolScope(ctx, input.orgId);
      const member = await memberInSchool(db, orgId, input.affiliateId);
      const [{ n }] = rowsOf(await db.execute(sql`SELECT COUNT(*) AS n FROM course360_affiliate_referrals WHERE affiliateId = ${member.id}`));
      if (Number(n) > 0) {
        await db.update(affiliates).set({ isActive: false }).where(eq(affiliates.id, member.id));
        return { removed: false, deactivated: true };
      }
      await db.delete(affiliates).where(and(eq(affiliates.id, member.id), eq(affiliates.orgId, orgId)));
      return { removed: true, deactivated: false };
    }),

  listReferrals: protectedProcedure
    .input(orgInput.extend({
      affiliateId: z.number().int().positive().optional(),
      status: z.enum(["pending", "approved", "paid", "void", "all"]).default("all"),
      limit: z.number().int().min(1).max(500).default(200),
    }))
    .query(async ({ ctx, input }) => {
      const { db, orgId } = await schoolScope(ctx, input.orgId);
      const rows = rowsOf(await db.execute(sql`SELECT r.id, r.affiliateId, a.name AS affiliateName, a.code AS affiliateCode, r.contentType, r.contentId, r.contentTitle,
          r.saleAmount, r.commissionAmount, r.commissionLabel, r.status, r.payoutNote, r.paidAt, r.createdAt, u.email AS buyerEmail, u.name AS buyerName
        FROM course360_affiliate_referrals r
        LEFT JOIN affiliates a ON a.id = r.affiliateId
        LEFT JOIN users u ON u.id = r.buyerUserId
        WHERE r.orgId = ${orgId}
          ${input.affiliateId ? sql`AND r.affiliateId = ${input.affiliateId}` : sql``}
          ${input.status !== "all" ? sql`AND r.status = ${input.status}` : sql``}
        ORDER BY r.createdAt DESC LIMIT ${input.limit}`));
      return rows.map((r: any) => ({ ...r, id: Number(r.id), affiliateId: Number(r.affiliateId), saleAmount: money(r.saleAmount), commissionAmount: money(r.commissionAmount) }));
    }),

  /** Approve pending sales (commission becomes owed), void them, or send them back to pending. Paid sales can't change. */
  setReferralStatus: protectedProcedure
    .input(orgInput.extend({ referralIds: z.array(z.number().int().positive()).min(1).max(500), status: z.enum(["pending", "approved", "void"]) }))
    .mutation(async ({ ctx, input }) => {
      const { db, orgId } = await schoolScope(ctx, input.orgId);
      if (input.status !== "void") await assertSchoolCanUseCourseSetting(db, orgId, ctx.user.role, "affiliates");
      const rows = rowsOf(await db.execute(sql`SELECT id, affiliateId, commissionAmount, status FROM course360_affiliate_referrals
        WHERE orgId = ${orgId} AND id IN (${sql.join(input.referralIds.map(id => sql`${id}`), sql`, `)}) AND status <> 'paid'`));
      let changed = 0;
      for (const row of rows) {
        if (row.status === input.status) continue;
        await db.execute(sql`UPDATE course360_affiliate_referrals SET status = ${input.status} WHERE id = ${row.id} AND orgId = ${orgId} AND status <> 'paid'`);
        // Keep the member's running totals in step when a sale is voided or brought back.
        const amount = Number(row.commissionAmount);
        if (input.status === "void") {
          await db.update(affiliates).set({ totalSales: sql`GREATEST(${affiliates.totalSales} - 1, 0)`, totalEarned: sql`GREATEST(${affiliates.totalEarned} - ${amount}, 0)` }).where(eq(affiliates.id, Number(row.affiliateId)));
        } else if (row.status === "void") {
          await db.update(affiliates).set({ totalSales: sql`${affiliates.totalSales} + 1`, totalEarned: sql`${affiliates.totalEarned} + ${amount}` }).where(eq(affiliates.id, Number(row.affiliateId)));
        }
        changed++;
      }
      return { changed };
    }),

  /**
   * Record a payout you made to a member outside Course360 (PayPal, bank transfer…):
   * marks their approved sales paid. Pass referralIds to pay only some of them.
   */
  markPaid: protectedProcedure
    .input(orgInput.extend({
      affiliateId: z.number().int().positive(),
      referralIds: z.array(z.number().int().positive()).max(500).optional(),
      note: z.string().trim().max(255).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db, orgId } = await schoolScope(ctx, input.orgId);
      await assertSchoolCanUseCourseSetting(db, orgId, ctx.user.role, "affiliates");
      const member = await memberInSchool(db, orgId, input.affiliateId);
      const idFilter = input.referralIds?.length ? sql`AND id IN (${sql.join(input.referralIds.map(id => sql`${id}`), sql`, `)})` : sql``;
      const rows = rowsOf(await db.execute(sql`SELECT id, commissionAmount FROM course360_affiliate_referrals
        WHERE orgId = ${orgId} AND affiliateId = ${member.id} AND status = 'approved' ${idFilter}`));
      if (!rows.length) throw new TRPCError({ code: "BAD_REQUEST", message: "There are no approved sales to pay for this affiliate. Approve sales first." });
      const ids = rows.map((r: any) => Number(r.id));
      const total = money(rows.reduce((n: number, r: any) => n + Number(r.commissionAmount), 0));
      await db.execute(sql`UPDATE course360_affiliate_referrals SET status = 'paid', paidAt = NOW(), payoutNote = ${input.note ?? null}
        WHERE orgId = ${orgId} AND affiliateId = ${member.id} AND status = 'approved' AND id IN (${sql.join(ids.map(id => sql`${id}`), sql`, `)})`);
      await db.update(affiliates).set({ totalPaid: sql`${affiliates.totalPaid} + ${total}` }).where(eq(affiliates.id, member.id));
      return { paidCount: ids.length, total };
    }),

  /** Public: count a visit that arrived through a member's ?ref= link. */
  trackClick: publicProcedure
    .input(z.object({ code: z.string().max(64) }))
    .mutation(async ({ input }) => {
      const code = normalizeAffiliateCode(input.code);
      if (!code) return { ok: false };
      const db = await getDb();
      if (!db) return { ok: false };
      const [member] = await db.select({ id: affiliates.id, orgId: affiliates.orgId }).from(affiliates)
        .where(and(eq(affiliates.code, code), eq(affiliates.isActive, true))).limit(1);
      if (!member) return { ok: false };
      if (!(await schoolCanUseCourseSetting(db, member.orgId, null, "affiliates"))) return { ok: false };
      await db.update(affiliates).set({ totalClicks: sql`${affiliates.totalClicks} + 1` }).where(eq(affiliates.id, member.id));
      return { ok: true };
    }),
});

export type SchoolAffiliatesRouter = typeof schoolAffiliatesRouter;
