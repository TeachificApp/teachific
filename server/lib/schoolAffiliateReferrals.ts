/**
 * School affiliate program: the referral ledger.
 *
 * Each school keeps its own affiliate members (the org-scoped `affiliates` table).
 * When a buyer arrives through a member's ?ref= link and pays for a course that has
 * affiliate tracking switched on, one referral row is written here with the
 * commission owed. The school then approves, voids or marks referrals paid from the
 * Affiliates dashboard. Affiliates are a Pro-and-up feature: no referral is recorded
 * for a school whose current plan doesn't include them.
 */
import { and, eq, sql } from "drizzle-orm";
import { affiliateCourseSettings, affiliates, lmsCourses } from "../../drizzle/schema";
import { schoolCanUseCourseSetting } from "./courseSettingsPlanEntitlement";

export const AFFILIATE_REF_PATTERN = /^[A-Za-z0-9_-]{2,64}$/;
export const REFERRAL_STATUSES = ["pending", "approved", "paid", "void"] as const;
export type ReferralStatus = typeof REFERRAL_STATUSES[number];

export function normalizeAffiliateCode(code: string | null | undefined): string | null {
  const trimmed = (code ?? "").trim();
  return AFFILIATE_REF_PATTERN.test(trimmed) ? trimmed.toUpperCase() : null;
}

let ensured: Promise<void> | null = null;
/** Additive and self-installing, so no manual migration step is needed on deploy. */
export async function ensureAffiliateReferralsTable(db: any) {
  if (!ensured) {
    ensured = db.execute(sql`CREATE TABLE IF NOT EXISTS \`course360_affiliate_referrals\` (
      \`id\` int AUTO_INCREMENT NOT NULL,
      \`orgId\` int NOT NULL,
      \`affiliateId\` int NOT NULL,
      \`contentType\` varchar(32) NOT NULL,
      \`contentId\` int NOT NULL,
      \`contentTitle\` varchar(255) NULL,
      \`purchaseRef\` varchar(128) NOT NULL,
      \`buyerUserId\` int NULL,
      \`saleAmount\` decimal(12,2) NOT NULL DEFAULT 0,
      \`commissionAmount\` decimal(12,2) NOT NULL DEFAULT 0,
      \`commissionLabel\` varchar(64) NULL,
      \`status\` varchar(16) NOT NULL DEFAULT 'pending',
      \`payoutNote\` varchar(255) NULL,
      \`paidAt\` timestamp NULL,
      \`createdAt\` timestamp NOT NULL DEFAULT (now()),
      CONSTRAINT \`course360_affiliate_referrals_id\` PRIMARY KEY(\`id\`),
      CONSTRAINT \`course360_affiliate_referrals_purchase\` UNIQUE(\`purchaseRef\`),
      KEY \`course360_affiliate_referrals_org\` (\`orgId\`,\`status\`),
      KEY \`course360_affiliate_referrals_affiliate\` (\`affiliateId\`,\`status\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`).then(() => undefined);
    ensured!.catch(() => { ensured = null; });
  }
  return ensured;
}

export function rowsOf(result: any): any[] {
  if (Array.isArray(result) && Array.isArray(result[0])) return result[0];
  if (Array.isArray(result)) return result;
  return result?.rows ?? [];
}

const roundMoney = (n: number) => Math.round(n * 100) / 100;

/**
 * Commission for one sale. A per-course percentage override wins; otherwise the
 * member's own rate applies (a percentage, or a fixed amount capped at the sale).
 */
export function affiliateCommission(
  saleAmount: number,
  member: { commissionType: string | null; commissionValue: number | null },
  coursePctOverride: number | null | undefined,
): { amount: number; label: string } {
  const sale = Math.max(0, Number(saleAmount) || 0);
  if (coursePctOverride != null) {
    const pct = Math.min(100, Math.max(0, coursePctOverride));
    return { amount: roundMoney(sale * pct / 100), label: `${pct}% (course rate)` };
  }
  const value = Math.max(0, Number(member.commissionValue) || 0);
  if (member.commissionType === "fixed") {
    return { amount: roundMoney(Math.min(value, sale)), label: `$${value.toFixed(2)} per sale` };
  }
  const pct = Math.min(100, value);
  return { amount: roundMoney(sale * pct / 100), label: `${pct}%` };
}

