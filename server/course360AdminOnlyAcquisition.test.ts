import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { TRPCError } from "@trpc/server";
import { organizations, orgMembers, userActiveOrg, users } from "../drizzle/schema";
import { COURSE360_PRICES, course360StripeCents } from "../shared/course360Pricing";
import { course360SyntheticAcknowledgement } from "./course360LaunchContinuationConsentFixtures";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { course360PaymentAppSubscriptions, course360PaymentCheckouts, course360PaymentTrialHistory } from "./lib/course360PaymentTables";

const m = vi.hoisted(() => ({
  db: null as any, getDb: vi.fn(), paymentDb: vi.fn(), scope: vi.fn(), policy: vi.fn(), status: vi.fn(), billing: vi.fn(), access: vi.fn(),
  stripe: vi.fn(), create: vi.fn(), trial: vi.fn(), catalog: vi.fn(), price: vi.fn(), product: vi.fn(), portal: vi.fn(), retrieve: vi.fn(),
  portalConfigurations: vi.fn(), portalConfigurationCreate: vi.fn(), portalConfigurationUpdate: vi.fn(),
  orgSubscription: vi.fn(), identity: vi.fn(),
}));
vi.mock("./db", () => ({ getDb: (...args: any[]) => m.getDb(...args), getUserById: vi.fn(), getOrgMember: vi.fn(), getOrgIdForUserWithFallback: async () => 7 }));
vi.mock("./lmsDb", () => ({ getOrgSubscription: (...args: any[]) => m.orgSubscription(...args), upsertOrgSubscription: vi.fn() }));
vi.mock("./lib/course360PrivateToolProfiles", () => ({ getCourse360PrivateToolProfilePolicy: (...args: any[]) => m.policy(...args) }));
vi.mock("./lib/course360AppCapabilities", () => ({
  requireCourse360AppOrganization: (...args: any[]) => m.scope(...args),
  requireCourse360AppCapability: vi.fn(), getCourse360AppCapabilityStatus: (...args: any[]) => m.status(...args),
  getCourse360AppBillingRecords: (...args: any[]) => m.billing(...args), course360DesktopArtifactUrl: vi.fn(),
}));
vi.mock("./lib/course360PaymentLedger", async original => ({
  ...await original<typeof import("./lib/course360PaymentLedger")>(),
  createCourse360PaymentCheckout: (...args: any[]) => m.create(...args),
  getCourse360PaymentAppAccess: (...args: any[]) => m.access(...args),
  course360PaymentAppTrialEligible: (...args: any[]) => m.trial(...args),
}));
vi.mock("./lib/course360CrossToolCatalog", async original => ({
  ...await original<typeof import("./lib/course360CrossToolCatalog")>(),
  getCourse360CrossToolCatalog: (...args: any[]) => m.catalog(...args),
}));
vi.mock("./stripePlans", () => ({
  getStripe: (...args: any[]) => m.stripe(...args), getPlatformStripeSecretKey: () => "synthetic-configured", getPlatformStripePublishableKey: () => "", getPlatformPaymentReadiness: () => ({ ready: true }),
  PLAN_LIMITS: { free: {}, starter: {}, builder: {}, pro: {}, enterprise: {} },
  STRIPE_PRICE_IDS: Object.fromEntries(["starter", "builder", "pro", ...["studio", "creator", "quiz_creator"].flatMap(app => ["web", "desktop", "bundle"].map(tier => `${app}_${tier}`))].flatMap(key => ["monthly", "annual"].map(interval => [`${key}_${interval}`, `price_${key}_${interval}`]))),
}));
import { router } from "./_core/trpc";
import { stripeRouter } from "./stripeRouter";
import { authoringRouter } from "./authoringRouter";
import { reserveCourse360PaymentCheckout, configureCourse360PaymentLedger, aggregateCourse360PaymentAppAccess, type Course360PaymentCheckoutInput } from "./lib/course360PaymentLedger";
import { resolveCourse360ContinuationConsentAuthority } from "./lib/course360LaunchContinuationConsentAuthority";
import { assertCourse360PrivateToolPurchase } from "./lib/course360PrivateToolPurchase";
import { createCourse360CheckoutConsentService } from "./lib/course360CheckoutConsent";
import { COURSE360_CROSS_TOOL_FAMILY } from "./lib/course360CrossToolCatalog";

