import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { readFileSync } from "node:fs";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { organizations, lmsCourses, lmsPricingOptions, digitalProducts, digitalProductPrices, orderBumps, orgSubscriptions } from "../drizzle/schema";
import { course360GuestPurchases as purchases, course360GuestJobs as jobs, course360GuestProofs as proofs } from "./lib/course360LaunchContinuationGuestTables";
import { course360SchoolStripeEndpoints as endpoints } from "./lib/course360HostedCheckoutTables";
import { PLAN_LIMITS } from "./stripePlans";
import { createCourse360GuestCheckout, guestHash, guestMetadata, guestMinor, guestSpec } from "./lib/course360LaunchContinuationGuestCheckout";

const boundary = vi.hoisted(() => ({ gateway: vi.fn(), endpoint: vi.fn() }));
vi.mock("./lib/course360HostedCheckout", async original => ({ ...await original<typeof import("./lib/course360HostedCheckout")>(), resolveCourse360HostedGateway: boundary.gateway }));
vi.mock("./lib/course360SchoolStripeGateway", async original => ({ ...await original<typeof import("./lib/course360SchoolStripeGateway")>(), resolveCourse360SchoolStripeEndpoint: boundary.endpoint }));

// Match the existing reviewed digital-bundle two-decimal convention, not every ISO currency.
const supported = "usd eur gbp cad aud nzd chf sek nok dkk pln czk huf ron bgn try mxn brl sgd hkd inr zar aed sar ils myr thb php idr".split(" ");
const req = { hostname: "academy.course360.app", headers: {} };
const school = { id: 7, name: "Academy", slug: "academy", isActive: true, paymentGateway: "connect" };
const course = { id: 41, orgId: 7, slug: "original-course", title: "Original course", status: "public", pricingType: "one_time", price: "25.10", currency: "usd", trialDays: 0 };
const product = { id: 61, orgId: 7, slug: "original-download", title: "Original download", visibility: "published", defaultMaxDownloads: 2 };
const downloadPrice = { id: 81, productId: 61, label: "Saved", type: "one_time", amount: "10.05", currency: "usd", isActive: true };
let db: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;
let stripe: { prices: { retrieve: ReturnType<typeof vi.fn> }; checkout: { sessions: { create: ReturnType<typeof vi.fn> } } };
let insert: ReturnType<typeof vi.spyOn>, update: ReturnType<typeof vi.spyOn>, transaction: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  db = course360LaunchCorrectiveRegressionDb();
  db.seed(organizations, [school]); db.seed(lmsCourses, [course]);
  db.seed(digitalProducts, [product]); db.seed(digitalProductPrices, [downloadPrice]);
  db.seed(orgSubscriptions, [{ id: 1, orgId: 7, plan: "free" }]);
  db.seed(endpoints, [{ id: "endpoint7", orgId: 7, gateway: "connect", accountId: "acct_original", livemode: 0, active: 1 }]);
  stripe = { prices: { retrieve: vi.fn() }, checkout: { sessions: { create: vi.fn(async (params: { mode: string }) => ({ id: "cs_synthetic", url: "https://checkout.stripe.com/synthetic", mode: params.mode, livemode: false })) } } };
  const gateway = { gateway: "connect", accountId: "acct_original", stripe, requestOptions: { stripeAccount: "acct_original" } };
  boundary.gateway.mockResolvedValue(gateway); boundary.endpoint.mockResolvedValue({ orgId: 7, livemode: false, gateway });
  insert = vi.spyOn(db, "insert"); update = vi.spyOn(db, "update"); transaction = vi.spyOn(db, "transaction");
});

