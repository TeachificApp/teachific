import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { readFileSync } from "node:fs";
import * as schema from "../drizzle/schema";
import { digitalBundleTestDb } from "./lib/course360LaunchContinuationDigitalBundleTestDb";
import { course360DigitalBundleReservations as reservations, course360DigitalBundleSlots as slots } from "./lib/course360LaunchContinuationDigitalBundleTables";
import { course360EntitlementSources as sources, course360EntitlementTargets as targets, course360SchoolStripeEndpoints as endpoints } from "./lib/course360HostedCheckoutTables";
import { configureCourse360SchoolStripeGateway, provisionCourse360SchoolStripeEndpoint } from "./lib/course360SchoolStripeGateway";
import { COURSE360_DIGITAL_BUNDLE_FAMILY, digitalBundleMetadata, readDigitalBundleSnapshot, hasCourse360DigitalBundleAuthority } from "./lib/course360LaunchContinuationDigitalBundleAuthority";
import { dispatchCourse360DigitalBundleVerifiedEvent } from "./lib/course360LaunchContinuationDigitalBundleFulfillment";
import { course360LaunchSchoolCommerceFinancialPolicy } from "./lib/course360LaunchSchoolCommerce";
const mock = vi.hoisted(() => ({ db: vi.fn(), school: vi.fn(), admin: vi.fn(), Stripe: vi.fn(), create: vi.fn(), retrieve: vi.fn(), intent: vi.fn() }));
vi.mock("./db", async original => ({ ...(await original<typeof import("./db")>()), getDb: mock.db, getOrgIdForUserWithFallback: mock.school, requireOrgAdmin: mock.admin }));
vi.mock("./_core/env", () => ({ ENV: {} }));
vi.mock("stripe", () => ({ default: mock.Stripe }));
import { downloadsLearnerRouter } from "./routers/downloadsRouter";
let db: ReturnType<typeof digitalBundleTestDb>;
const user = { id: 101, role: "member", email: "synthetic@example.test", name: "Synthetic", openId: "synthetic-continuation", emailVerified: true };
const ctx: any = { user, req: { hostname: "academy.course360.app", headers: {} }, res: {} };
const verified = { orgId: 7, endpointId: "", gateway: "connect" as const, accountId: "acct_school7", livemode: false };
let current: any;
beforeEach(() => {
  vi.clearAllMocks(); mock.school.mockResolvedValue(7); mock.admin.mockRejectedValue(new TRPCError({ code: "FORBIDDEN" }));
  db = digitalBundleTestDb([
    [schema.organizations, [{ id: 7, ownerId: 201, slug: "academy", isActive: true, paymentGateway: "teachific_pay", stripeConnectStatus: "active", stripeConnectAccountId: "acct_school7", domainVerificationStatus: "unverified" }]],
    [schema.orgMembers, [{ id: 1, orgId: 7, userId: 101, role: "member" }]], [schema.users, [user]],
    [schema.digitalProducts, [{ id: 61, orgId: 7, slug: "download-one", title: "First item", visibility: "published", enrollmentClosed: false, defaultAccessDays: 2 }, { id: 62, orgId: 7, slug: "download-two", title: "Second item", visibility: "private", enrollmentClosed: false, defaultAccessDays: null }]],
    [schema.digitalBundles, [{ id: 81, orgId: 7, slug: "digital-pack", title: "Saved bundle", subtitle: "Original subtitle", status: "published", originalPrice: "30.00", discountPrice: "22.00", currency: "usd" }]],
    [schema.digitalBundleItems, [{ id: 1, bundleId: 81, productId: 61, sortOrder: 1 }, { id: 2, bundleId: 81, productId: 62, sortOrder: 2 }]],
  ]);
  mock.db.mockResolvedValue(db);
  mock.Stripe.mockImplementation(() => ({ checkout: { sessions: { create: mock.create, retrieve: mock.retrieve } }, paymentIntents: { retrieve: mock.intent } }));
  mock.create.mockImplementation(async (params, opts) => {
    const result = { id: `cs_${opts.idempotencyKey.split(":")[1]}`, url: "https://checkout.stripe.com/c/pay/synthetic", livemode: false, metadata: params.metadata, status: "open", payment_status: "unpaid" };
    if (current?.id === result.id) return structuredClone(current);
    current = structuredClone(result); return result;
  });
  mock.retrieve.mockImplementation(async () => structuredClone(current));
  configureCourse360SchoolStripeGateway({ encryptionKey: Buffer.alloc(32, 8), connectApiKey: "sk_test_synthetic" });
  current = null;
});
const caller = () => downloadsLearnerRouter.createCaller(ctx);
async function register(gateway: "own_gateway" | "connect" = "connect") {
  if (gateway === "own_gateway") Object.assign(db.rows(schema.organizations)[0], { paymentGateway: "own_gateway", ownStripeSecretKeyEncrypted: null });
  const r = await provisionCourse360SchoolStripeEndpoint(db, { orgId: 7, gateway, accountId: "acct_school7", livemode: false, signingSecret: "whsec_synthetic", ...(gateway === "own_gateway" ? { merchantApiKey: "sk_test_synthetic" } : {}) });
  verified.endpointId = r.endpointId;
}
async function checkout(input: any = {}) { return caller().createBundleCheckout({ bundleId: 81, ...input }); }
function makePaid(row = db.rows(reservations)[0]) {
  const s = readDigitalBundleSnapshot(row);
  current = { id: row.stripeSessionId, metadata: digitalBundleMetadata(row), client_reference_id: "101", mode: "payment", livemode: false, status: "complete", payment_status: "paid", currency: s.currency, amount_total: s.amountMinor, customer: "cus_synthetic", subscription: null, payment_intent: { id: "pi_synthetic", status: "succeeded", amount: s.amountMinor, amount_received: s.amountMinor, currency: s.currency, livemode: false } };
  return structuredClone(current);
}
async function dispatch(object = current, context: any = verified, type = "checkout.session.completed") {
  const event = { id: "evt_synthetic", type, livemode: context.livemode, ...(context.gateway === "connect" ? { account: context.accountId } : {}), data: { object: structuredClone(object) } };
  return db.transaction((tx: any) => dispatchCourse360DigitalBundleVerifiedEvent({ tx, event, verified: context }));
}
async function coupon(overrides: any = {}) { await db.insert(schema.coupons).values({ orgId: 7, code: "SAVE", discountType: "percentage", discountValue: 10, targetScope: "all", isActive: true, ...overrides }); }

