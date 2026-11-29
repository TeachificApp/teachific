import Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { organizations, lmsCourses, digitalProducts, digitalProductPrices, orderBumps, orgSubscriptions, users, orgMembers, lmsEnrollments, digitalPurchases } from "../drizzle/schema";
import { course360GuestPurchases as purchases, course360GuestJobs as jobs, course360GuestProofs as proofs } from "./lib/course360LaunchContinuationGuestTables";
import { course360ContinuationSchoolInbox as inbox } from "./lib/course360LaunchContinuationInboxTables";
import { course360SchoolStripeEndpoints as endpoints, course360EntitlementSources as sources } from "./lib/course360HostedCheckoutTables";
const m = vi.hoisted(() => ({ db: null as any, gateway: null as any, resolve: vi.fn(), send: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => m.db }));
vi.mock("./lib/course360HostedCheckout", async original => ({ ...await original<typeof import("./lib/course360HostedCheckout")>(), resolveCourse360HostedGateway: async () => m.gateway }));
vi.mock("./lib/course360SchoolStripeGateway", () => ({ resolveCourse360SchoolStripeEndpoint: (...args: any[]) => m.resolve(...args) }));
vi.mock("./_core/email", () => ({ sendEmailViaOrg: (...args: any[]) => m.send(...args) }));
import { createCourse360GuestCheckout, guestMetadata } from "./lib/course360LaunchContinuationGuestCheckout";
import { course360GuestOriginalProviderRequest, course360GuestOriginalProviderKey } from "./lib/course360LaunchContinuationGuestBinding";
import { handleCourse360SchoolStripeWebhook } from "./course360SchoolStripeWebhook";

const signing = new Stripe("sk_test_synthetic_inert"), secret = "whsec_synthetic_not_deployed";
const now = Date.UTC(2026, 10, 28, 23, 0, 0);
const req = { hostname: "academy.course360.app" };
let stripe: any, event: any, original: any, fresh: any, originalParams: any, originalOptions: any;
let providerFailure: "lost_ack" | null, bindingFailure: boolean, jobFailure: boolean, inboxFailure: boolean;
let transactionActive: boolean, purchaseLocked: boolean;