const start = (values: Partial<Parameters<typeof createCourse360GuestCheckout>[2]> = {}) => createCourse360GuestCheckout(db, req, { contentType: "course", slug: course.slug, name: "Recipient", email: "recipient@example.test", termsAccepted: true, ...values });
function noWritesOrProvider() {
  expect(insert).not.toHaveBeenCalled(); expect(update).not.toHaveBeenCalled(); expect(transaction).not.toHaveBeenCalled();
  expect(db.journal.every((entry: Record<string, unknown>) => "select" in entry)).toBe(true);
  expect(db.rows(purchases)).toEqual([]); expect(db.rows(jobs)).toEqual([]); expect(db.rows(proofs)).toEqual([]);
  expect(boundary.gateway).not.toHaveBeenCalled(); expect(boundary.endpoint).not.toHaveBeenCalled();
  expect(stripe.prices.retrieve).not.toHaveBeenCalled(); expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
}
async function rejectsCurrency(input: Partial<Parameters<typeof createCourse360GuestCheckout>[2]>) {
  const error = await start(input).then(() => null, (reason: unknown) => reason);
  expect(error).toBeInstanceOf(TRPCError);
  expect(error).toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringMatching(/reviewed minor-unit adapter/i) });
  expect((error as Error).message).toMatch(/sign in|contact.*school/i);
  noWritesOrProvider();
}