// Mount the actual production router at both production aliases. The separate
// source assertion pins that the production appRouter mounts this same instance.
const aliases = router({ billing: stripeRouter, stripe: stripeRouter });
const ctx = (guest = false) => ({ user: guest ? null : { id: 10, role: "org_admin", email: "author@example.test", name: "Author" }, req: {}, res: {} } as any);
const caller = (alias: "billing" | "stripe" = "billing", guest = false) => aliases.createCaller(ctx(guest))[alias];
const origin = "https://course360.app";
const acknowledgement = course360SyntheticAcknowledgement;
const identity = { accountId: "acct_syntheticApproval", livemode: false };
const none = () => ({ tier: "none", isActive: false, isPaid: false, hasManualGrant: false, isInTrial: false, trialEndsAt: null });
const noEffects = () => {
  expect(m.stripe).not.toHaveBeenCalled(); expect(m.price).not.toHaveBeenCalled(); expect(m.product).not.toHaveBeenCalled();
  expect(m.create).not.toHaveBeenCalled(); expect(m.trial).not.toHaveBeenCalled(); expect(m.catalog).not.toHaveBeenCalled();
  expect(m.portal).not.toHaveBeenCalled(); expect(m.retrieve).not.toHaveBeenCalled(); expect(m.paymentDb).not.toHaveBeenCalled();
  expect(m.db.journal).toEqual([]);
};
function baseInput(product: "studio" | "creator" | "quiz_creator" | "platform" | "signup" = "studio"): Course360PaymentCheckoutInput {
  return { orgId: 7, userId: 10, product, selection: product === "platform" || product === "signup" ? "starter" : "web", interval: "monthly", trialEligible: true,
    params: { mode: "subscription", line_items: [{ price: `price_${product}_web_monthly`, quantity: 1 }], metadata: { product_type: product }, subscription_data: { trial_period_days: 14, metadata: { product_type: product } }, success_url: `${origin}/success`, cancel_url: `${origin}/cancel` } };
}
function configureLedger() { configureCourse360PaymentLedger({ ...identity, getDb: () => m.paymentDb() }); }
beforeEach(() => {
  vi.clearAllMocks();
  m.db = course360LaunchCorrectiveRegressionDb();
  m.db.seed(users, [{ id: 10, role: "user", email: "author@example.test", creatorAccess: "none", studioAccess: "none", quizCreatorAccess: "none" }]);
  m.db.seed(organizations, [{ id: 7, name: "School", slug: "school", isActive: true }]);
  m.db.seed(orgMembers, [{ id: 1, orgId: 7, userId: 10, role: "org_admin", memberSubRole: "basic_member" }]);
  m.db.seed(userActiveOrg, [{ userId: 10, orgId: 7 }]);
  m.getDb.mockResolvedValue(m.db); m.paymentDb.mockResolvedValue(m.db);
  m.scope.mockImplementation(async (_id: number, requested?: number) => {
    if (requested !== undefined && requested !== 7) throw new TRPCError({ code: "FORBIDDEN", message: "selected school mismatch" });
    return { orgId: 7, platformSupport: false, member: { role: "org_admin", memberSubRole: "basic_member" } };
  });
  m.policy.mockResolvedValue("disabled");
  m.create.mockResolvedValue({ url: "https://checkout.example.test/approved", course360BillingDisclosure: {} }); m.trial.mockResolvedValue(true);
  m.status.mockResolvedValue({ orgId: 7, access: none(), platformSupport: false, schoolIncluded: false, paymentRequired: true, profileMode: "payment_required", reason: "Verified payment required" });
  m.billing.mockResolvedValue([{ subscriptionId: "sub_existing", customerId: "cus_existing", tier: "web", rawStatus: "unpaid", cancelAtPeriodEnd: false }]);
  m.access.mockResolvedValue({ ...none(), tier: "bundle", isActive: true, isPaid: true });
  m.orgSubscription.mockResolvedValue(null);
  m.stripe.mockReturnValue({ prices: { retrieve: m.price }, products: { retrieve: m.product }, subscriptions: { retrieve: m.retrieve }, billingPortal: { configurations: { list: m.portalConfigurations, create: m.portalConfigurationCreate, update: m.portalConfigurationUpdate }, sessions: { create: m.portal } } });
  m.price.mockImplementation(async (id: string) => {
    const key = id.slice(6, -8) as keyof typeof COURSE360_PRICES;
    return { id, active: true, livemode: false, type: "recurring", currency: "usd", unit_amount: course360StripeCents(COURSE360_PRICES[key].monthly), recurring: { interval: "month", interval_count: 1, usage_type: "licensed" }, billing_scheme: "per_unit", product: { id: "prod_synthetic", active: true } };
  });
});

