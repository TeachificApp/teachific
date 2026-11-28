import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { Request, Response } from "express";
import type { TrpcContext } from "./_core/context";
import type { User } from "../drizzle/schema";
import * as schema from "../drizzle/schema";
import { memoryHostedDb } from "./lib/course360HostedCheckoutTestDb";
import { course360HostedCheckoutPurchases as purchases } from "./lib/course360HostedCheckout";
import { course360EntitlementTargets as targets, course360EntitlementSources as sources } from "./lib/course360HostedCheckoutTables";
import { configureCourse360SchoolStripeGateway, provisionCourse360SchoolStripeEndpoint } from "./lib/course360SchoolStripeGateway";
import { createHash } from "node:crypto";
const mock = vi.hoisted(() => ({ db: vi.fn(), school: vi.fn(), admin: vi.fn(), Stripe: vi.fn(), create: vi.fn(), accounts: vi.fn() }));
vi.mock("./db", async original => ({ ...(await original<typeof import("./db")>()), getDb: mock.db, getOrgIdForUserWithFallback: mock.school, requireOrgAdmin: mock.admin }));
vi.mock("./_core/env", () => ({ ENV: { stripeSecretKey: "" } }));
vi.mock("./stripePlans", () => ({ PLAN_LIMITS: { free: { teachificPayFeePercent: 2 } } }));
vi.mock("stripe", () => ({ default: mock.Stripe }));
import { lmsLearnerRouter } from "./routers/lmsRouter";
import { downloadsLearnerRouter } from "./routers/downloadsRouter";
const now = new Date();
const user: User = { id: 101, openId: "synthetic-corrective", name: "Synthetic", email: "fixture@example.test", role: "member", loginMethod: "email", passwordHash: null, emailVerified: true, emailVerificationToken: null, emailVerificationExpiry: null, resetToken: null, resetTokenExpiry: null, createdAt: now, updatedAt: now, lastSignedIn: now, quizCreatorAccess: "none", quizCreatorTrialEndsAt: null, studioAccess: "none", studioTrialEndsAt: null, creatorAccess: "none", creatorTrialEndsAt: null, unsubscribeToken: null, displayName: null, firstName: null, lastName: null, avatarUrl: null, bio: null, specialty: null, credentials: null, location: null, website: null, timezone: null, isDemo: false, isPremium: false };
const ctx: TrpcContext = { user, req: { hostname: "academy.course360.app", headers: {} } as Request, res: {} as Response };
let db: ReturnType<typeof memoryHostedDb>;
beforeEach(() => {
  vi.clearAllMocks(); mock.school.mockResolvedValue(7); mock.admin.mockRejectedValue(new TRPCError({ code: "FORBIDDEN" }));
  db = memoryHostedDb([
    [schema.organizations, [{ id: 7, ownerId: 201, slug: "academy", isActive: true, paymentGateway: "teachific_pay", stripeConnectStatus: "active", stripeConnectAccountId: "acct_school7", domainVerificationStatus: "unverified" }]],
    [schema.orgMembers, [{ id: 1, orgId: 7, userId: 101, role: "member" }]],
    [schema.users, [user]],
    [schema.lmsCourses, [{ id: 41, orgId: 7, slug: "safety", title: "Original course", status: "public", price: "49.97", currency: "usd", pricingType: "one_time", trialDays: 0, isFree: false }]],
    [schema.digitalProducts, [{ id: 61, orgId: 7, slug: "download", title: "Original download", visibility: "published", enrollmentClosed: false }]],
    [schema.digitalProductPrices, [{ id: 71, productId: 61, type: "one_time", amount: "12.34", currency: "usd", isActive: true }]],
    [schema.digitalBundles, [{ id: 81, orgId: 7, slug: "digital-pack", title: "Original bundle", status: "published", discountPrice: "22.00", currency: "usd" }]],
    [schema.digitalBundleItems, [{ id: 1, bundleId: 81, productId: 61 }]],
  ]);
  mock.db.mockResolvedValue(db);
  mock.create.mockResolvedValue({ id: "cs_corrective", url: "https://checkout.stripe.test/corrective" });
  mock.accounts.mockResolvedValue({ id: "acct_school7", charges_enabled: true, payouts_enabled: true });
  mock.Stripe.mockImplementation(() => ({ checkout: { sessions: { create: mock.create } }, accounts: { retrieve: mock.accounts } }));
  configureCourse360SchoolStripeGateway({ encryptionKey: Buffer.alloc(32, 4), connectApiKey: "sk_test_inert" });
});
const courseInput = { courseSlug: "safety", origin: "https://foreign.example.test", seats: 1 };
async function register() { await provisionCourse360SchoolStripeEndpoint(db, { orgId: 7, gateway: "connect", accountId: "acct_school7", livemode: false, signingSecret: "whsec_fixture" }); }
function enrollment(overrides: Record<string, unknown> = {}) { db.rows(schema.lmsEnrollments).push({ id: 1, orgId: 7, courseId: 41, userId: 101, status: "active", enrollmentType: "full", accessExpiresAt: null, expiresAt: null, ...overrides }); }
function saved(table: Parameters<typeof db.rows>[0], value: Record<string, unknown>) {
  // The shared harness only creates a store entry through inserts; all writes here are synthetic.
  return db.insert(table).values(value);
}
describe("launch corrective retained course commerce", () => {
  it("preserves affiliate and paid return while reserving exact merchant/source", async () => {
    await register(); const result = await lmsLearnerRouter.createCaller(ctx).createCheckout({ ...courseInput, affiliateCode: "partner-original" });
    expect(result).toMatchObject({ checkoutUrl: "https://checkout.stripe.test/corrective", url: "https://checkout.stripe.test/corrective", alreadyEnrolled: false });
    expect(db.rows(purchases)[0]).toMatchObject({ orgId: 7, userId: 101, contentId: 41, accountId: "acct_school7" });
    expect(mock.create.mock.calls[0][0].metadata.affiliate_code).toBe("partner-original");
    expect(mock.create.mock.calls[0][1]).toMatchObject({ stripeAccount: "acct_school7" });
  });
  it("preserves alreadyEnrolled/courseSlug/null for current full enrollment without provider calls", async () => {
    await saved(schema.lmsEnrollments, { id: 1, orgId: 7, courseId: 41, userId: 101, status: "completed", enrollmentType: "full" });
    expect(await lmsLearnerRouter.createCaller(ctx).createCheckout(courseInput)).toEqual({ alreadyEnrolled: true, courseSlug: "safety", checkoutUrl: null });
    expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.rows(purchases)).toHaveLength(0);
  });
  it("preserves free-course enrollFree instruction before duplicate checkout adaptation", async () => {
    Object.assign(db.rows(schema.lmsCourses)[0], { price: "0", pricingType: "free", isFree: true });
    await expect(lmsLearnerRouter.createCaller(ctx).createCheckout(courseInput)).rejects.toMatchObject({ code: "BAD_REQUEST", message: "Use enrollFree for free courses" });
    expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.rows(purchases)).toHaveLength(0);
  });
  it.each([{ status: "expired" }, { expiresAt: new Date(1) }, { accessExpiresAt: new Date(1) }, { enrollmentType: "free_preview" }])("does not return alreadyEnrolled for invalid/expired %j", async invalid => {
    await saved(schema.lmsEnrollments, { id: 1, orgId: 7, courseId: 41, userId: 101, status: "active", enrollmentType: "full", ...invalid });
    await register(); expect(await lmsLearnerRouter.createCaller(ctx).createCheckout(courseInput)).toMatchObject({ alreadyEnrolled: false }); expect(mock.create).toHaveBeenCalledOnce();
  });
  it("does not treat foreign-school enrollment as current course authority", async () => {
    await saved(schema.lmsEnrollments, { id: 1, orgId: 8, courseId: 41, userId: 101, status: "active", enrollmentType: "full" });
    await register(); expect(await lmsLearnerRouter.createCaller(ctx).createCheckout(courseInput)).toMatchObject({ alreadyEnrolled: false });
  });
  it.each(["wrong_school", "wrong_host", "missing_member"])("rejects course %s before provider/source mutation", async variant => {
    if (variant === "wrong_school") mock.school.mockResolvedValue(8);
    if (variant === "missing_member") db.rows(schema.orgMembers).splice(0);
    const context = variant === "wrong_host" ? { ...ctx, req: { hostname: "other.course360.app", headers: {} } as Request } : ctx;
    await expect(lmsLearnerRouter.createCaller(context).createCheckout(courseInput)).rejects.toMatchObject({ code: variant === "wrong_host" ? "NOT_FOUND" : "FORBIDDEN" }); expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.rows(purchases)).toHaveLength(0);
  });
  it("a selected paid option overrides a free primary price without losing attribution", async () => {
    Object.assign(db.rows(schema.lmsCourses)[0], { price: "0", pricingType: "free", isFree: true });
    await saved(schema.lmsPricingOptions, { id: 91, courseId: 41, isActive: true, pricingType: "one_time", price: "19.99", isTeamPricing: false });
    await register();
    expect(await lmsLearnerRouter.createCaller(ctx).createCheckout({ ...courseInput, pricingOptionId: 91, affiliateCode: "tier-partner" })).toMatchObject({ alreadyEnrolled: false });
    expect(db.rows(purchases)[0]).toMatchObject({ pricingOptionId: 91, unitPrice: "19.99" });
    expect(mock.create.mock.calls[0][0].metadata.affiliate_code).toBe("tier-partner");
  });
  it("rejects a selected free option with the exact retained enrollFree instruction", async () => {
    await saved(schema.lmsPricingOptions, { id: 91, courseId: 41, isActive: true, pricingType: "free", price: "0" });
    await expect(lmsLearnerRouter.createCaller(ctx).createCheckout({ ...courseInput, pricingOptionId: 91 })).rejects.toMatchObject({ code: "BAD_REQUEST", message: "Use enrollFree for free courses" });
    expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.rows(purchases)).toHaveLength(0);
  });
  it("rejects a foreign course pricing option before any checkout", async () => {
    await saved(schema.lmsPricingOptions, { id: 91, courseId: 42, isActive: true, pricingType: "one_time", price: "19.99" });
    await expect(lmsLearnerRouter.createCaller(ctx).createCheckout({ ...courseInput, pricingOptionId: 91 })).rejects.toMatchObject({ code: "NOT_FOUND" }); expect(mock.Stripe).not.toHaveBeenCalled();
  });
  it("adapts a genuine zero-charge fulfillment without losing the null checkout contract", async () => {
    Object.assign(db.rows(schema.lmsCourses)[0], { price: "0", pricingType: "one_time" });
    expect(await lmsLearnerRouter.createCaller(ctx).createCheckout(courseInput)).toMatchObject({ type: "free", enrolled: true, alreadyEnrolled: false, courseSlug: "safety", checkoutUrl: null });
    expect(db.rows(purchases)[0]).toMatchObject({ gateway: "free", status: "completed" }); expect(mock.Stripe).not.toHaveBeenCalled();
  });
  it("retains seats and selected bump through the actual durable producer", async () => {
    await saved(schema.lmsPricingOptions, { id: 91, courseId: 41, isActive: true, pricingType: "one_time", price: "19.99", isTeamPricing: true, minSeats: 2, maxSeats: 5, perSeatPrice: "9.99" });
    await saved(schema.orderBumps, { id: 92, orgId: 7, triggerProductType: "course", triggerProductId: 41, isActive: true, pricingOptionId: 91, bumpProductType: "download", bumpProductId: 61, discountedPrice: "2.00" });
    await register(); expect(await lmsLearnerRouter.createCaller(ctx).createCheckout({ ...courseInput, seats: 3, pricingOptionId: 91, orderBumpId: 92 })).toMatchObject({ alreadyEnrolled: false });
    expect(db.rows(purchases)[0]).toMatchObject({ seats: 3, unitPrice: "9.99", selectedBumpIds: "92" });
    expect(mock.create.mock.calls[0][0].line_items).toHaveLength(2);
  });
  it("never charges an unrelated foreign-school bump", async () => {
    await saved(schema.orderBumps, { id: 92, orgId: 8, triggerProductType: "course", triggerProductId: 41, isActive: true, bumpProductType: "download", bumpProductId: 61, discountedPrice: "2.00" });
    await register(); await expect(lmsLearnerRouter.createCaller(ctx).createCheckout({ ...courseInput, orderBumpId: 92 })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(mock.create).not.toHaveBeenCalled(); expect(db.rows(purchases)).toHaveLength(0);
  });
});
describe("launch corrective mounted download compatibility", () => {
  it("creates exact-school durable paid download with canonical price and original attribution", async () => {
    await register(); expect(await downloadsLearnerRouter.createCaller(ctx).createCheckout({ productId: 61, affiliateCode: "download-partner" })).toEqual({ checkoutUrl: "https://checkout.stripe.test/corrective", free: false });
    expect(db.rows(purchases)[0]).toMatchObject({ orgId: 7, contentType: "download", contentId: 61, pricingOptionId: 71, unitPrice: "12.34", accountId: "acct_school7" });
    expect(mock.create.mock.calls[0][0].metadata.affiliate_code).toBe("download-partner"); expect(mock.create.mock.calls[0][1]).toMatchObject({ stripeAccount: "acct_school7" });
  });
  it("records a durable free download and returns the legacy free shape without platform Stripe", async () => {
    db.rows(schema.digitalProductPrices)[0].amount = "0";
    expect(await downloadsLearnerRouter.createCaller(ctx).createCheckout({ productId: 61 })).toEqual({ checkoutUrl: null, free: true });
    expect(db.rows(purchases)[0]).toMatchObject({ orgId: 7, gateway: "free", status: "completed" }); expect(db.rows(schema.digitalPurchases)[0]).toMatchObject({ userId: 101, productId: 61 }); expect(mock.Stripe).not.toHaveBeenCalled();
  });
  it("preserves valid legacy alreadyPurchased without making a new checkout", async () => {
    await saved(schema.digitalPurchases, { id: 1, userId: 101, productId: 61 });
    expect(await downloadsLearnerRouter.createCaller(ctx).createCheckout({ productId: 61 })).toEqual({ checkoutUrl: null, free: false, alreadyPurchased: true }); expect(mock.Stripe).not.toHaveBeenCalled();
  });
  it("an expired durable download source cannot reuse its historical receipt as current access", async () => {
    await saved(schema.digitalPurchases, { id: 1, userId: 101, productId: 61 });
    const id = createHash("sha256").update(JSON.stringify([7, 101, "download", 61])).digest("hex");
    await saved(targets, { id, orgId: 7, userId: 101, family: "download", resourceId: 61, canonicalId: 1, projection: JSON.stringify([1, 101, 61, null, null]) });
    await saved(sources, { id: "expired", targetId: id, orgId: 7, userId: 101, status: "active", cutoff: new Date(1) });
    await register(); expect(await downloadsLearnerRouter.createCaller(ctx).createCheckout({ productId: 61 })).toMatchObject({ free: false, checkoutUrl: "https://checkout.stripe.test/corrective" }); expect(mock.create).toHaveBeenCalledOnce();
  });
  it.each(["wrong_school", "wrong_host", "missing_member"])("denies download %s before checkout/free grant", async variant => {
    if (variant === "wrong_school") mock.school.mockResolvedValue(8); if (variant === "missing_member") db.rows(schema.orgMembers).splice(0);
    const context = variant === "wrong_host" ? { ...ctx, req: { hostname: "other.course360.app", headers: {} } as Request } : ctx;
    await expect(downloadsLearnerRouter.createCaller(context).createCheckout({ productId: 61 })).rejects.toMatchObject({ code: variant === "wrong_host" ? "NOT_FOUND" : "FORBIDDEN" }); expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.rows(purchases)).toHaveLength(0);
  });
  it("does not choose arbitrary active download prices", async () => {
    db.rows(schema.digitalProductPrices).push({ id: 72, productId: 61, type: "one_time", amount: "15.00", isActive: true });
    await expect(downloadsLearnerRouter.createCaller(ctx).createCheckout({ productId: 61 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(mock.Stripe).not.toHaveBeenCalled();
  });
  it("does not substitute a same-slug foreign-school product for the requested id", async () => {
    db.rows(schema.digitalProducts).push({ id: 62, orgId: 8, slug: "download", visibility: "published" });
    await expect(downloadsLearnerRouter.createCaller(ctx).createCheckout({ productId: 61 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.rows(purchases)).toHaveLength(0);
  });
  it("preserves canonical no-price free download fulfillment", async () => {
    db.rows(schema.digitalProductPrices).splice(0);
    expect(await downloadsLearnerRouter.createCaller(ctx).createCheckout({ productId: 61 })).toEqual({ checkoutUrl: null, free: true }); expect(db.rows(purchases)[0]).toMatchObject({ gateway: "free", status: "completed" }); expect(mock.Stripe).not.toHaveBeenCalled();
  });
});
describe("launch corrective digital bundle representation and school isolation", () => {
  it("valid canonical digital bundle requires explicit durable adapter policy instead of substituting a course bundle", async () => {
    await expect(downloadsLearnerRouter.createCaller(ctx).createBundleCheckout({ bundleId: 81 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringContaining("Policy required:") });
    expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.rows(purchases)).toHaveLength(0); expect(db.writes).toHaveLength(0);
  });
  it("preserves a valid independent legacy bundle return only with current item grants", async () => {
    await saved(schema.digitalBundlePurchases, { id: 1, userId: 101, bundleId: 81 }); await saved(schema.digitalPurchases, { id: 1, userId: 101, productId: 61 });
    expect(await downloadsLearnerRouter.createCaller(ctx).createBundleCheckout({ bundleId: 81 })).toEqual({ checkoutUrl: null, alreadyPurchased: true }); expect(mock.Stripe).not.toHaveBeenCalled();
  });
  it.each(["unassigned", "foreign_item", "selected_school", "foreign_host"])("denies bundle %s with no merchant or row mutation", async variant => {
    if (variant === "unassigned") db.rows(schema.digitalBundles)[0].orgId = null;
    if (variant === "foreign_item") db.rows(schema.digitalProducts)[0].orgId = 8;
    if (variant === "selected_school") mock.school.mockResolvedValue(8);
    const context = variant === "foreign_host" ? { ...ctx, req: { hostname: "other.course360.app", headers: {} } as Request } : ctx;
    await expect(downloadsLearnerRouter.createCaller(context).createBundleCheckout({ bundleId: 81 })).rejects.toThrow(); expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.writes).toHaveLength(0);
  });
  it("historical bundle receipt with expired item source is not adapted as alreadyPurchased", async () => {
    await saved(schema.digitalBundlePurchases, { id: 1, userId: 101, bundleId: 81 }); await saved(schema.digitalPurchases, { id: 1, userId: 101, productId: 61 });
    const id = createHash("sha256").update(JSON.stringify([7, 101, "download", 61])).digest("hex");
    await saved(targets, { id, orgId: 7, userId: 101, family: "download", resourceId: 61, canonicalId: 1, projection: JSON.stringify([1, 101, 61, null, null]) });
    await saved(sources, { id: "expired", targetId: id, orgId: 7, userId: 101, status: "expired", cutoff: new Date(1) });
    await expect(downloadsLearnerRouter.createCaller(ctx).createBundleCheckout({ bundleId: 81 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringContaining("Policy required:") }); expect(mock.Stripe).not.toHaveBeenCalled();
  });
});
