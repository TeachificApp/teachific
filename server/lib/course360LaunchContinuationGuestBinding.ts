import type Stripe from "stripe";
import type { Course360GuestPurchase } from "./course360LaunchContinuationGuestTables";
import { guestMetadata, guestSpec } from "./course360LaunchContinuationGuestCheckout";

/** Reconstruct ONLY the persisted original producer request. No current catalog,
 * browser values, new expiry, merchant fallback, or replacement idempotency key.
 * The existing support recovery export also changes authority/audit/binding state,
 * so it must not be invoked by a payment event. */
export function course360GuestOriginalProviderRequest(p: Course360GuestPurchase): NonNullable<Parameters<Stripe["checkout"]["sessions"]["create"]>[0]> {
  const spec = guestSpec(p), metadata = guestMetadata(p);
  return { mode: "payment", client_reference_id: p.id, customer_email: p.recipientEmail, metadata, expires_at: Math.floor(p.checkoutExpiresAt.getTime() / 1000),
    success_url: `${spec.baseUrl}/guest-purchase/pending?school=${p.orgId}`, cancel_url: `${spec.baseUrl}/checkout/${p.contentType}/${encodeURIComponent(p.contentSlug)}`,
    line_items: spec.items.map(item => ({ price_data: { currency: item.currency, product_data: { name: item.title }, unit_amount: item.amountMinor }, quantity: 1 })),
    payment_intent_data: { metadata, ...(spec.feeMinor ? { application_fee_amount: spec.feeMinor } : {}) } };
}
export const course360GuestOriginalProviderKey = (p: Course360GuestPurchase) => `course360-guest:${p.id}`;

/** Fail before any create retry outside a conservative provider-idempotency
 * retention window. Also deny malformed/future reservation clocks. Never refresh
 * the original Checkout expiry or create a replacement charge for reconciliation. */
export function assertCourse360GuestBindingRecoveryWindow(p: Course360GuestPurchase, now = Date.now()) {
  const age = now - p.createdAt.getTime();
  if (!Number.isFinite(age) || age < 0 || age >= 23 * 60 * 60 * 1000) throw new Error("Old or invalid unbound guest session needs reviewed exact-provider reconciliation; no replacement charge");
}
