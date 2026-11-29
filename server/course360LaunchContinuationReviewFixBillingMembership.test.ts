import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, getTableName } from "drizzle-orm";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { organizations, orgMembers, orgSubscriptions, userActiveOrg, users } from "../drizzle/schema";
import { COURSE360_CROSS_TOOL_OFFERS } from "../shared/course360CrossToolOffers";
import { COURSE360_PRICES, course360StripeCents } from "../shared/course360Pricing";
import type { Course360CheckoutDisclosureRequest } from "../shared/course360CheckoutConsent";
import { course360PaymentCheckouts, course360PaymentSlots, course360PaymentTrialHistory } from "./lib/course360PaymentTables";

// Only persistence/provider/configuration boundaries are synthetic. Both mounted
// route guards, consent issuance/verification, package catalog verification and
// the durable reservation transaction are the real implementations.
const m = vi.hoisted(() => ({
  db: null as ReturnType<typeof course360LaunchCorrectiveRegressionDb> | null,
  prices: {} as Record<string, unknown>,
  readPrice: vi.fn(), readProduct: vi.fn(), create: vi.fn(), retrieve: vi.fn(),
  gap: undefined as (() => void) | undefined,
  gapCalls: 0,
  lockedReads: [] as string[],
  priceReadsAtTransaction: [] as number[],
}));
vi.mock("./db", () => ({
  getDb: async () => m.db,
  getOrgIdForUserWithFallback: async (userId: number) => {
    const [row] = await m.db!.select().from(userActiveOrg).where(eq(userActiveOrg.userId, userId)).limit(1);
    return row?.orgId ?? null;
  },
  getUserById: async (id: number) => (await m.db!.select().from(users).where(eq(users.id, id)).limit(1))[0],
  getOrgMember: async (orgId: number, userId: number) => (await m.db!.select().from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId))).limit(1))[0],
}));
vi.mock("./lmsDb", () => ({
  getOrgSubscription: async (orgId: number) => {
    const [saved] = await m.db!.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
    // This seam is reached by both real routes AFTER their billing-membership
    // checks and BEFORE createCourse360PaymentCheckout's real transaction.
    const gap = m.gap;
    if (gap) { m.gap = undefined; m.gapCalls++; gap(); }
    return saved;
  },
}));
vi.mock("./stripePlans", () => ({
  STRIPE_PRICE_IDS: { starter_monthly: "price_starter_monthly", studio_web_monthly: "price_studio_web_monthly" },
  PLAN_LIMITS: {},
  getPlatformStripeSecretKey: () => "synthetic-provider-placeholder-not-a-credential",
  getPlatformPaymentReadiness: () => ({ ready: true }),
  getStripe: () => ({ prices: { retrieve: m.readPrice }, products: { retrieve: m.readProduct }, checkout: { sessions: { create: m.create, retrieve: m.retrieve } } }),
}));
vi.mock("./_core/env", () => ({ ENV: { isProduction: false } }));
vi.mock("./lib/course360PaymentBootstrap", () => ({ getCourse360PaymentBootstrapStatus: () => ({ state: "ready" }) }));
vi.mock("./lib/course360CrossToolOnboardingReadiness", () => ({ isCourse360LaunchOnboardingConfigured: () => true, isCourse360CrossToolOnboardingConfigured: () => true }));

import { stripeRouter } from "./stripeRouter";
import { configureCourse360PaymentLedger, reserveCourse360PaymentCheckout } from "./lib/course360PaymentLedger";
import { course360ContinuationConsentService, resolveCourse360ContinuationConsentAuthority } from "./lib/course360LaunchContinuationConsentAuthority";
import { COURSE360_CROSS_TOOL_FAMILY } from "./lib/course360CrossToolCatalog";

const identity = { accountId: "acct_membershipSynthetic", livemode: true };
const targets = ["school", "package_existing_school"] as const;
const globalRoles = ["site_admin", "site_owner"] as const;
const billingRoles = ["org_admin", "org_super_admin"] as const;
let run = 0;

