import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import type { TrpcContext } from "../_core/context";
import { getDb } from "../db";
import { digitalProducts, digitalProductPrices, digitalBundles, digitalBundleItems, digitalBundlePurchases, lmsCourses, lmsPricingOptions, organizations } from "../../drizzle/schema";
import { requireCourse360LaunchSchoolCommerceLearner } from "./course360LaunchSchoolCommerce";
import { hasCourse360SourceEntitlement } from "./course360HostedCheckoutEntitlements";
import { getOrgBaseUrl } from "./orgUrl";

type Context = TrpcContext & { user: NonNullable<TrpcContext["user"]> };
type HostedInput = {
  contentType: "course" | "download"; slug: string; origin: string;
  pricingOptionId?: number; promoCode?: string; affiliateCode?: string;
  seatCount?: number; selectedBumpIds?: number[];
};
type HostedResult =
  | { type: "free"; slug: string; contentType: string }
  | { type: "redirect"; checkoutUrl: string; sessionId: string }
  // Only produced for in-page checkout (embedded: true), which these retained APIs never request.
  | { type: "embedded"; clientSecret: string; publishableKey: string; stripeAccount: string | null; sessionId: string };
type HostedProducer = (input: HostedInput) => Promise<HostedResult>;
async function connection() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "School checkout is unavailable." });
  return db;
}

/** Retained paid-course API: free courses still use enrollFree; current full access redirects without a charge. */
export async function course360LaunchCorrectiveCourseCheckout(ctx: Context, input: {
  courseSlug: string; origin: string; affiliateCode?: string; seats: number;
  orderBumpId?: number; pricingOptionId?: number; promoCode?: string;
}, produce: HostedProducer) {
  const db = await connection();
  const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);
  if (!course) throw new TRPCError({ code: "NOT_FOUND" });
  await requireCourse360LaunchSchoolCommerceLearner(db, ctx, course.orgId);
  if (["draft", "archived"].includes(course.status) || course.enrollmentClosed || (course.enrollmentCloseDate && course.enrollmentCloseDate.getTime() <= Date.now())) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Enrollment is closed for this course." });
  }
  let pricingType = course.pricingType ?? (course.isFree ? "free" : "one_time");
  if (input.pricingOptionId !== undefined) {
    const [option] = await db.select().from(lmsPricingOptions).where(and(eq(lmsPricingOptions.id, input.pricingOptionId), eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true))).limit(1);
    if (!option) throw new TRPCError({ code: "NOT_FOUND", message: "Pricing option not found" });
    pricingType = option.pricingType;
  }
  if (pricingType === "free") throw new TRPCError({ code: "BAD_REQUEST", message: "Use enrollFree for free courses" });
  if (await hasCourse360SourceEntitlement(db, { orgId: course.orgId, userId: ctx.user.id, family: "course", resourceId: course.id })) {
    return { alreadyEnrolled: true as const, courseSlug: course.slug, checkoutUrl: null };
  }
  const hostedInput: HostedInput = { contentType: "course", slug: course.slug, origin: input.origin, pricingOptionId: input.pricingOptionId, promoCode: input.promoCode, affiliateCode: input.affiliateCode, seatCount: input.seats, selectedBumpIds: input.orderBumpId ? [input.orderBumpId] : undefined };
  let hosted: HostedResult;
  try { hosted = await produce(hostedInput); }
  catch (error) {
    // A concurrent current grant may win after preflight. Only exact current source authority adapts CONFLICT.
    if (error instanceof TRPCError && error.code === "CONFLICT" && await hasCourse360SourceEntitlement(db, { orgId: course.orgId, userId: ctx.user.id, family: "course", resourceId: course.id })) return { alreadyEnrolled: true as const, courseSlug: course.slug, checkoutUrl: null };
    throw error;
  }
  if (hosted.type === "free") return { ...hosted, checkoutUrl: null, alreadyEnrolled: false as const, enrolled: true as const, courseSlug: course.slug, url: undefined };
  if (hosted.type !== "redirect") throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Unexpected checkout mode." });
  return { ...hosted, url: hosted.checkoutUrl, alreadyEnrolled: false as const };
}

