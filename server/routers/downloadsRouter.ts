import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "../_core/context";
import { course360LaunchCorrectiveLegacyField, course360LaunchCorrectiveLegacyString, course360LaunchCorrectiveLegacyBoolean } from "../lib/course360LaunchCorrectiveLegacyFields";
import { course360LaunchCorrectiveDownloadCheckout } from "../lib/course360LaunchCorrectiveCommerce";
import { createCourse360DigitalBundleCheckout } from "../lib/course360LaunchContinuationDigitalBundleCheckout";
import { hasCourse360DigitalBundleAuthority } from "../lib/course360LaunchContinuationDigitalBundleAuthority";
import { z } from "zod";
import { and, desc, eq, sql, asc } from "drizzle-orm";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { storagePut } from "../storage";
import { getDb, getUserById, getOrCreateAccessToken, requireOrgAdmin, isPlatformAdmin, getOrgIdForUser, getOrgIdForUserWithFallback, getOrgBySlug, getPrimaryOrgId } from "../db";
import {
  digitalProducts,
  digitalProductFiles,
  digitalProductPrices,
  digitalPurchases,
  digitalDownloadEvents,
  digitalOrders,
  digitalBundles,
  digitalBundleItems,
  digitalBundlePurchases,
  users,
  lmsArchive,
  coupons,
  organizations,
} from "../../drizzle/schema";
import { sendEmail } from "../sendgrid";
import { sendEmailViaOrg } from "../_core/email";
import { invokeLLM } from "../_core/llm";
import { buildOrderBumpCheckoutLine } from "../lib/orderBumpCheckout";
import { extractJson, parseLandingBlocks } from "../lib/extractJson";
import { sendDownloadAccessEmail, sendBundleAccessEmail } from "../lib/enrollmentEmail";
import { addToAllContacts } from "../lib/emailListHelper";
import { couponIsRedeemableForTarget, couponIsRedeemableForCheckout } from "../lib/couponTargeting";
import { getOrgBaseUrl } from "../lib/orgUrl";
import { hasCourse360SourceEntitlement } from "../lib/course360HostedCheckoutEntitlements";
import { requireCourse360LaunchSchoolCommerceLearner } from "../lib/course360LaunchSchoolCommerce";
import { course360LaunchSchoolCommercePublicProduct, course360LaunchSchoolCommerceProtectedFiles } from "../lib/course360LaunchSchoolCommerceDelivery";

async function assertAdmin(ctx: any) {
  const orgId = await getOrgIdForUserWithFallback(ctx.user!.id, ctx.user!.role);
  if (!orgId) throw new TRPCError({ code: "FORBIDDEN", message: "No active organization found" });
  await requireOrgAdmin(ctx.user!.id, ctx.user!.role, orgId);
  return orgId;
}

/** Keys from /api/media-upload look like org-<id>/<folder>/<time>-<rand>-<name>. */
export function isUploadedKeyForOrg(fileKey: string, orgId: number): boolean {
  return fileKey.startsWith(`org-${orgId}/`) && !fileKey.includes("..");
}

/** Reports only cover the school the admin is working in. */
async function requireReportsOrg(ctx: any, orgId: number) {
  const activeOrgId = await assertAdmin(ctx);
  if (orgId !== activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "Switch to this school to see its reports." });
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return db;
}

async function assertProductAccess(ctx: any, productId: number) {
  const activeOrgId = await assertAdmin(ctx);
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [product] = await db.select().from(digitalProducts).where(eq(digitalProducts.id, productId)).limit(1);
  if (!product) throw new TRPCError({ code: "NOT_FOUND" });
  if (!isPlatformAdmin(ctx.user!.role) && product.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Digital product does not belong to the active organization" });
  }
  return { db, product };
}

async function assertBundleAccess(ctx: any, bundleId: number) {
  const activeOrgId = await assertAdmin(ctx);
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [bundle] = await db.select().from(digitalBundles).where(eq(digitalBundles.id, bundleId)).limit(1);
  if (!bundle) throw new TRPCError({ code: "NOT_FOUND" });
  if (!isPlatformAdmin(ctx.user!.role) && bundle.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Digital bundle does not belong to the active organization" });
  }
  return { db, bundle };
}

function isAdminRole(role: string | undefined): boolean {
  return ["site_owner", "site_admin", "org_super_admin", "org_admin", "admin"].includes(role ?? "");
}

// ─── Public Router ──────────────────────────────────────────────────────────
export const downloadsPublicRouter = router({
  /** List published digital products */
  list: publicProcedure
    .input(z.object({
      page: z.number().min(1).default(1),
      limit: z.number().min(1).max(50).default(12),
      search: z.string().optional(),
      orgSlug: z.string().min(1).max(100).optional(),
    }).optional())
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return { products: [], total: 0 };
      const page = input?.page ?? 1;
      const limit = input?.limit ?? 12;
      const offset = (page - 1) * limit;

      const scopeOrgId = input?.orgSlug
        ? (await getOrgBySlug(input.orgSlug))?.id ?? null
        : await getPrimaryOrgId();
      if (scopeOrgId === null) return { products: [], total: 0 };

      const conditions = [
        eq(digitalProducts.status, "published"),
        eq(digitalProducts.showInLibrary, true),
        eq(digitalProducts.orgId, scopeOrgId),
      ];
      if (input?.search) {
        conditions.push(sql`${digitalProducts.title} LIKE ${"%%" + input.search + "%%"}`);
      }

      const [products, countResult] = await Promise.all([
        db.select().from(digitalProducts)
          .where(and(...conditions))
          .orderBy(asc(digitalProducts.libraryOrder), desc(digitalProducts.createdAt))
          .limit(limit).offset(offset),
        db.select({ count: sql<number>`count(*)` }).from(digitalProducts)
          .where(and(...conditions)),
      ]);

      return { products: products.map(course360LaunchSchoolCommercePublicProduct), total: countResult[0]?.count ?? 0 };
    }),

  /** Get single product by slug (public landing page) */
  getBySlug: publicProcedure
    .input(z.object({ slug: z.string(), preview: z.boolean().optional() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [product] = await db.select().from(digitalProducts)
        .where(eq(digitalProducts.slug, input.slug)).limit(1);
      // 'published' and 'hidden' are accessible by direct URL; draft/archived/private are not
      // Admins can always see any product regardless of status
      const isAdmin = isAdminRole(ctx.user?.role);
      if (!product || (!isAdmin && (product.status === "draft" || product.status === "archived" || product.status === "private"))) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Product not found" });
      }
      // Get file count (not full URLs — those are only for purchasers)
      const files = await db.select({
        id: digitalProductFiles.id,
        fileName: digitalProductFiles.fileName,
        fileSize: digitalProductFiles.fileSize,
        mimeType: digitalProductFiles.mimeType,
      }).from(digitalProductFiles)
        .where(eq(digitalProductFiles.productId, product.id))
        .orderBy(asc(digitalProductFiles.sortOrder));

      // Download Page content is for buyers only: getDownloadFiles serves it.
      const { memberPageBlocksAbove: _above, memberPageBlocksBelow: _below, ...publicProduct } = course360LaunchSchoolCommercePublicProduct(product);
      return { ...publicProduct, files };
    }),

  /** Resolve a download product ID to its slug (used for opt-out link redirect) */
  getSlugById: publicProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return null;
      const [p] = await db.select({ slug: digitalProducts.slug }).from(digitalProducts)
        .where(eq(digitalProducts.id, input.id)).limit(1);
      return p?.slug ?? null;
    }),
});

/**
 * Checkout charges the product's active row in digital_product_prices, while the
 * Digital Downloads admin edits digitalProducts.price / isFree. Keep exactly one
 * active one-time price row in step with them (none when the product is free).
 */
async function syncDownloadPrice(db: any, productId: number, isFree: boolean | null | undefined, price: number | null | undefined) {
  const amount = Number(price ?? 0);
  const rows = await db.select().from(digitalProductPrices).where(eq(digitalProductPrices.productId, productId));
  if (isFree || !Number.isFinite(amount) || amount <= 0) {
    if (rows.some((r: any) => r.isActive)) {
      await db.update(digitalProductPrices).set({ isActive: false }).where(eq(digitalProductPrices.productId, productId));
    }
    return;
  }
  const value = amount.toFixed(2);
  const [keep, ...others] = [...rows.filter((r: any) => r.isActive), ...rows.filter((r: any) => !r.isActive)];
  if (keep) {
    await db.update(digitalProductPrices).set({ amount: value, type: "one_time", isActive: true }).where(eq(digitalProductPrices.id, keep.id));
  } else {
    await db.insert(digitalProductPrices).values({ productId, label: "Full access", type: "one_time", amount: value, currency: "USD", isActive: true });
  }
  for (const other of others) {
    if (other.isActive) await db.update(digitalProductPrices).set({ isActive: false }).where(eq(digitalProductPrices.id, other.id));
  }
}

