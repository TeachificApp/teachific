import { and, eq } from "drizzle-orm";
import { course360HostedCheckoutPurchases as purchases } from "./course360HostedCheckout";
import { hasCourse360SourceEntitlement } from "./course360HostedCheckoutEntitlements";
import { assertCourse360LaunchSchoolCommerceHost } from "./course360LaunchSchoolCommerce";

/** Existing high-entropy order token is a capability, not a session or email proof.
 * Link only exact immutable payment references, never buyerEmail/merchant guesses.
 */
export async function course360LaunchSchoolCommerceTokenAccess(db: any, req: any, order: any, product: any, now = Date.now()) {
  if (!product || product.orgId !== order.orgId || order.status !== "paid") return false;
  await assertCourse360LaunchSchoolCommerceHost(db, req, product.orgId);
  const legacyActive = order.accessExpiresAt == null || Number.isFinite(new Date(order.accessExpiresAt).getTime()) && new Date(order.accessExpiresAt).getTime() > now;
  if (!order.paymentRef) return legacyActive; // Intentional old/manual token contract; never adopt into a paid source.
  const candidates: any[] = [];
  for (const column of [purchases.stripeSessionId, purchases.stripePaymentIntentId, purchases.id]) {
    candidates.push(...await db.select().from(purchases).where(and(eq(column, order.paymentRef), eq(purchases.orgId, order.orgId), eq(purchases.contentType, "download"), eq(purchases.contentId, product.id))));
  }
  const linked = [...new Map(candidates.map(row => [row.id, row])).values()];
  if (!linked.length) return legacyActive; // Preserve unadopted historical/manual capability, subject to its own expiry/count.
  if (linked.length !== 1 || linked[0].status !== "completed") return false;
  // Managed sources carry the fresh renewal/overlap cutoff. An immutable initial
  // order expiry is history, not a reason to strand a renewed paying learner.
  return hasCourse360SourceEntitlement(db, { orgId: order.orgId, userId: linked[0].userId, family: "download", resourceId: product.id }, now);
}