function request(target: typeof targets[number]): Course360CheckoutDisclosureRequest {
  return target === "school"
    ? { target, product: "platform", selection: "starter", interval: "monthly", origin: "https://course360.app" }
    : { target, product: "package", selection: "builder_creator_web", interval: "monthly", origin: "https://course360.app" };
}
function caller() {
  return stripeRouter.createCaller({ user: { ...m.db!.rows(users)[0] }, req: {}, res: {} } as never);
}
async function disclosure(target: typeof targets[number]) {
  const quote = await caller().getCheckoutDisclosure(request(target));
  return { quote, acknowledgement: { version: 1 as const, accepted: true as const, quoteToken: quote.quoteToken, disclosureHash: quote.disclosureHash } };
}
async function mountedCheckout(target: typeof targets[number], acknowledgement: Awaited<ReturnType<typeof disclosure>>["acknowledgement"]) {
  const api = caller();
  return target === "school"
    ? api.createCheckoutSession({ plan: "starter", interval: "monthly", origin: "https://course360.app", billingAcknowledgement: acknowledgement })
    : api.createCrossToolCheckout({ target: "existing_school", offer: "builder_creator_web", interval: "monthly", origin: "https://course360.app", billingAcknowledgement: acknowledgement });
}
function unchangedCommercialState() {
  return structuredClone({ user: m.db!.rows(users), selection: m.db!.rows(userActiveOrg), prices: m.prices, subscriptions: m.db!.rows(orgSubscriptions), history: m.db!.rows(course360PaymentTrialHistory) });
}
function noReservationOrProvider() {
  expect(m.db!.rows(course360PaymentSlots)).toEqual([]);
  expect(m.db!.rows(course360PaymentCheckouts)).toEqual([]);
  expect(m.db!.rows(course360PaymentTrialHistory)).toEqual([]);
  expect(m.create).not.toHaveBeenCalled();
  expect(m.retrieve).not.toHaveBeenCalled();
  expect(m.db!.journal.filter((event: { insert?: string; update?: string }) => event.insert || event.update)).toEqual([]);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("JWT_SECRET", "synthetic-membership-consent-signing-fixture-not-a-credential");
  m.db = course360LaunchCorrectiveRegressionDb();
  m.gap = undefined; m.gapCalls = 0; m.lockedReads = []; m.priceReadsAtTransaction = []; m.prices = {}; run++;
  const transaction = m.db.transaction.bind(m.db);
  m.db.transaction = (work: Parameters<typeof transaction>[0]) => {
    m.priceReadsAtTransaction.push(m.readPrice.mock.calls.length);
    return transaction(work);
  };
  m.db.seed(users, [{ id: 10, openId: "synthetic-owner", role: "site_admin", email: "owner@example.test", name: "Owner", studioAccess: "none", creatorAccess: "none" }]);
  m.db.seed(organizations, [{ id: 7, ownerId: 10, name: "Synthetic School", isActive: true, slug: "academy" }]);
  m.db.seed(orgMembers, [{ id: 1, orgId: 7, userId: 10, role: "org_admin", memberSubRole: "basic_member" }]);
  m.db.seed(userActiveOrg, [{ userId: 10, orgId: 7 }]);
  const select = m.db.select.bind(m.db);
  m.db.select = (...args: unknown[]) => {
    const query = select(...args); let tableName = "";
    const from = query.from.bind(query), lock = query.for.bind(query);
    query.from = (table: Parameters<typeof getTableName>[0]) => { tableName = getTableName(table); return from(table); };
    query.for = (mode: string) => { m.lockedReads.push(tableName); return lock(mode); };
    return query;
  };
  configureCourse360PaymentLedger({ getDb: async () => m.db!, ...identity });
  function price(id: string, amount: number, interval: "monthly" | "annual", metadata: Record<string, string> = {}) {
    m.prices[id] = { id, active: true, livemode: true, type: "recurring", currency: "usd", unit_amount: amount, recurring: { interval: interval === "annual" ? "year" : "month", interval_count: 1, usage_type: "licensed" }, billing_scheme: "per_unit", product: "prod_membership_synthetic", metadata };
  }
  price("price_starter_monthly", course360StripeCents(COURSE360_PRICES.starter.monthly), "monthly");
  price("price_studio_web_monthly", course360StripeCents(COURSE360_PRICES.studio_web.monthly), "monthly");
  for (const offer of Object.keys(COURSE360_CROSS_TOOL_OFFERS) as (keyof typeof COURSE360_CROSS_TOOL_OFFERS)[]) {
    for (const interval of ["monthly", "annual"] as const) {
      const id = `price_${offer}_${interval}_membership_${run}`;
      vi.stubEnv(`COURSE360_CROSS_TOOL_${offer.toUpperCase()}_${interval.toUpperCase()}_PRICE_ID`, id);
      price(id, course360StripeCents(COURSE360_CROSS_TOOL_OFFERS[offer][interval]), interval, { course360_family: COURSE360_CROSS_TOOL_FAMILY, cross_tool_offer: offer, school_plan: COURSE360_CROSS_TOOL_OFFERS[offer].schoolPlan, creator_mode: "web" });
    }
  }
  m.readPrice.mockImplementation(async (id: string) => {
    if (!Object.hasOwn(m.prices, id)) throw new Error("Unexpected synthetic price identity");
    return structuredClone(m.prices[id]);
  });
  m.readProduct.mockImplementation(async (id: string) => {
    if (id !== "prod_membership_synthetic") throw new Error("Unexpected synthetic product identity");
    return { id, active: true };
  });
  m.create.mockImplementation(async (spec: { metadata: Record<string, string> }, options: { idempotencyKey: string }) => {
    expect(options.idempotencyKey).toBe(`course360-checkout:${spec.metadata.payment_reservation_id}`);
    return { id: "cs_membership_synthetic", status: "open", mode: "subscription", livemode: identity.livemode, url: "https://checkout.example.test/synthetic", metadata: spec.metadata };
  });
  m.retrieve.mockImplementation(async () => { throw new Error("Unexpected synthetic saved Session retrieval"); });
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("B4 real mounted billing routes recheck exact-school membership in reservation", () => {
  for (const target of targets) for (const globalRole of globalRoles) {
    it.each(billingRoles)(`${target}: persisted ${globalRole} with %s demoted to member after route check is denied before trial/reservation/provider`, async initialRole => {
      m.db!.rows(users)[0].role = globalRole;
      m.db!.rows(orgMembers)[0].role = initialRole;
      const { quote, acknowledgement } = await disclosure(target);
      expect(quote).toMatchObject({ recurringAmountCents: target === "school" ? 3997 : 16997, trialDays: 14, cardRequired: true });
      const unchanged = unchangedCommercialState();
      m.gap = () => { m.db!.rows(orgMembers)[0].role = "member"; };
      await expect(mountedCheckout(target, acknowledgement)).rejects.toMatchObject({ code: "FORBIDDEN", message: "Current exact-school purchase authority required." });
      expect(m.gapCalls).toBe(1);
      expect(m.db!.rows(orgMembers)[0].role).toBe("member");
      expect(unchangedCommercialState()).toEqual(unchanged);
      expect(m.priceReadsAtTransaction).toEqual([m.readPrice.mock.calls.length]);
      expect(m.lockedReads).toEqual([getTableName(users), getTableName(organizations), getTableName(orgMembers)]);
      expect(m.db!.journal.at(-1)).toEqual({ transaction: "rollback" });
      noReservationOrProvider();
    });
    it.each(["removed_membership", "inactive_owner_school", "foreign_membership"] as const)(`${target}: ${globalRole} cannot replace %s during the gap`, async drift => {
      m.db!.rows(users)[0].role = globalRole;
      const { acknowledgement } = await disclosure(target);
      const unchanged = unchangedCommercialState();
      m.gap = () => {
        if (drift === "removed_membership") m.db!.seed(orgMembers, []);
        if (drift === "inactive_owner_school") m.db!.rows(organizations)[0].isActive = false;
        if (drift === "foreign_membership") m.db!.rows(orgMembers)[0].orgId = 8;
      };
      await expect(mountedCheckout(target, acknowledgement)).rejects.toMatchObject({ code: "FORBIDDEN", message: "Current exact-school purchase authority required." });
      expect(m.gapCalls).toBe(1);
      expect(m.db!.rows(organizations)[0].ownerId).toBe(10);
      expect(unchangedCommercialState()).toEqual(unchanged);
      noReservationOrProvider();
    });
    it(`${target}: global ${globalRole} and matching ownerId alone cannot obtain a billing quote or enter checkout`, async () => {
      m.db!.rows(users)[0].role = globalRole;
      const { acknowledgement } = await disclosure(target);
      m.db!.rows(orgMembers)[0].role = "member";
      m.readPrice.mockClear();
      await expect(disclosure(target)).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(mountedCheckout(target, acknowledgement)).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(m.lockedReads).toEqual([]);
      expect(m.readPrice).not.toHaveBeenCalled();
      noReservationOrProvider();
    });
  }
  for (const target of targets) for (const globalRole of ["member", ...globalRoles]) {
    it.each(billingRoles)(`${target}: current %s billing membership remains allowed with global ${globalRole}`, async memberRole => {
      m.db!.rows(users)[0].role = globalRole;
      m.db!.rows(orgMembers)[0].role = memberRole;
      const { acknowledgement, quote } = await disclosure(target);
      await mountedCheckout(target, acknowledgement);
      expect(m.create).toHaveBeenCalledTimes(1);
      expect(m.db!.rows(course360PaymentCheckouts)).toHaveLength(1);
      expect(m.db!.rows(course360PaymentTrialHistory)).toHaveLength(1);
      const row = m.db!.rows(course360PaymentCheckouts)[0];
      expect(row).toMatchObject({ orgId: 7, userId: 10, trial: true, state: "open", sessionId: "cs_membership_synthetic" });
      const spec = JSON.parse(row.spec);
      expect(spec).toMatchObject({ payment_method_collection: "always", payment_method_types: ["card"], subscription_data: { trial_period_days: 14 } });
      expect(spec.line_items).toEqual([{ price: target === "school" ? "price_starter_monthly" : process.env.COURSE360_CROSS_TOOL_BUILDER_CREATOR_WEB_MONTHLY_PRICE_ID, quantity: 1 }]);
      expect(quote.recurringAmountCents).toBe(target === "school" ? 3997 : 16997);
      expect(row.spec).not.toContain(acknowledgement.quoteToken);
      expect(m.db!.rows(orgMembers)[0].role).toBe(memberRole);
      expect(m.db!.rows(users)[0].role).toBe(globalRole);
      expect(m.lockedReads.filter(name => name === getTableName(orgMembers)).length).toBeGreaterThanOrEqual(2);
    });
  }
  for (const target of targets) {
    it.each(["sub_admin", "instructor", "global_org_admin", "global_org_super_admin"] as const)(`${target}: standalone-only or global %s authority cannot buy school billing`, async kind => {
      m.db!.rows(users)[0].role = kind === "global_org_admin" ? "org_admin" : kind === "global_org_super_admin" ? "org_super_admin" : "member";
      m.db!.rows(orgMembers)[0].role = kind === "sub_admin" ? "sub_admin" : "member";
      m.db!.rows(orgMembers)[0].memberSubRole = kind === "instructor" ? "instructor" : "basic_member";
      await expect(disclosure(target)).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(m.readPrice).not.toHaveBeenCalled();
      noReservationOrProvider();
    });
    it(`${target}: saved starter trial history remains nontrial without resetting history`, async () => {
      m.db!.seed(orgSubscriptions, [{ id: 1, orgId: 7, plan: "free", starterTrialClaimed: true, stripeSubscriptionId: null }]);
      const { quote, acknowledgement } = await disclosure(target);
      expect(quote.trialDays).toBe(0);
      await mountedCheckout(target, acknowledgement);
      expect(m.db!.rows(course360PaymentTrialHistory)).toEqual([]);
      const row = m.db!.rows(course360PaymentCheckouts)[0];
      expect(row.trial).toBe(false);
      expect(JSON.parse(row.spec).subscription_data).not.toHaveProperty("trial_period_days");
      expect(m.db!.rows(orgSubscriptions)[0].starterTrialClaimed).toBe(true);
    });
  }
});

describe("B4 correction does not widen or narrow separately intended policies", () => {
  const standalone: Course360CheckoutDisclosureRequest = { target: "standalone", product: "studio", selection: "web", interval: "monthly", origin: "https://course360.app" };
  it.each(globalRoles)("standalone retains persisted global %s authority with current member context", async globalRole => {
    m.db!.rows(users)[0].role = globalRole; m.db!.rows(orgMembers)[0].role = "member";
    const authority = await resolveCourse360ContinuationConsentAuthority(m.db, standalone, identity, 10);
    const quote = course360ContinuationConsentService().issue(standalone, authority);
    const acknowledgement = { version: 1 as const, accepted: true as const, quoteToken: quote.quoteToken, disclosureHash: quote.disclosureHash };
    const row = await reserveCourse360PaymentCheckout({ orgId: 7, userId: 10, product: "studio", selection: "web", interval: "monthly", trialEligible: true, billingConsent: { request: standalone, acknowledgement }, params: { mode: "subscription", line_items: [{ price: "price_studio_web_monthly", quantity: 1 }] } });
    expect(row.trial).toBe(true);
    expect(JSON.parse(row.spec)).toMatchObject({ payment_method_collection: "always", subscription_data: { trial_period_days: 14 } });
    expect(m.db!.rows(users)[0].role).toBe(globalRole);
  });
  it.each(["sub_admin", "instructor"] as const)("standalone retains current school %s author authority", async kind => {
    m.db!.rows(users)[0].role = "member";
    m.db!.rows(orgMembers)[0].role = kind === "sub_admin" ? "sub_admin" : "member";
    m.db!.rows(orgMembers)[0].memberSubRole = kind === "instructor" ? "instructor" : "basic_member";
    expect(await resolveCourse360ContinuationConsentAuthority(m.db, standalone, identity, 10, true)).toMatchObject({ schoolBinding: "school:7", priceId: "price_studio_web_monthly", recurringAmountCents: 3997, trialEligible: true });
  });
  it("standalone still rejects an ordinary learner", async () => {
    m.db!.rows(users)[0].role = "member"; m.db!.rows(orgMembers)[0].role = "member";
    await expect(resolveCourse360ContinuationConsentAuthority(m.db, standalone, identity, 10, true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    noReservationOrProvider();
  });
  it.each(["new_school", "package_new_school"] as const)("%s retains prospective platform identity without requiring existing membership", async target => {
    m.db!.seed(users, []); m.db!.seed(orgMembers, []); m.db!.seed(userActiveOrg, []); m.db!.seed(organizations, []);
    const req: Course360CheckoutDisclosureRequest = target === "new_school"
      ? { target, product: "platform", selection: "starter", interval: "monthly", origin: "https://course360.app", name: "Prospective Owner", email: "prospective@example.test" }
      : { target, product: "package", selection: "builder_creator_web", interval: "monthly", origin: "https://course360.app", name: "Prospective Owner", email: "prospective@example.test" };
    const authority = await resolveCourse360ContinuationConsentAuthority(m.db, req, identity, undefined, true);
    expect(authority.actorBinding).toMatch(/^prospective:[a-f0-9]{64}$/);
    expect(authority).toMatchObject({ schoolBinding: "new-school", accountId: identity.accountId, livemode: true, trialEligible: true, recurringAmountCents: target === "new_school" ? 3997 : 16997 });
    expect(course360ContinuationConsentService().issue(req, authority)).toMatchObject({ trialDays: 14, cardRequired: true });
    expect(m.lockedReads).toEqual([]);
    noReservationOrProvider();
  });
});
