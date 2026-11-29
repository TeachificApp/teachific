import { and, eq } from "drizzle-orm";
import { digitalBundles, digitalBundlePurchases, digitalProducts, organizations, orgMembers, users, coupons } from "../../drizzle/schema";
import { course360DigitalBundleReservations as reservations, course360DigitalBundleSlots as slots, type DigitalBundleReservation } from "./course360LaunchContinuationDigitalBundleTables";
import { COURSE360_DIGITAL_BUNDLE_FAMILY, readDigitalBundleSnapshot, digitalBundleMetadata } from "./course360LaunchContinuationDigitalBundleAuthority";
import { resolveCourse360SchoolStripeEndpoint } from "./course360SchoolStripeGateway";
import { recordHostedEntitlement } from "./course360HostedCheckoutEntitlements";
import type { HostedPurchase } from "./course360HostedCheckout";
import { requireCourse360LaunchSchoolCommerceLearner } from "./course360LaunchSchoolCommerce";
import { digitalBundleProviderRequest, digitalBundleProviderKey } from "./course360LaunchContinuationDigitalBundleProvider";

export type DigitalBundleVerifiedContext = { orgId: number; endpointId: string; accountId: string; gateway: "own_gateway" | "connect"; livemode: boolean };
const providerId = (value: any): string | null => typeof value === "string" ? value : value?.id ?? null;
function validateSession(session: any, row: DigitalBundleReservation, verified: DigitalBundleVerifiedContext) {
  const s = readDigitalBundleSnapshot(row); const metadata = digitalBundleMetadata(row);
  for (const [key, value] of Object.entries(metadata)) if (session.metadata?.[key] !== value) throw new Error("Digital bundle session immutable metadata mismatch");
  if (verified.orgId !== row.orgId || verified.endpointId !== row.endpointId || verified.gateway !== row.gateway || verified.accountId !== row.accountId || Number(verified.livemode) !== row.livemode || session.livemode !== verified.livemode || !session.id || row.stripeSessionId && row.stripeSessionId !== session.id || session.client_reference_id !== String(row.userId) || session.mode !== "payment" || providerId(session.subscription) || session.currency !== s.currency || session.amount_total !== s.amountMinor || !Number.isSafeInteger(session.amount_total)) throw new Error("Digital bundle session account/buyer/mode/amount binding mismatch");
  if (row.stripePaymentIntentId && providerId(session.payment_intent) !== row.stripePaymentIntentId) throw new Error("Digital bundle payment intent replacement mismatch");
  return session.status === "complete" && (session.payment_status === "paid" || s.amountMinor === 0 && session.payment_status === "no_payment_required");
}
/** Identity -> school -> membership -> slot -> reservation, consistent across producer and fulfillment. */
async function lockedReservation(tx: any, id: string) {
  const [discovery] = await tx.select().from(reservations).where(eq(reservations.id, id)).limit(1);
  if (!discovery) throw new Error("Digital bundle reservation missing; verified Inbox must retry");
  const [user] = await tx.select().from(users).where(eq(users.id, discovery.userId)).for("update").limit(1);
  const [school] = await tx.select().from(organizations).where(eq(organizations.id, discovery.orgId)).for("update").limit(1);
  const [member] = await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, discovery.orgId), eq(orgMembers.userId, discovery.userId))).for("update").limit(1);
  if (!user || !school?.isActive || !member) throw new Error("Digital bundle current buyer/school membership unavailable; recovery required");
  await tx.select().from(slots).where(eq(slots.id, discovery.slotId)).for("update").limit(1);
  const [row] = await tx.select().from(reservations).where(eq(reservations.id, id)).for("update").limit(1);
  if (!row || row.orgId !== discovery.orgId || row.userId !== discovery.userId || row.slotId !== discovery.slotId) throw new Error("Digital bundle reservation identity changed");
  return row as DigitalBundleReservation;
}
async function grant(tx: any, row: DigitalBundleReservation, session: any | null) {
  const s = readDigitalBundleSnapshot(row);
  const [bundle] = await tx.select().from(digitalBundles).where(and(eq(digitalBundles.id, row.bundleId), eq(digitalBundles.orgId, row.orgId))).for("update").limit(1);
  if (!bundle || !["published", "hidden", "private"].includes(bundle.status)) throw new Error("Digital bundle is no longer deliverable in its original school");
  // Immutable purchased items, not today's mutable bundle membership. Current exact-school item authority still required.
  for (const item of s.items) {
    const [product] = await tx.select().from(digitalProducts).where(and(eq(digitalProducts.id, item.productId), eq(digitalProducts.orgId, row.orgId))).for("update").limit(1);
    if (!product || !["published", "hidden", "private"].includes(product.visibility)) throw new Error("Digital bundle saved item is no longer deliverable in its original school");
  }
  if (row.status === "completed") {
    const [receipt] = await tx.select().from(digitalBundlePurchases).where(and(eq(digitalBundlePurchases.id, row.canonicalPurchaseId!), eq(digitalBundlePurchases.bundleId, row.bundleId), eq(digitalBundlePurchases.userId, row.userId))).limit(1);
    if (!receipt || receipt.stripeCheckoutSessionId !== row.stripeSessionId) throw new Error("Completed digital bundle receipt binding missing");
    return { handled: true as const, success: true, alreadyGranted: true, purchaseId: row.id };
  }
  const stripeSessionId = session?.id ?? null; const paymentIntentId = providerId(session?.payment_intent);
  // Distinct canonical digital_bundle_purchases receipt, never bundles/bundle_enrollments.
  const [receipt] = await tx.insert(digitalBundlePurchases).values({ userId: row.userId, bundleId: row.bundleId, stripeCheckoutSessionId: stripeSessionId }).$returningId();
  if (!Number.isSafeInteger(receipt?.id) || receipt.id <= 0) throw new Error("Canonical digital bundle purchase identity missing");
  const purchase: HostedPurchase = { id: row.id, orgId: row.orgId, userId: row.userId, contentType: "digital_bundle", contentId: row.bundleId, contentSlug: s.slug, gateway: row.gateway, accountId: row.accountId, stripeSessionId, stripePaymentIntentId: paymentIntentId, stripeSubscriptionId: null, pricingOptionId: null, pricingType: "one_time", unitPrice: s.discountPrice, seats: 1, currency: s.currency, trialDays: 0, zeroPaymentEligible: s.amountMinor === 0 ? 1 : 0, selectedBumpIds: null, amount: (s.amountMinor / 100).toFixed(2), status: "completed", createdAt: row.createdAt, completedAt: new Date() };
  for (const item of s.items) {
    const cutoff = item.accessDays == null || item.accessDays === 0 ? null : new Date(new Date(row.createdAt).getTime() + item.accessDays * 86400000);
    if (cutoff && (!Number.isFinite(cutoff.getTime()) || cutoff.getTime() > Date.UTC(2038, 0, 19, 3, 14, 7))) throw new Error("Digital bundle item duration exceeds finite schema boundary");
    // A unique source per reservation/item. Existing independent/manual purchases and other source grants are retained by the adapter.
    await recordHostedEntitlement(tx, purchase, "download", item.productId, cutoff, { stripePaymentIntentId: paymentIntentId });
  }
  if (s.promo) {
    const [coupon] = await tx.select().from(coupons).where(and(eq(coupons.id, s.promo.id), eq(coupons.orgId, row.orgId))).for("update").limit(1);
    if (!coupon) throw new Error("Reserved digital bundle coupon disappeared; recovery required");
    await tx.update(coupons).set({ usedCount: (coupon.usedCount ?? 0) + 1 }).where(and(eq(coupons.id, coupon.id), eq(coupons.orgId, row.orgId)));
  }
  await tx.update(reservations).set({ stripeSessionId, stripePaymentIntentId: paymentIntentId, canonicalPurchaseId: receipt.id, status: "completed", completedAt: new Date() }).where(eq(reservations.id, row.id));
  return { handled: true as const, success: true, alreadyGranted: false, purchaseId: row.id };
}