// ─── Learner Router (authenticated) ─────────────────────────────────────────
export const downloadsLearnerRouter = router({
  /** Check if user has purchased a product */
  hasPurchased: protectedProcedure
    .input(z.object({ productId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return { purchased: false };
      const [product] = await db.select().from(digitalProducts).where(eq(digitalProducts.id, input.productId)).limit(1);
      if (!product) return { purchased: false };
      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, product.orgId);
      return { purchased: await hasCourse360SourceEntitlement(db, { orgId: product.orgId, userId: ctx.user.id, family: "download", resourceId: product.id }) };
    }),

  /** Get download links for a purchased product */
  getDownloadFiles: protectedProcedure
    .input(z.object({ productId: z.number(), preview: z.boolean().optional() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      // Check if product is free or user has purchased
      const [product] = await db.select().from(digitalProducts)
        .where(eq(digitalProducts.id, input.productId)).limit(1);
      if (!product) throw new TRPCError({ code: "NOT_FOUND" });

      // Admin preview mode bypasses purchase check
      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, product.orgId);
      let isAdminPreview = false;
      if (input.preview) {
        await requireOrgAdmin(ctx.user.id, ctx.user.role, product.orgId);
        isAdminPreview = true;
      }
      if (!product.isFree && !isAdminPreview) {
        if (!await hasCourse360SourceEntitlement(db, { orgId: product.orgId, userId: ctx.user.id, family: "download", resourceId: product.id })) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Current download access is required. Contact the school owner for purchase recovery." });
        }
      }

      const files = await db.select().from(digitalProductFiles)
        .where(eq(digitalProductFiles.productId, input.productId))
        .orderBy(asc(digitalProductFiles.sortOrder));

      return { product: course360LaunchSchoolCommercePublicProduct(product), files: course360LaunchSchoolCommerceProtectedFiles(files, isAdminPreview) };
    }),

  /** List user's purchased digital products */
  myPurchases: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return [];
    const purchases = await db.select({
      purchaseId: digitalPurchases.id,
      purchasedAt: digitalPurchases.purchasedAt,
      productId: digitalProducts.id,
      title: digitalProducts.title,
      thumbnailUrl: digitalProducts.thumbnailUrl,
      slug: digitalProducts.slug,
    }).from(digitalPurchases)
      .innerJoin(digitalProducts, eq(digitalPurchases.productId, digitalProducts.id))
      .where(eq(digitalPurchases.userId, ctx.user.id))
      .orderBy(desc(digitalPurchases.purchasedAt));
    return purchases;
  }),

  /**
   * Legacy generic pre-validation has no trustworthy product context and cannot
   * enforce organization-owned coupon targets. Checkout validates the code only
   * after resolving the exact organization-owned item.
   */
  validatePromoCode: publicProcedure
    .input(z.object({ code: z.string().min(1) }))
    .query(async () => ({
      valid: false as const,
      message: "Discount codes are verified securely when you continue to checkout.",
    })),

  /** Create Stripe checkout session for a digital product */
  createCheckout: protectedProcedure
    .input(z.object({ productId: z.number(), orderBumpId: z.number().optional(), promoCode: z.string().optional(), affiliateCode: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      const { lmsCheckoutLearnerRouter } = await import("./lmsCheckoutRouter");
      return course360LaunchCorrectiveDownloadCheckout(ctx, input, value => lmsCheckoutLearnerRouter.createCaller(ctx).createHostedCheckoutSession(value));
    }),

  /** Track a file download event (analytics) */
  trackDownload: protectedProcedure
    .input(z.object({ productId: z.number(), fileId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await db.insert(digitalDownloadEvents).values({
        userId: ctx.user.id,
        productId: input.productId,
        fileId: input.fileId,
      });
      // Increment product download count
      await db.update(digitalProducts)
        .set({ downloadCount: sql`download_count + 1` })
        .where(eq(digitalProducts.id, input.productId));

      // Track IP access for sharing monitoring (non-blocking)
      const { logIpAccess } = await import("../jobs/sharingMonitor");
      const fwd = ctx.req?.headers?.["x-forwarded-for"];
      const ip = typeof fwd === "string" ? fwd.split(",")[0].trim() : ctx.req?.socket?.remoteAddress || "unknown";
      logIpAccess({ userId: ctx.user.id, ipAddress: ip, userAgent: ctx.req?.headers?.["user-agent"] || undefined, contentType: "download", contentId: input.productId }).catch(() => {});

      // Log to unified activity table
      try {
        const { userActivityLogs } = await import("../../drizzle/schema");
        await db.insert(userActivityLogs).values({
          userId: ctx.user.id,
          eventType: 'download',
          description: `Downloaded file (product ${input.productId}, file ${input.fileId})`,
          ipAddress: ip.substring(0, 64),
          userAgent: ctx.req?.headers?.["user-agent"]?.substring(0, 500) ?? null,
          metadata: { productId: input.productId, fileId: input.fileId },
        });
      } catch (e) { /* non-blocking */ }

      return { success: true };
    }),

  /** Create Stripe checkout session for a bundle */
  createBundleCheckout: protectedProcedure
    .input(z.object({ bundleId: z.number().int().positive(), affiliateCode: z.string().max(128).regex(/^[A-Za-z0-9_-]+$/).optional(), promoCode: z.string().max(255).optional() }))
    .mutation(async ({ ctx, input }) => {
      return createCourse360DigitalBundleCheckout(ctx, input);
    }),

  /** List published bundles */
  listBundles: publicProcedure.query(async () => {
    const db = await getDb();
    if (!db) return [];
    const bundles = await db.select().from(digitalBundles)
      .where(eq(digitalBundles.status, "published"))
      .orderBy(desc(digitalBundles.createdAt));
    // Get items for each bundle
    const result = await Promise.all(bundles.map(async (bundle) => {
      const items = await db.select({
        productId: digitalBundleItems.productId,
        title: digitalProducts.title,
        thumbnailUrl: digitalProducts.thumbnailUrl,
        slug: digitalProducts.slug,
      }).from(digitalBundleItems)
        .innerJoin(digitalProducts, eq(digitalBundleItems.productId, digitalProducts.id))
        .where(eq(digitalBundleItems.bundleId, bundle.id))
        .orderBy(asc(digitalBundleItems.sortOrder));
      return { ...bundle, items };
    }));
    return result;
  }),

  /** Get bundle by slug */
  getBundleBySlug: publicProcedure
    .input(z.object({ slug: z.string() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [bundle] = await db.select().from(digitalBundles)
        .where(eq(digitalBundles.slug, input.slug)).limit(1);
      if (!bundle || bundle.status !== "published") throw new TRPCError({ code: "NOT_FOUND" });
      const items = await db.select({
        productId: digitalBundleItems.productId,
        title: digitalProducts.title,
        thumbnailUrl: digitalProducts.thumbnailUrl,
        slug: digitalProducts.slug,
        price: digitalProducts.price,
        isFree: digitalProducts.isFree,
      }).from(digitalBundleItems)
        .innerJoin(digitalProducts, eq(digitalBundleItems.productId, digitalProducts.id))
        .where(eq(digitalBundleItems.bundleId, bundle.id))
        .orderBy(asc(digitalBundleItems.sortOrder));
      return { ...bundle, items };
    }),

  /** Check if user has purchased a bundle */
  hasPurchasedBundle: protectedProcedure
    .input(z.object({ bundleId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return { purchased: false };
      const [bundle] = await db.select().from(digitalBundles).where(eq(digitalBundles.id, input.bundleId)).limit(1);
      if (!bundle?.orgId) return { purchased: false };
      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, bundle.orgId);
      return { purchased: await hasCourse360DigitalBundleAuthority(db, { orgId: bundle.orgId, userId: ctx.user.id, bundleId: bundle.id }) };
    }),
});

// ─── Admin Router ───────────────────────────────────────────────────────────
export const downloadsAdminRouter = router({
  // ── School-wide reports (Downloads Reports page) ───────────────────────────
  /** Products of the active school, for the reports filter. */
  listProducts: protectedProcedure
    .input(z.object({ orgId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const db = await requireReportsOrg(ctx, input.orgId);
      return db.select({ id: digitalProducts.id, title: digitalProducts.title })
        .from(digitalProducts).where(eq(digitalProducts.orgId, input.orgId)).orderBy(asc(digitalProducts.title));
    }),

  /** Orders of the active school, newest first (latest 1,000). */
  listOrders: protectedProcedure
    .input(z.object({ orgId: z.number().int().positive(), productId: z.number().int().positive().optional() }))
    .query(async ({ ctx, input }) => {
      const db = await requireReportsOrg(ctx, input.orgId);
      const where = input.productId
        ? and(eq(digitalOrders.orgId, input.orgId), eq(digitalOrders.productId, input.productId))
        : eq(digitalOrders.orgId, input.orgId);
      return db.select({
        id: digitalOrders.id, productId: digitalOrders.productId, buyerEmail: digitalOrders.buyerEmail,
        buyerName: digitalOrders.buyerName, amount: digitalOrders.amount, currency: digitalOrders.currency,
        status: digitalOrders.status, downloadCount: digitalOrders.downloadCount, createdAt: digitalOrders.createdAt,
        paidAt: digitalOrders.paidAt, accessExpiresAt: digitalOrders.accessExpiresAt,
      }).from(digitalOrders).where(where).orderBy(desc(digitalOrders.id)).limit(1000);
    }),

  /** Buyer file downloads for the active school's products (latest 1,000). */
  listDownloadLogs: protectedProcedure
    .input(z.object({ orgId: z.number().int().positive(), productId: z.number().int().positive().optional() }))
    .query(async ({ ctx, input }) => {
      const db = await requireReportsOrg(ctx, input.orgId);
      const where = input.productId
        ? and(eq(digitalProducts.orgId, input.orgId), eq(digitalDownloadEvents.productId, input.productId))
        : eq(digitalProducts.orgId, input.orgId);
      const rows = await db.select({
        id: digitalDownloadEvents.id, purchaseId: digitalDownloadEvents.purchaseId, productId: digitalDownloadEvents.productId,
        downloadedAt: digitalDownloadEvents.downloadedAt,
      }).from(digitalDownloadEvents)
        .innerJoin(digitalProducts, eq(digitalProducts.id, digitalDownloadEvents.productId))
        .where(where).orderBy(desc(digitalDownloadEvents.id)).limit(1000);
      return rows.map(r => ({ id: r.id, orderId: r.purchaseId ?? 0, productId: r.productId, downloadedAt: r.downloadedAt, ipAddress: null as string | null }));
    }),

  /** List all digital products (admin) — scoped to caller's org unless platform admin */
  list: protectedProcedure.query(async ({ ctx }) => {
    await assertAdmin(ctx);
    const db = await getDb();
    if (!db) return [];
    // Everyone, platform admins included, sees only the school they are working in.
    // A platform admin reaches another school's products by switching into that school.
    const orgId = await assertAdmin(ctx);
    return db.select().from(digitalProducts).where(eq(digitalProducts.orgId, orgId)).orderBy(asc(digitalProducts.libraryOrder), desc(digitalProducts.createdAt));
  }),

  /** Reorder digital products in the Education Library */
  reorder: protectedProcedure
    .input(z.object({
      products: z.array(z.object({ id: z.number(), libraryOrder: z.number() })),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await Promise.all(input.products.map(({ id }) => assertProductAccess(ctx, id)));
      await Promise.all(
        input.products.map(({ id, libraryOrder }) =>
          db.update(digitalProducts).set({ libraryOrder }).where(eq(digitalProducts.id, id))
        )
      );
      return { success: true };
    }),

  /** Get single product with files (admin) */
  get: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      const { db, product } = await assertProductAccess(ctx, input.id);
      const files = await db.select().from(digitalProductFiles)
        .where(eq(digitalProductFiles.productId, product.id))
        .orderBy(asc(digitalProductFiles.sortOrder));
      return { ...product, files };
    }),

  /** Create a new digital product */
  create: protectedProcedure
    .input(z.object({
      title: z.string().min(1),
      subtitle: z.string().optional(),
      description: z.string().optional(),
      price: z.number().min(0).default(0),
      isFree: z.boolean().default(false),
      bundleOnly: z.boolean().default(false),
      thumbnailUrl: z.string().optional(),
      status: z.enum(["draft", "published", "hidden", "private", "archived"]).default("draft"),
      landingHeadline: z.string().optional(),
      landingBody: z.string().optional(),
      landingFeatures: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      // Generate slug
      let slug = input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const [existing] = await db.select({ id: digitalProducts.id }).from(digitalProducts)
        .where(eq(digitalProducts.slug, slug)).limit(1);
            if (existing) slug += `-${Date.now().toString(36)}`;
      const orgId = await assertAdmin(ctx);
      const [result] = await db.insert(digitalProducts).values({
        ...input,
        price: String(input.price),
        visibility: input.status,
        slug,
        orgId,
        // fileUrl/fileKey are NOT NULL with no default in MySQL. A new product
        // has no file yet (files live in digital_product_files), so store
        // empty strings instead of letting the insert fall back to DEFAULT.
        fileUrl: "",
        fileKey: "",
      }).$returningId().catch((err: any) => {
        // Drizzle's message only repeats the SQL. The database's own reason
        // (missing column, NOT NULL with no default, ...) is on err.cause.
        const reason = err?.cause?.sqlMessage ?? err?.cause?.message ?? err?.sqlMessage;
        console.error("[downloads.create] insert into digital_products failed:", reason ?? err);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: reason ? `Could not create the product: ${reason}` : "Could not create the product.",
          cause: err,
        });
      });
      await syncDownloadPrice(db, result.id, input.isFree, input.price);
      return { id: result.id, slug };
    }),
  /** Update a digital product */
  update: protectedProcedure
    .input(z.object({
      id: z.number(),
      title: z.string().optional(),
      subtitle: z.string().nullable().optional(),
      description: z.string().nullable().optional(),
      price: z.number().min(0).optional(),
      isFree: z.boolean().optional(),
      bundleOnly: z.boolean().optional(),
      thumbnailUrl: z.string().nullable().optional(),
      status: z.enum(["draft", "published", "hidden", "private", "archived"]).optional(),
      landingHeadline: z.string().nullable().optional(),
      landingBody: z.string().nullable().optional(),
      landingFeatures: z.string().nullable().optional(),
      landingBlocks: z.string().nullable().optional(),
      metaTitle: z.string().nullable().optional(),
      metaDescription: z.string().nullable().optional(),
      showInLibrary: z.boolean().optional(),
      // Checkout purchase terms override (content-level > org-level > platform default)
      purchaseTermsAgreement: z.string().max(2048).nullable().optional(),
      purchaseTermsLink1Label: z.string().max(255).nullable().optional(),
      purchaseTermsLink1Url: z.string().max(1024).nullable().optional(),
      purchaseTermsLink2Label: z.string().max(255).nullable().optional(),
      purchaseTermsLink2Url: z.string().max(1024).nullable().optional(),
      enrollmentClosed: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db, product } = await assertProductAccess(ctx, input.id);
      const { id, price, ...rest } = input;
      const data: Record<string, unknown> = { ...rest };
      if (price !== undefined) data.price = String(price);
      // Checkout and the public catalog read `visibility`; the admin edits `status`.
      if (input.status) data.visibility = input.status;
      await db.update(digitalProducts).set(data).where(eq(digitalProducts.id, id));
      if (price !== undefined || input.isFree !== undefined) {
        await syncDownloadPrice(db, id, input.isFree ?? product.isFree, price ?? Number(product.price ?? 0));
      }
      return { success: true };
    }),

  /** Get landing page blocks for a digital product */
  getLandingBlocks: protectedProcedure
    .input(z.object({ productId: z.number() }))
    .query(async ({ ctx, input }) => {
      const { product } = await assertProductAccess(ctx, input.productId);
      return {
        blocks: product.landingBlocks ? JSON.parse(product.landingBlocks) : null,
        productTitle: product.title,
        productSlug: product.slug,
        heroTitle: product.landingHeadline ?? product.title,
        heroSubtitle: product.subtitle ?? "",
        heroImageUrl: product.thumbnailUrl ?? "",
        seoTitle: product.seoTitle ?? null,
        seoDescription: product.seoDescription ?? null,
        seoImage: product.seoImage ?? null,
      };
    }),

  /** Save SEO / link preview settings for a digital product landing page */
  saveLandingPageSeo: protectedProcedure
    .input(z.object({
      productId: z.number(),
      seoTitle: z.string().nullable().optional(),
      seoDescription: z.string().nullable().optional(),
      seoImage: z.string().nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db } = await assertProductAccess(ctx, input.productId);
      await db.update(digitalProducts)
        .set({
          seoTitle: input.seoTitle ?? null,
          seoDescription: input.seoDescription ?? null,
          seoImage: input.seoImage ?? null,
        })
        .where(eq(digitalProducts.id, input.productId));
      return { success: true };
    }),

  /** Save landing page blocks for a digital product */
  saveLandingBlocks: protectedProcedure
    .input(z.object({
      productId: z.number(),
      blocks: z.array(z.any()),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db } = await assertProductAccess(ctx, input.productId);
      const blocksJson = JSON.stringify(input.blocks);
      await db.update(digitalProducts)
        .set({ landingBlocks: blocksJson })
        .where(eq(digitalProducts.id, input.productId));
      return { success: true };
    }),

  /** Archive a digital product to trash (soft delete, purged after 30 days) */
  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const { db, product } = await assertProductAccess(ctx, input.id);
      const purgeAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await db.insert(lmsArchive).values({
        itemType: "download",
        originalId: product.id,
        title: product.title,
        snapshot: JSON.stringify(product),
        deletedByUserId: ctx.user.id,
        purgeAt,
      });
      await db.delete(digitalProductFiles).where(eq(digitalProductFiles.productId, input.id));
      await db.delete(digitalProducts).where(eq(digitalProducts.id, input.id));
      return { success: true };
    }),

  /** Upload a file to a digital product */
  uploadFile: protectedProcedure
    .input(z.object({
      productId: z.number(),
      fileName: z.string(),
      fileBase64: z.string(),
      mimeType: z.string().optional(),
      fileSize: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db } = await assertProductAccess(ctx, input.productId);

      const buffer = Buffer.from(input.fileBase64, "base64");
      const suffix = Math.random().toString(36).slice(2, 8);
      const fileKey = `digital-downloads/${input.productId}/${suffix}-${input.fileName}`;
      const { url } = await storagePut(fileKey, buffer, input.mimeType || "application/octet-stream");

      // Get next sort order
      const [maxOrder] = await db.select({ max: sql<number>`COALESCE(MAX(sort_order), 0)` })
        .from(digitalProductFiles)
        .where(eq(digitalProductFiles.productId, input.productId));

      const [result] = await db.insert(digitalProductFiles).values({
        productId: input.productId,
        fileName: input.fileName,
        fileUrl: url,
        fileKey,
        fileSize: input.fileSize ?? buffer.length,
        mimeType: input.mimeType ?? null,
        sortOrder: (maxOrder?.max ?? 0) + 1,
      }).$returningId();

      return { id: result.id, url, fileKey };
    }),

  /**
   * Attach a file that the browser already uploaded through /api/media-upload
   * (streamed, up to 3 GB) to a digital product. The storage key must be one
   * that upload route issued for this product's school.
   */
  registerUploadedFile: protectedProcedure
    .input(z.object({
      productId: z.number().int().positive(),
      fileName: z.string().trim().min(1).max(512),
      fileUrl: z.string().trim().min(1).max(2048),
      fileKey: z.string().trim().min(1).max(512),
      mimeType: z.string().max(255).optional(),
      fileSize: z.number().int().nonnegative().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db, product } = await assertProductAccess(ctx, input.productId);
      if (!isUploadedKeyForOrg(input.fileKey, product.orgId) || !input.fileUrl.includes(input.fileKey.split("/").pop()!)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "That file wasn't uploaded for this school." });
      }
      const [maxOrder] = await db.select({ max: sql<number>`COALESCE(MAX(sort_order), 0)` })
        .from(digitalProductFiles)
        .where(eq(digitalProductFiles.productId, input.productId));
      const [result] = await db.insert(digitalProductFiles).values({
        productId: input.productId,
        fileName: input.fileName,
        fileUrl: input.fileUrl,
        fileKey: input.fileKey,
        fileSize: Math.min(input.fileSize ?? 0, 2147483647),
        mimeType: input.mimeType ?? null,
        sortOrder: (maxOrder?.max ?? 0) + 1,
      }).$returningId();
      return { id: result.id, url: input.fileUrl, fileKey: input.fileKey };
    }),

  /** Remove a file from a digital product */
  removeFile: protectedProcedure
    .input(z.object({ fileId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [file] = await db.select().from(digitalProductFiles).where(eq(digitalProductFiles.id, input.fileId)).limit(1);
      if (!file) throw new TRPCError({ code: "NOT_FOUND" });
      await assertProductAccess(ctx, file.productId);
      await db.delete(digitalProductFiles).where(eq(digitalProductFiles.id, input.fileId));
      return { success: true };
    }),

  /** Reorder files */
  reorderFiles: protectedProcedure
    .input(z.object({
      productId: z.number(),
      fileIds: z.array(z.number()),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db } = await assertProductAccess(ctx, input.productId);
      for (let i = 0; i < input.fileIds.length; i++) {
        await db.update(digitalProductFiles)
          .set({ sortOrder: i })
          .where(and(eq(digitalProductFiles.id, input.fileIds[i]), eq(digitalProductFiles.productId, input.productId)));
      }
      return { success: true };
    }),

  /** Get download analytics for the active school's products (admin) */
  getAnalytics: protectedProcedure.query(async ({ ctx }) => {
    const activeOrgId = await assertAdmin(ctx);
    const db = await getDb();
    if (!db) return { products: [], recentDownloads: [] };
    const orgId = activeOrgId;

    // Per-product stats
    const products = await db.select({
      id: digitalProducts.id,
      title: digitalProducts.title,
      downloadCount: digitalProducts.downloadCount,
      slug: digitalProducts.slug,
    }).from(digitalProducts)
      .where(eq(digitalProducts.orgId, orgId))
      .orderBy(desc(digitalProducts.downloadCount));

    // Recent 50 download events
    const recentDownloads = await db.select({
      id: digitalDownloadEvents.id,
      userId: digitalDownloadEvents.userId,
      productId: digitalDownloadEvents.productId,
      fileId: digitalDownloadEvents.fileId,
      downloadedAt: digitalDownloadEvents.downloadedAt,
      productTitle: digitalProducts.title,
      fileName: digitalProductFiles.fileName,
    }).from(digitalDownloadEvents)
      .innerJoin(digitalProducts, and(eq(digitalDownloadEvents.productId, digitalProducts.id), eq(digitalProducts.orgId, orgId)))
      .leftJoin(digitalProductFiles, eq(digitalDownloadEvents.fileId, digitalProductFiles.id))
      .orderBy(desc(digitalDownloadEvents.downloadedAt))
      .limit(50);

    return { products, recentDownloads };
  }),

  // ─── Bundle Admin CRUD ─────────────────────────────────────────────────────
  /** List the active school's bundles (admin) */
  listBundles: protectedProcedure.query(async ({ ctx }) => {
    const activeOrgId = await assertAdmin(ctx);
    const db = await getDb();
    if (!db) return [];
    const orgId = activeOrgId;
    const bundles = await db.select().from(digitalBundles)
      .where(eq(digitalBundles.orgId, orgId))
      .orderBy(desc(digitalBundles.createdAt));
    const result = await Promise.all(bundles.map(async (bundle) => {
      const items = await db.select({
        productId: digitalBundleItems.productId,
        title: digitalProducts.title,
      }).from(digitalBundleItems)
        .innerJoin(digitalProducts, eq(digitalBundleItems.productId, digitalProducts.id))
        .where(eq(digitalBundleItems.bundleId, bundle.id))
        .orderBy(asc(digitalBundleItems.sortOrder));
      return { ...bundle, items };
    }));
    return result;
  }),

  /** Create a bundle */
  createBundle: protectedProcedure
    .input(z.object({
      title: z.string().min(1),
      subtitle: z.string().optional(),
      description: z.string().optional(),
      thumbnailUrl: z.string().optional(),
      originalPrice: z.number().min(0).default(0),
      discountPrice: z.number().min(0).default(0),
      status: z.enum(["draft", "published", "hidden", "private", "archived"]).default("draft"),
      productIds: z.array(z.number()).default([]),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      let slug = input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const [existing] = await db.select({ id: digitalBundles.id }).from(digitalBundles)
        .where(eq(digitalBundles.slug, slug)).limit(1);
      if (existing) slug += `-${Date.now().toString(36)}`;

      const { productIds, ...bundleData } = input;
      const orgId = await assertAdmin(ctx);
      await Promise.all(productIds.map((productId) => assertProductAccess(ctx, productId)));
      const [result] = await db.insert(digitalBundles).values({ ...bundleData, slug, orgId }).$returningId();

      if (productIds.length > 0) {
        await db.insert(digitalBundleItems).values(
          productIds.map((pid, i) => ({ bundleId: result.id, productId: pid, sortOrder: i }))
        );
      }
      return { id: result.id, slug };
    }),

  /** Update a bundle */
  updateBundle: protectedProcedure
    .input(z.object({
      id: z.number(),
      title: z.string().optional(),
      subtitle: z.string().nullable().optional(),
      description: z.string().nullable().optional(),
      thumbnailUrl: z.string().nullable().optional(),
      originalPrice: z.number().min(0).optional(),
      discountPrice: z.number().min(0).optional(),
      status: z.enum(["draft", "published", "hidden", "private", "archived"]).optional(),
      productIds: z.array(z.number()).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { id, productIds, ...data } = input;
      await assertBundleAccess(ctx, id);
      await db.update(digitalBundles).set(data).where(eq(digitalBundles.id, id));

      if (productIds !== undefined) {
        await Promise.all(productIds.map((productId) => assertProductAccess(ctx, productId)));
        await db.delete(digitalBundleItems).where(eq(digitalBundleItems.bundleId, id));
        if (productIds.length > 0) {
          await db.insert(digitalBundleItems).values(
            productIds.map((pid, i) => ({ bundleId: id, productId: pid, sortOrder: i }))
          );
        }
      }
      return { success: true };
    }),

  /** Archive a bundle to trash (soft delete, purged after 30 days) */
  deleteBundle: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const { db, bundle } = await assertBundleAccess(ctx, input.id);
      const purgeAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await db.insert(lmsArchive).values({
        itemType: "bundle",
        originalId: bundle.id,
        title: bundle.title,
        snapshot: JSON.stringify(bundle),
        deletedByUserId: ctx.user.id,
        purgeAt,
      });
      await db.delete(digitalBundleItems).where(eq(digitalBundleItems.bundleId, input.id));
      await db.delete(digitalBundles).where(eq(digitalBundles.id, input.id));
      return { success: true };
    }),

  /** Duplicate a digital product (copies metadata + file list, status = draft) */
  duplicate: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const { db, product: src } = await assertProductAccess(ctx, input.id);

      const newTitle = `${src.title} [Copy]`;
      let newSlug = newTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const [existing] = await db.select({ id: digitalProducts.id }).from(digitalProducts)
        .where(eq(digitalProducts.slug, newSlug)).limit(1);
      if (existing) newSlug += `-${Date.now().toString(36)}`;

      const { id: _srcId, slug: _srcSlug, downloadCount: _dc, createdAt: _ca, updatedAt: _ua, ...srcRest } = src;
      const [result] = await db.insert(digitalProducts).values({
        ...srcRest,
        title: newTitle,
        slug: newSlug,
        status: "draft",
        visibility: "draft",
        downloadCount: 0,
      }).$returningId();

      // Copy file references (same S3 URLs — no re-upload needed)
      const files = await db.select().from(digitalProductFiles)
        .where(eq(digitalProductFiles.productId, input.id))
        .orderBy(asc(digitalProductFiles.sortOrder));
      for (const f of files) {
        const { id: _fid, productId: _fpid, ...fRest } = f;
        await db.insert(digitalProductFiles).values({ ...fRest, productId: result.id });
      }

      return { id: result.id, slug: newSlug, title: newTitle };
    }),

  /** Duplicate a bundle (copies metadata + item list, status = draft) */
  duplicateBundle: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const { db, bundle: src } = await assertBundleAccess(ctx, input.id);

      const newTitle = `${src.title} [Copy]`;
      let newSlug = newTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const [existing] = await db.select({ id: digitalBundles.id }).from(digitalBundles)
        .where(eq(digitalBundles.slug, newSlug)).limit(1);
      if (existing) newSlug += `-${Date.now().toString(36)}`;

      const { id: _bid, slug: _bslug, createdAt: _bca, updatedAt: _bua, ...srcRest } = src;
      const [result] = await db.insert(digitalBundles).values({
        ...srcRest,
        title: newTitle,
        slug: newSlug,
        status: "draft",
      }).$returningId();

      const items = await db.select().from(digitalBundleItems)
        .where(eq(digitalBundleItems.bundleId, input.id))
        .orderBy(asc(digitalBundleItems.sortOrder));
      if (items.length > 0) {
        await db.insert(digitalBundleItems).values(
          items.map(item => ({ bundleId: result.id, productId: item.productId, sortOrder: item.sortOrder }))
        );
      }

      return { id: result.id, slug: newSlug, title: newTitle };
    }),

  /** Update download product settings (slug, SEO, visibility) */
  updateDownloadSettings: protectedProcedure
    .input(z.object({
      productId: z.number().int().positive(),
      slug: z.string().min(1).max(255).regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and hyphens only"),
      metaTitle: z.string().max(255).optional(),
      metaDescription: z.string().max(500).optional(),
      status: z.enum(["draft", "published", "hidden", "private", "archived"]).optional(),
      publishDomain: z.string().max(255).nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await assertProductAccess(ctx, input.productId);
      const [existing] = await db.select({ id: digitalProducts.id }).from(digitalProducts)
        .where(and(eq(digitalProducts.slug, input.slug), sql`${digitalProducts.id} != ${input.productId}`)).limit(1);
      if (existing) throw new TRPCError({ code: "CONFLICT", message: "A product with this slug already exists" });
      const { productId, ...fields } = input;
      await db.update(digitalProducts).set(fields).where(eq(digitalProducts.id, productId));
      return { success: true };
    }),

  /** Update bundle slug */
  updateBundleSlug: protectedProcedure
    .input(z.object({
      bundleId: z.number().int().positive(),
      slug: z.string().min(1).max(255).regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and hyphens only"),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await assertBundleAccess(ctx, input.bundleId);
      const [existing] = await db.select({ id: digitalBundles.id }).from(digitalBundles)
        .where(and(eq(digitalBundles.slug, input.slug), sql`${digitalBundles.id} != ${input.bundleId}`)).limit(1);
      if (existing) throw new TRPCError({ code: "CONFLICT", message: "A bundle with this slug already exists" });
      await db.update(digitalBundles).set({ slug: input.slug }).where(eq(digitalBundles.id, input.bundleId));
      return { success: true };
    }),

  /** Admin: create a new user account (if needed) and grant them access to a digital product */
  createAndGrantDownloadAccess: protectedProcedure
    .input(z.object({
      productId: z.number(),
      name: z.string().min(1).max(100),
      email: z.string().email(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // Find or create user
      const [existing] = await db.select({ id: users.id }).from(users)
        .where(sql`LOWER(${users.email}) = LOWER(${input.email})`).limit(1);
      let userId: number;
      let isNewUser = false;
      if (existing) {
        userId = existing.id;
        // Backfill openId for existing users created without one (Thinkific imports, bulk imports).
        // Without openId the magic-link session lookup fails and the user can never log in.
        const [existingFull] = await db.select({ openId: users.openId }).from(users)
          .where(eq(users.id, userId)).limit(1);
        if (!existingFull?.openId) {
          const generatedOpenId = `email:${input.email.toLowerCase().trim()}`;
          await db.update(users).set({ openId: generatedOpenId }).where(eq(users.id, userId));
        }
      } else {
        // New user: generate a stable email-based openId so magic link login works immediately
        const openId = `email:${input.email.toLowerCase().trim()}`;
        const [inserted] = await db.insert(users).values({
          openId,
          name: input.name,
          displayName: input.name,
          email: input.email,
          role: "user",
        }).$returningId();
        userId = inserted.id;
        isNewUser = true;
        addToAllContacts(input.email, input.name, { userId, source: "purchase" }).catch(() => {});
      }
      // Check if already has access
      const [existingPurchase] = await db.select({ id: digitalPurchases.id }).from(digitalPurchases)
        .where(and(eq(digitalPurchases.userId, userId), eq(digitalPurchases.productId, input.productId))).limit(1);
      if (existingPurchase) return { purchaseId: existingPurchase.id, alreadyGranted: true, isNewUser };
      // Grant access
      const [result] = await db.insert(digitalPurchases).values({ userId, productId: input.productId }).$returningId();
      // Send email asynchronously
      void (async () => {
        try {
          const [product] = await db.select({ title: digitalProducts.title, slug: digitalProducts.slug, orgId: digitalProducts.orgId })
            .from(digitalProducts).where(eq(digitalProducts.id, input.productId)).limit(1);
          if (!product) return;
          const accessToken = await getOrCreateAccessToken(userId);
          await sendDownloadAccessEmail({
            to: { name: input.name, email: input.email },
            productTitle: product.title,
            productSlug: product.slug,
            accessToken,
            orgId: product.orgId ?? null,
          });
        } catch (e) {
          console.error("[download-access-email] Failed:", e);
        }
      })();
      return { purchaseId: result.id, alreadyGranted: false, isNewUser };
    }),

  /** Admin: create a new user account (if needed) and grant them access to a bundle */
  /**
   * Exact-email account lookup for the "grant access" dialogs (bundles,
   * downloads, physical products). Only school admins may call it, and it
   * matches one full address, never a partial search.
   */
  findUserByEmail: protectedProcedure
    .input(z.object({ email: z.string().trim().email() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [user] = await db.select({ id: users.id, name: users.name, email: users.email }).from(users)
        .where(sql`LOWER(${users.email}) = LOWER(${input.email})`).limit(1);
      return user ?? null;
    }),

  createAndGrantBundleAccess: protectedProcedure
    .input(z.object({
      bundleId: z.number(),
      name: z.string().min(1).max(100),
      email: z.string().email(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await assertBundleAccess(ctx, input.bundleId);
      // Find or create user
      const [existing] = await db.select({ id: users.id }).from(users)
        .where(sql`LOWER(${users.email}) = LOWER(${input.email})`).limit(1);
      let userId: number;
      let isNewUser = false;
      if (existing) {
        userId = existing.id;
        // Backfill openId for existing users created without one (Thinkific imports, bulk imports).
        // Without openId the magic-link session lookup fails and the user can never log in.
        const [existingFull] = await db.select({ openId: users.openId }).from(users)
          .where(eq(users.id, userId)).limit(1);
        if (!existingFull?.openId) {
          const generatedOpenId = `email:${input.email.toLowerCase().trim()}`;
          await db.update(users).set({ openId: generatedOpenId }).where(eq(users.id, userId));
        }
      } else {
        // New user: generate a stable email-based openId so magic link login works immediately
        const openId = `email:${input.email.toLowerCase().trim()}`;
        const [inserted] = await db.insert(users).values({
          openId,
          name: input.name,
          displayName: input.name,
          email: input.email,
          role: "user",
        }).$returningId();
        userId = inserted.id;
        isNewUser = true;
        addToAllContacts(input.email, input.name, { userId, source: "purchase" }).catch(() => {});
      }
      // Check if already has access
      const [existingPurchase] = await db.select({ id: digitalBundlePurchases.id }).from(digitalBundlePurchases)
        .where(and(eq(digitalBundlePurchases.userId, userId), eq(digitalBundlePurchases.bundleId, input.bundleId))).limit(1);
      if (existingPurchase) return { purchaseId: existingPurchase.id, alreadyGranted: true, isNewUser };
      // Grant access
      const [result] = await db.insert(digitalBundlePurchases).values({ userId, bundleId: input.bundleId }).$returningId();
      // Send email asynchronously
      void (async () => {
        try {
          const [bundle] = await db.select({ title: digitalBundles.title, slug: digitalBundles.slug, orgId: digitalBundles.orgId })
            .from(digitalBundles).where(eq(digitalBundles.id, input.bundleId)).limit(1);
          if (!bundle) return;
          const accessToken = await getOrCreateAccessToken(userId);
          await sendBundleAccessEmail({
            to: { name: input.name, email: input.email },
            bundleTitle: bundle.title,
            bundleSlug: bundle.slug,
            accessToken,
            orgId: bundle.orgId ?? null,
          });
        } catch (e) {
          console.error("[bundle-access-email] Failed:", e);
        }
      })();
      return { purchaseId: result.id, alreadyGranted: false, isNewUser };
    }),

  /** AI-generate landing page blocks for a digital product */
  aiGenerateLandingPage: protectedProcedure
    .input(z.object({ productId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [product] = await db.select({
        id: digitalProducts.id,
        title: digitalProducts.title,
        subtitle: digitalProducts.subtitle,
        description: digitalProducts.description,
        price: digitalProducts.price,
        isFree: digitalProducts.isFree,
        thumbnailUrl: digitalProducts.thumbnailUrl,
        slug: digitalProducts.slug,
      }).from(digitalProducts).where(eq(digitalProducts.id, input.productId)).limit(1);
      if (!product) throw new TRPCError({ code: "NOT_FOUND", message: "Product not found" });

      const priceText = product.isFree ? "Free" : product.price ? `$${Number(product.price).toFixed(2)}` : "Free";

      const systemPrompt = `You are an expert landing page designer for digital products. Generate a complete, compelling landing page block structure as JSON. The blocks should be professional, conversion-focused, and specific to the content provided. Return ONLY valid JSON, no markdown.`;
      const userPrompt = `Generate a landing page for this digital download product:

Title: ${product.title}
Subtitle: ${product.subtitle ?? ""}
Description: ${product.description ?? ""}
Price: ${priceText}
Cover Image: ${product.thumbnailUrl ?? ""}

Generate a JSON array of 4-6 content blocks. Each block MUST have:
- id: unique string like "block_1", "block_2", etc.
- type: MUST be one of these exact strings: hero, text, faq, cta_standalone
- data: object with the fields described below

Block data schemas:

1. hero block — data fields:
   headline: string (main title)
   subheadline: string (subtitle/hook)
   bgType: "gradient"
   gradientFrom: "#179ca3"
   gradientTo: "#0e4a50"
   textColor: "#ffffff"
   align: "center"
   inlineMediaUrl: "${product.thumbnailUrl ?? ""}"
   inlineMediaType: "image"
   inlineMediaPlacement: "right"
   buttons: [{text: "Get Access", color: "#ffffff", textColor: "#179ca3", link: "", style: "filled"}]

2. text block — data fields:
   html: string (HTML with h2, p, ul/li tags — write compelling content about what's included, benefits, who it's for)
   bgColor: "#ffffff"

3. faq block — data fields:
   headline: "Frequently Asked Questions"
   bgColor: "#f9fafb"
   items: array of 5 objects each with: q (string — question), a (string — answer)

4. cta_standalone block — data fields:
   headline: string (urgent call to action)
   subtext: string (reassurance text)
   ctaText: "Get Instant Access"
   ctaColor: "#179ca3"
   ctaTextColor: "#ffffff"
   bgColor: "#f0fafa"
   align: "center"

Create blocks in this order: hero, text (what you get + benefits), text (about/description), faq, cta_standalone.
Make ALL content specific and compelling based on the product title and description above. Do NOT use generic placeholder text.`;

      const response = await invokeLLM({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      });

      let blocks: any[];
      try {
        const raw = response.choices[0].message.content as string;
        blocks = parseLandingBlocks(raw);
      } catch (err: any) {
        console.error("[aiGenerateLandingPage downloads] parse error:", err?.message, "raw:", (response.choices[0]?.message?.content as string)?.slice(0, 400));
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `AI returned invalid JSON: ${err?.message ?? "unknown error"}. Please try again.` });
      }
      const blocksJson = JSON.stringify(blocks);
      await db.update(digitalProducts)
        .set({ landingBlocks: blocksJson })
        .where(eq(digitalProducts.id, input.productId));

      return { success: true, blockCount: blocks.length };
    }),

  /** List all buyers/access holders for a digital product */
  getSalesData: protectedProcedure
    .input(z.object({
      productId: z.number(),
      page: z.number().min(1).default(1),
      pageSize: z.number().min(1).max(100).default(25),
    }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) return { purchases: [], total: 0, totalRevenue: 0 };

      const offset = (input.page - 1) * input.pageSize;

      const [purchases, countResult] = await Promise.all([
        db.select({
          id: digitalPurchases.id,
          userId: digitalPurchases.userId,
          productId: digitalPurchases.productId,
          amount: digitalPurchases.amount,
          currency: digitalPurchases.currency,
          status: digitalPurchases.status,
          stripePaymentIntentId: digitalPurchases.stripePaymentIntentId,
          createdAt: digitalPurchases.createdAt,
          userName: users.name,
          userEmail: users.email,
        })
          .from(digitalPurchases)
          .leftJoin(users, eq(users.id, digitalPurchases.userId))
          .where(eq(digitalPurchases.productId, input.productId))
          .orderBy(desc(digitalPurchases.createdAt))
          .limit(input.pageSize)
          .offset(offset),
        db.select({ count: sql<number>`count(*)`, revenue: sql<number>`COALESCE(SUM(CASE WHEN status='paid' THEN amount ELSE 0 END), 0)` })
          .from(digitalPurchases)
          .where(eq(digitalPurchases.productId, input.productId)),
      ]);

      return {
        purchases,
        total: Number(countResult[0]?.count ?? 0),
        totalRevenue: Number(countResult[0]?.revenue ?? 0),
      };
    }),

  /** Revoke a user's access to a digital product */
  revokeAccess: protectedProcedure
    .input(z.object({
      purchaseId: z.number(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new Error("DB unavailable");

      await db.update(digitalPurchases)
        .set({ status: "revoked" })
        .where(eq(digitalPurchases.id, input.purchaseId));

      return { success: true };
    }),

  /** Refund a digital purchase via Stripe */
  refundPurchase: protectedProcedure
    .input(z.object({
      purchaseId: z.number(),
      reason: z.string().default("requested_by_customer"),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new Error("DB unavailable");

      const [purchase] = await db.select().from(digitalPurchases).where(eq(digitalPurchases.id, input.purchaseId)).limit(1);
      if (!purchase) throw new Error("Purchase not found");
      if (!purchase.stripePaymentIntentId) throw new Error("No Stripe payment intent on this purchase");

      const { default: Stripe } = await import("stripe");
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-12-18.acacia" });

      const refund = await stripe.refunds.create({
        payment_intent: purchase.stripePaymentIntentId,
        reason: input.reason as any,
      });

      await db.update(digitalPurchases)
        .set({ status: "refunded" })
        .where(eq(digitalPurchases.id, input.purchaseId));

      return { refundId: refund.id, status: refund.status };
    }),

  // ─── Member Access Page Blocks ─────────────────────────────────────────────
  getMemberPageBlocks: protectedProcedure
    .input(z.object({ productId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [product] = await db.select({
        id: digitalProducts.id,
        title: digitalProducts.title,
        memberPageBlocksAbove: (digitalProducts as any).memberPageBlocksAbove,
        memberPageBlocksBelow: (digitalProducts as any).memberPageBlocksBelow,
      }).from(digitalProducts).where(eq(digitalProducts.id, input.productId)).limit(1);
      if (!product) throw new TRPCError({ code: "NOT_FOUND" });
      return {
        productId: product.id,
        productTitle: product.title,
        blocksAbove: (product as any).memberPageBlocksAbove ? JSON.parse((product as any).memberPageBlocksAbove) : [],
        blocksBelow: (product as any).memberPageBlocksBelow ? JSON.parse((product as any).memberPageBlocksBelow) : [],
      };
    }),

  saveMemberPageBlocks: protectedProcedure
    .input(z.object({
      productId: z.number(),
      blocksAbove: z.string(),
      blocksBelow: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.update(digitalProducts).set({
        memberPageBlocksAbove: input.blocksAbove,
        memberPageBlocksBelow: input.blocksBelow,
      } as any).where(eq(digitalProducts.id, input.productId));
      return { success: true };
    }),

  // ─── After-Purchase Workflow ────────────────────────────────────────────────
  getAfterPurchaseWorkflow: protectedProcedure
    .input(z.object({ productId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [product] = await db
        .select({ id: digitalProducts.id, afterPurchaseWorkflow: (digitalProducts as any).afterPurchaseWorkflow })
        .from(digitalProducts)
        .where(eq(digitalProducts.id, input.productId))
        .limit(1);
      if (!product) throw new TRPCError({ code: "NOT_FOUND" });
      return { afterPurchaseWorkflow: (product as any).afterPurchaseWorkflow ?? null };
    }),

  updateAfterPurchaseWorkflow: protectedProcedure
    .input(z.object({ productId: z.number(), workflow: z.string().nullable() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.update(digitalProducts)
        .set({ afterPurchaseWorkflow: input.workflow } as any)
        .where(eq(digitalProducts.id, input.productId));
      return { success: true };
    }),

  // ─── Hide Pricing Options ───────────────────────────────────────────────────
  getHidePricingOptions: protectedProcedure
    .input(z.object({ productId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [product] = await db
        .select({ id: digitalProducts.id, hidePricingOptions: (digitalProducts as any).hidePricingOptions })
        .from(digitalProducts)
        .where(eq(digitalProducts.id, input.productId))
        .limit(1);
      if (!product) throw new TRPCError({ code: "NOT_FOUND" });
      return { hidePricingOptions: (product as any).hidePricingOptions ?? false };
    }),

  updateHidePricingOptions: protectedProcedure
    .input(z.object({ productId: z.number(), hidePricingOptions: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.update(digitalProducts)
        .set({ hidePricingOptions: input.hidePricingOptions } as any)
        .where(eq(digitalProducts.id, input.productId));
      return { success: true };
    }),

  // ─── Bundle After-Purchase Workflow + Hide Pricing Options ─────────────────
  getBundleAfterPurchaseWorkflow: protectedProcedure
    .input(z.object({ bundleId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [bundle] = await db
        .select({ id: digitalBundles.id, afterPurchaseWorkflow: (digitalBundles as any).afterPurchaseWorkflow })
        .from(digitalBundles)
        .where(eq(digitalBundles.id, input.bundleId))
        .limit(1);
      if (!bundle) throw new TRPCError({ code: "NOT_FOUND" });
      return { afterPurchaseWorkflow: (bundle as any).afterPurchaseWorkflow ?? null };
    }),

  updateBundleAfterPurchaseWorkflow: protectedProcedure
    .input(z.object({ bundleId: z.number(), workflow: z.string().nullable() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.update(digitalBundles)
        .set({ afterPurchaseWorkflow: input.workflow } as any)
        .where(eq(digitalBundles.id, input.bundleId));
      return { success: true };
    }),

  getBundleHidePricingOptions: protectedProcedure
    .input(z.object({ bundleId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [bundle] = await db
        .select({ id: digitalBundles.id, hidePricingOptions: (digitalBundles as any).hidePricingOptions })
        .from(digitalBundles)
        .where(eq(digitalBundles.id, input.bundleId))
        .limit(1);
      if (!bundle) throw new TRPCError({ code: "NOT_FOUND" });
      return { hidePricingOptions: (bundle as any).hidePricingOptions ?? false };
    }),

  updateBundleHidePricingOptions: protectedProcedure
    .input(z.object({ bundleId: z.number(), hidePricingOptions: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.update(digitalBundles)
        .set({ hidePricingOptions: input.hidePricingOptions } as any)
        .where(eq(digitalBundles.id, input.bundleId));
      return { success: true };
    }),
});

// ─── Email Helper ───────────────────────────────────────────────────────────
export async function sendPurchaseConfirmationEmail(userId: number, productId: number) {
  const db = await getDb();
  if (!db) return;
  const user = await getUserById(userId);
  if (!user || !user.email) return;

  const [product] = await db.select().from(digitalProducts)
    .where(eq(digitalProducts.id, productId)).limit(1);
  if (!product) return;

  const files = await db.select().from(digitalProductFiles)
    .where(eq(digitalProductFiles.productId, productId))
    .orderBy(asc(digitalProductFiles.sortOrder));

  const appUrl = 'https://course360.app';
  const filesPath = `/downloads/${product.slug}/files`;
  const filesUrl = `${appUrl}${filesPath}`;

  // Generate a persistent auto-login token so the button logs them in automatically
  let accessUrl = filesUrl;
  try {
    const { generateAutoLoginToken } = await import('../routes/autoLogin');
    const token = await generateAutoLoginToken(userId, filesUrl);
    accessUrl = `${appUrl}/api/auth/auto-login?token=${token}`;
  } catch (tokenErr) {
    console.error(`[sendPurchaseConfirmationEmail] Failed to generate auto-login token for user ${userId}:`, tokenErr);
  }

  const fileListHtml = files.map(f => 
    `<li style="margin:4px 0;"><a href="${f.fileUrl}" style="color:#189aa1;">${f.fileName}</a> (${(f.fileSize / 1024 / 1024).toFixed(1)} MB)</li>`
  ).join("");

  const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#f0fbfc;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f0fbfc;padding:32px 16px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.08);">
        <tr><td style="background:linear-gradient(135deg,#0e1e2e 0%,#0e4a50 60%,#189aa1 100%);padding:28px 32px;text-align:center;">
          <img src="https://course360.app/storage/legacy-cdn/310519663401463434/UrcfdRVE8J6mpMNR48QuFe/aaus_logo_ring_01cc7ccd.webp" alt="Course360™" width="60" height="60" style="border-radius:50%;display:block;margin:0 auto 12px;" />
          <div style="font-size:18px;font-weight:700;color:#ffffff;font-family:Georgia,serif;">Purchase Confirmed</div>
        </td></tr>
        <tr><td style="padding:32px;">
          <h2 style="margin:0 0 8px;font-size:20px;color:#0e1e2e;font-family:Georgia,serif;">Thank you for your purchase!</h2>
          <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.6;">Hi ${user.name || "there"}, your download is ready.</p>
          <div style="background:#f0fbfc;border-left:3px solid #189aa1;padding:12px 16px;border-radius:0 8px 8px 0;margin:0 0 20px;">
            <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#189aa1;">Product: ${product.title}</p>
            <ul style="margin:0;padding-left:20px;font-size:14px;color:#475569;">${fileListHtml}</ul>
          </div>
          <div style="text-align:center;margin:28px 0;">
            <a href="${accessUrl}" style="display:inline-block;background:linear-gradient(135deg,#189aa1,#4ad9e0);color:#ffffff;font-weight:700;font-size:15px;padding:14px 32px;border-radius:8px;text-decoration:none;">Access Your Files</a>
          </div>
          <p style="margin:4px 0 16px;font-size:12px;color:#94a3b8;text-align:center;">This link signs you in automatically — no password needed.</p>
          <p style="margin:0;font-size:13px;color:#94a3b8;line-height:1.5;">Questions? Contact us at <a href="mailto:support@course360.app" style="color:#189aa1;">support@course360.app</a>.</p>
        </td></tr>
        <tr><td style="background:#f8fffe;border-top:1px solid #e5f7f8;padding:20px 32px;text-align:center;">
          <p style="margin:0;font-size:12px;color:#94a3b8;">© Course360™ · <a href="https://course360.app" style="color:#189aa1;text-decoration:none;">course360.app</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  // Route through org's own SendGrid key/sender if the product belongs to an org
  const orgId = product.orgId ?? null;
  await sendEmailViaOrg({
    to: { name: user.name || "Customer", email: user.email },
    subject: `Your download is ready: ${product.title}`,
    htmlBody,
    previewText: `Your download "${product.title}" is ready — click to access your files instantly.`,
  }, orgId);
  console.log(`[sendPurchaseConfirmationEmail] Sent access email to ${user.email} for product ${productId} (auto-login: ${accessUrl !== filesUrl ? 'yes' : 'no'})`);
}

/** Preservation-only former platform checkout blocks: deliberately uncalled and not a payment fallback. */
type Course360RetainedDownloadContext = TrpcContext & { user: NonNullable<TrpcContext["user"]> };
async function course360RetainedDownloadCheckout(ctx: Course360RetainedDownloadContext, input: { productId: number; orderBumpId?: number; promoCode?: string; affiliateCode?: string }) {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [product] = await db.select().from(digitalProducts)
        .where(eq(digitalProducts.id, input.productId)).limit(1);
      if (!product) throw new TRPCError({ code: "NOT_FOUND" });
      const legacy = {
        isFree: course360LaunchCorrectiveLegacyBoolean(product, "isFree"),
        price: course360LaunchCorrectiveLegacyField(product, "price"),
        subtitle: course360LaunchCorrectiveLegacyString(product, "subtitle"),
        currency: course360LaunchCorrectiveLegacyString(product, "currency"),
      };
      if (!legacy.currency) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Retained download price projection is unavailable; use school durable checkout." });
      if (course360LaunchCorrectiveLegacyBoolean(product, "bundleOnly")) throw new TRPCError({ code: "FORBIDDEN", message: "This product is only available as part of a bundle." });
      const [organization] = await db.select({
        slug: organizations.slug,
        customDomain: organizations.customDomain,
        domainVerificationStatus: organizations.domainVerificationStatus,
      }).from(organizations).where(eq(organizations.id, product.orgId)).limit(1);
      if (!organization) throw new TRPCError({ code: "NOT_FOUND", message: "Product organization not found" });
      const organizationBaseUrl = getOrgBaseUrl(
        organization.slug,
        organization.customDomain,
        organization.domainVerificationStatus,
      );
      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {
        orderBumpId: input.orderBumpId,
        triggerType: "download",
        triggerProductId: product.id,
        currency: legacy.currency,
      });

      if (legacy.isFree && !orderBumpCheckout) {
        // Auto-grant free product
        await db.insert(digitalPurchases).values({
          userId: ctx.user.id,
          productId: product.id,
        });
        return { checkoutUrl: null, free: true };
      }

      // Check if already purchased
      const [existing] = await db.select().from(digitalPurchases)
        .where(and(
          eq(digitalPurchases.userId, ctx.user.id),
          eq(digitalPurchases.productId, input.productId),
        )).limit(1);
      if (existing && !orderBumpCheckout) {
        return { checkoutUrl: null, free: false, alreadyPurchased: true };
      }

      const Stripe = (await import("stripe")).default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-06-20" as any });

      const shippingOptions = orderBumpCheckout?.requiresShipping
        ? { shipping_address_collection: { allowed_countries: ["US", "CA"] as any } }
        : {};
      const primaryLineItem = legacy.isFree ? [] : [{
        price_data: {
          currency: legacy.currency,
          product_data: {
            name: product.title,
            description: legacy.subtitle ?? undefined,
            images: product.thumbnailUrl ? [product.thumbnailUrl] : undefined,
          },
          unit_amount: Math.round(Number(legacy.price) * 100),
        },
        quantity: 1,
      }];
      // Coupon codes are validated against the download's owning organization and target scope.
      let discounts: Array<{ coupon: string }> | undefined;
      let internalCouponId: string | undefined;
      let internalCouponCode: string | undefined;
      if (input.promoCode) {
        const normalizedCode = input.promoCode.trim().toUpperCase();
        const [coupon] = await db.select().from(coupons)
          .where(and(eq(coupons.orgId, product.orgId), eq(coupons.code, normalizedCode)))
          .limit(1);
        if (!coupon || !couponIsRedeemableForCheckout(coupon, {
          orgId: product.orgId,
          contentType: "download",
          productId: product.id,
        })) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "This discount code is not available for this download." });
        }
        try {
          const stripeCoupon = await stripe.coupons.create({
            ...(coupon.discountType === "percentage"
              ? { percent_off: Number(coupon.discountValue) }
              : { amount_off: Math.round(Number(coupon.discountValue) * 100), currency: legacy.currency }),
            duration: "once",
            name: `Course360 ${normalizedCode}`,
          });
          discounts = [{ coupon: stripeCoupon.id }];
          internalCouponId = String(coupon.id);
          internalCouponCode = normalizedCode;
        } catch {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The discount code could not be applied. Please try again." });
        }
      }
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: ctx.user.email ?? undefined,
        client_reference_id: ctx.user.id.toString(),
        ...(discounts ? { discounts } : {}),
        line_items: [...primaryLineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],
        metadata: {
          type: "digital_download",
          product_id: product.id.toString(),
          org_id: product.orgId.toString(),
          content_type: "download",
          content_id: product.id.toString(),
          user_id: ctx.user.id.toString(),
          customer_email: ctx.user.email ?? "",
          trigger_order_type: "download",
          affiliate_code: input.affiliateCode ?? "",
          ...(internalCouponId ? { internal_coupon_id: internalCouponId } : {}),
          ...(internalCouponCode ? { internal_coupon_code: internalCouponCode } : {}),
          ...orderBumpCheckout?.metadata,
        },
        success_url: `${organizationBaseUrl}/downloads/${encodeURIComponent(product.slug)}/files?success=1`,
        cancel_url: `${organizationBaseUrl}/downloads/${encodeURIComponent(product.slug)}`,
        ...shippingOptions,
      });

      return { checkoutUrl: session.url, free: false };
}
async function course360RetainedDigitalBundleCheckout(ctx: Course360RetainedDownloadContext, input: { bundleId: number }) {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [bundle] = await db.select().from(digitalBundles)
        .where(eq(digitalBundles.id, input.bundleId)).limit(1);
      if (!bundle || bundle.status !== "published") throw new TRPCError({ code: "NOT_FOUND" });
      if (!bundle.orgId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Retained bundle school identity is unavailable; use school durable checkout." });
      const [organization] = await db.select({
        slug: organizations.slug,
        customDomain: organizations.customDomain,
        domainVerificationStatus: organizations.domainVerificationStatus,
      }).from(organizations).where(eq(organizations.id, bundle.orgId)).limit(1);
      if (!organization) throw new TRPCError({ code: "NOT_FOUND", message: "Bundle organization not found" });
      const organizationBaseUrl = getOrgBaseUrl(
        organization.slug,
        organization.customDomain,
        organization.domainVerificationStatus,
      );

      // Check if already purchased
      const [existing] = await db.select().from(digitalBundlePurchases)
        .where(and(
          eq(digitalBundlePurchases.userId, ctx.user.id),
          eq(digitalBundlePurchases.bundleId, input.bundleId),
        )).limit(1);
      if (existing) return { checkoutUrl: null, alreadyPurchased: true };

      const Stripe = (await import("stripe")).default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-06-20" as any });

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: ctx.user.email ?? undefined,
        client_reference_id: ctx.user.id.toString(),
        line_items: [{
          price_data: {
            currency: bundle.currency,
            product_data: {
              name: bundle.title,
              description: bundle.subtitle ?? undefined,
              images: bundle.thumbnailUrl ? [bundle.thumbnailUrl] : undefined,
            },
            unit_amount: Math.round(Number(bundle.discountPrice) * 100),
          },
          quantity: 1,
        }],
        metadata: {
          type: "digital_bundle",
          bundle_id: bundle.id.toString(),
          user_id: ctx.user.id.toString(),
          customer_email: ctx.user.email ?? "",
        },
        success_url: `${organizationBaseUrl}/my-downloads?success=1`,
        cancel_url: `${organizationBaseUrl}/bundles/${encodeURIComponent(bundle.slug)}`,
      });

      return { checkoutUrl: session.url, alreadyPurchased: false };
}
