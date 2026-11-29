import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import type Stripe from "stripe";
import bcrypt from "bcryptjs";
import { organizations, orgMembers, users, userEmailAliases, orderBumpConversions } from "../../drizzle/schema";
import { course360GuestPurchases as purchases, course360GuestProofs as proofs, course360GuestJobs as jobs, course360GuestIdentityLocks as identityLocks, type Course360GuestPurchase } from "./course360LaunchContinuationGuestTables";
import { guestHash, guestEmail, guestSpec, guestMetadata, guestOwnedItem, queueGuestJob, COURSE360_GUEST_FAMILY } from "./course360LaunchContinuationGuestCheckout";
import { course360HostedCheckoutPurchases as hosted, type HostedGateway, type HostedPurchase } from "./course360HostedCheckout";
import { course360EntitlementSources as sources } from "./course360HostedCheckoutTables";
import { recordHostedEntitlement, hostedSourceAccess } from "./course360HostedCheckoutEntitlements";
import { resolveCourse360SchoolStripeEndpoint } from "./course360SchoolStripeGateway";
import { course360AuthAffected, isCourse360MailboxPending } from "./course360LaunchAuth";
import { assertCourse360LaunchSchoolCommerceHost } from "./course360LaunchSchoolCommerce";
import { sendEmailViaOrg } from "../_core/email";
import { assertCourse360GuestBindingRecoveryWindow, course360GuestOriginalProviderKey, course360GuestOriginalProviderRequest } from "./course360LaunchContinuationGuestBinding";