/** A product id resolves the canonical catalog slug/price in the selected school, never a legacy price projection. */
export async function course360LaunchCorrectiveDownloadCheckout(ctx: Context, input: {
  productId: number; orderBumpId?: number; promoCode?: string; affiliateCode?: string;
}, produce: HostedProducer) {
  const db = await connection();
  const [product] = await db.select().from(digitalProducts).where(eq(digitalProducts.id, input.productId)).limit(1);
  if (!product) throw new TRPCError({ code: "NOT_FOUND" });
  await requireCourse360LaunchSchoolCommerceLearner(db, ctx, product.orgId);
  if (product.visibility !== "published" || product.enrollmentClosed) throw new TRPCError({ code: "NOT_FOUND", message: "Download not available." });
  const slugMatches = await db.select({ id: digitalProducts.id }).from(digitalProducts).where(eq(digitalProducts.slug, product.slug));
  if (slugMatches.length !== 1 || slugMatches[0].id !== product.id) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The school owner must resolve this download's ambiguous catalog slug before checkout." });
  const prices = await db.select().from(digitalProductPrices).where(and(eq(digitalProductPrices.productId, product.id), eq(digitalProductPrices.isActive, true)));
  // Multiple active rows have no established primary ordering: do not pick an arbitrary charge.
  if (prices.length > 1) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Choose this download's price on its school checkout page before continuing." });
  const price = prices[0];
  if (price && (!Number.isFinite(Number(price.amount)) || Number(price.amount) < 0)) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid download price." });
  const free = !price || Number(price.amount) === 0;
  if (!input.orderBumpId && await hasCourse360SourceEntitlement(db, { orgId: product.orgId, userId: ctx.user.id, family: "download", resourceId: product.id })) {
    return free ? { checkoutUrl: null, free: true as const } : { checkoutUrl: null, free: false as const, alreadyPurchased: true as const };
  }
  const [school] = await db.select().from(organizations).where(eq(organizations.id, product.orgId)).limit(1);
  if (!school) throw new TRPCError({ code: "NOT_FOUND", message: "Product organization not found" });
  const origin = getOrgBaseUrl(school.slug, school.customDomain, school.domainVerificationStatus);
  let hosted: HostedResult;
  try {
    hosted = await produce({ contentType: "download", slug: product.slug, origin, pricingOptionId: price?.id, promoCode: input.promoCode, affiliateCode: input.affiliateCode, selectedBumpIds: input.orderBumpId ? [input.orderBumpId] : undefined });
  } catch (error) {
    if (!input.orderBumpId && error instanceof TRPCError && error.code === "CONFLICT" && await hasCourse360SourceEntitlement(db, { orgId: product.orgId, userId: ctx.user.id, family: "download", resourceId: product.id })) return free ? { checkoutUrl: null, free: true as const } : { checkoutUrl: null, free: false as const, alreadyPurchased: true as const };
    throw error;
  }
  if (hosted.type === "free") return { checkoutUrl: null, free: true as const };
  if (hosted.type !== "redirect") throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Unexpected checkout mode." });
  return { checkoutUrl: hosted.checkoutUrl, free: false as const };
}

/** Digital-download bundles are not course bundles. No ID/price/merchant substitution is authorized. */
export async function course360LaunchCorrectiveDigitalBundleCheckout(ctx: Context, input: { bundleId: number }) {
  const db = await connection();
  const [bundle] = await db.select().from(digitalBundles).where(eq(digitalBundles.id, input.bundleId)).limit(1);
  if (!bundle || bundle.status !== "published") throw new TRPCError({ code: "NOT_FOUND" });
  if (!bundle.orgId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The school owner must assign this download bundle to its exact school before checkout." });
  const orgId = bundle.orgId;
  await requireCourse360LaunchSchoolCommerceLearner(db, ctx, orgId);
  const items = await db.select().from(digitalBundleItems).where(eq(digitalBundleItems.bundleId, bundle.id));
  if (!items.length) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The school owner must review this download bundle's contents before checkout." });
  for (const item of items) {
    const [product] = await db.select().from(digitalProducts).where(and(eq(digitalProducts.id, item.productId), eq(digitalProducts.orgId, bundle.orgId))).limit(1);
    if (!product) throw new TRPCError({ code: "FORBIDDEN", message: "Every download bundle item must belong to the exact bundle school." });
  }
  const [existing] = await db.select().from(digitalBundlePurchases).where(and(eq(digitalBundlePurchases.userId, ctx.user.id), eq(digitalBundlePurchases.bundleId, bundle.id))).limit(1);
  if (existing) {
    // Preserve an independent legacy bundle receipt only when each item still has current exact-school authority.
    const current = await Promise.all(items.map(item => hasCourse360SourceEntitlement(db, { orgId, userId: ctx.user.id, family: "download", resourceId: item.productId })));
    if (current.every(Boolean)) return { checkoutUrl: null, alreadyPurchased: true as const };
  }
  if (!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(bundle.discountPrice) || !/^[A-Za-z]{3}$/.test(bundle.currency)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The school owner must review the saved download bundle price and currency before checkout." });
  throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Policy required: this digital-download bundle has no supported immutable school-merchant bundle reservation and fulfillment adapter. Ask the school owner to review that adapter; no course-bundle substitution or platform checkout has been created." });
}
