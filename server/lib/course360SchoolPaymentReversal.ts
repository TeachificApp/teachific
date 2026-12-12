import { voidAffiliateReferralForPurchase } from "./schoolAffiliateReferrals";
/**
 * Refunds and disputes on a school's own Stripe account (Connect or own gateway).
 *
 * Policy (applies to every school):
 * - A fully refunded charge removes the access that purchase granted.
 * - An open dispute (chargeback) suspends that access; a dispute the school wins,
 *   or an inquiry that closes without a chargeback, restores it; a lost dispute
 *   leaves it removed.
 * - A partial refund keeps access.
 * Access granted by anything else (a manual enrollment, another purchase) is untouched,
 * because only the entitlement sources recorded for this exact purchase change.
 */
import { and, eq } from "drizzle-orm";
import { digitalOrders, lmsOrders } from "../../drizzle/schema";
import { course360HostedCheckoutPurchases as purchases, type HostedGateway } from "./course360HostedCheckout";
import { course360EntitlementSources as sources, course360EntitlementTargets as targets } from "./course360HostedCheckoutTables";
import { projectHostedEntitlementTarget } from "./course360HostedCheckoutEntitlements";
import { stripeObjectId } from "./course360WebhookLifecycle";

export const COURSE360_REVERSAL_EVENTS = ["charge.refunded", "refund.created", "refund.updated", "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed"] as const;
/** Source and purchase states written here. Recurring renewals never overwrite them. */
export const COURSE360_REVERSED_STATUSES = ["refunded", "disputed"] as const;

export type ReversalAction = "revoke_refund" | "suspend_dispute" | "revoke_dispute_lost" | "restore" | "keep";

/** Decide what a reversal means for access, from the provider's current objects (never the event snapshot alone). */
export function course360ReversalAction(input: { eventType: string; charge: any; dispute?: any }): ReversalAction {
  const { charge, dispute } = input;
  if (input.eventType.startsWith("charge.dispute.")) {
    const status = String(dispute?.status ?? "");
    if (status === "won" || status === "warning_closed") return "restore";
    if (status === "lost") return "revoke_dispute_lost";
    return "suspend_dispute";
  }
  const amount = Number(charge?.amount ?? 0);
  const refunded = Number(charge?.amount_refunded ?? 0);
  if (charge?.refunded === true || (amount > 0 && refunded >= amount)) return "revoke_refund";
  return "keep";
}

function referencedChargeId(eventType: string, object: any): string | null {
  if (eventType === "charge.refunded") return object?.object === "charge" ? object.id ?? null : null;
  return stripeObjectId(object?.charge);
}

/**
 * Handles one verified reversal event for the verified school. Returns handled:false when the
 * charge does not belong to a Course360 school purchase on this account (nothing to change).
 */