function invalid(): never { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This purchase link is invalid, expired or already used. Request a fresh mailbox link or contact the school for recovery." }); }
const recipientHash = (p: Course360GuestPurchase) => guestHash(JSON.stringify([p.orgId, p.recipientEmail, p.id]));
function rawHash(raw: string) { if (!/^c360gp1\.[a-f0-9]{64}$/.test(raw)) invalid(); return guestHash(`recipient_accept:${raw}`); }
function cutoffLive(p: Course360GuestPurchase, now: number) { return guestSpec(p).items.every(item => !item.cutoff || new Date(item.cutoff).getTime() > now); }
function claimable(p: Course360GuestPurchase, now = Date.now()) {
  if (p.claimExpiresAt.getTime() <= now || !cutoffLive(p, now) || !["paid_pending_proof", "accepted", "fulfilled"].includes(p.state) || !p.paidAt) invalid();
}
async function purchase(db: any, id: string, lock = false): Promise<Course360GuestPurchase> {
  let query = db.select().from(purchases).where(eq(purchases.id, id)).limit(1); if (lock) query = query.for("update");
  const [p] = await query; if (!p) invalid(); guestSpec(p); return p;
}
async function proofCandidate(db: any, raw: string) {
  const tokenHash = rawHash(raw), [proof] = await db.select().from(proofs).where(eq(proofs.tokenHash, tokenHash)).limit(1);
  if (!proof) invalid(); return { proof, p: await purchase(db, proof.purchaseId), tokenHash };
}
function assertProof(proof: typeof proofs.$inferSelect, p: Course360GuestPurchase, allowUsed = false) {
  if (proof.purpose !== "recipient_accept" || proof.purchaseId !== p.id || proof.specHash !== p.specHash || proof.recipientHash !== recipientHash(p) || proof.expiresAt.getTime() <= Date.now() || (proof.usedAt && !allowUsed)) invalid();
  claimable(p);
}

/** Internal ONLY: normal durable Inbox dispatcher calls after raw-body signature,
 * endpoint/account/mode verification and durable event claiming. Never wire to a
 * browser procedure, redirect confirmation or arbitrary HTTP JSON endpoint. */
export type Course360GuestSignedInboxInput = {
  db: any; event: Stripe.Event; verifiedOrgId: number; verifiedAccountId: string;
  endpointId: string; verifiedLivemode: boolean; gateway: HostedGateway;
};
function validateSession(session: Stripe.Checkout.Session, p: Course360GuestPurchase) {
  if (!session.id || session.client_reference_id !== p.id || session.mode !== "payment" || session.livemode !== (p.livemode === 1) || session.currency !== p.currency || session.amount_total !== p.amountMinor || (p.sessionId && p.sessionId !== session.id) || (session.customer_email && guestEmail(session.customer_email) !== p.recipientEmail) || (session.customer_details?.email && guestEmail(session.customer_details.email) !== p.recipientEmail) || session.subscription || session.expires_at !== Math.floor(p.checkoutExpiresAt.getTime() / 1000)) throw new Error("Guest signed session commercial identity mismatch");
  for (const [key, value] of Object.entries(guestMetadata(p))) if (session.metadata?.[key] !== value) throw new Error("Guest signed metadata mismatch");
}
const objectId = (value: unknown): string | null => typeof value === "string" ? value : value && typeof value === "object" && "id" in value && typeof value.id === "string" ? value.id : null;
export async function dispatchCourse360GuestSignedInbox(input: Course360GuestSignedInboxInput) {
  const { db, event } = input;
  const signed = event.data.object as Stripe.Checkout.Session;
  if (signed.metadata?.type !== COURSE360_GUEST_FAMILY) return { handled: false as const };
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired"].includes(event.type)) return { handled: false as const };
  if (!event.id || event.livemode !== input.verifiedLivemode || (input.gateway.gateway === "connect" ? event.account !== input.verifiedAccountId : event.account != null)) throw new Error("Guest verified event envelope mismatch");
  return db.transaction(async (tx: any) => {
    // Serialize absent-binding recovery, fresh settlement and durable adoption in
    // this same purchase/outer Inbox transaction. Metadata alone is not origin proof.
    const current = await purchase(tx, signed.metadata!.guest_purchase_id ?? "", true), p = current;
    if (p.orgId !== input.verifiedOrgId || p.accountId !== input.verifiedAccountId || p.endpointId !== input.endpointId || p.livemode !== Number(input.verifiedLivemode) || p.gateway !== input.gateway.gateway || input.gateway.accountId !== p.accountId) throw new Error("Guest verified Inbox endpoint mismatch");
    validateSession(signed, p);
    // Read the immutable original merchant, never follow a switched school gateway.
    const registered = await resolveCourse360SchoolStripeEndpoint(tx, p.endpointId!);
    if (registered.orgId !== p.orgId || registered.livemode !== input.verifiedLivemode || registered.gateway.accountId !== p.accountId || registered.gateway.gateway !== p.gateway) throw new Error("Guest original merchant continuity unavailable");
    let originalId: string | null = null;
    if (!p.sessionId) {
      assertCourse360GuestBindingRecoveryWindow(p);
      const original = await registered.gateway.stripe.checkout.sessions.create(course360GuestOriginalProviderRequest(p), { ...registered.gateway.requestOptions, idempotencyKey: course360GuestOriginalProviderKey(p) });
      validateSession(original, p);
      if (original.id !== signed.id) throw new Error("Unbound guest session does not match original provider idempotent request");
      originalId = original.id;
    }
    const fresh = await registered.gateway.stripe.checkout.sessions.retrieve(signed.id, { expand: ["payment_intent"] }, registered.gateway.requestOptions);
    validateSession(fresh, p);
    if (fresh.id !== signed.id || originalId && fresh.id !== originalId || objectId(fresh.customer) !== objectId(signed.customer) || objectId(fresh.payment_intent) !== objectId(signed.payment_intent)) throw new Error("Guest signed/fresh customer or payment intent mismatch");
    const intent = fresh.payment_intent;
    if (fresh.payment_status === "paid" && (!intent || typeof intent === "string" || intent.status !== "succeeded" || intent.amount_received !== p.amountMinor || intent.currency !== p.currency || intent.livemode !== input.verifiedLivemode || intent.application_fee_amount !== (guestSpec(p).feeMinor || null))) throw new Error("Guest payment intent settlement mismatch");
    if (fresh.payment_status === "paid" && intent && typeof intent !== "string") {
      for (const [key, value] of Object.entries(guestMetadata(p))) if (intent.metadata?.[key] !== value) throw new Error("Guest settled payment intent reservation mismatch");
    }
    if (["paid_pending_proof", "accepted", "fulfilled"].includes(current.state)) return { handled: true as const, state: current.state };
    if(event.type === "checkout.session.expired" && fresh.status === "expired") {
      await tx.update(purchases).set({state:"expired"}).where(eq(purchases.id,p.id));
      return {handled:true as const,state:"expired"};
    }
    if (fresh.status !== "complete" || fresh.payment_status !== "paid") {
      // Delayed failure never rolls back durable paid/accepted state.
      if (event.type === "checkout.session.async_payment_failed") await tx.update(purchases).set({ state: "payment_failed" }).where(eq(purchases.id, p.id));
      return { handled: true as const, state: "pending_payment" };
    }
    const paidAt = new Date();
    await tx.update(purchases).set({ state: "paid_pending_proof", paidAt, sessionId: fresh.id, paymentIntentId: objectId(fresh.payment_intent) }).where(eq(purchases.id, p.id));
    await queueGuestJob(tx, p.id, "proof", paidAt);
    return { handled: true as const, state: "paid_pending_proof" };
  });
}

/** GET review does not consume a token, create users, authenticate or grant access. */
export async function reviewCourse360GuestPurchase(db: any, req: any, raw: string, actorId?: number) {
  const { proof, p } = await proofCandidate(db, raw); assertProof(proof, p, true);
  const school = await assertCourse360LaunchSchoolCommerceHost(db, req, p.orgId);
  if (proof.usedAt && !(actorId && actorId === p.acceptedUserId)) invalid();
  const found = await db.select().from(users).where(eq(users.email, p.recipientEmail));
  const aliases = await db.select().from(userEmailAliases).where(eq(userEmailAliases.email, p.recipientEmail));
  const existing = found.length > 0 || aliases.length > 0;
  return { purchaseId: p.id, orgId: p.orgId, schoolName: school.name, recipientEmail: p.recipientEmail,
    items: guestSpec(p).items.map(item => ({ title: item.title, family: item.family, amountMinor: item.amountMinor, cutoff: item.cutoff })), amountMinor: p.amountMinor, currency: p.currency,
    expiresAt: proof.expiresAt.getTime(), state: p.state, action: existing ? "sign_in_and_accept" as const : "setup_and_accept" as const,
    changesExistingCredentials: false as const, automaticallySignsIn: false as const, mergesSchools: false as const };
}
export type GuestAcceptance = { token: string; acceptPurchase: boolean; name?: string; password?: string; actorId?: number };
/** A new password is permitted only for a genuinely new identity after mailbox
 * proof; existing identities require their own currently verified session + consent. */
export async function acceptCourse360GuestPurchase(db: any, req: any, input: GuestAcceptance) {
  if (!input.acceptPurchase) throw new TRPCError({ code: "BAD_REQUEST", message: "Explicitly accept this purchase and school membership to continue." });
  const hint = await proofCandidate(db, input.token);
  const password = input.password;
  if (!input.actorId && (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password, "utf8") > 72)) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a password of at least 12 characters and at most 72 UTF-8 bytes." });
  if (input.actorId && password !== undefined) throw new TRPCError({ code: "BAD_REQUEST", message: "Existing account credentials must not change when accepting a purchase." });
  const passwordHash = !input.actorId ? await bcrypt.hash(password!, 12) : null;
  return db.transaction(async (tx: any) => {
    // Email lock only prevents duplicate participating guest creation. Lookup is
    // discovery, never proof or permission to modify an existing identity.
    const lockId = guestHash(`guest-identity:${hint.p.recipientEmail}`);
    await tx.insert(identityLocks).values({ id: lockId }).onDuplicateKeyUpdate({ set: { id: lockId } });
    await tx.select().from(identityLocks).where(eq(identityLocks.id, lockId)).for("update").limit(1);
    let user: typeof users.$inferSelect | undefined;
    if (input.actorId) {
      [user] = await tx.select().from(users).where(eq(users.id, input.actorId)).for("update").limit(1);
      if (!user || !user.emailVerified || guestEmail(user.email ?? "") !== hint.p.recipientEmail || await isCourse360MailboxPending(user.id, tx)) throw new TRPCError({ code: "FORBIDDEN", message: "Sign in as the verified purchase recipient. Existing credentials and other schools are unchanged." });
    }
    if (!user) {
      // Validate the discovery proof before doing any work; final locked proof
      // below remains the only consumption authority. All new writes roll back.
      assertProof(hint.proof, hint.p);
      const existing = await tx.select().from(users).where(eq(users.email, hint.p.recipientEmail)).for("update");
      const aliases = await tx.select().from(userEmailAliases).where(eq(userEmailAliases.email, hint.p.recipientEmail)).for("update");
      if (existing.length || aliases.length) throw new TRPCError({ code: "CONFLICT", message: "This mailbox now belongs to an existing identity. Sign in and explicitly accept; its password will not change." });
      const openId = `c360guest:${randomUUID()}`;
      const name = input.name?.trim() || hint.p.recipientName; if (name.length > 255) throw new TRPCError({ code: "BAD_REQUEST", message: "Name is too long." });
      await tx.insert(users).values({ openId, email: hint.p.recipientEmail, name, passwordHash, role: "member", emailVerified: true, loginMethod: "custom" });
      [user] = await tx.select().from(users).where(eq(users.openId, openId)).for("update").limit(1);
      if (!user?.id) throw new Error("Guest identity insert failed");
    }
    const school = await assertCourse360LaunchSchoolCommerceHost(tx, req, hint.p.orgId);
    const [lockedSchool] = await tx.select().from(organizations).where(eq(organizations.id, school.id)).for("update").limit(1);
    if (!lockedSchool?.isActive) invalid();
    const p = await purchase(tx, hint.p.id, true);
    const [proof] = await tx.select().from(proofs).where(eq(proofs.tokenHash, hint.tokenHash)).for("update").limit(1);
    if (!proof) invalid(); assertProof(proof, p, true);
    if (p.acceptedUserId) {
      if (input.actorId !== p.acceptedUserId || !proof.usedAt) invalid();
      return { success: true as const, purchaseId: p.id, alreadyAccepted: true, state: p.state, orgId: p.orgId, userId: p.acceptedUserId, requiresSignIn: false, destination: p.contentType === "course" ? `/courses/${encodeURIComponent(p.contentSlug)}/player` : `/guest-purchase/downloads/${p.id}` };
    }
    if (proof.usedAt || p.state !== "paid_pending_proof") invalid();
    if (p.recipientEmail !== hint.p.recipientEmail || p.orgId !== hint.p.orgId || p.specHash !== hint.p.specHash) throw new Error("Guest immutable recipient reservation changed");
    const memberships = await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, p.orgId), eq(orgMembers.userId, user.id))).for("update");
    if (memberships.length > 1) throw new Error("Ambiguous school membership requires recovery");
    if (!memberships.length) await tx.insert(orgMembers).values({ orgId: p.orgId, userId: user.id, role: "member", memberSubRole: "basic_member" });
    const consumed = await tx.update(proofs).set({ usedAt: new Date() }).where(and(eq(proofs.tokenHash, hint.tokenHash), isNull(proofs.usedAt)));
    if (course360AuthAffected(consumed) !== 1) invalid();
    await tx.update(purchases).set({ state: "accepted", acceptedUserId: user.id, acceptedAt: new Date() }).where(and(eq(purchases.id, p.id), eq(purchases.state, "paid_pending_proof")));
    await queueGuestJob(tx, p.id, "grant");
    return { success: true as const, purchaseId: p.id, alreadyAccepted: false, state: "accepted", orgId: p.orgId, userId: user.id, requiresSignIn: !input.actorId, destination: p.contentType === "course" ? `/courses/${encodeURIComponent(p.contentSlug)}/player` : `/guest-purchase/downloads/${p.id}` };
  });
}