/** The active member of this school with this code, or null. */
export async function findSchoolAffiliate(db: any, orgId: number, code: string | null | undefined) {
  const normalized = normalizeAffiliateCode(code);
  if (!normalized) return null;
  const [member] = await db.select().from(affiliates)
    .where(and(eq(affiliates.orgId, orgId), eq(affiliates.code, normalized), eq(affiliates.isActive, true)))
    .limit(1);
  return member ?? null;
}

/**
 * Record the referral for a completed paid purchase. Safe to call more than once for
 * the same purchase (the purchase reference is unique). Never throws: a referral
 * problem must not block the buyer's access.
 */
export async function recordAffiliateReferral(db: any, input: {
  orgId: number;
  contentType: string;
  contentId: number;
  affiliateCode: string | null | undefined;
  saleAmount: number;
  purchaseRef: string;
  buyerUserId: number | null;
}): Promise<{ recorded: boolean; reason?: string }> {
  try {
    if (input.contentType !== "course") return { recorded: false, reason: "not_a_course" };
    if (!(input.saleAmount > 0)) return { recorded: false, reason: "free" };
    const member = await findSchoolAffiliate(db, input.orgId, input.affiliateCode);
    if (!member) return { recorded: false, reason: "no_member" };
    if (member.userId && input.buyerUserId && member.userId === input.buyerUserId) return { recorded: false, reason: "self_referral" };
    const [course] = await db.select({ id: lmsCourses.id, title: lmsCourses.title, orgId: lmsCourses.orgId })
      .from(lmsCourses).where(eq(lmsCourses.id, input.contentId)).limit(1);
    if (!course || course.orgId !== input.orgId) return { recorded: false, reason: "course_not_in_school" };
    const [settings] = await db.select().from(affiliateCourseSettings)
      .where(eq(affiliateCourseSettings.courseId, course.id)).limit(1);
    if (!settings?.affiliateEnabled) return { recorded: false, reason: "course_not_enabled" };
    if (!(await schoolCanUseCourseSetting(db, input.orgId, null, "affiliates"))) return { recorded: false, reason: "plan" };

    const commission = affiliateCommission(input.saleAmount, member, settings.commissionPctOverride);
    await ensureAffiliateReferralsTable(db);
    const result = await db.execute(sql`INSERT IGNORE INTO course360_affiliate_referrals
      (orgId, affiliateId, contentType, contentId, contentTitle, purchaseRef, buyerUserId, saleAmount, commissionAmount, commissionLabel, status)
      VALUES (${input.orgId}, ${member.id}, ${input.contentType}, ${course.id}, ${String(course.title ?? "").slice(0, 255)},
        ${input.purchaseRef}, ${input.buyerUserId}, ${roundMoney(input.saleAmount)}, ${commission.amount}, ${commission.label}, 'pending')`);
    const header = Array.isArray(result) ? result[0] : result;
    if (!header?.affectedRows) return { recorded: false, reason: "already_recorded" };
    await db.update(affiliates).set({
      totalSales: sql`${affiliates.totalSales} + 1`,
      totalEarned: sql`${affiliates.totalEarned} + ${commission.amount}`,
    }).where(eq(affiliates.id, member.id));
    return { recorded: true };
  } catch (error) {
    console.error("[affiliates] could not record referral", input.purchaseRef, error);
    return { recorded: false, reason: "error" };
  }
}

/** A refunded purchase earns no commission: void its referral unless it was already paid out. */
export async function voidAffiliateReferralForPurchase(db: any, purchaseRef: string) {
  try {
    await ensureAffiliateReferralsTable(db);
    const rows = rowsOf(await db.execute(sql`SELECT id, affiliateId, commissionAmount, status FROM course360_affiliate_referrals WHERE purchaseRef = ${purchaseRef} LIMIT 1`));
    const row = rows[0];
    if (!row || row.status === "void" || row.status === "paid") return;
    await db.execute(sql`UPDATE course360_affiliate_referrals SET status = 'void' WHERE id = ${row.id} AND status IN ('pending','approved')`);
    await db.update(affiliates).set({
      totalSales: sql`GREATEST(${affiliates.totalSales} - 1, 0)`,
      totalEarned: sql`GREATEST(${affiliates.totalEarned} - ${Number(row.commissionAmount)}, 0)`,
    }).where(eq(affiliates.id, row.affiliateId));
  } catch (error) {
    console.error("[affiliates] could not void referral", purchaseRef, error);
  }
}