export async function applyCourse360SchoolPaymentReversal(input: { db: any; eventType: string; object: any; verifiedOrgId: number; verifiedAccountId: string; gateway: HostedGateway }) {
  const { db, gateway, eventType, object } = input;
  if (gateway.accountId !== input.verifiedAccountId) throw new Error("Reversal verified account mismatch");
  const chargeId = referencedChargeId(eventType, object);
  if (!chargeId || !/^(ch|py)_/.test(chargeId)) return { handled: false as const };
  const charge: any = await gateway.stripe.charges.retrieve(chargeId, {}, gateway.requestOptions);
  const paymentIntentId = stripeObjectId(charge?.payment_intent);
  const dispute = eventType.startsWith("charge.dispute.") && typeof object?.id === "string"
    ? await gateway.stripe.disputes.retrieve(object.id, {}, gateway.requestOptions)
    : undefined;

  let matched: any[] = [];
  if (paymentIntentId) {
    matched = await db.select().from(purchases).where(and(eq(purchases.orgId, input.verifiedOrgId), eq(purchases.accountId, input.verifiedAccountId), eq(purchases.stripePaymentIntentId, paymentIntentId)));
  }
  const invoiceId = stripeObjectId(charge?.invoice);
  if (!matched.length && invoiceId) {
    const invoice: any = await gateway.stripe.invoices.retrieve(invoiceId, {}, gateway.requestOptions);
    const subscriptionId = stripeObjectId(invoice?.subscription);
    if (subscriptionId) matched = await db.select().from(purchases).where(and(eq(purchases.orgId, input.verifiedOrgId), eq(purchases.accountId, input.verifiedAccountId), eq(purchases.stripeSubscriptionId, subscriptionId)));
  }
  matched = matched.filter((row: any) => row.gateway === gateway.gateway);
  if (!matched.length) return { handled: false as const };

  const action = course360ReversalAction({ eventType, charge, dispute });
  if (action === "keep") return { handled: true as const, action, purchaseIds: matched.map((row: any) => row.id) };

  const restored: any[] = [];
  for (const candidate of matched) {
    const outcome = await db.transaction(async (tx: any) => {
      const [purchase] = await tx.select().from(purchases).where(and(eq(purchases.id, candidate.id), eq(purchases.orgId, input.verifiedOrgId))).for("update").limit(1);
      if (!purchase || purchase.accountId !== input.verifiedAccountId) throw new Error("Reversal purchase identity changed");
      if (!["completed", ...COURSE360_REVERSED_STATUSES].includes(purchase.status)) return null; // never paid: nothing was granted
      let sourceStatus: string; let purchaseStatus: string; let fromStatuses: string[];
      if (action === "restore") {
        // Only a dispute suspension is lifted; a refund stays final.
        if (purchase.status !== "disputed") return null;
        sourceStatus = "active"; purchaseStatus = "completed"; fromStatuses = ["disputed"];
      } else if (action === "suspend_dispute") {
        if (purchase.status === "refunded") return null;
        sourceStatus = "disputed"; purchaseStatus = "disputed"; fromStatuses = ["active", "expired"];
      } else {
        sourceStatus = "refunded"; purchaseStatus = "refunded"; fromStatuses = ["active", "expired", "disputed"];
      }
      const affected = (await tx.select().from(sources).where(and(eq(sources.purchaseId, purchase.id), eq(sources.orgId, purchase.orgId), eq(sources.userId, purchase.userId))))
        .filter((row: any) => fromStatuses.includes(row.status));
      affected.sort((a: any, b: any) => a.targetId.localeCompare(b.targetId) || a.id.localeCompare(b.id));
      for (const source of affected) {
        await tx.update(sources).set({ status: sourceStatus, updatedAt: new Date() }).where(and(eq(sources.id, source.id), eq(sources.purchaseId, purchase.id)));
      }
      const targetIds: string[] = [...new Set<string>(affected.map((row: any) => String(row.targetId)))];
      for (const targetId of targetIds) {
        const [target] = await tx.select().from(targets).where(eq(targets.id, targetId)).for("update").limit(1);
        if (!target || target.orgId !== purchase.orgId || target.userId !== purchase.userId) throw new Error("Reversal target identity mismatch");
        await projectHostedEntitlementTarget(tx, target);
      }
      await tx.update(purchases).set({ status: purchaseStatus }).where(and(eq(purchases.id, purchase.id), eq(purchases.orgId, purchase.orgId)));
      // Order history and emailed download links follow the same decision.
      const orderStatus = purchaseStatus === "completed" ? "completed" : "refunded";
      const tokenStatus = purchaseStatus === "completed" ? "paid" : "refunded";
      if (purchase.contentType === "course" && (purchase.stripePaymentIntentId || purchase.stripeSessionId)) {
        await tx.update(lmsOrders).set({ status: orderStatus }).where(and(eq(lmsOrders.orgId, purchase.orgId), eq(lmsOrders.userId, purchase.userId), purchase.stripePaymentIntentId ? eq(lmsOrders.stripePaymentIntentId, purchase.stripePaymentIntentId) : eq(lmsOrders.stripeSessionId, purchase.stripeSessionId)));
      }
      const refs = [purchase.stripePaymentIntentId, purchase.stripeSessionId, purchase.id].filter(Boolean);
      if (purchase.contentType === "download" && refs.length) {
        for (const ref of refs) await tx.update(digitalOrders).set({ status: tokenStatus }).where(and(eq(digitalOrders.orgId, purchase.orgId), eq(digitalOrders.productId, purchase.contentId), eq(digitalOrders.paymentRef, ref)));
      }
      return { purchase, restored: action === "restore", refunded: purchaseStatus === "refunded" };
    });
    if (outcome?.restored) restored.push(outcome.purchase);
    // A refunded sale earns no affiliate commission.
    if (outcome?.refunded) await voidAffiliateReferralForPurchase(db, `hosted:${outcome.purchase.id}`);
  }
  return { handled: true as const, action, purchaseIds: matched.map((row: any) => row.id), restored };
}
