import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ db: null as any, sub: null as any, race: undefined as undefined | (() => void), send: vi.fn(), update: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => m.db }));
vi.mock("./stripePlans", () => ({ getStripe: () => ({ subscriptions: { retrieve: vi.fn(async () => m.sub), update: m.update } }), PLAN_LIMITS: {} }));
vi.mock("./sendgrid", () => ({ sendEmail: m.send }));
vi.mock("./_core/email", () => ({ buildOrgAdminNewPurchaseEmail: vi.fn(), sendEmailViaOrg: m.send, buildFunnelPurchaseConfirmationEmail: vi.fn() }));
vi.mock("./lmsDb", () => ({ upsertOrgSubscription: vi.fn(), createEnrollment: vi.fn(), getEnrollment: vi.fn(), getCourseById: vi.fn() }));
vi.mock("./_core/notification", () => ({ notifyOwner: vi.fn() }));
vi.mock("./lib/emailWorkflowEngine", () => ({ emitEmailWorkflowEvent: vi.fn() }));
vi.mock("./routers/downloadsRouter", () => ({ sendPurchaseConfirmationEmail: vi.fn() }));
import { users, organizations, orgMembers, userActiveOrg, platformTrialSignupFulfillments } from "../drizzle/schema";
import { course360PaymentOwnerClaims, course360PaymentCheckouts } from "./lib/course360PaymentTables";
import { configureCourse360PaymentLedger, reserveCourse360PaymentCheckout } from "./lib/course360PaymentLedger";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { fulfillPlatformTrialSignup } from "./stripeWebhookRoutes";
let session: any;
async function prepare() {
  const metadata = { type: "platform_trial_signup", plan: "pro", interval: "monthly", signup_email: "owner@example.invalid", signup_name: "Owner" };
  const record = await reserveCourse360PaymentCheckout({ orgId: null, userId: null, product: "signup", selection: "pro", interval: "monthly", email: metadata.signup_email, trialEligible: true, params: { mode: "subscription", metadata, subscription_data: { metadata }, line_items: [{ price: "price_synthetic", quantity: 1 }] } });
  const bound = { ...metadata, payment_reservation_id: record.id };
  const now = Math.floor(Date.now() / 1000);
  m.sub = { id: "sub_synthetic", customer: "cus_synthetic", livemode: false, status: "trialing", cancel_at_period_end: false, metadata: bound, trial_start: now, trial_end: now + 14 * 86400, items: { data: [{ price: { id: "price_synthetic" }, quantity: 1, current_period_start: now, current_period_end: now + 14 * 86400 }] } };
  session = { id: "cs_synthetic", livemode: false, status: "complete", mode: "subscription", customer: "cus_synthetic", subscription: "sub_synthetic", customer_details: { email: metadata.signup_email }, metadata: bound };
}
beforeEach(async () => {
  vi.clearAllMocks(); m.db = course360LaunchCorrectiveRegressionDb(); m.race = undefined; m.update.mockResolvedValue({});
  m.db.seed(users, [{ id: 8, openId: "existing", role: "user", name: "Owner", email: "owner@example.invalid", emailVerified: true, passwordHash: "ORIGINAL", resetToken: "KEEP", resetTokenExpiry: new Date(Date.now() + 10000) }]);
  m.db.seed(organizations, [{ id: 6, name: "Original", slug: "original", ownerId: 8, isActive: true }]);
  m.db.seed(orgMembers, [{ id: 1, orgId: 6, userId: 8, role: "member" }]); m.db.seed(userActiveOrg, [{ userId: 8, orgId: 6 }]);
  const select = m.db.select;
  m.db.select = (projection?: any) => {
    const chain = select(projection); let table: any;
    const from = chain.from, lock = chain.for;
    chain.from = (value: any) => { table = value; return from(value); };
    chain.for = (mode: string) => { if (table === users && m.race) { const race = m.race; m.race = undefined; race(); } return lock(mode); };
    return chain;
  };
  configureCourse360PaymentLedger({ getDb: async () => m.db, accountId: "acct_synthetic", livemode: false }); await prepare();
});
describe("actual standalone school provisioning identity boundary", () => {
  it("existing-email checkout only creates a pending owner claim without identity/session/selection attachment", async () => {
    await fulfillPlatformTrialSignup(session);
    expect(m.db.rows(course360PaymentOwnerClaims)[0]).toMatchObject({ userId: 8, state: "pending" });
    expect(m.db.rows(orgMembers)).toHaveLength(1); expect(m.db.rows(userActiveOrg)[0].orgId).toBe(6);
    expect(m.db.rows(users)[0]).toMatchObject({ role: "user", passwordHash: "ORIGINAL", resetToken: "KEEP" });
    expect(m.send).not.toHaveBeenCalled(); expect(m.db.rows(course360PaymentCheckouts)[0].state).toBe("completed");
  });
  it("email changed after discovery is rechecked under the owner identity lock and provisioning rolls back", async () => {
    m.race = () => { m.db.rows(users)[0].email = "different@example.invalid"; };
    await expect(fulfillPlatformTrialSignup(session)).rejects.toThrow("owner identity changed");
    expect(m.db.rows(organizations)).toHaveLength(1); expect(m.db.rows(platformTrialSignupFulfillments)).toHaveLength(0); expect(m.db.rows(course360PaymentCheckouts)[0].state).toBe("reserved");
  });
  it("current elevated existing identity is never downgraded or issued school membership by email lookup", async () => {
    m.race = () => { m.db.rows(users)[0].role = "site_owner"; };
    await fulfillPlatformTrialSignup(session); expect(m.db.rows(users)[0].role).toBe("site_owner"); expect(m.db.rows(orgMembers)).toHaveLength(1);
  });
  it("new-user provisioning rereads its exact generated openId despite a concurrent same-email identity", async () => {
    m.db.seed(users, []); m.db.seed(orgMembers, []); m.db.seed(userActiveOrg, []);
    const insert = m.db.insert;
    m.db.insert = (table: any) => {
      if (table !== users) return insert(table);
      return { values: (values: any) => {
        m.db.rows(users).push({ id: 40, openId: "concurrent-existing", email: "owner@example.invalid", role: "site_admin", passwordHash: "OTHER_KEEP" });
        return insert(table).values(values);
      } };
    };
    await fulfillPlatformTrialSignup(session);
    expect(m.db.rows(users).find((row: any) => row.id === 40)).toMatchObject({ role: "site_admin", passwordHash: "OTHER_KEEP" });
    const newUser = m.db.rows(users).find((row: any) => row.openId.startsWith("checkout_"));
    expect(newUser).toMatchObject({ emailVerified: false, role: "org_super_admin" });
    expect(m.db.rows(orgMembers)[0].userId).toBe(newUser.id); expect(m.db.rows(userActiveOrg)[0].userId).toBe(newUser.id);
  });
  it("new school/member/role and fulfillment evidence roll back together on membership insertion failure", async () => {
    m.db.seed(users, []); m.db.seed(orgMembers, []); const insert = m.db.insert;
    m.db.insert = (table: any) => { if (table === orgMembers) throw new Error("Synthetic member persistence failure"); return insert(table); };
    await expect(fulfillPlatformTrialSignup(session)).rejects.toThrow("Synthetic member persistence failure");
    expect(m.db.rows(users)).toHaveLength(0); expect(m.db.rows(organizations)).toHaveLength(1); expect(m.db.rows(platformTrialSignupFulfillments)).toHaveLength(0); expect(m.send).not.toHaveBeenCalled();
  });
  it("committed fulfillment replay cannot restore removed membership or selection", async () => {
    await fulfillPlatformTrialSignup(session); const schoolCount = m.db.rows(organizations).length;
    m.db.seed(orgMembers, []); m.db.seed(userActiveOrg, []);
    await fulfillPlatformTrialSignup(session); expect(m.db.rows(organizations)).toHaveLength(schoolCount); expect(m.db.rows(orgMembers)).toHaveLength(0); expect(m.db.rows(userActiveOrg)).toHaveLength(0);
  });
});