/** Integrator supplies the NORMAL signature-verified, endpoint/account/mode-bound Inbox transaction.
 * No self-started nested transaction: failures roll back receipt/sources/state AND keep Inbox retryable.
 * Return/metadata/email are not payment proof. Current provider reads occur under purchase serialization.
 */
export async function dispatchCourse360DigitalBundleVerifiedEvent(input: { tx: any; event: any; verified: DigitalBundleVerifiedContext }) {
  const { tx, event, verified } = input; const object = event.data?.object;
  if (!event.type?.startsWith("checkout.session.")) return { handled: false as const };
  const bySession = object?.id ? await tx.select().from(reservations).where(and(eq(reservations.stripeSessionId, object.id), eq(reservations.accountId, verified.accountId), eq(reservations.livemode, Number(verified.livemode)))) : [];
  if (!bySession.length && object?.metadata?.type !== COURSE360_DIGITAL_BUNDLE_FAMILY) return { handled: false as const };
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired"].includes(event.type)) throw new Error("Unsupported digital bundle checkout lifecycle event");
  if (typeof event.livemode !== "boolean" || event.livemode !== verified.livemode || verified.gateway === "connect" && event.account !== verified.accountId || verified.gateway === "own_gateway" && event.account != null) throw new Error("Digital bundle verified event envelope mismatch");
  if (bySession.length > 1) throw new Error("Ambiguous digital bundle session identity");
  const id = bySession[0]?.id ?? object.metadata?.digital_bundle_reservation_id;
  const row = await lockedReservation(tx, id);
  if (row.gateway === "free") throw new Error("Provider event cannot fulfill a genuine free reservation");
  validateSession(object, row, verified);
  const endpoint = await resolveCourse360SchoolStripeEndpoint(tx, row.endpointId!);
  if (endpoint.orgId !== verified.orgId || endpoint.gateway.accountId !== verified.accountId || endpoint.gateway.gateway !== verified.gateway || endpoint.livemode !== verified.livemode) throw new Error("Digital bundle verified original registry mismatch");
  if (!row.stripeSessionId) {
    // Copied metadata in another session is not reservation proof. Recover ONLY the exact recently-created idempotent request.
    // Beyond provider idempotency retention, require reviewed reconciliation rather than risk creating a replacement session.
    if (Date.now() - new Date(row.createdAt).getTime() >= 23 * 60 * 60 * 1000) throw new Error("Old unbound digital bundle session needs reviewed exact-provider reconciliation");
    const original = await endpoint.gateway.stripe.checkout.sessions.create(digitalBundleProviderRequest(row), { ...endpoint.gateway.requestOptions, idempotencyKey: digitalBundleProviderKey(row) });
    if (original.id !== object.id || original.livemode !== verified.livemode) throw new Error("Unbound digital bundle session does not match original provider idempotent request");
  }
  const session = await endpoint.gateway.stripe.checkout.sessions.retrieve(object.id, { expand: ["payment_intent"] }, endpoint.gateway.requestOptions);
  const paid = validateSession(session, row, verified);
  if (session.id !== object.id || providerId(object.payment_intent) !== providerId(session.payment_intent) || providerId(object.customer) !== providerId(session.customer)) throw new Error("Digital bundle signed/current session identity mismatch");
  if (paid) {
    if (readDigitalBundleSnapshot(row).amountMinor > 0) {
      const intent = typeof session.payment_intent === "object" ? session.payment_intent : await endpoint.gateway.stripe.paymentIntents.retrieve(session.payment_intent, {}, endpoint.gateway.requestOptions);
      if (!intent || intent.id !== providerId(session.payment_intent) || intent.status !== "succeeded" || intent.amount !== session.amount_total || intent.amount_received !== session.amount_total || intent.currency !== session.currency || intent.livemode !== verified.livemode) throw new Error("Digital bundle current paid intent mismatch");
    }
    return grant(tx, row, session);
  }
  if (row.status !== "completed") await tx.update(reservations).set({ stripeSessionId: session.id, status: session.status === "expired" ? "expired" : "pending_payment" }).where(eq(reservations.id, row.id));
  // Delayed failure/expiry never reverses completed or overlapping independent access. Refund/dispute untouched.
  return { handled: true as const, success: row.status === "completed", alreadyGranted: row.status === "completed", purchaseId: row.id };
}
export async function fulfillCourse360DigitalBundleFree(db: any, id: string, ctx: any) {
  return db.transaction(async (tx: any) => {
    const row = await lockedReservation(tx, id); const s = readDigitalBundleSnapshot(row);
    await requireCourse360LaunchSchoolCommerceLearner(tx, ctx, row.orgId);
    if (ctx.user.id !== row.userId || row.gateway !== "free" || row.accountId !== `school:${row.orgId}` || row.endpointId != null || row.stripeSessionId != null || s.grossMinor !== 0 || s.amountMinor !== 0 || s.promo) throw new Error("Ineligible genuine free digital bundle reservation");
    return grant(tx, row, null);
  });
}
