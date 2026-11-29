import { course360SyntheticAcknowledgement } from "./course360LaunchContinuationConsentFixtures";
import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ transport: true, payment: true, ledger: true, bootstrap: "ready", prices: {} as Record<string, string>, create: vi.fn(), stripe: {} }));
vi.mock("./db", () => ({ getDb: vi.fn(), getOrgIdForUserWithFallback: vi.fn() }));
vi.mock("./lmsDb", () => ({ getOrgSubscription: vi.fn(), upsertOrgSubscription: vi.fn() }));
vi.mock("./stripePlans", () => ({
  getStripe: () => m.stripe, getPlatformPaymentReadiness: () => ({ ready: m.payment, secretMode: "live" }),
  getPlatformStripeSecretKey: () => "sk_live_synthetic_fixture", getPlatformStripePublishableKey: () => "pk_live_synthetic_fixture", STRIPE_PRICE_IDS: m.prices, PLAN_LIMITS: {},
}));
vi.mock("./lib/course360PaymentBootstrap", () => ({ getCourse360PaymentBootstrapStatus: () => ({ state: m.bootstrap }) }));
vi.mock("./lib/course360CrossToolOnboardingReadiness", () => ({ isCourse360LaunchOnboardingConfigured: () => m.transport, isCourse360CrossToolOnboardingConfigured: () => m.transport }));
vi.mock("./lib/course360LaunchOnboardingCatalog", () => ({ getCourse360LaunchOnboardingSchoolReadiness: async () => ({ ready: m.transport && m.payment && m.ledger && m.bootstrap === "ready", reason: "Synthetic dependency unavailable" }) }));
vi.mock("./lib/course360PaymentLedger", () => ({ createCourse360PaymentCheckout: m.create, course360PaymentLedgerReady: () => m.ledger,
  getCourse360PaymentAppAccess: vi.fn(), claimCourse360PaymentSchoolOwner: vi.fn(), listCourse360PaymentOwnerClaims: vi.fn(), setCourse360PaymentManualRole: vi.fn(), course360PaymentAppTrialEligible: vi.fn(), getCourse360PaymentDb: vi.fn() }));
vi.mock("./lib/course360CrossToolFulfillment", () => ({ assertCourse360CrossToolRecovery: vi.fn() }));
import { stripeRouter } from "./stripeRouter";
const guest = () => stripeRouter.createCaller({ user: null, req: {}, res: {} } as any);
beforeEach(() => {
  vi.clearAllMocks(); m.transport = m.payment = m.ledger = true; m.bootstrap = "ready";
  for (const key of Object.keys(m.prices)) delete m.prices[key];
  for (const plan of ["starter", "builder", "pro"]) for (const interval of ["monthly", "annual"]) m.prices[`${plan}_${interval}`] = `price_${plan}_${interval}`;
  m.create.mockResolvedValue({ url: "https://checkout.stripe.test/local", course360BillingDisclosure: { trialEligible: false, trialDays: 0, firstChargeTiming: "at_checkout" } });
});
describe("launch standalone actual mounted billing contracts", () => {
  it("reports school launch dependencies separately without removing useful inline sales configuration", async () => {
    expect(await guest().getPaymentConfiguration()).toMatchObject({ ready: true, schoolSignupConfigured: true, onboardingReady: true, schoolCatalogReady: true, bootstrapReady: true, publishableKey: "pk_live_synthetic_fixture" });
    m.transport = false;
    expect(await guest().getPaymentConfiguration()).toMatchObject({ ready: true, schoolSignupConfigured: false, onboardingReady: false, publishableKey: "pk_live_synthetic_fixture" });
    m.transport = true; delete m.prices.pro_annual;
    expect(await guest().getPaymentConfiguration()).toMatchObject({ schoolSignupConfigured: false, schoolCatalogReady: false });
    m.bootstrap = "blocked"; expect(await guest().getPaymentConfiguration()).toMatchObject({ bootstrapReady: false, schoolSignupConfigured: false });
    m.payment = false; expect(await guest().getPaymentConfiguration()).toMatchObject({ ready: false, schoolSignupConfigured: false, publishableKey: null });
  });
  it.each(["starter", "builder", "pro"])("missing actual email transport blocks %s before reservation/provider access", async plan => {
    m.transport = false;
    await expect(guest().createPlatformTrialCheckout({ name: "Owner", email: "owner@example.test", plan: plan as any, interval: "monthly", origin: "https://course360.app" , billingAcknowledgement: course360SyntheticAcknowledgement})).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(m.create).not.toHaveBeenCalled();
  });
  it.each([["starter", "monthly"], ["starter", "annual"], ["builder", "monthly"], ["builder", "annual"], ["pro", "monthly"], ["pro", "annual"]] as const)("preserves %s %s trusted selection/card trial and returns real reserved eligibility", async (plan, interval) => {
    expect(await guest().createPlatformTrialCheckout({ name: "Owner", email: "OWNER@example.test", plan, interval, origin: "https://course360.app" , billingAcknowledgement: course360SyntheticAcknowledgement})).toEqual({ url: "https://checkout.stripe.test/local", billingDisclosure: { trialEligible: false, trialDays: 0, firstChargeTiming: "at_checkout" } });
    expect(m.create.mock.calls[0][0]).toMatchObject({ orgId: null, userId: null, product: "signup", selection: plan, interval, email: "owner@example.test", trialEligible: true,
      params: { payment_method_collection: "always", payment_method_types: ["card"], line_items: [{ price: `price_${plan}_${interval}`, quantity: 1 }], subscription_data: { trial_period_days: 14 } } });
  });
  it("missing selected catalog price and foreign host fail before checkout without changing existing offers", async () => {
    delete m.prices.pro_annual;
    await expect(guest().createPlatformTrialCheckout({ name: "Owner", email: "owner@example.test", plan: "pro", interval: "annual", origin: "https://course360.app" , billingAcknowledgement: course360SyntheticAcknowledgement})).rejects.toThrow("Price not found");
    await expect(guest().createPlatformTrialCheckout({ name: "Owner", email: "owner@example.test", plan: "starter", interval: "monthly", origin: "https://foreign.course360.app" , billingAcknowledgement: course360SyntheticAcknowledgement})).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.create).not.toHaveBeenCalled();
  });
});
