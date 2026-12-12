/**
 * Checkout terms settings: school-wide additional terms and per-item overrides.
 * The school's Terms of Service, Privacy Policy and "Show terms before checkout"
 * switch stay on orgs.getLegalDocs / orgs.updateLegalDocs.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { eq } from "drizzle-orm";
import { organizations } from "../../drizzle/schema";
import { getDb } from "../db";
import { course360LaunchTenantExactAdmin } from "../lib/course360LaunchTenantSecurity";
import { resolvePublicOrganizationScope } from "../lib/publicOrgRequestScope";
import {
  CHECKOUT_TERMS_CONTENT_TYPES,
  assertCheckoutItemInSchool,
  getCheckoutItemOwner,
  getItemCheckoutTerms,
  getSchoolCheckoutTerms,
  isCheckoutTermsContentType,
  resolveCheckoutTermsForItem,
  saveItemCheckoutTerms,
  saveSchoolCheckoutTerms,
} from "../lib/checkoutTermsSettings";
import { CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH } from "../../shared/checkoutTerms";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  return db;
}

const itemInput = z.object({
  contentType: z.enum(CHECKOUT_TERMS_CONTENT_TYPES),
  contentId: z.number().int().positive(),
});

async function requireItemAdmin(ctx: any, contentType: typeof CHECKOUT_TERMS_CONTENT_TYPES[number], contentId: number) {
  const db = await requireDb();
  const owner = await getCheckoutItemOwner(db, contentType, contentId);
  assertCheckoutItemInSchool(owner);
  await course360LaunchTenantExactAdmin(ctx.user, owner!.orgId);
  return { db, orgId: owner!.orgId };
}

export const checkoutTermsRouter = router({
  /** Public: what a buyer must accept before checkout for one item (for pages with their own buy button). */
  forItem: publicProcedure
    .input(z.object({
      contentType: z.string().min(1).max(40),
      contentId: z.number().int().positive().optional(),
      /** Page-builder blocks without a catalog item: the school is resolved from the request host. */
      orgSlug: z.string().min(1).max(100).optional(),
    }))
    .query(async ({ ctx, input }) => {
      const db = await requireDb();
      let orgId: number | null = null;
      if (input.contentId && isCheckoutTermsContentType(input.contentType)) {
        const owner = await getCheckoutItemOwner(db, input.contentType, input.contentId);
        assertCheckoutItemInSchool(owner);
        orgId = owner!.orgId;
      } else {
        const scope = await resolvePublicOrganizationScope(db as any, ctx.req, input.orgSlug);
        orgId = scope?.id ?? null;
      }
      if (!orgId) throw new TRPCError({ code: "NOT_FOUND", message: "School not found" });
      const [org] = await db.select({ slug: organizations.slug, isActive: organizations.isActive })
        .from(organizations).where(eq(organizations.id, orgId)).limit(1);
      if (!org?.isActive) throw new TRPCError({ code: "NOT_FOUND", message: "School not found" });
      const terms = await resolveCheckoutTermsForItem(db, input.contentType, input.contentId ?? null, orgId);
      return { ...terms, orgSlug: org.slug };
    }),

  getSchoolSettings: protectedProcedure
    .input(z.object({ orgId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
      return getSchoolCheckoutTerms(await requireDb(), input.orgId);
    }),

  saveSchoolSettings: protectedProcedure
    .input(z.object({
      orgId: z.number().int().positive(),
      downloadTerms: z.string().max(CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH),
      productTerms: z.string().max(CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH),
    }))
    .mutation(async ({ ctx, input }) => {
      await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
      return saveSchoolCheckoutTerms(await requireDb(), input.orgId, { downloadTerms: input.downloadTerms, productTerms: input.productTerms });
    }),

  /** The item's override plus what a buyer would see right now (for the editor preview). */
  getItemSettings: protectedProcedure
    .input(itemInput)
    .query(async ({ ctx, input }) => {
      const { db, orgId } = await requireItemAdmin(ctx, input.contentType, input.contentId);
      const override = await getItemCheckoutTerms(db, orgId, input.contentType, input.contentId);
      const effective = await resolveCheckoutTermsForItem(db, input.contentType, input.contentId, orgId);
      const school = await getSchoolCheckoutTerms(db, orgId);
      return { orgId, override, effective, school };
    }),

  saveItemSettings: protectedProcedure
    .input(itemInput.extend({
      display: z.enum(["inherit", "show", "hide"]),
      additionalTermsMode: z.enum(["inherit", "custom", "none"]),
      additionalTermsText: z.string().max(CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db, orgId } = await requireItemAdmin(ctx, input.contentType, input.contentId);
      return saveItemCheckoutTerms(db, orgId, input.contentType, input.contentId, {
        display: input.display,
        additionalTermsMode: input.additionalTermsMode,
        additionalTermsText: input.additionalTermsText,
      });
    }),
});