const escaped = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
export type Course360GuestMailTransport = (input: { to: { email: string; name: string }; subject: string; htmlBody: string }, orgId: number) => Promise<boolean>;
/** Only digests are persisted. Failed/uncertain delivery may mint another valid
 * link under a lease; acceptance consumes the purchase, invalidating all siblings. */
async function deliverProof(db: any, p: Course360GuestPurchase, send: Course360GuestMailTransport) {
  let raw: string | null = null;
  await db.transaction(async (tx: any) => {
    const current = await purchase(tx, p.id, true);
    if (["accepted", "fulfilled"].includes(current.state)) return;
    claimable(current);
    raw = `c360gp1.${randomBytes(32).toString("hex")}`;
    const now = new Date(), expiresAt = new Date(Math.min(now.getTime() + 86400000, current.claimExpiresAt.getTime()));
    await tx.insert(proofs).values({ tokenHash: rawHash(raw), purchaseId: current.id, recipientHash: recipientHash(current), specHash: current.specHash, purpose: "recipient_accept", createdAt: now, expiresAt });
  });
  if (!raw) return;
  const url = `${guestSpec(p).baseUrl}/guest-purchase/review#token=${encodeURIComponent(raw)}`;
  const ok = await send({ to: { email: p.recipientEmail, name: p.recipientName }, subject: "Review your school purchase and verify your mailbox", htmlBody: `<p>Your school purchase is saved and is awaiting recipient proof. Opening this link does not sign you in or grant access.</p><p><a href="${escaped(url)}">Review and accept your purchase</a></p><p>For an existing identity, sign in using your unchanged credentials and explicitly accept. Otherwise create your own initial password after review. Your other schools remain separate. This link expires within 24 hours.</p>` }, p.orgId);
  if (!ok) throw new Error("guest_transport_not_accepted");
}

