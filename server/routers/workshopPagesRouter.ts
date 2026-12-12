/**
 * Workshop public page, attendee page and capacity.
 *
 * Workshops are managed on the Products page (lms.workshops). This router adds
 * what the old LMS Admin workshops screen promised:
 *
 * - Sales page: landing-page blocks shown at /workshops/:id to everyone, with a
 *   Register button that opens the school's hosted checkout.
 * - Attendee page: blocks (and the meeting link) shown to registered people.
 * - Seat counts, so a full workshop stops taking registrations.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { getDb, getOrgIdForUserWithFallback, getUserById, requireOrgAdmin } from "../db";
import { workshopRegistrations, workshops } from "../../drizzle/schema";
import { createProductPagesStore, parseProductBlocks } from "../lib/productPagesStore";
import { resolvePublicOrganizationScope } from "../lib/publicOrgRequestScope";

const pageStore = createProductPagesStore("course360_workshop_pages", "workshopId");

/** Registration statuses that hold a seat and unlock the attendee page. */
export const SEAT_HOLDING_STATUSES = ["registered", "attended"] as const;

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  return db;
}

async function requireManagedWorkshop(ctx: { user: { id: number; role: string } }, workshopId: number) {
  const db = await requireDb();
  const [workshop] = await db.select().from(workshops).where(eq(workshops.id, workshopId)).limit(1);
  if (!workshop) throw new TRPCError({ code: "NOT_FOUND", message: "Workshop not found" });
  const user = await getUserById(ctx.user.id);
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, user?.role ?? "member");
  if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "No school found for this account." });
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  if (workshop.orgId !== activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "This workshop belongs to another school." });
  return { db, workshop };
}