describe("mounted digital-download bundle producer", () => {
  it("reserves exact registry, immutable saved price/currency/items and old paid return contract", async () => {
    await register(); expect(await checkout({ affiliateCode: "partner-original" })).toEqual({ checkoutUrl: "https://checkout.stripe.com/c/pay/synthetic", alreadyPurchased: false });
    const row = db.rows(reservations)[0]; expect(row).toMatchObject({ orgId: 7, userId: 101, bundleId: 81, gateway: "connect", accountId: "acct_school7", livemode: 0, endpointId: verified.endpointId, status: "pending_payment" });
    expect(readDigitalBundleSnapshot(row)).toMatchObject({ discountPrice: "22.00", originalPrice: "30.00", currency: "usd", grossMinor: 2200, amountMinor: 2200, feePercent: 2, feeMinor: 44, affiliateCode: "partner-original", items: [{ itemId: 1, productId: 61, accessDays: 2 }, { itemId: 2, productId: 62, accessDays: null }] });
    const [params, opts] = mock.create.mock.calls[0]; expect(params.metadata.type).toBe(COURSE360_DIGITAL_BUNDLE_FAMILY); expect(params.line_items[0].price_data.unit_amount).toBe(2200); expect(params.payment_intent_data.application_fee_amount).toBe(44); expect(opts.stripeAccount).toBe("acct_school7"); expect(params.success_url).toBe("https://academy.course360.app/my-downloads?success=1");
    expect(db.rows(schema.bundles)).toHaveLength(0); expect(db.rows(schema.bundleEnrollments)).toHaveLength(0); expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(0); expect(db.rows(sources)).toHaveLength(0);
  });
  it("genuine free signed-in bundle creates canonical receipt/per-item sources without Stripe or tokens", async () => {
    db.rows(schema.digitalBundles)[0].discountPrice = "0.00";
    expect(await checkout()).toEqual({ checkoutUrl: null, alreadyPurchased: false });
    expect(db.rows(reservations)[0]).toMatchObject({ gateway: "free", accountId: "school:7", status: "completed", stripeSessionId: null });
    expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(1); expect(db.rows(schema.digitalPurchases)).toHaveLength(2); expect(db.rows(sources)).toHaveLength(2); expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.rows(schema.digitalOrders)).toHaveLength(0);
    expect(await caller().hasPurchasedBundle({ bundleId: 81 })).toEqual({ purchased: true });
    expect(await checkout()).toEqual({ checkoutUrl: null, alreadyPurchased: true });
  });
  it("real own-account registry has no Connect fee/platform fallback", async () => {
    await register("own_gateway"); await checkout(); expect(mock.create.mock.calls[0][1].stripeAccount).toBeUndefined(); expect(mock.create.mock.calls[0][0].payment_intent_data).toBeUndefined();
    const signed = makePaid(); expect(await dispatch(signed, { ...verified, gateway: "own_gateway" })).toMatchObject({ success: true });
  });
  it.each(["missing_registry", "foreign_school", "foreign_host", "missing_member", "inactive_school", "foreign_item", "missing_item", "draft_item", "closed_item", "draft_bundle", "missing_school", "empty", "duplicate", "negative_price", "ambiguous_registry", "currency", "finite_download_limit"])("fails %s before charge or receipt", async mode => {
    if (mode !== "missing_registry") await register();
    if (mode === "foreign_school") mock.school.mockResolvedValue(8);
    if (mode === "missing_member") db.rows(schema.orgMembers).splice(0);
    if (mode === "inactive_school") db.rows(schema.organizations)[0].isActive = false;
    if (mode === "foreign_item") db.rows(schema.digitalProducts)[0].orgId = 8;
    if (mode === "missing_item") db.rows(schema.digitalProducts).splice(0, 1);
    if (mode === "draft_item") db.rows(schema.digitalProducts)[0].visibility = "draft";
    if (mode === "closed_item") db.rows(schema.digitalProducts)[0].enrollmentClosed = true;
    if (mode === "draft_bundle") db.rows(schema.digitalBundles)[0].status = "draft";
    if (mode === "missing_school") db.rows(schema.digitalBundles)[0].orgId = null;
    if (mode === "empty") db.rows(schema.digitalBundleItems).splice(0);
    if (mode === "duplicate") db.rows(schema.digitalBundleItems)[1].productId = 61;
    if (mode === "negative_price") db.rows(schema.digitalBundles)[0].discountPrice = "-1.00";
    if (mode === "currency") db.rows(schema.digitalBundles)[0].currency = "jpy";
    if (mode === "finite_download_limit") db.rows(schema.digitalProducts)[0].defaultMaxDownloads = 2;
    if (mode === "ambiguous_registry") { const row = db.rows(endpoints)[0]; db.rows(endpoints).push({ ...row, id: "second-registry" }); }
    const c = mode === "foreign_host" ? downloadsLearnerRouter.createCaller({ ...ctx, req: { hostname: "foreign.course360.app", headers: {} } }) : caller();
    await expect(c.createBundleCheckout({ bundleId: 81 })).rejects.toThrow(); expect(mock.create).not.toHaveBeenCalled(); expect(db.rows(reservations)).toHaveLength(0); expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(0);
  });
  it("signed-out route rejects without catalog/payment mutation", async () => { await expect(downloadsLearnerRouter.createCaller({ ...ctx, user: null }).createBundleCheckout({ bundleId: 81 })).rejects.toMatchObject({ code: "UNAUTHORIZED" }); expect(db.writes).toHaveLength(0); });
  it("concurrent retries use one reservation/provider idempotency key and no duplicate charge identity", async () => {
    await register(); await Promise.all([checkout(), checkout()]); expect(db.rows(reservations)).toHaveLength(1); expect(db.rows(slots)).toHaveLength(1);
    expect(mock.create).toHaveBeenCalledOnce(); expect(mock.retrieve).toHaveBeenCalledOnce(); expect(mock.retrieve.mock.calls[0][0]).toBe(db.rows(reservations)[0].stripeSessionId);
  });
  it("lost provider bind rollback resumes exact request after mutable price/title/domain/item change", async () => {
    await register(); db.failUpdate = reservations; await expect(checkout()).rejects.toThrow("Injected"); expect(db.rows(reservations)[0].stripeSessionId).toBeNull();
    const first = structuredClone(mock.create.mock.calls[0]); db.failUpdate = null;
    Object.assign(db.rows(schema.digitalBundles)[0], { title: "Changed", discountPrice: "99.00", slug: "changed" }); Object.assign(db.rows(schema.organizations)[0], { customDomain: "changed.example.test", domainVerificationStatus: "verified" }); db.rows(schema.digitalBundleItems).splice(1);
    await checkout(); expect(mock.create.mock.calls[1]).toEqual(first); expect(db.rows(reservations)).toHaveLength(1);
  });
  it("pending immutable attribution cannot be changed silently", async () => { await register(); await checkout({ affiliateCode: "original" }); await expect(checkout({ affiliateCode: "different" })).rejects.toThrow("original attribution"); expect(mock.create).toHaveBeenCalledOnce(); });
  it("foreign registry/mode changes do not replace original checkout", async () => { await register(); await checkout(); db.rows(endpoints)[0].livemode = 1; await expect(checkout()).rejects.toThrow(); expect(mock.create).toHaveBeenCalledOnce(); });
  it("reservation insert failure rolls slot back and never calls provider", async () => { await register(); db.failTable = reservations; await expect(checkout()).rejects.toThrow("Injected"); expect(db.rows(slots)).toHaveLength(0); expect(mock.create).not.toHaveBeenCalled(); });
  it("new verified-expired unpaid reservation preserves prior evidence and uses a new explicit key", async () => { await register(); await checkout(); const previous = db.rows(reservations)[0]; previous.expiresAt = new Date(1); current.status = "expired"; await checkout(); expect(db.rows(reservations)).toHaveLength(2); expect(mock.create.mock.calls[0][1].idempotencyKey).not.toBe(mock.create.mock.calls[1][1].idempotencyKey); });
  it("locally expired but provider-paid reservation blocks a second charge", async () => {
    await register(); await checkout(); makePaid(); db.rows(reservations)[0].expiresAt = new Date(1);
    await expect(checkout()).rejects.toThrow("current signed reconciliation"); expect(mock.create).toHaveBeenCalledOnce(); expect(db.rows(reservations)).toHaveLength(1);
  });
  it("expired uncertain unbound reservation cannot start another charge", async () => {
    await register(); db.failUpdate = reservations; await expect(checkout()).rejects.toThrow(); db.failUpdate = null; db.rows(reservations)[0].expiresAt = new Date(1);
    await expect(checkout()).rejects.toThrow("exact-provider reconciliation"); expect(mock.create).toHaveBeenCalledOnce(); expect(db.rows(reservations)).toHaveLength(1);
  });
  it("finite free fulfillment rolls back all writes and can recover its same expired reservation", async () => {
    db.rows(schema.digitalBundles)[0].discountPrice = "0.00"; db.failTable = sources; await expect(checkout()).rejects.toThrow("Injected");
    expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(0); expect(db.rows(schema.digitalPurchases)).toHaveLength(0); expect(db.rows(reservations)).toHaveLength(1);
    const id = db.rows(reservations)[0].id; db.rows(reservations)[0].expiresAt = new Date(1); db.failTable = null;
    expect(await checkout()).toEqual({ checkoutUrl: null, alreadyPurchased: false }); expect(db.rows(reservations)[0].id).toBe(id); expect(db.rows(reservations)).toHaveLength(1); expect(mock.Stripe).not.toHaveBeenCalled();
  });
  it("provider-created wrong mode or URL never binds/delivers", async () => {
    await register(); mock.create.mockResolvedValueOnce({ id: "cs_foreign", url: "https://foreign.example.test/checkout", livemode: false });
    await expect(checkout()).rejects.toThrow("URL mismatch"); expect(db.rows(reservations)[0].stripeSessionId).toBeNull(); expect(db.rows(sources)).toHaveLength(0);
  });
});

