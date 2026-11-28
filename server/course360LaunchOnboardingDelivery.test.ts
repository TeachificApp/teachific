import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { organizations, orgMembers, orgSubscriptions, platformTrialSignupFulfillments, userActiveOrg, users } from "../drizzle/schema";
import { course360LaunchOnboardingTestDb } from "./course360LaunchOnboardingTestDb";
import { course360PaymentAppSubscriptions, course360PaymentCheckouts, course360PaymentInbox, course360PaymentOwnerClaims } from "./lib/course360PaymentTables";
import { configureCourse360PaymentLedger, createCourse360PaymentCheckout, processCourse360PaymentVerifiedEvent } from "./lib/course360PaymentLedger";
import { course360AuthTokens } from "./lib/course360LaunchAuthTables";
import { consumeCourse360AuthToken } from "./lib/course360LaunchAuth";
import { deliverCourse360LaunchOnboarding, parseCourse360LaunchOnboardingPending } from "./lib/course360LaunchOnboarding";
import { dispatchCourse360CrossToolVerifiedEvent } from "./lib/course360CrossToolFulfillment";
import { course360StripeCents } from "../shared/course360Pricing";
import { COURSE360_CROSS_TOOL_OFFERS } from "../shared/course360CrossToolOffers";
const deps = vi.hoisted(() => ({ db: null as any, stripe: null as any, send: vi.fn() }));
vi.mock("./_core/env", () => ({ ENV: { stripeWebhookSecret: "whsec_synthetic_local", stripeSecretKey: "sk_test_synthetic_local" } }));
vi.mock("./db", () => ({ getDb: async () => deps.db, getUserByEmail: vi.fn(), getOrCreateUserByEmail: vi.fn() }));
vi.mock("./stripePlans", () => ({ getStripe: () => deps.stripe, PLAN_LIMITS: {}, getPlatformPaymentReadiness: () => ({ ready: false }) }));
vi.mock("./sendgrid", () => ({ sendEmail: deps.send }));
vi.mock("./lmsDb", () => ({ upsertOrgSubscription: vi.fn(), createEnrollment: vi.fn(), getEnrollment: vi.fn(), getCourseById: vi.fn() }));
vi.mock("./_core/email", () => ({ buildOrgAdminNewPurchaseEmail: vi.fn(), sendEmailViaOrg: vi.fn(), buildFunnelPurchaseConfirmationEmail: vi.fn() }));
vi.mock("./_core/notification", () => ({ notifyOwner: vi.fn() }));
vi.mock("./lib/orderBumpCheckout", () => ({ fulfillOrderBumpPurchase: vi.fn() }));
vi.mock("./routers/downloadsRouter", () => ({ sendPurchaseConfirmationEmail: vi.fn() }));
vi.mock("./lib/fulfillBookvaultOrder", () => ({ fulfillBookvaultOrder: vi.fn() }));
vi.mock("./lib/fulfillPrintfulOrder", () => ({ fulfillPrintfulOrder: vi.fn() }));
vi.mock("./lib/fulfillPrintifyOrder", () => ({ fulfillPrintifyOrder: vi.fn() }));
vi.mock("./lib/emailWorkflowEngine", () => ({ emitEmailWorkflowEvent: vi.fn() }));
import webhookRouter, { fulfillPlatformTrialSignup } from "./stripeWebhookRoutes";
const signingClient = new Stripe("sk_test_local_signature_only");
const webhookCallback = (webhookRouter as any).stack.find((layer: any) => layer.route?.path === "/webhook").route.stack.at(-1).handle;
let db: ReturnType<typeof course360LaunchOnboardingTestDb>, session: any, sub: any;
const event = () => ({ id: "evt_launch_onboarding", type: "checkout.session.completed", livemode: false, created: 1, data: { object: session } }) as any;
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("JWT_SECRET", "synthetic-launch-onboarding-signing-key");
  db = course360LaunchOnboardingTestDb(); deps.db = db;
  configureCourse360PaymentLedger({ getDb: async () => db, accountId: "acct_fixture", livemode: false });
  deps.send.mockImplementation(async () => { expect(db.inTransaction()).toBe(false); expect(db.rows(course360PaymentInbox)[0]?.state).toBe("completed"); return true; });
  deps.stripe = { checkout: { sessions: { create: vi.fn(async (params: any) => (session = { id: "cs_launch", livemode: false, mode: "subscription", status: "open", url: "https://checkout.stripe.test/local", metadata: params.metadata })), retrieve: vi.fn(async () => session) } },
    webhooks: { constructEvent: (body: any, signature: any, secret: string) => signingClient.webhooks.constructEvent(body, signature, secret) },
    subscriptions: { retrieve: vi.fn(async () => sub), update: vi.fn().mockResolvedValue({}) } };
});
afterEach(() => vi.unstubAllEnvs());
async function open(plan = "starter", interval: "monthly" | "annual" = "monthly", packageOffer?: keyof typeof COURSE360_CROSS_TOOL_OFFERS) {
  const metadata = { type: packageOffer ? "course360_cross_tool_v1" : "platform_trial_signup", plan, interval,
    signup_email: "owner@example.test", signup_name: "Owner", ...(packageOffer ? { cross_tool_offer: packageOffer, creator_mode: "web" } : {}) };
  await createCourse360PaymentCheckout({ orgId: null, userId: null, product: "signup", selection: plan, interval, email: metadata.signup_email, trialEligible: true,
    params: { mode: "subscription", payment_method_types: ["card"], line_items: [{ price: "price_launch", quantity: 1 }], metadata,
      subscription_data: { metadata }, success_url: "https://course360.app/account-setup", cancel_url: "https://course360.app/register" } }, deps.stripe);
  const now = Math.floor(Date.now() / 1000);
  const price: any = { id: "price_launch" };
  if (packageOffer) Object.assign(price, { livemode: false, active: true, type: "recurring", currency: "usd", billing_scheme: "per_unit",
    unit_amount: course360StripeCents(COURSE360_CROSS_TOOL_OFFERS[packageOffer][interval]),
    recurring: { interval: interval === "annual" ? "year" : "month", interval_count: 1, usage_type: "licensed" },
    metadata: { course360_family: "course360_cross_tool_v1", cross_tool_offer: packageOffer, school_plan: plan, creator_mode: "web" } });
  sub = { id: "sub_launch", customer: "cus_launch", livemode: false, status: "trialing", trial_start: now, trial_end: now + 14 * 86400,
    default_payment_method: "pm_fixture", cancel_at_period_end: false, metadata: session.metadata,
    items: { data: [{ quantity: 1, price, current_period_start: now, current_period_end: now + 14 * 86400 }] } };
  Object.assign(session, { status: "complete", subscription: sub.id, customer: sub.customer, currency: "usd", amount_total: 0, amount_subtotal: 0,
    payment_status: "no_payment_required", customer_email: metadata.signup_email, payment_method_collection: "always", payment_method_types: ["card"] });
}
async function commit(packageFlow = false) {
  return processCourse360PaymentVerifiedEvent(event(), "platform-account", () => packageFlow
    ? dispatchCourse360CrossToolVerifiedEvent(event(), deps.stripe).then(() => undefined) : fulfillPlatformTrialSignup(session));
}
function pending() { return parseCourse360LaunchOnboardingPending(db.rows(platformTrialSignupFulfillments)[0]?.errorMessage); }
function tokenFromMail() { return decodeURIComponent(deps.send.mock.calls.at(-1)![0].html.match(/reset-password\?token=([^"<]+)/)![1]); }

describe("launch standalone onboarding uses actual durable provisioning path", () => {
  it("actual signed webhook returns retryable 500 after false transport, then duplicate delivery recovers without new grants", async () => {
    await open();
    async function dispatch() {
      const body = Buffer.from(JSON.stringify(event()));
      const signature = signingClient.webhooks.generateTestHeaderString({ payload: body.toString(), secret: "whsec_synthetic_local" });
      const res: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(value: any) { this.body = value; return this; } };
      await webhookCallback({ headers: { "stripe-signature": signature }, body }, res); return res;
    }
    deps.send.mockResolvedValueOnce(false);
    expect((await dispatch()).statusCode).toBe(500);
    expect(db.rows(course360PaymentInbox)[0].state).toBe("completed"); expect(db.rows(organizations)).toHaveLength(1);
    expect((await dispatch()).statusCode).toBe(200);
    expect(db.rows(organizations)).toHaveLength(1); expect(db.rows(orgSubscriptions)).toHaveLength(1);
    expect(db.rows(platformTrialSignupFulfillments)[0].errorMessage).toBeNull();
    expect((await dispatch()).statusCode).toBe(200); expect(deps.send).toHaveBeenCalledTimes(2);
  });
  it.each(["starter", "builder", "pro"]) ("commits one %s school before delivery and retries false without duplicate grants", async plan => {
    await open(plan); await commit();
    expect(deps.send).not.toHaveBeenCalled(); expect(pending()).toMatchObject({ account: "new", attempts: 0 });
    deps.send.mockResolvedValueOnce(false);
    await expect(deliverCourse360LaunchOnboarding(event())).rejects.toThrow("must retry");
    expect(pending()).toMatchObject({ attempts: 1 }); expect(db.rows(course360PaymentCheckouts)[0].state).toBe("completed");
    expect(await commit()).toBe("duplicate");
    await deliverCourse360LaunchOnboarding(event());
    expect(db.rows(organizations)).toHaveLength(1); expect(db.rows(orgSubscriptions)).toHaveLength(1);
    expect(db.rows(platformTrialSignupFulfillments)[0].errorMessage).toBeNull();
    await deliverCourse360LaunchOnboarding(event()); expect(deps.send).toHaveBeenCalledTimes(2);
  });
  it("new setup persists only a purpose-bound hash and consumes once through the auth helper", async () => {
    await open(); await commit(); await deliverCourse360LaunchOnboarding(event());
    const raw = tokenFromMail(); expect(raw).toMatch(/^c360t1.setup_password\./);
    expect(db.rows(users)[0].resetToken).toBeNull(); expect(JSON.stringify(db.rows(course360AuthTokens))).not.toContain(raw);
    expect(JSON.stringify(db.rows(platformTrialSignupFulfillments))).not.toContain(raw);
    const work = vi.fn(async (_tx, user) => user.id);
    expect(await consumeCourse360AuthToken(raw, "password", work)).toBe(db.rows(users)[0].id);
    await expect(consumeCourse360AuthToken(raw, "password", work)).rejects.toThrow("Invalid or expired"); expect(work).toHaveBeenCalledOnce();
  });
  it("commit crash before provisioning completion rolls back all school/account/grants and sends nothing", async () => {
    await open();
    await expect(processCourse360PaymentVerifiedEvent(event(), "platform-account", async () => { await fulfillPlatformTrialSignup(session); throw new Error("crash before commit"); })).rejects.toThrow("crash before commit");
    expect(db.rows(organizations)).toHaveLength(0); expect(db.rows(users)).toHaveLength(0); expect(deps.send).not.toHaveBeenCalled();
    await commit(); await deliverCourse360LaunchOnboarding(event()); expect(db.rows(organizations)).toHaveLength(1);
  });
  it("an incomplete legacy fulfillment marker requires reconciliation instead of falsely completing paid provisioning", async () => {
    await open(); db.seed(platformTrialSignupFulfillments, [{ id: 1, stripeCheckoutSessionId: session.id, stripeSubscriptionId: sub.id, status: "processing", orgId: null, userId: null }]);
    await expect(commit()).rejects.toThrow("exact committed identity reconciliation");
    expect(db.rows(organizations)).toHaveLength(0); expect(db.rows(course360PaymentCheckouts)[0].state).toBe("open");
    expect(db.rows(course360PaymentInbox)[0].state).toBe("failed"); expect(deps.send).not.toHaveBeenCalled();
  });
  it("false or thrown transport keeps recoverable delivery pending while paid provisioning stays committed", async () => {
    await open(); await commit(); deps.send.mockRejectedValueOnce(new Error("synthetic provider details"));
    await expect(deliverCourse360LaunchOnboarding(event())).rejects.toThrow("must retry");
    expect(pending()?.attempts).toBe(1); expect(db.rows(course360PaymentInbox)[0].state).toBe("completed");
    await deliverCourse360LaunchOnboarding(event()); expect(db.rows(orgSubscriptions)).toHaveLength(1);
  });
  it("a failed delivery transaction commits neither lease nor token and can retry", async () => {
    await open(); await commit(); db.failNextCommit = true;
    await expect(deliverCourse360LaunchOnboarding(event())).rejects.toThrow("commit crash");
    expect(pending()?.attempts).toBe(0); expect(db.rows(course360AuthTokens)).toHaveLength(0); expect(deps.send).not.toHaveBeenCalled();
    await deliverCourse360LaunchOnboarding(event());
  });
  it("crash after send before acknowledgement is leased and recovers at least once without reprovisioning", async () => {
    await open(); await commit(); db.failNextAck = true;
    await expect(deliverCourse360LaunchOnboarding(event())).rejects.toThrow("acknowledgement crash");
    expect(pending()?.lease).toBeTruthy();
    await expect(deliverCourse360LaunchOnboarding(event())).rejects.toThrow("already leased");
    const marker = db.rows(platformTrialSignupFulfillments)[0]; marker.errorMessage = JSON.stringify({ ...pending(), until: 0 });
    await deliverCourse360LaunchOnboarding(event()); expect(deps.send).toHaveBeenCalledTimes(2); expect(db.rows(organizations)).toHaveLength(1);
  });
  it("retry after lost acknowledgement preserves the earlier valid setup link rather than bulk rotating links", async () => {
    await open(); await commit(); db.failNextAck = true;
    await expect(deliverCourse360LaunchOnboarding(event())).rejects.toThrow("acknowledgement crash");
    const first = tokenFromMail();
    const marker = db.rows(platformTrialSignupFulfillments)[0]; marker.errorMessage = JSON.stringify({ ...pending(), until: 0 });
    await deliverCourse360LaunchOnboarding(event()); const second = tokenFromMail();
    expect(first).not.toBe(second); expect(db.rows(course360AuthTokens).every((token: any) => !token.revokedAt)).toBe(true);
    expect(await consumeCourse360AuthToken(first, "password", async (_tx, user) => user.id)).toBe(db.rows(users)[0].id);
    expect(await consumeCourse360AuthToken(second, "password", async (_tx, user) => user.id)).toBe(db.rows(users)[0].id);
  });
  it("a retained legacy new-account link stays valid while retry issues only a new hashed token", async () => {
    await open(); await commit();
    const user = db.rows(users)[0]; user.resetToken = "legacy-still-valid"; user.resetTokenExpiry = new Date(Date.now() + 3600000);
    await deliverCourse360LaunchOnboarding(event());
    expect(db.rows(users)[0].resetToken).toBe("legacy-still-valid");
    expect(await consumeCourse360AuthToken("legacy-still-valid", "password", async (_tx, found) => found.id)).toBe(user.id);
    expect(db.rows(course360AuthTokens)).toHaveLength(1); expect(JSON.stringify(db.rows(course360AuthTokens))).not.toContain(tokenFromMail());
  });
  it("parallel duplicate delivery gets one live lease and sends only once", async () => {
    await open(); await commit(); let release!: () => void; const gate = new Promise<void>(r => release = r);
    deps.send.mockImplementationOnce(async () => { await gate; return true; });
    const first = deliverCourse360LaunchOnboarding(event());
    await vi.waitFor(() => expect(deps.send).toHaveBeenCalledOnce());
    await expect(deliverCourse360LaunchOnboarding(event())).rejects.toThrow("already leased"); release(); await first;
    expect(deps.send).toHaveBeenCalledOnce();
  });
  it("never sends from inside paid work and never changes an existing account's credentials, role or selection", async () => {
    const existing = { id: 42, email: "owner@example.test", passwordHash: "original-hash", resetToken: "preserved", role: "member", emailVerified: false, name: "Existing" };
    db.seed(users, [existing]); db.seed(userActiveOrg, [{ userId: 42, orgId: 99 }]);
    await open(); await commit(); expect(db.rows(course360PaymentOwnerClaims)).toHaveLength(1); expect(db.rows(orgMembers)).toHaveLength(0);
    await deliverCourse360LaunchOnboarding(event()); expect(db.rows(users)[0]).toEqual(existing); expect(db.rows(course360AuthTokens)).toHaveLength(0);
    expect(db.rows(userActiveOrg)).toEqual([{ userId: 42, orgId: 99 }]);
    expect(deps.send.mock.calls[0][0].html).toContain("explicitly accept the pending paid-school claim");
    expect(deps.send.mock.calls[0][0].html).not.toContain("preserved"); expect(deps.send.mock.calls[0][0].html).toContain("returnTo=%2Faccount-setup");
    await expect(processCourse360PaymentVerifiedEvent({ ...event(), id: "evt_wrong_timing" }, "platform-account", () => deliverCourse360LaunchOnboarding(event()))).rejects.toThrow("commit first");
  });
  it("new account that already chose a password gets no reset even after a lost acknowledgement", async () => {
    await open(); await commit(); db.rows(users)[0].passwordHash = "completed-password";
    await deliverCourse360LaunchOnboarding(event()); expect(db.rows(course360AuthTokens)).toHaveLength(0);
    expect(deps.send.mock.calls[0][0].html).not.toContain("reset-password?token="); expect(db.rows(users)[0].passwordHash).toBe("completed-password");
  });
  it("a delayed retry does not falsely announce an already-expired trial", async () => {
    await open(); await commit(); db.rows(orgSubscriptions)[0].trialEndsAt = new Date(0);
    await deliverCourse360LaunchOnboarding(event());
    expect(deps.send.mock.calls[0][0].html).not.toContain("plan trial is active");
    expect(deps.send.mock.calls[0][0].html).toContain("billing schedule");
  });
  it.each(["mailbox", "owner", "subscription", "provider"]) ("refuses changed %s binding without sending or new tokens", async field => {
    await open(); await commit();
    if (field === "mailbox") db.rows(users)[0].email = "other@example.test";
    if (field === "owner") db.rows(organizations)[0].ownerId = 99;
    if (field === "subscription") db.rows(orgSubscriptions)[0].stripeSubscriptionId = "sub_other";
    if (field === "provider") db.rows(course360PaymentCheckouts)[0].accountId = "acct_other";
    await expect(deliverCourse360LaunchOnboarding(event())).rejects.toThrow("identity mismatch");
    expect(deps.send).not.toHaveBeenCalled(); expect(db.rows(course360AuthTokens)).toHaveLength(0);
  });
});
describe("launch package onboarding retains atomic grants and legacy pending compatibility", () => {
  it.each(["builder_creator_web", "pro_creator_web"] as const)("%s has one school and one Creator source across transport retries", async offer => {
    await open(COURSE360_CROSS_TOOL_OFFERS[offer].schoolPlan, "annual", offer); await commit(true);
    deps.send.mockResolvedValueOnce(false); await expect(deliverCourse360LaunchOnboarding(event())).rejects.toThrow("must retry");
    await deliverCourse360LaunchOnboarding(event()); expect(db.rows(course360PaymentAppSubscriptions)).toHaveLength(1); expect(db.rows(organizations)).toHaveLength(1);
  });
  it.each(["new", "existing"])("reads retained cross_tool_email_pending:%s without migration or bulk rewriting", async kind => {
    await open("builder", "monthly", "builder_creator_web"); await commit(true);
    db.rows(platformTrialSignupFulfillments)[0].errorMessage = `cross_tool_email_pending:${kind}`;
    await deliverCourse360LaunchOnboarding(event()); expect(db.rows(platformTrialSignupFulfillments)[0].errorMessage).toBeNull();
    expect(db.rows(course360AuthTokens)).toHaveLength(kind === "new" ? 1 : 0);
  });
});
