/**
 * Membership sales page, member page and Stripe sync.
 *
 * Memberships are managed on the Products pages (lms.memberships). This router
 * adds what the old LMS Admin memberships screen had and the Products editor
 * lacked:
 *
 * - Sales page: landing-page blocks shown at /memberships/:id to everyone.
 * - Member page: blocks shown at the same address to active members.
 * - Stripe sync: re-reads every recurring membership subscription from the
 *   school's Stripe account and applies it through the same reconciliation the
 *   school webhook uses, so a missed webhook can be repaired on demand.
 *
 * Page content lives in a self-installing table (course360_membership_pages),
 * so deploys need no manual migration (drizzle/0120 mirrors it).
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { getDb, getOrgIdForUserWithFallback, getUserById, requireOrgAdmin } from "../db";
import { membershipContent, membershipMembers, memberships } from "../../drizzle/schema";
import { course360RecurringBindings as bindings } from "../lib/course360HostedCheckoutTables";
import { course360HostedCheckoutPurchases as purchases } from "../lib/course360HostedCheckout";
import { resolveProtectedCourse360PurchaseGateway } from "../lib/course360SchoolStripeGateway";
import { reconcileCourse360HostedRecurring } from "../lib/course360HostedCheckoutLifecycle";

const TABLE = "course360_membership_pages";

let ensured: Promise<void> | null = null;
export async function ensureMembershipPagesTable(db: any) {
  if (!ensured) {
    ensured = db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS \`${TABLE}\` (
      \`membershipId\` int NOT NULL,
      \`orgId\` int NOT NULL,
      \`salesBlocks\` longtext,
      \`memberBlocks\` longtext,
      \`seoTitle\` varchar(255),
      \`seoDescription\` text,
      \`seoImage\` varchar(1024),
      \`updatedAt\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`${TABLE}_pk\` PRIMARY KEY(\`membershipId\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)).then(() => undefined);
    ensured!.catch(() => { ensured = null; });
  }
  return ensured;
}

function rowsOf(result: any): any[] {
  if (Array.isArray(result) && Array.isArray(result[0])) return result[0];
  if (Array.isArray(result)) return result;
  return result?.rows ?? [];
}

/** Blocks are stored as JSON; anything malformed reads back as an empty page. */
export function parseMembershipBlocks(value: unknown): Array<{ id: string; type: string; data: Record<string, unknown> }> {
  if (!value) return [];
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed)
      ? parsed.filter((b: any) => b && typeof b.id === "string" && typeof b.type === "string" && b.data && typeof b.data === "object")
      : [];
  } catch {
    return [];
  }
}

type PageRow = { salesBlocks: string | null; memberBlocks: string | null; seoTitle: string | null; seoDescription: string | null; seoImage: string | null };

async function readPage(db: any, membershipId: number, orgId: number): Promise<PageRow | null> {
  await ensureMembershipPagesTable(db);
  const result = await db.execute(sql`SELECT \`salesBlocks\`, \`memberBlocks\`, \`seoTitle\`, \`seoDescription\`, \`seoImage\` FROM \`course360_membership_pages\` WHERE \`membershipId\` = ${membershipId} AND \`orgId\` = ${orgId} LIMIT 1`);
  return rowsOf(result)[0] ?? null;
}

async function writePage(db: any, membershipId: number, orgId: number, patch: Partial<PageRow>) {
  await ensureMembershipPagesTable(db);
  const current = (await readPage(db, membershipId, orgId)) ?? { salesBlocks: null, memberBlocks: null, seoTitle: null, seoDescription: null, seoImage: null };
  const next = { ...current, ...patch };
  await db.execute(sql`INSERT INTO \`course360_membership_pages\` (\`membershipId\`, \`orgId\`, \`salesBlocks\`, \`memberBlocks\`, \`seoTitle\`, \`seoDescription\`, \`seoImage\`)
    VALUES (${membershipId}, ${orgId}, ${next.salesBlocks}, ${next.memberBlocks}, ${next.seoTitle}, ${next.seoDescription}, ${next.seoImage})
    ON DUPLICATE KEY UPDATE \`salesBlocks\` = VALUES(\`salesBlocks\`), \`memberBlocks\` = VALUES(\`memberBlocks\`), \`seoTitle\` = VALUES(\`seoTitle\`), \`seoDescription\` = VALUES(\`seoDescription\`), \`seoImage\` = VALUES(\`seoImage\`)`);
}

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  return db;
}

