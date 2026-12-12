import { describe, expect, it } from "vitest";
import { lmsCourses, lmsEnrollments, lmsOrders, digitalOrders } from "../../drizzle/schema";
import { memoryHostedDb } from "./course360HostedCheckoutTestDb";
import { course360HostedCheckoutPurchases as purchases } from "./course360HostedCheckout";
import { course360EntitlementSources as sources, course360EntitlementTargets as targets } from "./course360HostedCheckoutTables";
import { recordHostedEntitlement, hasCourse360SourceEntitlement } from "./course360HostedCheckoutEntitlements";
import { applyCourse360SchoolPaymentReversal, course360ReversalAction } from "./course360SchoolPaymentReversal";

const basePurchase = { id: "purchase-a", orgId: 7, userId: 101, contentType: "course", contentId: 41, contentSlug: "course-41", gateway: "connect", accountId: "acct_schoolA", stripeSessionId: "cs_a", stripeSubscriptionId: null, stripePaymentIntentId: "pi_a", pricingOptionId: null, pricingType: "one_time", unitPrice: "100.00", seats: 1, currency: "usd", trialDays: 0, zeroPaymentEligible: 0, selectedBumpIds: null, amount: "100.00", status: "completed", createdAt: new Date(), completedAt: new Date() } as any;

function gatewayFor(accountId: string, charge: any, dispute?: any) {
  return { gateway: "connect" as const, accountId, requestOptions: { stripeAccount: accountId }, stripe: {
    charges: { retrieve: async () => charge },
    disputes: { retrieve: async () => dispute },
    invoices: { retrieve: async () => ({ subscription: null }) },
  } as any };
}

async function seed() {
  const db = memoryHostedDb([
    [purchases, [{ ...basePurchase }, { ...basePurchase, id: "purchase-b", orgId: 8, userId: 202, contentId: 51, accountId: "acct_schoolB", stripePaymentIntentId: "pi_b", stripeSessionId: "cs_b" }]],
    [lmsCourses, [{ id: 41, orgId: 7, status: "published" }, { id: 51, orgId: 8, status: "published" }]],
    [lmsOrders, [{ id: 1, orgId: 7, userId: 101, courseId: 41, status: "completed", stripePaymentIntentId: "pi_a" }]],
    [lmsEnrollments, []], [targets, []], [sources, []], [digitalOrders, []],
  ]);
  await recordHostedEntitlement(db, db.rows(purchases)[0], "course", 41, null, { orderId: 1, source: "course360_hosted_course" });
  await recordHostedEntitlement(db, db.rows(purchases)[1], "course", 51, null, { orderId: 2, source: "course360_hosted_course" });
  return db;
}
const access = (db: any, orgId: number, userId: number, resourceId: number) => hasCourse360SourceEntitlement(db, { orgId, userId, family: "course", resourceId });