beforeEach(() => {
  vi.clearAllMocks(); vi.spyOn(Date, "now").mockReturnValue(now); vi.useFakeTimers(); vi.setSystemTime(now);
  m.db = course360LaunchCorrectiveRegressionDb(); providerFailure = null; bindingFailure = jobFailure = inboxFailure = false;
  transactionActive = purchaseLocked = false; original = fresh = originalParams = originalOptions = null;
  m.db.seed(organizations, [{ id: 7, isActive: true, name: "Academy", slug: "academy" }]);
  m.db.seed(lmsCourses, [{ id: 41, orgId: 7, title: "Original", slug: "original", status: "public", pricingType: "one_time", price: "25.00", currency: "usd", trialDays: 0 }]);
  m.db.seed(endpoints, [{ id: "endpoint7", orgId: 7, gateway: "own_gateway", accountId: "acct_original", livemode: 0, active: 1 }]);
  // Instrument strict existing fixture without changing its SQL evaluation or rollback.
  const transaction = m.db.transaction.bind(m.db), select = m.db.select.bind(m.db), update = m.db.update.bind(m.db), insert = m.db.insert.bind(m.db);
  m.db.transaction = async (work: any) => transaction(async (tx: any) => { transactionActive = true; purchaseLocked = false; try { return await work(tx); } finally { transactionActive = false; } });
  m.db.select = (...args: any[]) => { const q = select(...args), from = q.from.bind(q), lock = q.for.bind(q); let table: any;
    q.from = (value: any) => { table = value; return from(value); };
    q.for = (mode: string) => { if (table === purchases && mode === "update") purchaseLocked = true; return lock(mode); }; return q; };
  m.db.update = (table: any) => { const operation = update(table), set = operation.set.bind(operation); operation.set = (values: any) => {
    if (table === purchases && bindingFailure && values.sessionId && values.state !== "paid_pending_proof") throw new Error("synthetic producer bind failure");
    if (table === inbox && inboxFailure && values.state === "completed") throw new Error("synthetic Inbox completion failure");
    return set(values); }; return operation; };
  m.db.insert = (table: any) => { if (table === jobs && jobFailure) throw new Error("synthetic proof job persistence failure"); return insert(table); };
  stripe = { checkout: { sessions: {
    create: vi.fn(async (params: any, options: any) => {
      if (!original) {
        originalParams = structuredClone(params); originalOptions = structuredClone(options);
        const p = m.db.rows(purchases)[0];
        if (!p || options.idempotencyKey !== `course360-guest:${p.id}`) throw new Error("Synthetic provider missing exact persisted reservation");
        original = { id: "cs_original", url: "https://checkout.stripe.com/synthetic", mode: "payment", livemode: false, client_reference_id: p.id,
          metadata: structuredClone(params.metadata), currency: p.currency, amount_total: p.amountMinor, customer_email: p.recipientEmail,
          customer: null, payment_intent: null, subscription: null, expires_at: params.expires_at, status: "open", payment_status: "unpaid" };
        if (providerFailure === "lost_ack") { providerFailure = null; throw new Error("synthetic provider acknowledgement lost after original creation"); }
      } else {
        expect(transactionActive).toBe(true); expect(purchaseLocked).toBe(true);
        // Strict synthetic provider contract: another request/key/account is NEVER normalized or accepted.
        expect(params).toEqual(originalParams); expect(options).toEqual(originalOptions);
      }
      return structuredClone(original);
    }),
    retrieve: vi.fn(async (id: string, params: any, options: any) => {
      expect(transactionActive).toBe(true); expect(purchaseLocked).toBe(true);
      expect(params).toEqual({ expand: ["payment_intent"] }); expect(options).toEqual(m.gateway.requestOptions);
      if (!fresh || id !== event.data.object.id) throw new Error("Synthetic provider unknown session");
      return structuredClone(fresh);
    }),
  } }, webhooks: signing.webhooks };
  m.gateway = { gateway: "own_gateway", accountId: "acct_original", stripe, requestOptions: {} };
  m.resolve.mockResolvedValue({ orgId: 7, livemode: false, gateway: m.gateway, signingSecret: secret });
  m.send.mockResolvedValue(true);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const start = (input: any = {}) => createCourse360GuestCheckout(m.db, req, { contentType: "course", slug: "original", name: "Recipient", email: "recipient@example.test", termsAccepted: true, ...input });
function settlement(id = "cs_original") {
  const p = m.db.rows(purchases)[0], metadata = guestMetadata(p);
  const intent = { id: `pi_${id}`, status: "succeeded", amount_received: p.amountMinor, currency: p.currency, livemode: false,
    application_fee_amount: JSON.parse(p.spec).feeMinor || null, metadata };
  const session = { ...original, id, metadata, customer: `cus_${id}`, payment_intent: intent.id, status: "complete", payment_status: "paid" };
  fresh = { ...session, payment_intent: intent };
  event = { id: `evt_${id}`, object: "event", created: Math.floor(now / 1000), type: "checkout.session.completed", livemode: false, data: { object: session } };
}
async function deliver() {
  const body = JSON.stringify(event), signature = signing.webhooks.generateTestHeaderString({ payload: body, secret });
  let code = 0, result: any; const res: any = { status: (value: number) => { code = value; return res; }, json: (value: any) => { result = value; return res; } };
  await handleCourse360SchoolStripeWebhook({ body: Buffer.from(body), headers: { "stripe-signature": signature }, params: { endpointId: "endpoint7" } } as any, res);
  return { code, result };
}
function noSideEffects(before: any) {
  expect(m.db.rows(purchases)).toEqual([before]);
  for (const table of [inbox, jobs, proofs, users, orgMembers, sources, lmsEnrollments, digitalPurchases]) expect(m.db.rows(table), getTableName(table)).toEqual([]);
  expect(m.send).not.toHaveBeenCalled();
}
async function unbound() { await start(); const p = m.db.rows(purchases)[0]; Object.assign(p, { sessionId: null, sessionUrl: null, state: "reserved" }); settlement(); return p; }

 describe("B1 exact original guest Session binding through actual raw signed ingress", () => {
  it("rejects copied same-account settled Session with all commercial terms unchanged and absent binding", async () => {
    const p = await unbound(); settlement("cs_copied"); const before = structuredClone(p);
    expect(event.data.object.metadata).toEqual(original.metadata); expect(fresh.payment_intent.metadata).toEqual(original.metadata);
    expect((await deliver()).code).toBe(500); noSideEffects(before);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(2); expect(stripe.checkout.sessions.retrieve).not.toHaveBeenCalled();
  });
  it("recovers correct original idempotent Session, then proves recipient only after outer commit", async () => {
    await unbound(); m.send.mockImplementation(async () => { expect(transactionActive).toBe(false); expect(m.db.rows(inbox)[0].state).toBe("completed"); expect(m.db.rows(purchases)[0].sessionId).toBe("cs_original"); return true; });
    expect((await deliver()).code).toBe(200); expect(m.db.rows(purchases)[0]).toMatchObject({ sessionId: "cs_original", paymentIntentId: "pi_cs_original", state: "paid_pending_proof" });
    expect(m.db.rows(jobs)).toHaveLength(1); expect(m.db.rows(jobs)[0]).toMatchObject({ kind: "proof", state: "done" });
    expect(m.db.rows(users)).toEqual([]); expect(m.db.rows(orgMembers)).toEqual([]); expect(m.db.rows(sources)).toEqual([]);
    expect(stripe.checkout.sessions.create.mock.calls[1]).toEqual(stripe.checkout.sessions.create.mock.calls[0]);
  });
  it("recovers original provider creation after lost acknowledgement without replacement identity", async () => {
    providerFailure = "lost_ack"; await expect(start()).rejects.toThrow("acknowledgement lost");
    expect(m.db.rows(purchases)[0]).toMatchObject({ state: "reserved", sessionId: null }); settlement();
    expect((await deliver()).code).toBe(200); expect(m.db.rows(purchases)[0].sessionId).toBe("cs_original");
    expect(stripe.checkout.sessions.create.mock.calls[1]).toEqual(stripe.checkout.sessions.create.mock.calls[0]);
  });
  it("recovers failed producer bind while keeping exact original Session and request", async () => {
    bindingFailure = true; await expect(start()).rejects.toThrow("bind failure"); bindingFailure = false;
    expect(m.db.rows(purchases)[0].sessionId).toBeNull(); settlement(); expect((await deliver()).code).toBe(200);
    expect(stripe.checkout.sessions.create.mock.calls[1]).toEqual(stripe.checkout.sessions.create.mock.calls[0]);
  });
  it.each([23, 24, 48])("denies unbound reservation age %s hours before any provider create or read", async hours => {
    const p = await unbound(); p.createdAt = new Date(now - hours * 60 * 60 * 1000); const before = structuredClone(p); stripe.checkout.sessions.create.mockClear();
    expect((await deliver()).code).toBe(500); noSideEffects(before); expect(stripe.checkout.sessions.create).not.toHaveBeenCalled(); expect(stripe.checkout.sessions.retrieve).not.toHaveBeenCalled();
  });
  it("permits original delayed settlement strictly inside conservative window without extending expiry", async () => {
    const p = await unbound(); p.createdAt = new Date(now - 23 * 60 * 60 * 1000 + 1); const savedExpiry = p.checkoutExpiresAt.getTime();
    expect((await deliver()).code).toBe(200); expect(m.db.rows(purchases)[0].checkoutExpiresAt.getTime()).toBe(savedExpiry);
    expect(stripe.checkout.sessions.create.mock.calls[1][0].expires_at).toBe(originalParams.expires_at);
  });
  it("recovers delayed original settlement after Checkout expiry but inside retained idempotency window", async () => {
    const p = await unbound(), savedExpiry = p.checkoutExpiresAt.getTime(); vi.setSystemTime(now + 2 * 60 * 60 * 1000);
    expect(Date.now()).toBeGreaterThan(savedExpiry);
    // The provider idempotent response can be the cached initial unpaid response,
    // not today's customer/intent: signed + fresh settlement still must agree.
    expect(original.customer).toBeNull(); expect(original.payment_intent).toBeNull();
    expect((await deliver()).code).toBe(200); expect(m.db.rows(purchases)[0].checkoutExpiresAt.getTime()).toBe(savedExpiry);
    expect(stripe.checkout.sessions.create.mock.calls[1]).toEqual(stripe.checkout.sessions.create.mock.calls[0]);
  });
  it("denies invalid future reservation clock before provider action", async () => {
    const p = await unbound(); p.createdAt = new Date(now + 1); const before = structuredClone(p); stripe.checkout.sessions.create.mockClear();
    expect((await deliver()).code).toBe(500); noSideEffects(before); expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });
  it.each(["original-mode", "original-livemode", "original-spec", "fresh-id", "fresh-customer", "fresh-intent", "intent-status", "intent-amount", "intent-currency", "intent-mode", "intent-fee", "intent-metadata"])("denies %s drift without binding, jobs, proof or grants", async field => {
    const p = await unbound(), before = structuredClone(p);
    if (field === "original-mode") original.mode = "subscription";
    if (field === "original-livemode") original.livemode = true;
    if (field === "original-spec") original.metadata.spec_hash = "copied";
    if (field === "fresh-id") fresh.id = "cs_other";
    if (field === "fresh-customer") fresh.customer = "cus_other";
    if (field === "fresh-intent") fresh.payment_intent.id = "pi_other";
    if (field === "intent-status") fresh.payment_intent.status = "processing";
    if (field === "intent-amount") fresh.payment_intent.amount_received = 1;
    if (field === "intent-currency") fresh.payment_intent.currency = "eur";
    if (field === "intent-mode") fresh.payment_intent.livemode = true;
    if (field === "intent-fee") fresh.payment_intent.application_fee_amount = 1;
    if (field === "intent-metadata") fresh.payment_intent.metadata = { ...fresh.payment_intent.metadata, guest_purchase_id: "foreign" };
    expect((await deliver()).code).toBe(500); noSideEffects(before);
  });
  it("denies original merchant registry drift before recovery action", async () => {
    const p = await unbound(), before = structuredClone(p);
    // Ingress is valid original merchant; only the in-transaction registry changes.
    m.resolve.mockResolvedValueOnce({ orgId: 7, livemode: false, gateway: m.gateway, signingSecret: secret });
    m.resolve.mockResolvedValue({ orgId: 7, livemode: false, gateway: { ...m.gateway, accountId: "acct_switched" }, signingSecret: secret });
    stripe.checkout.sessions.create.mockClear(); expect((await deliver()).code).toBe(500); noSideEffects(before); expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });
  it("provider retry lost acknowledgement leaves everything unadopted and next original event can recover", async () => {
    const p = await unbound(), before = structuredClone(p); stripe.checkout.sessions.create.mockRejectedValueOnce(new Error("synthetic recovery acknowledgement lost"));
    expect((await deliver()).code).toBe(500); noSideEffects(before); expect((await deliver()).code).toBe(200); expect(m.db.rows(purchases)[0].sessionId).toBe("cs_original");
  });
  it.each(["proof-job", "Inbox-completion"])("rolls recovered binding and settlement back if %s persistence fails", async failure => {
    const p = await unbound(), before = structuredClone(p); jobFailure = failure === "proof-job"; inboxFailure = failure === "Inbox-completion";
    expect((await deliver()).code).toBe(500); noSideEffects(before); jobFailure = inboxFailure = false;
    expect((await deliver()).code).toBe(200); expect(m.db.rows(purchases)[0].sessionId).toBe("cs_original");
  });
  it("bound normal paid path and replay never retry create even beyond unbound recovery window", async () => {
    await start(); const p = m.db.rows(purchases)[0]; p.createdAt = new Date(now - 48 * 60 * 60 * 1000); settlement();
    expect((await deliver()).code).toBe(200); expect((await deliver()).result.duplicate).toBe(true);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(1); expect(m.send).toHaveBeenCalledTimes(1); expect(m.db.rows(jobs)).toHaveLength(1);
  });
  it("genuine free path remains provider-free and pending explicit recipient proof", async () => {
    Object.assign(m.db.rows(lmsCourses)[0], { price: "0.00", pricingType: "free" }); expect(await start()).toMatchObject({ type: "free", requiresMailboxProof: true });
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled(); expect(m.db.rows(purchases)[0]).toMatchObject({ state: "paid_pending_proof", sessionId: null, amountMinor: 0 });
    expect(m.db.rows(users)).toEqual([]); expect(m.db.rows(sources)).toEqual([]);
  });
  it("recovery persists only proof digests, never raw recipient token or provider payload", async () => {
    await unbound(); let raw = ""; m.send.mockImplementation(async (mail: any) => { const url = /href="([^"]+)"/.exec(mail.htmlBody)![1]; raw = new URLSearchParams(new URL(url).hash.slice(1)).get("token")!; return true; });
    expect((await deliver()).code).toBe(200); expect(raw).toMatch(/^c360gp1\.[a-f0-9]{64}$/);
    for (const table of [purchases, jobs, proofs, inbox]) expect(JSON.stringify(m.db.rows(table))).not.toContain(raw);
    expect(m.db.rows(proofs)[0].tokenHash).toMatch(/^[a-f0-9]{64}$/); expect(m.db.rows(proofs)[0].tokenHash).not.toBe(raw);
  });
  it("exact saved recovery request retains addon prices, encoded slug, connect fee and original merchant options", async () => {
    m.db.rows(lmsCourses)[0].slug = "original/with space";
    m.db.seed(digitalProducts, [{ id: 61, orgId: 7, title: "Saved addon", slug: "download", visibility: "published" }]);
    m.db.seed(digitalProductPrices, [{ id: 81, productId: 61, label: "Saved", type: "one_time", amount: "10.00", currency: "USD", isActive: true }]);
    m.db.seed(orderBumps, [{ id: 91, orgId: 7, triggerProductType: "course", triggerProductId: 41, bumpProductType: "download", bumpProductId: 61, isActive: true, placement: "during_checkout", bumpMode: "addon", discountPercent: 50 }]);
    m.db.seed(orgSubscriptions, []); Object.assign(m.gateway, { gateway: "connect", requestOptions: { stripeAccount: "acct_original" } }); m.db.rows(endpoints)[0].gateway = "connect";
    await start({ slug: "original/with space", selectedBumpIds: [91] }); const p = m.db.rows(purchases)[0];
    expect(course360GuestOriginalProviderRequest(p)).toEqual(originalParams); expect(course360GuestOriginalProviderKey(p)).toBe(originalOptions.idempotencyKey);
    expect(originalParams.line_items.map((item: any) => item.price_data.unit_amount)).toEqual([2500, 500]);
    expect(originalParams.payment_intent_data.application_fee_amount).toBeGreaterThan(0); expect(originalOptions.stripeAccount).toBe("acct_original");
    expect(originalParams.cancel_url).toContain("original%2Fwith%20space"); Object.assign(p, { sessionId: null, sessionUrl: null, state: "reserved" }); settlement(); event.account = "acct_original";
    expect((await deliver()).code).toBe(200); expect(stripe.checkout.sessions.create.mock.calls[1]).toEqual(stripe.checkout.sessions.create.mock.calls[0]);
  });
 });
