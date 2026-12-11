import { dispatchCourse360ContinuationSchoolInbox } from "./lib/course360LaunchContinuationInbox";
import express from "express";
import type { Request, Response } from "express";
import { and, eq } from "drizzle-orm";
import { getDb } from "./db";
import { COURSE360_HOSTED_CHECKOUT_FAMILY, course360HostedCheckoutPurchases as purchases, validateHostedSession } from "./lib/course360HostedCheckout";
import { reconcileCourse360HostedSignedSession } from "./lib/course360HostedCheckoutReconciliation";
import { reconcileCourse360HostedRecurring } from "./lib/course360HostedCheckoutLifecycle";
import { course360ConnectWebhookSecret, resolveCourse360SchoolStripeEndpoint } from "./lib/course360SchoolStripeGateway";
import { course360SchoolStripeEndpoints as endpointRows } from "./lib/course360HostedCheckoutTables";
import { applyCourse360SchoolPaymentReversal, COURSE360_REVERSAL_EVENTS } from "./lib/course360SchoolPaymentReversal";
import { invoiceSubscriptionId, isCourse360StripeEvent, stripeObjectId } from "./lib/course360WebhookLifecycle";

export const COURSE360_SCHOOL_STRIPE_WEBHOOK_PATH = "/api/webhooks/stripe/school/:endpointId";
/** One platform-level Stripe Connect endpoint ("Events on connected accounts") for every Connect school. */
export const COURSE360_CONNECT_SCHOOL_STRIPE_WEBHOOK_PATH = "/api/webhooks/stripe/school-connect";
export const COURSE360_SCHOOL_STRIPE_EVENTS = [
  "checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired",
  "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "customer.subscription.paused", "customer.subscription.resumed",
  "invoice.paid", "invoice.payment_failed",
  "charge.refunded", "refund.created", "refund.updated", "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed",
] as const;

/** Separate from platform ingress. Must be mounted before global JSON parsing. No server starts here. */
export async function handleCourse360SchoolStripeWebhook(req: Request, res: Response) {
  const signature = req.headers["stripe-signature"];
  if (typeof signature !== "string" || !Buffer.isBuffer(req.body)) return res.status(400).json({ error: "Raw signed school webhook required" });
  let db: any; let endpoint: Awaited<ReturnType<typeof resolveCourse360SchoolStripeEndpoint>>;
  try {
    db = await getDb(); if (!db) throw new Error("School webhook database unavailable");
    endpoint = await resolveCourse360SchoolStripeEndpoint(db, req.params.endpointId);
  } catch { return res.status(503).json({ error: "Protected school webhook configuration unavailable" }); }
  let event: any;
  try {
    event = endpoint.gateway.stripe.webhooks.constructEvent(req.body, signature, endpoint.signingSecret);
    if (!isCourse360StripeEvent(event) || event.livemode !== endpoint.livemode) throw new Error("Invalid school event envelope or mode");
    if (endpoint.gateway.gateway === "connect") {
      if (event.account !== endpoint.gateway.accountId) throw new Error("Signed Connect account mismatch");
    } else if (event.account != null) throw new Error("Own-account endpoint cannot accept connected-account events");
  } catch { return res.status(400).json({ error: "Invalid school webhook signature or account binding" }); }
  return processCourse360SchoolStripeEvent(res, db, endpoint, req.params.endpointId, event);
}

/**
 * Shared Connect ingress. Stripe signs every connected-account event with the platform
 * Connect endpoint secret (COURSE360_CONNECT_WEBHOOK_SECRET); the school is then found
 * from the signed event.account, never from metadata.
 */
export async function handleCourse360ConnectSchoolStripeWebhook(req: Request, res: Response) {
  const signature = req.headers["stripe-signature"];
  if (typeof signature !== "string" || !Buffer.isBuffer(req.body)) return res.status(400).json({ error: "Raw signed school webhook required" });
  const secret = course360ConnectWebhookSecret();
  if (!secret) return res.status(503).json({ error: "Connect school webhook secret is not configured" });
  let unverified: any;
  try { unverified = JSON.parse(req.body.toString("utf8")); } catch { return res.status(400).json({ error: "Invalid school webhook payload" }); }
  const accountId = typeof unverified?.account === "string" ? unverified.account : null;
  if (!accountId || !/^acct_[A-Za-z0-9]+$/.test(accountId)) return res.status(200).json({ received: true, ignored: true });
  let db: any; let endpoint: Awaited<ReturnType<typeof resolveCourse360SchoolStripeEndpoint>>; let endpointId: string;
  try {
    db = await getDb(); if (!db) throw new Error("School webhook database unavailable");
    const rows = await db.select().from(endpointRows).where(and(eq(endpointRows.gateway, "connect"), eq(endpointRows.accountId, accountId), eq(endpointRows.livemode, Number(unverified.livemode === true)), eq(endpointRows.active, 1)));
    // A connected account that never registered for school checkout has nothing to reconcile.
    if (!rows.length) return res.status(200).json({ received: true, ignored: true });
    if (rows.length !== 1) throw new Error("Ambiguous Connect school registry");
    endpointId = rows[0].id;
    endpoint = await resolveCourse360SchoolStripeEndpoint(db, endpointId);
  } catch { return res.status(503).json({ error: "Protected school webhook configuration unavailable" }); }
  let event: any;
  try {
    event = endpoint.gateway.stripe.webhooks.constructEvent(req.body, signature, secret);
    if (!isCourse360StripeEvent(event) || event.livemode !== endpoint.livemode) throw new Error("Invalid school event envelope or mode");
    if (endpoint.gateway.gateway !== "connect" || event.account !== endpoint.gateway.accountId) throw new Error("Signed Connect account mismatch");
  } catch { return res.status(400).json({ error: "Invalid school webhook signature or account binding" }); }
  return processCourse360SchoolStripeEvent(res, db, endpoint, endpointId, event);
}