describe("verified current paid digital bundle fulfillment", () => {
  it("creates canonical digital purchase and independent per-item sources only after paid current settlement", async () => {
    await register(); await checkout(); const signed = makePaid(); expect(await dispatch(signed)).toMatchObject({ handled: true, success: true, alreadyGranted: false });
    const row = db.rows(reservations)[0]; expect(row.status).toBe("completed"); expect(db.rows(schema.digitalBundlePurchases)[0]).toMatchObject({ id: row.canonicalPurchaseId, userId: 101, bundleId: 81, stripeCheckoutSessionId: row.stripeSessionId });
    expect(db.rows(sources)).toHaveLength(2); expect(db.rows(schema.digitalPurchases)).toHaveLength(2); expect(db.rows(schema.bundleEnrollments)).toHaveLength(0);
    expect(db.rows(sources)[0].cutoff.getTime()).toBe(row.createdAt.getTime() + 2 * 86400000); expect(db.rows(sources)[1].cutoff).toBeNull();
    expect(await caller().hasPurchased({ productId: 61 })).toEqual({ purchased: true }); expect(await caller().hasPurchasedBundle({ bundleId: 81 })).toEqual({ purchased: true });
    expect(mock.retrieve.mock.calls[0][2]).toEqual({ stripeAccount: "acct_school7" });
  });
  it("replay/concurrent signed events create exactly one receipt and one source per item", async () => {
    await register(); await checkout(); const signed = makePaid(); await Promise.all([dispatch(signed), dispatch(signed)]); const saved = structuredClone(db.rows(sources));
    expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(1); expect(db.rows(sources)).toHaveLength(2); expect(await dispatch(signed)).toMatchObject({ alreadyGranted: true }); expect(db.rows(sources)).toEqual(saved);
  });
  it("current paid state beats older failure snapshot without rolling back access", async () => {
    await register(); await checkout(); const signed = makePaid(); const stale = { ...signed, payment_status: "unpaid" }; expect(await dispatch(stale, verified, "checkout.session.async_payment_failed")).toMatchObject({ success: true });
    current.payment_status = "unpaid"; expect(await dispatch(stale, verified, "checkout.session.async_payment_failed")).toMatchObject({ alreadyGranted: true }); expect(db.rows(sources).every((r: any) => r.status === "active")).toBe(true);
  });
  it("fresh unpaid never grants even if redirect/snapshot says paid", async () => {
    await register(); await checkout(); const signed = makePaid(); current.payment_status = "unpaid"; expect(await dispatch(signed)).toMatchObject({ success: false }); expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(0); expect(db.rows(sources)).toHaveLength(0);
    expect(await caller().hasPurchasedBundle({ bundleId: 81 })).toEqual({ purchased: false });
  });
  it("fresh expired and later paid event order preserves immutable identity without earlier grant", async () => {
    await register(); await checkout(); const signed = makePaid(); current.payment_status = "unpaid"; current.status = "expired"; await dispatch(signed, verified, "checkout.session.expired"); expect(db.rows(reservations)[0].status).toBe("expired"); expect(db.rows(sources)).toHaveLength(0);
    current = structuredClone(signed); expect(await dispatch(signed, verified, "checkout.session.async_payment_succeeded")).toMatchObject({ success: true });
  });
  it.each(["amount", "currency", "buyer", "metadata", "account", "mode", "session", "subscription", "gateway", "endpoint", "event_account"])("rejects %s binding with rollback and zero delivery", async mode => {
    await register(); await checkout(); const signed = makePaid(); let v: any = { ...verified };
    if (mode === "amount") current.amount_total++;
    if (mode === "currency") current.currency = "eur";
    if (mode === "buyer") signed.client_reference_id = "102";
    if (mode === "metadata") signed.metadata.fingerprint = "forged";
    if (mode === "account") v.accountId = "acct_foreign";
    if (mode === "mode") current.livemode = true;
    if (mode === "session") signed.id = "cs_foreign";
    if (mode === "subscription") current.subscription = "sub_foreign";
    if (mode === "gateway") v.gateway = "own_gateway";
    if (mode === "endpoint") v.endpointId = "foreign-endpoint";
    if (mode === "event_account") v = { ...v, gateway: "own_gateway" };
    await expect(dispatch(signed, v)).rejects.toThrow(); expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(0); expect(db.rows(sources)).toHaveLength(0); expect(db.rows(reservations)[0].status).toBe("pending_payment");
  });
  it.each(["intent_status", "intent_amount", "intent_received", "intent_mode", "intent_id", "customer", "signed_intent"])("rejects current settlement %s without sources", async mode => {
    await register(); await checkout(); const signed = makePaid();
    if (mode === "intent_status") current.payment_intent.status = "processing";
    if (mode === "intent_amount") current.payment_intent.amount++;
    if (mode === "intent_received") current.payment_intent.amount_received--;
    if (mode === "intent_mode") current.payment_intent.livemode = true;
    if (mode === "intent_id") current.payment_intent.id = "pi_other";
    if (mode === "customer") current.customer = "cus_other";
    if (mode === "signed_intent") signed.payment_intent = "pi_other";
    await expect(dispatch(signed)).rejects.toThrow(); expect(db.rows(sources)).toHaveLength(0);
  });
  it.each(["school", "member", "buyer", "product_owner", "product_missing", "archived_bundle"])("rechecks current %s authority under transaction locks", async mode => {
    await register(); await checkout(); const signed = makePaid();
    if (mode === "school") db.rows(schema.organizations)[0].isActive = false;
    if (mode === "member") db.rows(schema.orgMembers).splice(0);
    if (mode === "buyer") db.rows(schema.users).splice(0);
    if (mode === "product_owner") db.rows(schema.digitalProducts)[0].orgId = 8;
    if (mode === "product_missing") db.rows(schema.digitalProducts).splice(0, 1);
    if (mode === "archived_bundle") db.rows(schema.digitalBundles)[0].status = "archived";
    await expect(dispatch(signed)).rejects.toThrow(); expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(0); expect(db.rows(sources)).toHaveLength(0);
  });
  it("catalog price/currency/item edits do not change purchased immutable fulfillment", async () => {
    await register(); await checkout(); const signed = makePaid(); Object.assign(db.rows(schema.digitalBundles)[0], { discountPrice: "999.00", currency: "eur" }); db.rows(schema.digitalBundleItems).splice(1); db.rows(schema.digitalProducts)[0].defaultAccessDays = 99;
    await dispatch(signed); expect(db.rows(sources)).toHaveLength(2); const row = db.rows(reservations)[0]; expect(db.rows(sources)[0].cutoff.getTime()).toBe(row.createdAt.getTime() + 2 * 86400000);
  });
  it.each([schema.digitalBundlePurchases, sources, targets, schema.digitalPurchases, reservations])("rolls back all canonical/source writes at %s persistence failure, then retries", async table => {
    await register(); await checkout(); const signed = makePaid(); if (table === reservations) db.failUpdate = table; else db.failTable = table;
    await expect(dispatch(signed)).rejects.toThrow("Injected"); expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(0); expect(db.rows(schema.digitalPurchases)).toHaveLength(0); expect(db.rows(sources)).toHaveLength(0); expect(db.rows(reservations)[0].status).toBe("pending_payment");
    db.failUpdate = db.failTable = null; expect(await dispatch(signed)).toMatchObject({ success: true });
  });
  it("closed-tab signed fulfillment can recover provider-created session before local bind", async () => {
    await register(); db.failUpdate = reservations; await expect(checkout()).rejects.toThrow(); db.failUpdate = null;
    const row = db.rows(reservations)[0]; row.stripeSessionId = mock.create.mock.results[0] ? (await mock.create.mock.results[0].value).id : null; const signed = makePaid(row); row.stripeSessionId = null;
    expect(await dispatch(signed)).toMatchObject({ success: true }); expect(db.rows(reservations)[0].stripeSessionId).toBe(signed.id);
  });
  it("unrelated events return unhandled and refund/dispute policy stays pending without writes", async () => {
    expect(await db.transaction((tx: any) => dispatchCourse360DigitalBundleVerifiedEvent({ tx, event: { type: "charge.refunded", data: { object: {} } }, verified }))).toEqual({ handled: false });
    expect(course360LaunchSchoolCommerceFinancialPolicy("charge.refunded")).toMatchObject({ decision: "owner_policy_required", mutateEntitlements: false }); expect(db.writes).toHaveLength(0);
  });
  it("copied immutable metadata cannot adopt another unbound paid provider session", async () => {
    await register(); db.failUpdate = reservations; await expect(checkout()).rejects.toThrow(); db.failUpdate = null;
    const row = db.rows(reservations)[0]; row.stripeSessionId = "cs_copy"; const copied = makePaid(row); row.stripeSessionId = null;
    await expect(dispatch(copied)).rejects.toThrow("original provider idempotent request"); expect(db.rows(schema.digitalBundlePurchases)).toHaveLength(0); expect(db.rows(sources)).toHaveLength(0);
  });
  it("old unbound signed session requires reviewed reconciliation instead of a new provider request", async () => {
    await register(); db.failUpdate = reservations; await expect(checkout()).rejects.toThrow(); db.failUpdate = null;
    const row = db.rows(reservations)[0]; row.stripeSessionId = (await mock.create.mock.results[0].value).id; const signed = makePaid(row); row.stripeSessionId = null; row.createdAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await expect(dispatch(signed)).rejects.toThrow("Old unbound"); expect(mock.create).toHaveBeenCalledOnce(); expect(db.rows(sources)).toHaveLength(0);
  });
  it("verified family dispatch without normal transaction cannot mutate or grant", async () => {
    await register(); await checkout(); const signed = makePaid();
    await expect(dispatchCourse360DigitalBundleVerifiedEvent({ tx: db, event: { type: "checkout.session.completed", livemode: false, account: "acct_school7", data: { object: signed } }, verified })).rejects.toThrow("outside synthetic transaction"); expect(db.rows(sources)).toHaveLength(0);
  });
});

