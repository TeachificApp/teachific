import { and, eq } from "drizzle-orm";
import type Stripe from "stripe";
import { users, organizations, userActivityLogs } from "../../drizzle/schema";
import { course360GuestPurchases as purchases } from "./course360LaunchContinuationGuestTables";
import { guestSpec, guestMetadata } from "./course360LaunchContinuationGuestCheckout";
import { resolveCourse360SchoolStripeEndpoint } from "./course360SchoolStripeGateway";

/** Protected application-native support seam, not a public route. A normal
 * persisted platform operator can retry ONLY the exact unexpired reservation's
 * original Checkout idempotency key; never switched merchants/new prices/users.
 * Already settled records are not charged/reopened. No refund/dispute handling. */
export async function recoverCourse360GuestCheckout(db: any, actorUserId: number, purchaseId: string) {
  const [actor] = await db.select().from(users).where(eq(users.id, actorUserId)).limit(1);
  if (!actor || !["site_owner", "site_admin"].includes(actor.role)) throw new Error("Authenticated platform recovery administrator required");
  const [hint] = await db.select().from(purchases).where(eq(purchases.id, purchaseId)).limit(1);
  if (!hint || !hint.endpointId || !["reserved", "open"].includes(hint.state) || hint.checkoutExpiresAt <= new Date()) throw new Error("Exact unexpired pending guest reservation required; no replacement charge");
  const endpoint = await resolveCourse360SchoolStripeEndpoint(db, hint.endpointId);
  if (endpoint.orgId !== hint.orgId || endpoint.livemode !== (hint.livemode === 1) || endpoint.gateway.accountId !== hint.accountId || endpoint.gateway.gateway !== hint.gateway) throw new Error("Original guest merchant continuity required");
  const spec = guestSpec(hint), metadata = guestMetadata(hint);
  const params: NonNullable<Parameters<Stripe["checkout"]["sessions"]["create"]>[0]> = { mode: "payment", client_reference_id: hint.id, customer_email: hint.recipientEmail, metadata, expires_at: Math.floor(hint.checkoutExpiresAt.getTime() / 1000),
    success_url: `${spec.baseUrl}/guest-purchase/pending?school=${hint.orgId}`, cancel_url: `${spec.baseUrl}/checkout/${hint.contentType}/${encodeURIComponent(hint.contentSlug)}`,
    line_items: spec.items.map(item => ({ price_data: { currency: item.currency, product_data: { name: item.title }, unit_amount: item.amountMinor }, quantity: 1 })),
    payment_intent_data: { metadata, ...(spec.feeMinor ? { application_fee_amount: spec.feeMinor } : {}) } };
  // Authority/current reservation checks precede provider retry and are audited.
  await db.transaction(async (tx: any) => {
    const [currentActor] = await tx.select().from(users).where(eq(users.id, actor.id)).for("update").limit(1);
    const [school] = await tx.select().from(organizations).where(eq(organizations.id, hint.orgId)).for("update").limit(1);
    const [p] = await tx.select().from(purchases).where(eq(purchases.id, purchaseId)).for("update").limit(1);
    if (!currentActor || !["site_owner", "site_admin"].includes(currentActor.role) || !school?.isActive || !p || p.specHash !== hint.specHash || p.accountId !== hint.accountId || p.endpointId !== hint.endpointId || !["reserved", "open"].includes(p.state) || p.checkoutExpiresAt <= new Date()) throw new Error("Recovery authority or reservation changed");
    await tx.insert(userActivityLogs).values({ userId: actor.id, eventType: "course360_guest_checkout_recovery", description: "Authorized exact original-merchant idempotent pending Checkout retry", metadata: { purchaseId: p.id, orgId: p.orgId } });
  });
  const session = await endpoint.gateway.stripe.checkout.sessions.create(params, { ...endpoint.gateway.requestOptions, idempotencyKey: `course360-guest:${hint.id}` });
  if (!session.id || !session.url || session.livemode !== endpoint.livemode || session.mode !== "payment" || hint.sessionId && hint.sessionId !== session.id) throw new Error("Recovered guest Checkout identity mismatch");
  await db.transaction(async (tx: any) => {
    const [p] = await tx.select().from(purchases).where(eq(purchases.id, purchaseId)).for("update").limit(1);
    if (!p || p.accountId !== hint.accountId || p.specHash !== hint.specHash || p.sessionId && p.sessionId !== session.id) throw new Error("Recovered reservation changed");
    await tx.update(purchases).set({ sessionId: session.id, sessionUrl: session.url, ...(p.state === "reserved" ? { state: "open" } : {}) }).where(and(eq(purchases.id, p.id), eq(purchases.accountId, hint.accountId)));
  });
  return { purchaseId: hint.id, sessionId: session.id, checkoutUrl: session.url, requiresSignedInbox: true as const };
}