export async function countWorkshopSeatsTaken(db: any, workshopId: number): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)` }).from(workshopRegistrations)
    .where(and(eq(workshopRegistrations.workshopId, workshopId), inArray(workshopRegistrations.status, [...SEAT_HOLDING_STATUSES])));
  return Number(row?.n ?? 0);
}

/** Null when the workshop has no attendee limit. */
export function workshopSpotsLeft(maxAttendees: number | null | undefined, taken: number): number | null {
  if (!maxAttendees || maxAttendees <= 0) return null;
  return Math.max(0, maxAttendees - taken);
}

const blocksInput = z.array(z.object({ id: z.string().min(1).max(100), type: z.string().min(1).max(100), data: z.record(z.string(), z.unknown()) }).passthrough()).max(200);
const idInput = z.object({ workshopId: z.number().int().positive() });

export const workshopPagesRouter = router({
  getPages: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { db, workshop } = await requireManagedWorkshop(ctx, input.workshopId);
    const page = await pageStore.read(db, workshop.id, workshop.orgId);
    return {
      id: workshop.id,
      name: workshop.title,
      salesBlocks: parseProductBlocks(page?.salesBlocks),
      memberBlocks: parseProductBlocks(page?.memberBlocks),
      seoTitle: page?.seoTitle ?? null,
      seoDescription: page?.seoDescription ?? null,
      seoImage: page?.seoImage ?? null,
    };
  }),

  saveSalesPage: protectedProcedure.input(idInput.extend({ blocks: blocksInput })).mutation(async ({ ctx, input }) => {
    const { db, workshop } = await requireManagedWorkshop(ctx, input.workshopId);
    await pageStore.write(db, workshop.id, workshop.orgId, { salesBlocks: JSON.stringify(input.blocks) });
    return { success: true };
  }),

  saveAttendeePage: protectedProcedure.input(idInput.extend({ blocks: blocksInput })).mutation(async ({ ctx, input }) => {
    const { db, workshop } = await requireManagedWorkshop(ctx, input.workshopId);
    await pageStore.write(db, workshop.id, workshop.orgId, { memberBlocks: JSON.stringify(input.blocks) });
    return { success: true };
  }),

  saveSeo: protectedProcedure.input(idInput.extend({
    seoTitle: z.string().trim().max(255).nullable().optional(),
    seoDescription: z.string().trim().max(1000).nullable().optional(),
    seoImage: z.string().trim().max(1024).nullable().optional(),
  })).mutation(async ({ ctx, input }) => {
    const { db, workshop } = await requireManagedWorkshop(ctx, input.workshopId);
    await pageStore.write(db, workshop.id, workshop.orgId, {
      seoTitle: input.seoTitle || null,
      seoDescription: input.seoDescription || null,
      seoImage: input.seoImage || null,
    });
    return { success: true };
  }),

  /** Seat summary for the editor. */
  getSeats: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { db, workshop } = await requireManagedWorkshop(ctx, input.workshopId);
    const taken = await countWorkshopSeatsTaken(db, workshop.id);
    return { taken, maxAttendees: workshop.maxAttendees ?? null, spotsLeft: workshopSpotsLeft(workshop.maxAttendees, taken) };
  }),

  /**
   * Public workshop page by id or slug. Drafts and archived workshops are
   * hidden unless the school's admin previews them. The meeting link and the
   * attendee page go only to registered people (or the admin previewing).
   */
  getPublicPage: publicProcedure
    .input(z.object({ idOrSlug: z.string().trim().min(1).max(255), preview: z.boolean().optional() }))
    .query(async ({ ctx, input }) => {
      const db = await requireDb();
      const byId = /^\d+$/.test(input.idOrSlug);
      const [workshop] = await db.select().from(workshops)
        .where(byId ? eq(workshops.id, Number(input.idOrSlug)) : eq(workshops.slug, input.idOrSlug)).limit(1);
      if (!workshop) throw new TRPCError({ code: "NOT_FOUND", message: "Workshop not found" });

      // On a school's own address, only that school's workshops are shown.
      const scope = await resolvePublicOrganizationScope(db as any, (ctx as any).req).catch(() => null);
      if (scope && scope.id !== workshop.orgId) throw new TRPCError({ code: "NOT_FOUND", message: "Workshop not found" });

      let isPreview = false;
      if (input.preview && ctx.user) {
        try { await requireManagedWorkshop(ctx as any, workshop.id); isPreview = true; } catch { isPreview = false; }
      }
      if (workshop.status !== "published" && !isPreview) throw new TRPCError({ code: "NOT_FOUND", message: "Workshop not found" });

      let isRegistered = false;
      if (ctx.user) {
        const [reg] = await db.select({ status: workshopRegistrations.status }).from(workshopRegistrations)
          .where(and(eq(workshopRegistrations.workshopId, workshop.id), eq(workshopRegistrations.userId, ctx.user.id))).limit(1);
        isRegistered = !!reg && (SEAT_HOLDING_STATUSES as readonly string[]).includes(reg.status);
      }
      const taken = await countWorkshopSeatsTaken(db, workshop.id);
      const spotsLeft = workshopSpotsLeft(workshop.maxAttendees, taken);
      const page = await pageStore.read(db, workshop.id, workshop.orgId);
      const insider = isRegistered || isPreview;
      return {
        id: workshop.id,
        orgId: workshop.orgId,
        slug: workshop.slug,
        title: workshop.title,
        shortDescription: workshop.shortDescription,
        description: workshop.description,
        coverImageUrl: workshop.coverImageUrl,
        status: workshop.status,
        format: workshop.format,
        location: workshop.location,
        startDate: workshop.startDate,
        endDate: workshop.endDate,
        timezone: workshop.timezone,
        price: Number(workshop.price ?? 0),
        compareAtPrice: workshop.compareAtPrice ? Number(workshop.compareAtPrice) : null,
        currency: workshop.currency,
        isFree: workshop.isFree || Number(workshop.price ?? 0) === 0,
        instructorName: workshop.instructorName,
        instructorBio: workshop.instructorBio,
        instructorImageUrl: workshop.instructorImageUrl,
        enrollmentClosed: workshop.enrollmentClosed,
        spotsLeft,
        isFull: spotsLeft === 0,
        isRegistered,
        isPreview,
        virtualUrl: insider ? workshop.virtualUrl : null,
        salesBlocks: parseProductBlocks(page?.salesBlocks),
        memberBlocks: insider ? parseProductBlocks(page?.memberBlocks) : [],
        seoTitle: page?.seoTitle ?? null,
        seoDescription: page?.seoDescription ?? null,
        seoImage: page?.seoImage ?? null,
      };
    }),
});