async function grantAccepted(db: any, hint: Course360GuestPurchase) {
  if (!hint.acceptedUserId) throw new Error("Guest grant requires explicit recipient acceptance");
  return db.transaction(async (tx: any) => {
    const [user] = await tx.select().from(users).where(eq(users.id, hint.acceptedUserId!)).for("update").limit(1);
    if (!user?.emailVerified || guestEmail(user.email ?? "") !== hint.recipientEmail || await isCourse360MailboxPending(user.id, tx)) throw new Error("Guest accepted identity no longer matches");
    const [school] = await tx.select().from(organizations).where(eq(organizations.id, hint.orgId)).for("update").limit(1);
    if (!school?.isActive) throw new Error("Guest school unavailable");
    const member = await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, hint.orgId), eq(orgMembers.userId, user.id))).for("update");
    if (member.length !== 1) throw new Error("Guest school membership unavailable");
    const p = await purchase(tx, hint.id, true);
    if (p.acceptedUserId !== user.id || !p.paidAt || !["accepted", "fulfilled"].includes(p.state)) throw new Error("Guest grant state mismatch");
    if (p.state === "fulfilled") return; // Replay never recreates any expired/suspended source.
    if (!cutoffLive(p, Date.now())) throw new Error("guest_source_expired");
    const spec = guestSpec(p), hostedId = `guest:${p.id}`;
    const existingSources = await tx.select().from(sources).where(eq(sources.purchaseId, hostedId)).for("update");
    if (existingSources.some((source: any) => !hostedSourceAccess(source))) throw new Error("guest_source_inactive");
    const existing = await tx.select().from(hosted).where(eq(hosted.id, hostedId)).for("update").limit(1);
    if (existing.length && (existing[0].orgId !== p.orgId || existing[0].userId !== user.id || existing[0].accountId !== p.accountId || existing[0].stripeSessionId !== p.sessionId || existing[0].status !== "completed")) throw new Error("Guest hosted purchase binding mismatch");
    if (!existing.length) await tx.insert(hosted).values({ id: hostedId, orgId: p.orgId, userId: user.id, contentType: p.contentType, contentId: p.contentId, contentSlug: p.contentSlug, gateway: p.gateway, accountId: p.accountId, stripeSessionId: p.sessionId, stripePaymentIntentId: p.paymentIntentId, pricingOptionId: spec.items[0].pricingOptionId, pricingType: spec.pricingType, unitPrice: (spec.items[0].amountMinor / 100).toFixed(2), amount: (p.amountMinor / 100).toFixed(2), currency: p.currency, seats: 1, trialDays: 0, zeroPaymentEligible: p.amountMinor === 0 ? 1 : 0, createdAt: p.createdAt, status: "completed", completedAt: p.paidAt });
    const [bound] = await tx.select().from(hosted).where(eq(hosted.id, hostedId)).limit(1);
    if (!bound) throw new Error("Guest hosted materialization failed");
    for (const item of spec.items) {
      await guestOwnedItem(tx, item.family, item.id, p.orgId, true);
      await recordHostedEntitlement(tx, bound as HostedPurchase, item.family, item.id, item.cutoff ? new Date(item.cutoff) : null, { source: `course360_guest:${p.id}:${item.bumpId ?? "main"}` });
      if (item.bumpId) await tx.insert(orderBumpConversions).values({ bumpId: item.bumpId, orgId: p.orgId, buyerEmail: p.recipientEmail, accepted: true, sessionId: p.sessionId ?? p.id });
    }
    await tx.update(purchases).set({ state: "fulfilled", fulfilledAt: new Date() }).where(eq(purchases.id, p.id));
  });
}