/** The membership must belong to the admin's active school. */
async function requireManagedMembership(ctx: { user: { id: number; role: string } }, membershipId: number) {
  const db = await requireDb();
  const [membership] = await db.select().from(memberships).where(eq(memberships.id, membershipId)).limit(1);
  if (!membership) throw new TRPCError({ code: "NOT_FOUND", message: "Membership not found" });
  const user = await getUserById(ctx.user.id);
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, user?.role ?? "member");
  if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "No school found for this account." });
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  if (membership.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This membership belongs to another school." });
  }
  return { db, membership };
}

const blocksInput = z.array(z.object({ id: z.string().min(1).max(100), type: z.string().min(1).max(100), data: z.record(z.string(), z.unknown()) }).passthrough()).max(200);

function isActiveMember(row: { status: string; expiresAt: Date | string | null } | undefined, now = Date.now()) {
  if (!row || row.status !== "active") return false;
  return row.expiresAt == null || new Date(row.expiresAt).getTime() > now;
}

export const membershipExtrasRouter = router({
  /** Sales page, member page and SEO fields for the editor. */
  getPages: protectedProcedure
    .input(z.object({ membershipId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const { db, membership } = await requireManagedMembership(ctx, input.membershipId);
      const page = await readPage(db, membership.id, membership.orgId);
      return {
        membershipId: membership.id,
        name: membership.name,
        salesBlocks: parseMembershipBlocks(page?.salesBlocks),
        memberBlocks: parseMembershipBlocks(page?.memberBlocks),
        seoTitle: page?.seoTitle ?? null,
        seoDescription: page?.seoDescription ?? null,
        seoImage: page?.seoImage ?? null,
      };
    }),

  saveSalesPage: protectedProcedure
    .input(z.object({ membershipId: z.number().int().positive(), blocks: blocksInput }))
    .mutation(async ({ ctx, input }) => {
      const { db, membership } = await requireManagedMembership(ctx, input.membershipId);
      await writePage(db, membership.id, membership.orgId, { salesBlocks: JSON.stringify(input.blocks) });
      return { success: true };
    }),

  saveMemberPage: protectedProcedure
    .input(z.object({ membershipId: z.number().int().positive(), blocks: blocksInput }))
    .mutation(async ({ ctx, input }) => {
      const { db, membership } = await requireManagedMembership(ctx, input.membershipId);
      await writePage(db, membership.id, membership.orgId, { memberBlocks: JSON.stringify(input.blocks) });
      return { success: true };
    }),

  saveSeo: protectedProcedure
    .input(z.object({
      membershipId: z.number().int().positive(),
      seoTitle: z.string().trim().max(255).nullable().optional(),
      seoDescription: z.string().trim().max(1000).nullable().optional(),
      seoImage: z.string().trim().max(1024).nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db, membership } = await requireManagedMembership(ctx, input.membershipId);
      await writePage(db, membership.id, membership.orgId, {
        seoTitle: input.seoTitle || null,
        seoDescription: input.seoDescription || null,
        seoImage: input.seoImage || null,
      });
      return { success: true };
    }),

  /**
   * Re-check every recurring subscription bought for this membership against
   * the school's Stripe account and update member access to match.
   */
  syncStripe: protectedProcedure
    .input(z.object({ membershipId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const { db, membership } = await requireManagedMembership(ctx, input.membershipId);
      const rows = await db.select().from(bindings).where(and(
        eq(bindings.orgId, membership.orgId),
        eq(bindings.contentType, "membership"),
        eq(bindings.contentId, membership.id),
      ));
      const summary = { checked: 0, active: 0, ended: 0, skipped: 0, errors: 0, details: [] as Array<{ userId: number; result: string }> };
      for (const binding of rows) {
        summary.checked++;
        try {
          const [purchase] = await db.select().from(purchases).where(and(eq(purchases.id, binding.purchaseId), eq(purchases.orgId, membership.orgId))).limit(1);
          const gateway = purchase ? await resolveProtectedCourse360PurchaseGateway(db, purchase) : null;
          if (!gateway) {
            summary.skipped++;
            summary.details.push({ userId: binding.userId, result: "The school's Stripe connection for this purchase is no longer active." });
            continue;
          }
          const result: any = await reconcileCourse360HostedRecurring({
            db,
            subscriptionId: binding.subscriptionId,
            verifiedAccountId: binding.accountId,
            verifiedOrgId: membership.orgId,
            livemode: binding.livemode === 1,
            gateway,
          });
          if (result?.active) summary.active++;
          else summary.ended++;
          summary.details.push({ userId: binding.userId, result: `Stripe status: ${result?.status ?? "unknown"}` });
        } catch (error) {
          summary.errors++;
          summary.details.push({ userId: binding.userId, result: error instanceof Error ? error.message.slice(0, 200) : "Sync failed" });
        }
      }
      return summary;
    }),

  /**
   * Public membership page. Everyone gets the sales page; signed-in active
   * members also get the member page. Inactive memberships are hidden unless
   * an admin of the school previews them.
   */
  getPublicPage: publicProcedure
    .input(z.object({ membershipId: z.number().int().positive(), preview: z.boolean().optional() }))
    .query(async ({ ctx, input }) => {
      const db = await requireDb();
      const [membership] = await db.select().from(memberships).where(eq(memberships.id, input.membershipId)).limit(1);
      if (!membership) throw new TRPCError({ code: "NOT_FOUND", message: "Membership not found" });

      let isPreview = false;
      if (input.preview && ctx.user) {
        try {
          await requireManagedMembership(ctx as any, membership.id);
          isPreview = true;
        } catch {
          isPreview = false;
        }
      }
      if (!membership.isActive && !isPreview) throw new TRPCError({ code: "NOT_FOUND", message: "Membership not found" });

      let isMember = false;
      if (ctx.user) {
        const [row] = await db.select({ status: membershipMembers.status, expiresAt: membershipMembers.expiresAt })
          .from(membershipMembers)
          .where(and(eq(membershipMembers.membershipId, membership.id), eq(membershipMembers.userId, ctx.user.id)))
          .orderBy(asc(membershipMembers.id));
        isMember = isActiveMember(row);
      }

      const page = await readPage(db, membership.id, membership.orgId);
      const included = await db.select({ contentType: membershipContent.contentType, contentId: membershipContent.contentId })
        .from(membershipContent).where(eq(membershipContent.membershipId, membership.id));

      return {
        id: membership.id,
        orgId: membership.orgId,
        name: membership.name,
        description: membership.description,
        price: Number(membership.price ?? 0),
        billingInterval: membership.billingInterval,
        trialDays: membership.trialDays ?? 0,
        isActive: membership.isActive,
        enrollmentClosed: membership.enrollmentClosed,
        includedCount: included.length,
        isMember,
        isPreview,
        salesBlocks: parseMembershipBlocks(page?.salesBlocks),
        // Only members (or the school's admins previewing) receive member-only content.
        memberBlocks: isMember || isPreview ? parseMembershipBlocks(page?.memberBlocks) : [],
        seoTitle: page?.seoTitle ?? null,
        seoDescription: page?.seoDescription ?? null,
        seoImage: page?.seoImage ?? null,
      };
    }),
});