async function processCourse360SchoolStripeEvent(res: Response, db: any, endpoint: Awaited<ReturnType<typeof resolveCourse360SchoolStripeEndpoint>>, endpointId: string, event: any) {
  const verifiedAccountId = endpoint.gateway.gateway === "connect" ? event.account : endpoint.gateway.accountId;
  const object = event.data.object;
  try {
    if ((COURSE360_REVERSAL_EVENTS as readonly string[]).includes(event.type)) {
      const reversal = await applyCourse360SchoolPaymentReversal({ db, eventType: event.type, object, verifiedOrgId: endpoint.orgId, verifiedAccountId: verifiedAccountId!, gateway: endpoint.gateway });
      // A lifted dispute on a subscription purchase re-reads the subscription so renewals decide the cutoff again.
      for (const purchase of reversal.handled ? reversal.restored ?? [] : []) {
        if (purchase.stripeSubscriptionId) await reconcileCourse360HostedRecurring({ db, subscriptionId: purchase.stripeSubscriptionId, verifiedAccountId: verifiedAccountId!, verifiedOrgId: endpoint.orgId, livemode: endpoint.livemode, gateway: endpoint.gateway });
      }
      return res.status(200).json({ received: true, ignored: !reversal.handled, ...(reversal.handled ? { action: reversal.action } : {}) });
    }
    if (event.type.startsWith("checkout.session.")) {
      const continuation = await dispatchCourse360ContinuationSchoolInbox({db,event,verifiedOrgId:endpoint.orgId,verifiedAccountId:verifiedAccountId!,endpointId,verifiedLivemode:endpoint.livemode,gateway:endpoint.gateway});
      if(continuation.handled)return res.status(200).json({received:true,state:"completed",duplicate:continuation.duplicate});
      if (!COURSE360_SCHOOL_STRIPE_EVENTS.includes(event.type)) return res.status(200).json({ received: true, ignored: true });
      if (object.metadata?.type === "membership" || object.metadata?.membership_plan_id) throw new Error("Native membership Checkout requires an immutable server reservation adapter");
      if (object.metadata?.type !== COURSE360_HOSTED_CHECKOUT_FAMILY) return res.status(200).json({ received: true, ignored: true });
      const [purchase] = await db.select().from(purchases).where(and(eq(purchases.id, object.metadata.hosted_purchase_id), eq(purchases.orgId, endpoint.orgId))).limit(1);
      if (!purchase || purchase.accountId !== verifiedAccountId || purchase.gateway !== endpoint.gateway.gateway) throw new Error("School Checkout ledger/account identity mismatch");
      validateHostedSession(object, purchase, endpoint.gateway);
      if (event.type === "checkout.session.async_payment_failed") {
        // Failure never grants, never rolls a completed/overlapping grant back. Record deliberate pending state durably.
        await persistPending(db, purchase, "payment_failed");
        return res.status(200).json({ received: true, state: purchase.status === "completed" ? "completed" : "payment_failed" });
      }
      const result = await reconcileCourse360HostedSignedSession({ db, signedSession: object, verifiedAccountId, gateway: endpoint.gateway, verifiedLivemode: endpoint.livemode });
      if (!result.handled) throw new Error("School Checkout adapter did not handle family");
      if (!result.success) await persistPending(db, purchase, "pending_payment");
      return res.status(200).json({ received: true, state: result.success ? "completed" : "pending_payment" });
    }
    let subscriptionId: string | null = null;
    if (event.type.startsWith("customer.subscription.") && COURSE360_SCHOOL_STRIPE_EVENTS.includes(event.type)) subscriptionId = stripeObjectId(object);
    else if (["invoice.paid", "invoice.payment_failed"].includes(event.type)) subscriptionId = invoiceSubscriptionId(object);
    else return res.status(200).json({ received: true, ignored: true });
    if (!subscriptionId) return res.status(200).json({ received: true, ignored: true });
    const result = await reconcileCourse360HostedRecurring({ db, subscriptionId, verifiedAccountId, verifiedOrgId: endpoint.orgId, livemode: endpoint.livemode, gateway: endpoint.gateway });
    if (!result.handled && (object.metadata?.type === COURSE360_HOSTED_CHECKOUT_FAMILY || object.metadata?.hosted_purchase_id)) throw new Error("Hosted recurring binding unavailable; retry after Checkout");
    return res.status(200).json({ received: true, ignored: !result.handled });
  } catch (error) {
    console.error("[SchoolPayments] Retryable school webhook failure", event?.type, endpoint.orgId, (error as any)?.message ?? error);
    return res.status(500).json({ error: "School payment reconciliation must retry" });
  }
}
async function persistPending(db: any, purchase: any, status: string) {
  await db.transaction(async (tx: any) => {
    const [locked] = await tx.select().from(purchases).where(and(eq(purchases.id, purchase.id), eq(purchases.orgId, purchase.orgId))).for("update").limit(1);
    if (!locked) throw new Error("Pending purchase disappeared");
    if (locked.status !== "completed") await tx.update(purchases).set({ status }).where(and(eq(purchases.id, purchase.id), eq(purchases.orgId, purchase.orgId)));
  });
}
const router = express.Router();
router.post(COURSE360_CONNECT_SCHOOL_STRIPE_WEBHOOK_PATH, express.raw({ type: "application/json", limit: "2mb" }), handleCourse360ConnectSchoolStripeWebhook);
router.post(COURSE360_SCHOOL_STRIPE_WEBHOOK_PATH, express.raw({ type: "application/json", limit: "2mb" }), handleCourse360SchoolStripeWebhook);
export default router;