/** Application-native worker/support hook. Caller supplies IDs discovered by a
 * protected worker; bounded polling/scheduler installation is integrator scope.
 * Claim commit precedes external mail; stale workers cannot acknowledge new leases. */
export async function runCourse360GuestJob(db: any, id: string, send: Course360GuestMailTransport = sendEmailViaOrg) {
  const claimToken = randomUUID(), now = new Date();
  const claim = await db.transaction(async (tx: any) => {
    const [job] = await tx.select().from(jobs).where(eq(jobs.id, id)).for("update").limit(1);
    if (!job || job.state === "done" || job.nextAttemptAt > now || (job.leaseUntil && job.leaseUntil > now)) return null;
    await tx.update(jobs).set({ state: "leased", claimToken, leaseUntil: new Date(now.getTime() + 120000), attempts: job.attempts + 1 }).where(eq(jobs.id, id));
    return job;
  });
  if (!claim) return { claimed: false, completed: false };
  let completed = false;
  try {
    const p = await purchase(db, claim.purchaseId);
    if (claim.kind === "proof") await deliverProof(db, p, send);
    else if (claim.kind === "grant") await grantAccepted(db, p);
    else throw new Error("Invalid guest retry job family");
    completed = true;
  } catch { /* Safe category only. Never persist provider payloads, raw tokens, passwords or secrets. */ }
  await db.transaction(async (tx: any) => {
    const [current] = await tx.select().from(jobs).where(eq(jobs.id, id)).for("update").limit(1);
    if (!current || current.claimToken !== claimToken) return;
    await tx.update(jobs).set({ state: completed ? "done" : "retry", claimToken: null, leaseUntil: null, completedAt: completed ? new Date() : null, lastError: completed ? null : "guest_job_requires_retry", nextAttemptAt: new Date(Date.now() + Math.min(3600000, 30000 * 2 ** Math.min(current.attempts, 7))) }).where(and(eq(jobs.id, id), eq(jobs.claimToken, claimToken)));
  });
  return { claimed: true, completed };
}
/** Non-enumerating mailbox recovery. It never authenticates by email, grants,
 * resets a password, nor changes a paid reservation. Route must rate-limit it. */
export async function requestCourse360GuestRecovery(db: any, req: any, input: { email: string; orgId: number }) {
  const email = guestEmail(input.email);
  await assertCourse360LaunchSchoolCommerceHost(db, req, input.orgId);
  const matches = await db.select().from(purchases).where(and(eq(purchases.orgId, input.orgId), eq(purchases.recipientEmail, email), eq(purchases.state, "paid_pending_proof")));
  for (const hint of matches.slice(0, 20)) await db.transaction(async (tx: any) => {
    const p = await purchase(tx, hint.id, true);
    if (p.state !== "paid_pending_proof" || p.claimExpiresAt.getTime() <= Date.now() || !cutoffLive(p, Date.now())) return;
    await queueGuestJob(tx, p.id, "proof");
    const id = `${p.id}:proof`, [job] = await tx.select().from(jobs).where(eq(jobs.id, id)).for("update").limit(1);
    if (job && (!job.leaseUntil || job.leaseUntil <= new Date())) await tx.update(jobs).set({ state: "pending", nextAttemptAt: new Date() }).where(eq(jobs.id, id));
  });
  return { success: true as const, message: "If a matching purchase is ready for recipient proof, a fresh review link will be sent to its mailbox." };
}