describe("actual private checkout handlers at both aliases", () => {
  it("pins both production aliases to the same actual router", () => {
    const source = readFileSync(new URL("./routers.ts", import.meta.url), "utf8");
    expect(source).toContain("stripe: stripeRouter"); expect(source).toContain("billing: stripeRouter");
  });
  for (const alias of ["billing", "stripe"] as const) {
    for (const interval of ["monthly", "annual"] as const) {
      for (const accessTier of ["web", "desktop", "bundle", undefined] as const) {
        it(`${alias} denies StudioSingle and CreatorSingle ${accessTier ?? "default"}/${interval} before effects without invitation`, async () => {
          const input = { interval, origin, billingAcknowledgement: acknowledgement, ...(accessTier ? { accessTier } : {}) };
          await expect(caller(alias).createStudioSingleCheckout(input)).rejects.toMatchObject({ code: "FORBIDDEN" });
          await expect(caller(alias).createCreatorSingleCheckout(input)).rejects.toMatchObject({ code: "FORBIDDEN" });
          expect(m.scope).not.toHaveBeenCalled(); expect(m.getDb).not.toHaveBeenCalled(); noEffects();
        });
      }
      for (const tier of ["web", "desktop", "bundle"] as const) {
        it(`${alias} denies Studio ${tier}/${interval} without invitation before effects`, async () => {
          await expect(caller(alias).createStudioCheckout({ tier, interval, origin, billingAcknowledgement: acknowledgement })).rejects.toMatchObject({ code: "FORBIDDEN" }); noEffects();
        });
      }
    }
    for (const mode of ["disabled", "complimentary"] as const) it(`${alias} refuses explicit-school ${mode} profile purchases`, async () => {
      m.policy.mockResolvedValue(mode);
      for (const name of ["createStudioSingleCheckout", "createCreatorSingleCheckout"] as const) await expect(caller(alias)[name]({ orgId: 7, accessTier: "web", interval: "monthly", origin, billingAcknowledgement: acknowledgement })).rejects.toMatchObject({ code: "FORBIDDEN" });
      noEffects();
    });
    it(`${alias} still blocks Desktop/Bundle/default even with payment approval and school hint`, async () => {
      m.policy.mockResolvedValue("payment_required");
      for (const accessTier of ["desktop", "bundle", undefined] as const) for (const name of ["createStudioSingleCheckout", "createCreatorSingleCheckout"] as const) await expect(caller(alias)[name]({ orgId: 7, accessTier, interval: "monthly", origin, billingAcknowledgement: acknowledgement })).rejects.toMatchObject({ code: "FORBIDDEN" });
      for (const tier of ["desktop", "bundle"] as const) await expect(caller(alias).createStudioCheckout({ orgId: 7, tier, interval: "monthly", origin, billingAcknowledgement: acknowledgement })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(m.scope).not.toHaveBeenCalled(); noEffects();
    });
    it(`${alias} permits only approved exact-school Web checkout, never a trial`, async () => {
      m.policy.mockResolvedValue("payment_required");
      for (const interval of ["monthly", "annual"] as const) for (const name of ["createStudioCheckout", "createStudioSingleCheckout", "createCreatorSingleCheckout"] as const) {
        const product = name === "createCreatorSingleCheckout" ? "creator" : "studio";
        await caller(alias)[name]({ orgId: 7, tier: "web", accessTier: "web", interval, origin, billingAcknowledgement: acknowledgement } as any);
        const input = m.create.mock.calls.at(-1)![0];
        expect(input).toMatchObject({ orgId: 7, userId: 10, product, selection: "web", trialEligible: false, interval, billingConsent: { request: { target: "standalone", product, orgId: 7, selection: "web" } } });
        expect(input.params.line_items[0].price).toBe(`price_${product}_web_${interval}`);
        expect(input.params.subscription_data.trial_period_days).toBeUndefined(); expect(input.params.subscription_data.trial_end).toBeUndefined();
        expect(input.params.cancel_url).toBe(`${origin}/${product}`);
        expect(input.params.allow_promotion_codes).toBe(false);
      }
      expect(m.trial).not.toHaveBeenCalled();
    });
  }
  it("rejects stale-school, learner and support-only approval before provider and reservation", async () => {
    m.policy.mockResolvedValue("payment_required");
    const input = { orgId: 8, accessTier: "web" as const, interval: "monthly" as const, origin, billingAcknowledgement: acknowledgement };
    await expect(caller().createStudioSingleCheckout(input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    for (const member of [null, { role: "member", memberSubRole: "basic_member" }]) {
      m.scope.mockResolvedValue({ orgId: 7, platformSupport: true, member });
      await expect(caller().createStudioSingleCheckout({ ...input, orgId: 7 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    noEffects();
  });
});

describe("packages and generic portal sessions fail closed", () => {
  for (const alias of ["billing", "stripe"] as const) {
    it(`${alias} returns no public packages before catalog or provider lookups`, async () => {
      expect(await caller(alias, true).getCrossToolOffers()).toMatchObject({ offers: {}, ready: false, catalogReady: false, provisioningReady: false }); noEffects();
    });
    for (const offer of ["builder_creator_web", "pro_creator_web"] as const) for (const interval of ["monthly", "annual"] as const) it(`${alias} blocks anonymous and existing-school ${offer}/${interval} before all effects`, async () => {
      await expect(caller(alias, true).createCrossToolCheckout({ target: "new_school", name: "New", email: "new@example.test", offer, interval, origin, billingAcknowledgement: acknowledgement })).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(caller(alias).createCrossToolCheckout({ target: "existing_school", orgId: 7, offer, interval, origin, billingAcknowledgement: acknowledgement })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(m.scope).not.toHaveBeenCalled(); expect(m.orgSubscription).not.toHaveBeenCalled(); expect(m.getDb).not.toHaveBeenCalled(); noEffects();
    });
    it(`${alias} blocks unsafe school and every app portal, including Quiz sharing a private-product customer`, async () => {
      m.orgSubscription.mockResolvedValue({ stripeCustomerId: "cus_existing" });
      m.billing.mockResolvedValue([{ subscriptionId: "sub_existing", customerId: "cus_existing", orgId: 7, livemode: false }]);
      m.portalConfigurations.mockResolvedValue({ object: "list", has_more: false, data: [{ id: "bpc_existingUnsafe", object: "billing_portal.configuration", active: true, is_default: true, features: { subscription_update: { enabled: true } } }] });
      await expect(caller(alias).createPortalSession({ origin })).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringMatching(/management-only.*subscription updates disabled/) });
      for (const product of ["studio", "creator", "quiz_creator"] as const) {
        m.retrieve.mockResolvedValue({ id: "sub_existing", customer: "cus_existing", livemode: false, metadata: { product_type: product, org_id: "7", user_id: "10" } });
        await expect(caller(alias).createAppPortalSession({ product, returnUrl: origin })).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringContaining("Contact support") });
      }
      expect(m.portalConfigurations).toHaveBeenCalledTimes(4);
      expect(m.portalConfigurations).toHaveBeenCalledWith({ active: true, is_default: true, limit: 2 });
      expect(m.portal).not.toHaveBeenCalled(); expect(m.portalConfigurationCreate).not.toHaveBeenCalled(); expect(m.portalConfigurationUpdate).not.toHaveBeenCalled();
      expect(m.create).not.toHaveBeenCalled(); expect(m.trial).not.toHaveBeenCalled(); expect(m.catalog).not.toHaveBeenCalled();
    });
    it(`${alias} preserves school and every app billing portal using the exact verified safe configuration`, async () => {
      m.orgSubscription.mockResolvedValue({ stripeCustomerId: "cus_existing" });
      m.billing.mockResolvedValue([{ subscriptionId: "sub_existing", customerId: "cus_existing", orgId: 7, livemode: false }]);
      m.portalConfigurations.mockResolvedValue({ object: "list", has_more: false, data: [{ id: "bpc_existingSafe", object: "billing_portal.configuration", active: true, is_default: true, features: { subscription_update: { enabled: false } } }] });
      m.portal.mockResolvedValue({ url: "https://billing.example.test/session" });
      await expect(caller(alias).createPortalSession({ origin })).resolves.toEqual({ url: "https://billing.example.test/session" });
      expect(m.portal).toHaveBeenLastCalledWith({ customer: "cus_existing", configuration: "bpc_existingSafe", return_url: `${origin}/billing` });
      for (const product of ["studio", "creator", "quiz_creator"] as const) {
        m.retrieve.mockResolvedValue({ id: "sub_existing", customer: "cus_existing", livemode: false, metadata: { product_type: product, org_id: "7", user_id: "10" } });
        await expect(caller(alias).createAppPortalSession({ product, returnUrl: origin })).resolves.toEqual({ url: "https://billing.example.test/session" });
        expect(m.portal).toHaveBeenLastCalledWith({ customer: "cus_existing", configuration: "bpc_existingSafe", return_url: `${origin}${product === "quiz_creator" ? "/quiz-creator-app" : `/${product}`}/billing` });
      }
      expect(m.portalConfigurations).toHaveBeenCalledTimes(4); expect(m.portal).toHaveBeenCalledTimes(4);
      expect(m.portalConfigurationCreate).not.toHaveBeenCalled(); expect(m.portalConfigurationUpdate).not.toHaveBeenCalled();
      expect(m.create).not.toHaveBeenCalled(); expect(m.trial).not.toHaveBeenCalled(); expect(m.catalog).not.toHaveBeenCalled();
    });
  }
  it("retains actual unpaid app billing recovery without requiring paid capability", async () => {
    expect(await caller().getAppBillingRecovery({ product: "studio" })).toMatchObject({ subscriptions: [{ subscriptionId: "sub_existing", status: "unpaid" }], hasBillingCustomer: true });
    expect(m.status).not.toHaveBeenCalled(); expect(m.stripe).not.toHaveBeenCalled();
  });
});

describe("reservation backstop before configuration, transaction or provider effects", () => {
  for (const product of ["studio", "creator"] as const) for (const selection of ["web", "desktop", "bundle"] as const) it(`blocks unapproved ${product}/${selection}`, async () => {
    configureLedger();
    await expect(reserveCourse360PaymentCheckout({ ...baseInput(product), selection })).rejects.toMatchObject({ code: "FORBIDDEN" }); noEffects();
  });
  for (const where of ["checkout", "subscription", "consent-new", "consent-existing"] as const) for (const product of ["platform", "signup"] as const) it(`blocks ${product} disguised package via ${where}`, async () => {
    configureLedger(); const input = baseInput(product);
    if (where === "checkout") input.params.metadata = { type: COURSE360_CROSS_TOOL_FAMILY };
    if (where === "subscription") input.params.subscription_data = { metadata: { type: COURSE360_CROSS_TOOL_FAMILY } };
    if (where.startsWith("consent")) input.billingConsent = { request: { target: where === "consent-new" ? "package_new_school" : "package_existing_school", product: "package", selection: "builder_creator_web", interval: "monthly", origin, ...(where === "consent-new" ? { name: "New", email: "new@example.test" } : {}) } as any, acknowledgement };
    await expect(reserveCourse360PaymentCheckout(input)).rejects.toMatchObject({ code: "FORBIDDEN" }); noEffects();
  });
  it("blocks package family and private product_type in either metadata scope", async () => {
    for (const metadata of [{ course360_family: COURSE360_CROSS_TOOL_FAMILY }, { cross_tool_offer: "pro_creator_web" }, { product_type: "studio" }]) for (const scope of ["checkout", "subscription"]) {
      const input = baseInput("platform");
      if (scope === "checkout") input.params.metadata = metadata;
      else input.params.subscription_data = { metadata };
      await expect(reserveCourse360PaymentCheckout(input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    noEffects();
  });
  it("rechecks approval even if a route or internal producer bypasses guards", async () => {
    configureLedger(); m.policy.mockResolvedValueOnce("payment_required").mockResolvedValueOnce("disabled");
    await assertCourse360PrivateToolPurchase({ orgId: 7, userId: 10, product: "studio", selection: "web" });
    await expect(reserveCourse360PaymentCheckout(baseInput())).rejects.toMatchObject({ code: "FORBIDDEN" }); noEffects();
  });
  it.each(["studio", "creator"] as const)("approved %s reservation strips trials, does not create trial history and reuses only the same request", async product => {
    configureLedger(); m.policy.mockResolvedValue("payment_required"); const input = baseInput(product);
    input.params.subscription_data!.trial_end = Math.floor(Date.now() / 1000) + 600;
    const record = await reserveCourse360PaymentCheckout(input);
    expect(record.trial).toBe(false); expect(JSON.parse(record.spec).subscription_data.trial_period_days).toBeUndefined(); expect(JSON.parse(record.spec).subscription_data.trial_end).toBeUndefined();
    expect(m.db.rows(course360PaymentTrialHistory)).toEqual([]);
    expect((await reserveCourse360PaymentCheckout(input)).id).toBe(record.id);
    await expect(reserveCourse360PaymentCheckout({ ...input, interval: "annual" })).rejects.toThrow(/already pending/);
    expect(m.db.rows(course360PaymentCheckouts)).toHaveLength(1); expect(m.stripe).not.toHaveBeenCalled();
  });
  it("does not reuse a historical private trial as a new payment request", async () => {
    configureLedger(); m.policy.mockResolvedValue("payment_required"); const input = baseInput();
    const record = await reserveCourse360PaymentCheckout(input);
    m.db.rows(course360PaymentCheckouts)[0].trial = true;
    await expect(reserveCourse360PaymentCheckout(input)).rejects.toThrow(/Historical private-tool trial/);
    expect(m.db.rows(course360PaymentCheckouts)[0].id).toBe(record.id); expect(m.stripe).not.toHaveBeenCalled();
  });
  it("retains duplicate-subscription protection for approved private purchases", async () => {
    configureLedger(); m.policy.mockResolvedValue("payment_required");
    m.db.seed(course360PaymentAppSubscriptions, [{ id: "paid", ...identity, orgId: 7, userId: 10, product: "studio", tier: "web", subscriptionId: "sub_existing", customerId: "cus_existing", rawStatus: "active" }]);
    await expect(reserveCourse360PaymentCheckout(baseInput())).rejects.toThrow(/already exists/);
    expect(m.db.rows(course360PaymentCheckouts)).toEqual([]); expect(m.stripe).not.toHaveBeenCalled();
  });
  it.each(["quiz_creator", "platform"] as const)("preserves %s card-backed trial reservation", async product => {
    configureLedger(); const record = await reserveCourse360PaymentCheckout(baseInput(product));
    expect(record.trial).toBe(true); expect(JSON.parse(record.spec).subscription_data.trial_period_days).toBe(14);
    expect(m.db.rows(course360PaymentTrialHistory)).toHaveLength(1); expect(m.policy).not.toHaveBeenCalled();
  });
});

describe("disclosure authority and effective authoring role", () => {
  for (const product of ["studio", "creator"] as const) for (const selection of ["web", "desktop", "bundle"] as const) it(`denies unapproved ${product}/${selection} quote before provider and DB`, async () => {
    const request = { target: "standalone", orgId: 7, product, selection, interval: "monthly", origin } as const;
    await expect(resolveCourse360ContinuationConsentAuthority(m.db, request, identity, 10)).rejects.toMatchObject({ code: "FORBIDDEN" }); noEffects();
    await expect(caller().getCheckoutDisclosure(request)).rejects.toMatchObject({ code: "FORBIDDEN" }); noEffects();
  });
  it.each(["package_new_school", "package_existing_school"] as const)("denies %s disclosure even anonymously before provider/DB", async target => {
    const request = { target, product: "package", selection: "builder_creator_web", interval: "monthly", origin, ...(target === "package_new_school" ? { name: "New", email: "new@example.test" } : {}) } as any;
    await expect(resolveCourse360ContinuationConsentAuthority(m.db, request, identity)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("billing", true).getCheckoutDisclosure(request)).rejects.toMatchObject({ code: "FORBIDDEN" }); noEffects();
  });
  it("requires explicit current school in a private quote and checks selection", async () => {
    m.policy.mockResolvedValue("payment_required");
    for (const orgId of [undefined, 8]) await expect(resolveCourse360ContinuationConsentAuthority(m.db, { target: "standalone", product: "studio", selection: "web", interval: "monthly", origin, orgId }, identity, 10)).rejects.toMatchObject({ code: "FORBIDDEN" });
    noEffects();
  });
  it.each(["studio", "creator"] as const)("approved %s Web quote has no trial or payment-before-activation ambiguity", async product => {
    m.policy.mockResolvedValue("payment_required");
    const authority = await resolveCourse360ContinuationConsentAuthority(m.db, { target: "standalone", orgId: 7, product, selection: "web", interval: "monthly", origin }, identity, 10);
    expect(authority).toMatchObject({ trialEligible: false, schoolBinding: "school:7", priceId: `price_${product}_web_monthly` });
    expect(m.price).toHaveBeenCalledTimes(1);
    const service = createCourse360CheckoutConsentService({ signingKey: "synthetic-local-test-key-not-a-credential" });
    const quote = service.issue({ target: "standalone", orgId: 7, product, selection: "web", interval: "monthly", origin }, authority);
    expect(quote).toMatchObject({ trialDays: 0, firstChargeTiming: "at_checkout", amountDueNowCents: authority.recurringAmountCents, cardRequired: true });
  });
  it("uses effective Creator Web authority, retaining the historical paid union only in billing", async () => {
    const result = await authoringRouter.createCaller(ctx()).getMyCreatorRole();
    expect(result).toMatchObject({ role: "none", isPaid: false, hasManualGrant: false, source: "effective-web-capability", billing: { tier: "bundle", isPaid: true } });
    expect(m.status).toHaveBeenCalledWith(10, "creator", "web"); expect(m.getDb).not.toHaveBeenCalled();
  });
  it("forwards payment-required and profile mode for the approved panel without declaring access active", async () => {
    expect(await caller().getAppSubscription({ product: "creator", mode: "web" })).toMatchObject({ tier: "none", paymentRequired: true, profileMode: "payment_required", orgId: 7 });
    expect(await caller().getStudioSubscription()).toMatchObject({ tier: "none", paymentRequired: true, profileMode: "payment_required", orgId: 7 });
    expect((await caller().getAllSubscriptions()).creator).toMatchObject({ tier: "none", paymentRequired: true, profileMode: "payment_required" });
  });
});

describe("positive public purchases keep their original handlers", () => {
  for (const alias of ["billing", "stripe"] as const) it(`${alias} retains all separate Quiz Creator SKUs and default with card trials`, async () => {
    for (const accessTier of ["web", "desktop", "bundle", undefined] as const) for (const interval of ["monthly", "annual"] as const) {
      await caller(alias).createQuizCreatorCheckout({ accessTier, interval, origin, billingAcknowledgement: acknowledgement });
      const checkout = m.create.mock.calls.at(-1)![0];
      expect(checkout).toMatchObject({ product: "quiz_creator", selection: accessTier ?? "desktop", trialEligible: true });
      expect(checkout.params.subscription_data.trial_period_days).toBe(14);
    }
    expect(m.policy).not.toHaveBeenCalled();
  });
  it("retains existing-school LMS checkout with its trial and platform product", async () => {
    expect(await caller().createCheckoutSession({ plan: "builder", interval: "monthly", origin, billingAcknowledgement: acknowledgement })).toMatchObject({ url: "https://checkout.example.test/approved" });
    expect(m.create.mock.calls.at(-1)![0]).toMatchObject({ product: "platform", selection: "builder", trialEligible: true, params: { subscription_data: { trial_period_days: 14 } } });
    expect(m.policy).not.toHaveBeenCalled();
  });
});


describe("payment-request marker never activates paid or manual access", () => {
  it("excludes only the exact reserved payment-required source while retaining every other grant", () => {
    const marker = { tier: "web", expiresAt: null, revokedAt: null, source: "admin-profile-private-tools:v1:payment-required" };
    expect(aggregateCourse360PaymentAppAccess([], [marker])).toMatchObject({ tier: "none", isActive: false, isPaid: false, hasManualGrant: false });
    for (const source of [undefined, "platform-admin", "admin-profile-private-tools:v1", "admin-profile-private-tools:v1:payment-required:other"]) {
      expect(aggregateCourse360PaymentAppAccess([], [{ ...marker, source }])).toMatchObject({ tier: "web", isActive: true, isPaid: false, hasManualGrant: true });
    }
    expect(aggregateCourse360PaymentAppAccess([{ tier: "web", rawStatus: "active", currentPeriodEnd: new Date(Date.now() + 60000), trialEnd: null }], [marker])).toMatchObject({ isActive: true, isPaid: true, hasManualGrant: false });
  });
});