describe("school payment reversals", () => {
  it("decides refund and dispute outcomes from the provider's current objects", () => {
    expect(course360ReversalAction({ eventType: "charge.refunded", charge: { amount: 1000, amount_refunded: 1000, refunded: true } })).toBe("revoke_refund");
    expect(course360ReversalAction({ eventType: "refund.created", charge: { amount: 1000, amount_refunded: 400, refunded: false } })).toBe("keep");
    expect(course360ReversalAction({ eventType: "charge.dispute.created", charge: {}, dispute: { status: "needs_response" } })).toBe("suspend_dispute");
    expect(course360ReversalAction({ eventType: "charge.dispute.closed", charge: {}, dispute: { status: "won" } })).toBe("restore");
    expect(course360ReversalAction({ eventType: "charge.dispute.closed", charge: {}, dispute: { status: "lost" } })).toBe("revoke_dispute_lost");
  });

  it("a full refund removes only that school's buyer's access and marks the order refunded", async () => {
    const db = await seed();
    expect(await access(db, 7, 101, 41)).toBe(true);
    const result = await applyCourse360SchoolPaymentReversal({ db, eventType: "charge.refunded", object: { object: "charge", id: "ch_a" }, verifiedOrgId: 7, verifiedAccountId: "acct_schoolA", gateway: gatewayFor("acct_schoolA", { id: "ch_a", amount: 10000, amount_refunded: 10000, refunded: true, payment_intent: "pi_a" }) });
    expect(result).toMatchObject({ handled: true, action: "revoke_refund" });
    expect(await access(db, 7, 101, 41)).toBe(false);
    const enrollment = db.rows(lmsEnrollments).find((row: any) => row.orgId === 7);
    expect(enrollment.status).toBe("expired");
    expect(db.rows(purchases).find((row: any) => row.id === "purchase-a").status).toBe("refunded");
    expect(db.rows(lmsOrders)[0].status).toBe("refunded");
    // The other school's student is untouched.
    expect(await access(db, 8, 202, 51)).toBe(true);
    expect(db.rows(purchases).find((row: any) => row.id === "purchase-b").status).toBe("completed");
  });

  it("a partial refund keeps access", async () => {
    const db = await seed();
    const result = await applyCourse360SchoolPaymentReversal({ db, eventType: "refund.created", object: { object: "refund", charge: "ch_a" }, verifiedOrgId: 7, verifiedAccountId: "acct_schoolA", gateway: gatewayFor("acct_schoolA", { id: "ch_a", amount: 10000, amount_refunded: 2500, refunded: false, payment_intent: "pi_a" }) });
    expect(result).toMatchObject({ handled: true, action: "keep" });
    expect(await access(db, 7, 101, 41)).toBe(true);
  });

  it("a dispute suspends access and a won dispute restores it", async () => {
    const db = await seed();
    const charge = { id: "ch_a", amount: 10000, amount_refunded: 0, refunded: false, payment_intent: "pi_a" };
    await applyCourse360SchoolPaymentReversal({ db, eventType: "charge.dispute.created", object: { id: "dp_a", charge: "ch_a" }, verifiedOrgId: 7, verifiedAccountId: "acct_schoolA", gateway: gatewayFor("acct_schoolA", charge, { id: "dp_a", status: "needs_response" }) });
    expect(await access(db, 7, 101, 41)).toBe(false);
    expect(db.rows(purchases).find((row: any) => row.id === "purchase-a").status).toBe("disputed");
    await applyCourse360SchoolPaymentReversal({ db, eventType: "charge.dispute.closed", object: { id: "dp_a", charge: "ch_a" }, verifiedOrgId: 7, verifiedAccountId: "acct_schoolA", gateway: gatewayFor("acct_schoolA", charge, { id: "dp_a", status: "won" }) });
    expect(await access(db, 7, 101, 41)).toBe(true);
    expect(db.rows(purchases).find((row: any) => row.id === "purchase-a").status).toBe("completed");
  });

  it("a won dispute never undoes a refund", async () => {
    const db = await seed();
    await applyCourse360SchoolPaymentReversal({ db, eventType: "charge.refunded", object: { object: "charge", id: "ch_a" }, verifiedOrgId: 7, verifiedAccountId: "acct_schoolA", gateway: gatewayFor("acct_schoolA", { id: "ch_a", amount: 10000, amount_refunded: 10000, refunded: true, payment_intent: "pi_a" }) });
    await applyCourse360SchoolPaymentReversal({ db, eventType: "charge.dispute.closed", object: { id: "dp_a", charge: "ch_a" }, verifiedOrgId: 7, verifiedAccountId: "acct_schoolA", gateway: gatewayFor("acct_schoolA", { id: "ch_a", amount: 10000, amount_refunded: 10000, refunded: true, payment_intent: "pi_a" }, { id: "dp_a", status: "won" }) });
    expect(await access(db, 7, 101, 41)).toBe(false);
  });

  it("one school's account cannot reverse another school's purchase", async () => {
    const db = await seed();
    const result = await applyCourse360SchoolPaymentReversal({ db, eventType: "charge.refunded", object: { object: "charge", id: "ch_b" }, verifiedOrgId: 7, verifiedAccountId: "acct_schoolA", gateway: gatewayFor("acct_schoolA", { id: "ch_b", amount: 10000, amount_refunded: 10000, refunded: true, payment_intent: "pi_b" }) });
    expect(result.handled).toBe(false);
    expect(await access(db, 8, 202, 51)).toBe(true);
  });
});
