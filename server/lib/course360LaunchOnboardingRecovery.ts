import { and, eq } from "drizzle-orm";
import type Stripe from "stripe";
import { userActivityLogs, users } from "../../drizzle/schema";
import { getCourse360PaymentDb, getCourse360PaymentVerifiedIdentity, currentCourse360PaymentTransaction } from "./course360PaymentLedger";
import { course360PaymentCheckouts, course360PaymentSlots } from "./course360PaymentTables";
import { deliverCourse360LaunchOnboardingSession } from "./course360LaunchOnboarding";
import { stripeObjectId } from "./course360WebhookLifecycle";

/** Server-only hook: caller must first resolve its authenticated session to actorUserId.
 * Re-check persisted platform role; no email, host or browser role conveys authority.
 * No route, scheduler, provider mutation, blind replay or production invocation is installed here.
 */
async function recoveryIdentity(actorUserId: number, stripe: Stripe) {
  if (currentCourse360PaymentTransaction()) throw new Error("Recovery requires a standalone support operation");
  if (!Number.isSafeInteger(actorUserId) || actorUserId <= 0) throw new Error("Authenticated platform recovery actor required");
  const db = await getCourse360PaymentDb();
  const [actor] = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, actorUserId)).limit(1);
  if (!actor || !["site_owner", "site_admin"].includes(actor.role)) throw new Error("Platform recovery administrator required");
  const identity = getCourse360PaymentVerifiedIdentity();
  const account = await stripe.accounts.retrieve(null, {}, { timeout: 12000, maxNetworkRetries: 0 });
  if (account.id !== identity.accountId) throw new Error("Recovery provider account mismatch");
  return { db, identity };
}
async function boundSession(actorUserId: number, reservationId: string, sessionId: string, stripe: Stripe) {
  const { db, identity } = await recoveryIdentity(actorUserId, stripe);
  const [record] = await db.select().from(course360PaymentCheckouts).where(eq(course360PaymentCheckouts.id, reservationId)).limit(1);
  if (!record || record.accountId !== identity.accountId || record.livemode !== identity.livemode || (record.sessionId && record.sessionId !== sessionId))
    throw new Error("Recovery reservation account/session mismatch");
  const session = await stripe.checkout.sessions.retrieve(sessionId, {}, { timeout: 12000, maxNetworkRetries: 0 });
  const spec = JSON.parse(record.spec);
  if (session.id !== sessionId || session.livemode !== identity.livemode || session.mode !== "subscription" || session.metadata?.payment_reservation_id !== record.id
    || session.metadata?.type !== spec.metadata?.type || session.metadata?.interval !== record.interval
    || Object.entries(spec.metadata ?? {}).some(([key, value]) => session.metadata?.[key] !== value)
    || (record.orgId && session.metadata?.org_id !== String(record.orgId)) || (record.userId && session.metadata?.user_id !== String(record.userId))
    || (record.customerId && stripeObjectId(session.customer) !== record.customerId)
    || (record.subscriptionId && stripeObjectId(session.subscription) !== record.subscriptionId))
    throw new Error("Recovery provider immutable identity mismatch");
  return { db, record, session };
}
/** Read-only diagnosis. Supplying an operator-found session is safe only through exact immutable reservation binding. */
export async function inspectCourse360LaunchOnboardingRecovery(input: { actorUserId: number; reservationId: string; sessionId: string }, stripe: Stripe) {
  const { record, session } = await boundSession(input.actorUserId, input.reservationId, input.sessionId, stripe);
  return { reservationId: record.id, state: record.state, providerStatus: session.status,
    nextAction: session.status === "expired" && record.state !== "completed" ? "confirm_expiration" as const
      : session.status === "complete" ? "retrieve_verified_event_then_normal_inbox" as const : "retain_reservation" as const };
}
/** Only a freshly provider-confirmed expired session may release its exact slot. Trial history is NEVER reset. */
export async function expireCourse360LaunchOnboardingReservation(input: { actorUserId: number; reservationId: string; sessionId: string }, stripe: Stripe): Promise<void> {
  const { db, record, session } = await boundSession(input.actorUserId, input.reservationId, input.sessionId, stripe);
  if (session.status !== "expired" || session.subscription || record.state === "completed") throw new Error("Recovery cannot expire a completed or potentially paid checkout");
  await db.transaction(async tx => {
    const [actor] = await tx.select().from(users).where(eq(users.id, input.actorUserId)).for("update").limit(1);
    if (!actor || !["site_owner", "site_admin"].includes(actor.role)) throw new Error("Recovery authority changed");
    const [slot] = await tx.select().from(course360PaymentSlots).where(eq(course360PaymentSlots.id, record.slotId)).for("update").limit(1);
    const [fresh] = await tx.select().from(course360PaymentCheckouts).where(eq(course360PaymentCheckouts.id, record.id)).for("update").limit(1);
    if (!fresh || slot?.reservationId !== record.id || !["reserved", "open", "expired"].includes(fresh.state) || fresh.subscriptionId || (fresh.sessionId && fresh.sessionId !== session.id))
      throw new Error("Recovery reservation changed; retain current grants");
    await tx.update(course360PaymentCheckouts).set({ state: "expired", sessionId: session.id, sessionUrl: null })
      .where(and(eq(course360PaymentCheckouts.id, fresh.id), eq(course360PaymentCheckouts.state, fresh.state)));
    await tx.insert(userActivityLogs).values({ userId: actor.id, eventType: "course360_checkout_recovery", description: "Confirmed exact-provider expired checkout; trial history retained", metadata: { reservationId: fresh.id, sessionId: session.id } });
  });
}
/** Audited, exact-provider resend of an already-committed pending message, never a password reset for existing identities. */
export async function retryCourse360LaunchOnboardingRecovery(input: { actorUserId: number; reservationId: string; sessionId: string }, stripe: Stripe): Promise<void> {
  const { db, record, session } = await boundSession(input.actorUserId, input.reservationId, input.sessionId, stripe);
  if (record.state !== "completed" || session.status !== "complete" || stripeObjectId(session.subscription) !== record.subscriptionId) throw new Error("Recovery needs committed matching provisioning");
  await db.insert(userActivityLogs).values({ userId: input.actorUserId, eventType: "course360_onboarding_retry", description: "Authorized retry of committed exact-provider onboarding", metadata: { reservationId: record.id, sessionId: session.id } });
  await deliverCourse360LaunchOnboardingSession(session.id);
}
/** Authenticated provider read seam for a future reviewed Inbox replay route. Never dispatches or fabricates an event. */
export async function retrieveCourse360LaunchOnboardingRecoveryEvent(input: { actorUserId: number; eventId: string }, stripe: Stripe): Promise<Stripe.Event> {
  const { identity } = await recoveryIdentity(input.actorUserId, stripe);
  const event = await stripe.events.retrieve(input.eventId, {}, { timeout: 12000, maxNetworkRetries: 0 });
  if (event.id !== input.eventId || event.account || event.livemode !== identity.livemode) throw new Error("Recovery event provider identity mismatch");
  return event; // Integrator MUST route through the normal durable Inbox dispatcher/current-state checks.
}
