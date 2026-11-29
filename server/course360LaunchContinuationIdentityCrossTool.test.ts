import { beforeEach, describe, expect, it, vi } from "vitest";
import { users, organizations, orgMembers, userActiveOrg } from "../drizzle/schema";
import { COURSE360_CROSS_TOOL_OFFERS } from "../shared/course360CrossToolOffers";
import { course360StripeCents } from "../shared/course360Pricing";
import { crossToolMockDb } from "./course360CrossToolTestFixture";
import { COURSE360_CROSS_TOOL_FAMILY } from "./lib/course360CrossToolCatalog";
import { configureCourse360PaymentLedger, createCourse360PaymentCheckout, processCourse360PaymentVerifiedEvent } from "./lib/course360PaymentLedger";
import { course360PaymentOwnerClaims, course360PaymentCheckouts } from "./lib/course360PaymentTables";
import { dispatchCourse360CrossToolVerifiedEvent } from "./lib/course360CrossToolFulfillment";
let db: ReturnType<typeof crossToolMockDb>, session: any, sub: any, provider: any;
const event = () => ({ id: "evt_synthetic_identity", type: "checkout.session.completed", livemode: false, created: 1700000000, data: { object: { id: "cs_synthetic", metadata: { type: COURSE360_CROSS_TOOL_FAMILY } } } }) as any;
const deliver = () => processCourse360PaymentVerifiedEvent(event(), "platform-account", async () => { expect(await dispatchCourse360CrossToolVerifiedEvent(event(), provider)).toBe(true); });
beforeEach(async () => {
  db = crossToolMockDb(); configureCourse360PaymentLedger({ getDb: async () => db, accountId: "acct_synthetic", livemode: false });
  const offer = "builder_creator_web";
  const metadata = { type: COURSE360_CROSS_TOOL_FAMILY, cross_tool_offer: offer, plan: "builder", creator_mode: "web", interval: "monthly", signup_email: "owner@example.test", signup_name: "Owner" };
  const price = { id: "price_synthetic", livemode: false, active: true, currency: "usd", unit_amount: course360StripeCents(COURSE360_CROSS_TOOL_OFFERS[offer].monthly), type: "recurring", billing_scheme: "per_unit", recurring: { interval: "month", interval_count: 1, usage_type: "licensed" }, metadata: { course360_family: COURSE360_CROSS_TOOL_FAMILY, cross_tool_offer: offer, school_plan: "builder", creator_mode: "web" } };
  provider = { checkout: { sessions: { create: vi.fn(async (params: any) => { session = { id: "cs_synthetic", url: "https://synthetic.invalid/checkout", status: "open", livemode: false, metadata: params.metadata }; return session; }), retrieve: vi.fn(async () => session) } }, subscriptions: { retrieve: vi.fn(async () => sub) } };
  await createCourse360PaymentCheckout({ orgId: null, userId: null, product: "signup", selection: "builder", interval: "monthly", email: metadata.signup_email, trialEligible: true, params: { mode: "subscription", metadata, subscription_data: { metadata }, payment_method_types: ["card"], payment_method_collection: "always", line_items: [{ price: price.id, quantity: 1 }], success_url: "https://course360.app/account-setup", cancel_url: "https://course360.app/register", allow_promotion_codes: false } }, provider);
  const now = Math.floor(Date.now() / 1000);
  sub = { id: "sub_synthetic", customer: "cus_synthetic", livemode: false, status: "trialing", trial_start: now, trial_end: now + 14 * 86400, default_payment_method: "pm_synthetic", cancel_at_period_end: false, metadata: session.metadata, items: { data: [{ quantity: 1, price, current_period_start: now, current_period_end: now + 14 * 86400 }] } };
  session = { ...session, status: "complete", mode: "subscription", subscription: sub.id, customer: sub.customer, currency: "usd", amount_total: 0, amount_subtotal: 0, payment_status: "no_payment_required", customer_email: metadata.signup_email, payment_method_collection: "always", payment_method_types: ["card"] };
});
function raceAtUserLock(race: () => void) {
  const select = db.select;
  let ran = false;
  db.select = (projection?: any) => {
    const chain = select(projection); let table: any; const from = chain.from, locking = chain.for;
    chain.from = (value: any) => { table = value; return from(value); };
    chain.for = () => { if (table === users && !ran) { ran = true; race(); } return locking(); };
    return chain;
  };
}
describe("actual verified package signup identity writer", () => {
  it("existing account owner acquisition locks user before school creation and retains pending consent", async () => {
    let locked = false; raceAtUserLock(() => { locked = true; });
    const insert = db.insert; db.insert = (table: any) => { if (table === organizations) expect(locked).toBe(true); return insert(table); };
    await deliver(); expect(db.rows().course360_payment_owner_claims[0]).toMatchObject({ userId: 10, state: "pending" });
    expect(db.rows().org_members.filter((row: any) => row.userId === 10)).toHaveLength(1); expect(db.rows().users[0].resetToken).toBe("preserved");
  });
  it("owner mailbox changed after discovery prevents partial school or grant creation", async () => {
    raceAtUserLock(() => { db.rows().users[0].email = "different@example.test"; });
    await expect(deliver()).rejects.toThrow("owner identity changed"); expect(db.rows().organizations).toHaveLength(2); expect(db.rows().course360_payment_owner_claims ?? []).toHaveLength(0); expect(db.rows().course360_payment_checkouts[0].state).toBe("open");
  });
  it("persisted target elevation never turns an existing identity into new-account role overwrite", async () => {
    raceAtUserLock(() => { db.rows().users[0].role = "site_owner"; }); await deliver();
    expect(db.rows().users[0].role).toBe("site_owner"); expect(db.rows().org_members.filter((row: any) => row.userId === 10)).toHaveLength(1);
  });
  it("new-user exact openId reread never promotes a concurrent same-email existing identity", async () => {
    db.seed(users, []); const insert = db.insert;
    db.insert = (table: any) => {
      if (table !== users) return insert(table);
      return { values: (values: any) => { db.rows().users.push({ id: 40, openId: "concurrent", role: "site_admin", email: "owner@example.test", passwordHash: "KEEP" }); return insert(table).values(values); } };
    };
    await deliver(); expect(db.rows().users.find((row: any) => row.id === 40)).toMatchObject({ role: "site_admin", passwordHash: "KEEP" });
    const newUser = db.rows().users.find((row: any) => row.openId?.startsWith("checkout_")); expect(newUser).toMatchObject({ role: "org_super_admin", emailVerified: false });
    expect(db.rows().org_members.some((row: any) => row.userId === 40)).toBe(false); expect(db.rows().user_active_org.some((row: any) => row.userId === newUser.id)).toBe(true);
  });
  it("new-account member persistence failure rolls school/identity/paid grants back", async () => {
    db.seed(users, []); const insert = db.insert; db.insert = (table: any) => { if (table === orgMembers) throw new Error("Synthetic member write fault"); return insert(table); };
    await expect(deliver()).rejects.toThrow("Synthetic member write fault"); expect(db.rows().users).toHaveLength(0); expect(db.rows().organizations).toHaveLength(2); expect(db.rows().course360_payment_app_subscriptions ?? []).toHaveLength(0);
  });
  it("durable event replay never reattaches removed member or switches active school", async () => {
    await deliver(); const count = db.rows().organizations.length; db.seed(orgMembers, []); db.seed(userActiveOrg, []);
    expect(await deliver()).toBe("duplicate"); expect(db.rows().organizations).toHaveLength(count); expect(db.rows().org_members).toHaveLength(0); expect(db.rows().user_active_org).toHaveLength(0);
  });
});