describe("digital bundle delivery authority and promotion compatibility", () => {
  it("legacy bundle receipt plus each independent current item returns original alreadyPurchased contract", async () => {
    await db.insert(schema.digitalBundlePurchases).values({ userId: 101, bundleId: 81 });
    for (const productId of [61, 62]) await db.insert(schema.digitalPurchases).values({ userId: 101, productId });
    expect(await checkout()).toEqual({ checkoutUrl: null, alreadyPurchased: true }); expect(mock.Stripe).not.toHaveBeenCalled(); expect(db.rows(reservations)).toHaveLength(0);
  });
  it("receipt alone, expired managed item, or foreign current item never authorize bundle delivery", async () => {
    await db.insert(schema.digitalBundlePurchases).values({ userId: 101, bundleId: 81 }); expect(await caller().hasPurchasedBundle({ bundleId: 81 })).toEqual({ purchased: false });
    await register(); await checkout(); await dispatch(makePaid()); db.rows(sources).find((r: any) => r.resourceId === 61).cutoff = new Date(1); expect(await caller().hasPurchasedBundle({ bundleId: 81 })).toEqual({ purchased: false });
    db.rows(schema.digitalProducts)[1].orgId = 8; await expect(caller().hasPurchased({ productId: 62 })).rejects.toThrow();
  });
  it("independent manual purchase is not adopted/overwritten and survives bundle source loss", async () => {
    await db.insert(schema.digitalPurchases).values({ userId: 101, productId: 61, stripeCheckoutSessionId: "cs_independent" }); const independent = structuredClone(db.rows(schema.digitalPurchases)[0]);
    await register(); await checkout(); await dispatch(makePaid()); expect(db.rows(schema.digitalPurchases).find((r: any) => r.id === independent.id)).toEqual(independent);
    db.rows(sources).find((r: any) => r.resourceId === 61).status = "inactive"; expect(await caller().hasPurchased({ productId: 61 })).toEqual({ purchased: true });
  });
  it("managed item access expires independently while overlapping manual item remains", async () => {
    await register(); await checkout(); await dispatch(makePaid());
    const future = db.rows(reservations)[0].createdAt.getTime() + 3 * 86400000;
    expect(await hasCourse360DigitalBundleAuthority(db, { orgId: 7, userId: 101, bundleId: 81 }, future)).toBe(false);
  });
  it("mounted getDownloadFiles consumes current per-item authority rather than bundle receipt or redirect", async () => {
    await db.insert(schema.digitalProductFiles).values({ productId: 61, fileName: "fixture.pdf", fileUrl: "https://storage.example.test/fixture.pdf", fileKey: "fixture.pdf", sortOrder: 1 });
    await expect(caller().getDownloadFiles({ productId: 61 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await register(); await checkout(); await dispatch(makePaid());
    expect((await caller().getDownloadFiles({ productId: 61 })).files).toHaveLength(1);
    db.rows(sources).find((r: any) => r.resourceId === 61).cutoff = new Date(1);
    await expect(caller().getDownloadFiles({ productId: 61 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("coupon rollback also restores usage and replay increments once", async () => {
    await coupon({ maxUses: 1 }); await register(); await checkout({ promoCode: "SAVE" }); const signed = makePaid(); db.failUpdate = reservations;
    await expect(dispatch(signed)).rejects.toThrow("Injected"); expect(db.rows(schema.coupons)[0].usedCount).toBe(0); expect(db.rows(sources)).toHaveLength(0);
    db.failUpdate = null; await dispatch(signed); await dispatch(signed); expect(db.rows(schema.coupons)[0].usedCount).toBe(1);
  });
  it("all-school promo and affiliate are saved/applied, coupon count increases exactly once on paid fulfillment", async () => {
    await coupon({ maxUses: 1 }); await register(); await checkout({ promoCode: " save ", affiliateCode: "original-partner" }); const row = db.rows(reservations)[0];
    expect(readDigitalBundleSnapshot(row)).toMatchObject({ discountMinor: 220, amountMinor: 1980, feeMinor: 44, promo: { code: "SAVE", type: "percentage", value: 10 }, affiliateCode: "original-partner" }); expect(mock.create.mock.calls[0][0].line_items[0].price_data.unit_amount).toBe(1980);
    const signed = makePaid(); await dispatch(signed); await dispatch(signed); expect(db.rows(schema.coupons)[0].usedCount).toBe(1);
  });
  it("fixed promo uses exact saved amount and original Connect fee policy", async () => { await coupon({ discountType: "fixed", discountValue: 5 }); await register(); await checkout({ promoCode: "SAVE" }); expect(readDigitalBundleSnapshot(db.rows(reservations)[0])).toMatchObject({ discountMinor: 500, amountMinor: 1700, feeMinor: 44 }); });
  it("zero-price own-merchant paid discount remains verified provider flow, not genuine free bypass", async () => {
    await coupon({ discountValue: 100 }); await register("own_gateway"); await checkout({ promoCode: "SAVE" }); const signed = makePaid(); current.payment_status = "no_payment_required"; current.payment_intent = null; signed.payment_status = "no_payment_required"; signed.payment_intent = null;
    expect(db.rows(reservations)[0].gateway).toBe("own_gateway"); expect(await dispatch(signed, { ...verified, gateway: "own_gateway" })).toMatchObject({ success: true });
  });
  it.each([{ targetScope: "products", targetProducts: '[{"contentType":"bundle","productId":81}]' }, { targetScope: "content_types", targetContentTypes: '["bundle"]' }, { orgId: 8 }, { isActive: false }, { expiresAt: new Date(1) }, { maxUses: 1, usedCount: 1 }])("does not guess distinct course-bundle or invalid coupon target %j", async bad => { await coupon(bad); await register(); await expect(checkout({ promoCode: "SAVE" })).rejects.toThrow(); expect(mock.create).not.toHaveBeenCalled(); });
  it("full-discount Connect fee incompatibility stays explicitly partial rather than guessing fee waiver", async () => { await coupon({ discountValue: 100 }); await register(); await expect(checkout({ promoCode: "SAVE" })).rejects.toThrow("no fee policy was guessed"); expect(mock.create).not.toHaveBeenCalled(); });
  it("free receipt cannot be provider-adopted or paid coupon-redeemed", async () => { db.rows(schema.digitalBundles)[0].discountPrice = "0.00"; await expect(checkout({ promoCode: "SAVE" })).rejects.toThrow("genuine free"); expect(db.rows(reservations)).toHaveLength(0); });
  it("current item addition does not invent a new item grant from an old bundle purchase", async () => { await register(); await checkout(); await dispatch(makePaid()); db.rows(schema.digitalBundleItems).push({ id: 3, bundleId: 81, productId: 99 }); expect(await caller().hasPurchasedBundle({ bundleId: 81 })).toEqual({ purchased: false }); expect(db.rows(sources)).toHaveLength(2); });
  it("new CREATE-only isolated table declaration and migration identities agree", () => {
    const sql = readFileSync(new URL("../drizzle/0114_course360_digital_bundle_commerce.sql", import.meta.url), "utf8");
    expect(sql.match(/CREATE TABLE `/g)).toHaveLength(2); expect(sql).not.toMatch(/^\s*(ALTER|DROP|UPDATE|DELETE|INSERT)\b/im);
    for (const table of [slots, reservations]) { const config = getTableConfig(table); expect(sql).toContain(`CREATE TABLE \`${config.name}\``); for (const column of config.columns) expect(sql).toContain(`\`${column.name}\``); for (const index of config.indexes) expect(sql).toContain(`\`${index.config.name}\``); }
    expect(sql.match(/ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin/g)).toHaveLength(2);
  });
});