describe("B2 guest checkout reviewed two-decimal currency boundary", () => {
  it("uses exactly the existing digital-bundle reviewed currency set", () => {
    const bundleSource = readFileSync("server/lib/course360LaunchContinuationDigitalBundleCheckout.ts", "utf8");
    expect(bundleSource.match(/const supportedCurrencies = new Set\("([^"]+)"\.split\(" "\)\)/)?.[1].split(" ")).toEqual(supported);
  });

  it.each(supported)("preserves supported %s exact major-unit price and fee through snapshot and inline Checkout", async currency => {
    db.seed(lmsCourses, [{ ...course, currency }]);
    await start();
    const p = db.rows(purchases)[0], spec = guestSpec(p), params = stripe.checkout.sessions.create.mock.calls[0][0];
    const expectedFee = Math.round(2510 * PLAN_LIMITS.free.teachificPayFeePercent / 100);
    expect(p).toMatchObject({ currency, amountMinor: 2510, accountId: "acct_original", gateway: "connect" });
    expect(spec.items[0]).toMatchObject({ currency, amountMinor: 2510 }); expect(spec.feeMinor).toBe(expectedFee);
    expect(params.line_items).toEqual([{ price_data: { currency, product_data: { name: course.title }, unit_amount: 2510 }, quantity: 1 }]);
    expect(params.payment_intent_data).toEqual({ metadata: guestMetadata(p), application_fee_amount: expectedFee });
    expect(db.rows(lmsCourses)[0].price).toBe("25.10"); expect(stripe.prices.retrieve).not.toHaveBeenCalled();
  });

  it.each(["USD", "uSd", "GBP", "eUr"])("normalizes saved %s case without changing the saved catalog", async currency => {
    db.seed(lmsCourses, [{ ...course, currency }]); await start();
    const p = db.rows(purchases)[0]; expect(p.currency).toBe(currency.toLowerCase());
    expect(guestSpec(p).items[0].currency).toBe(currency.toLowerCase());
    expect(stripe.checkout.sessions.create.mock.calls[0][0].line_items[0].price_data.currency).toBe(currency.toLowerCase());
    expect(db.rows(lmsCourses)[0].currency).toBe(currency); expect(p.amountMinor).toBe(2510);
  });

  it.each(["kwd", "bhd"])("reports the currency adapter before parsing a genuine three-decimal saved %s amount", async currency => {
    db.seed(digitalProductPrices, [{ ...downloadPrice, amount: "100.125", currency }]);
    await rejectsCurrency({ contentType: "download", slug: product.slug, pricingOptionId: 81 });
    expect(db.rows(digitalProductPrices)[0]).toMatchObject({ amount: "100.125", currency });
  });

  it.each(["USD", "eUr", "GBP"])("preserves a supported no-Price download %s decimal amount", async currency => {
    db.seed(digitalProductPrices, [{ ...downloadPrice, amount: "10.05", currency }]);
    await start({ contentType: "download", slug: product.slug, pricingOptionId: 81 });
    const p = db.rows(purchases)[0]; expect(p).toMatchObject({ currency: currency.toLowerCase(), amountMinor: 1005 });
    expect(guestSpec(p).items[0]).toMatchObject({ pricingOptionId: 81, amountMinor: 1005, currency: currency.toLowerCase() });
    expect(stripe.checkout.sessions.create.mock.calls[0][0].line_items[0].price_data).toMatchObject({ currency: currency.toLowerCase(), unit_amount: 1005 });
    expect(db.rows(digitalProductPrices)[0]).toMatchObject({ currency, amount: "10.05" });
  });

  it("uses the saved selected supported option rather than changing an unsupported content-level default", async () => {
    db.seed(lmsCourses, [{ ...course, currency: "jpy", price: "100.00" }]);
    db.seed(lmsPricingOptions, [{ id: 91, courseId: 41, isActive: true, pricingType: "one_time", price: "25.10", currency: "USD" }]);
    await start({ pricingOptionId: 91 });
    expect(db.rows(purchases)[0]).toMatchObject({ currency: "usd", amountMinor: 2510 });
    expect(db.rows(lmsCourses)[0]).toMatchObject({ currency: "jpy", price: "100.00" });
  });

  it.each(["jpy", "JPY", "kwd", "KWD", "bhd", "BHD", "xxx"])("rejects no-Price course %s before any reservation or provider action", async currency => {
    db.seed(lmsCourses, [{ ...course, price: "100.00", currency }]); await rejectsCurrency({});
    expect(db.rows(lmsCourses)[0]).toMatchObject({ price: "100.00", currency });
  });

  it.each(["jpy", "kwd", "bhd"])("rejects no-Price saved course option %s even when its content defaults to USD", async currency => {
    db.seed(lmsPricingOptions, [{ id: 91, courseId: 41, isActive: true, pricingType: "one_time", price: "100.00", currency }]);
    await rejectsCurrency({ pricingOptionId: 91 }); expect(db.rows(lmsPricingOptions)[0]).toMatchObject({ price: "100.00", currency });
  });

  it.each(["JPY", "KWD", "BHD"])("rejects no-Price download %s before any reservation or provider action", async currency => {
    db.seed(digitalProductPrices, [{ ...downloadPrice, amount: "100.00", currency }]);
    await rejectsCurrency({ contentType: "download", slug: product.slug, pricingOptionId: 81 });
    expect(db.rows(digitalProductPrices)[0]).toMatchObject({ amount: "100.00", currency });
  });

  it.each(["jpy", "kwd", "bhd"])("rejects unsupported free %s rather than enqueueing a misleading two-decimal proof", async currency => {
    db.seed(lmsCourses, [{ ...course, pricingType: "free", price: "0.00", currency }]); await rejectsCurrency({});
  });

  it("rejects unsupported currency even with a saved provider Price before retrieving it", async () => {
    db.seed(lmsCourses, [{ ...course, currency: "jpy", stripePriceId: "price_synthetic" }]); await rejectsCurrency({});
  });

  it.each(["jpy", "kwd", "bhd"])("rejects unsupported %s add-on before reserving the otherwise valid USD main item", async currency => {
    db.seed(digitalProductPrices, [{ ...downloadPrice, currency }]);
    db.seed(orderBumps, [{ id: 101, orgId: 7, triggerProductType: "course", triggerProductId: 41, bumpProductType: "download", bumpProductId: 61, isActive: true, placement: "during_checkout", bumpMode: "addon", discountedPrice: "1.25" }]);
    await rejectsCurrency({ selectedBumpIds: [101] });
  });

  it("still rejects a supported but different add-on currency with no writes or provider", async () => {
    db.seed(digitalProductPrices, [{ ...downloadPrice, currency: "eur" }]);
    db.seed(orderBumps, [{ id: 101, orgId: 7, triggerProductType: "course", triggerProductId: 41, bumpProductType: "download", bumpProductId: 61, isActive: true, placement: "during_checkout", bumpMode: "addon" }]);
    await expect(start({ selectedBumpIds: [101] })).rejects.toThrow("Guest add-on currency mismatch"); noWritesOrProvider();
  });

  it("preserves USD exact dollar prices, explicit bump discount, canonical fee and original Checkout request/key", async () => {
    db.seed(digitalProductPrices, [{ ...downloadPrice, currency: "USD" }]);
    db.seed(orderBumps, [{ id: 101, orgId: 7, triggerProductType: "course", triggerProductId: 41, bumpProductType: "download", bumpProductId: 61, isActive: true, placement: "during_checkout", bumpMode: "addon", discountedPrice: "1.25" }]);
    await start({ selectedBumpIds: [101] });
    const p = db.rows(purchases)[0], spec = guestSpec(p), metadata = guestMetadata(p);
    expect(p.amountMinor).toBe(2635); expect(spec.items.map(item => item.amountMinor)).toEqual([2510, 125]);
    expect(spec.items.map(item => item.currency)).toEqual(["usd", "usd"]);
    expect(spec.feeMinor).toBe(Math.round(2635 * PLAN_LIMITS.free.teachificPayFeePercent / 100));
    expect(stripe.checkout.sessions.create.mock.calls[0]).toEqual([
      { mode: "payment", client_reference_id: p.id, customer_email: p.recipientEmail, metadata, expires_at: Math.floor(p.checkoutExpiresAt.getTime() / 1000),
        success_url: "https://academy.course360.app/guest-purchase/pending?school=7", cancel_url: "https://academy.course360.app/checkout/course/original-course",
        line_items: spec.items.map(item => ({ price_data: { currency: "usd", product_data: { name: item.title }, unit_amount: item.amountMinor }, quantity: 1 })),
        payment_intent_data: { metadata, application_fee_amount: spec.feeMinor } },
      { stripeAccount: "acct_original", idempotencyKey: `course360-guest:${p.id}` },
    ]);
    expect(db.rows(lmsCourses)[0].price).toBe("25.10"); expect(db.rows(digitalProductPrices)[0].amount).toBe("10.05");
  });

  it("preserves the existing USD percentage-bump rounding convention", async () => {
    db.seed(orderBumps, [{ id: 101, orgId: 7, triggerProductType: "course", triggerProductId: 41, bumpProductType: "download", bumpProductId: 61, isActive: true, placement: "during_checkout", bumpMode: "addon", discountPercent: 50 }]);
    await start({ selectedBumpIds: [101] });
    expect(guestSpec(db.rows(purchases)[0]).items[1].amountMinor).toBe(Math.round(1005 * 50 / 100));
  });

  it("preserves supported USD free reservation/proof without provider action", async () => {
    db.seed(lmsCourses, [{ ...course, pricingType: "free", price: "0.00", currency: "USD" }]);
    expect(await start()).toMatchObject({ type: "free", checkoutUrl: null, requiresMailboxProof: true });
    const p = db.rows(purchases)[0]; expect(p).toMatchObject({ currency: "usd", amountMinor: 0, gateway: "free", state: "paid_pending_proof" });
    expect(guestSpec(p).feeMinor).toBe(0); expect(db.rows(jobs)).toMatchObject([{ kind: "proof" }]);
    expect(boundary.gateway).not.toHaveBeenCalled(); expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it.each(["0.00", "0.01", "25.10", "100.00"])("retains exact USD decimal conversion for %s", value => {
    const [whole, fraction] = value.split("."); expect(guestMinor(value)).toBe(Number(whole) * 100 + Number(fraction));
  });

  it.each(["jpy", "kwd", "bhd"])("rejects legacy unsupported %s immutable specs before recovery can consume them", async currency => {
    await start(); const p = db.rows(purchases)[0], spec = JSON.parse(p.spec);
    p.currency = currency; spec.items[0].currency = currency; p.spec = JSON.stringify(spec); p.specHash = guestHash(p.spec);
    expect(() => guestSpec(p)).toThrow(/reviewed minor-unit adapter/i);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(1);
  });
});
