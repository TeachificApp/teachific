import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { Request, Response } from "express";
import type Stripe from "stripe";
import { userActivityLogs } from "../../drizzle/schema";
import { getStripe } from "../stripePlans";
import { getCourse360PaymentDb, getCourse360PaymentVerifiedIdentity, currentCourse360PaymentTransaction } from "./course360PaymentLedger";
import { course360PaymentInbox } from "./course360PaymentTables";
import { retrieveCourse360LaunchOnboardingRecoveryEvent, inspectCourse360LaunchOnboardingRecovery, retryCourse360LaunchOnboardingRecovery } from "./course360LaunchOnboardingRecovery";
import { resolveCourse360LaunchReadinessOperator } from "./course360LaunchReadinessRuntime";

/** Aggregate-only inspection: never selects event payloads, mailbox, raw tokens, credentials or message bodies. */
export async function inspectCourse360LaunchReadinessRecoveryQueue() {
  const db = await getCourse360PaymentDb();
  const identity = getCourse360PaymentVerifiedIdentity();
  const inbox = await db.execute(sql`SELECT COUNT(*) AS pendingCount, MIN(received_at) AS oldestReceivedAt FROM course360_payment_inbox WHERE account_id = ${identity.accountId} AND livemode = ${identity.livemode} AND (state IN ('failed','pending') OR (state = 'processing' AND (lease_until IS NULL OR lease_until <= UTC_TIMESTAMP())))`);
  const mail = await db.execute(sql`SELECT COUNT(*) AS pendingCount, MIN(updatedAt) AS oldestUpdatedAt FROM platform_trial_signup_fulfillments WHERE status = 'completed' AND (errorMessage IN ('cross_tool_email_pending:new','cross_tool_email_pending:existing') OR errorMessage LIKE '%"kind":"course360_onboarding"%')`);
  const inboxRow = (inbox[0] as unknown as any[])?.[0];
  const mailRow = (mail[0] as unknown as any[])?.[0];
  const age = (value: unknown) => { if (value == null) return null; const timestamp = new Date(value as any).getTime(); return Number.isFinite(timestamp) ? Math.max(0, Math.floor((Date.now() - timestamp) / 1000)) : null; };
  const count = (value: unknown) => Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : null;
  return { checkedAt: new Date().toISOString(), paymentInbox: { count: count(inboxRow?.pendingCount), oldestAgeSeconds: age(inboxRow?.oldestReceivedAt) },
    pendingOnboarding: { count: count(mailRow?.pendingCount), oldestAgeSeconds: age(mailRow?.oldestUpdatedAt) }, automaticWorkerInstalled: false, deliveryGuarantee: "at_least_once" };
}
export async function course360LaunchReadinessRecoveryQueueHandler(req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store"); res.setHeader("Vary", "Cookie");
  try { if (!await resolveCourse360LaunchReadinessOperator(req)) return res.status(403).json({ error: "platform_operator_required" }); }
  catch { return res.status(403).json({ error: "platform_operator_required" }); }
  try { return res.json(await inspectCourse360LaunchReadinessRecoveryQueue()); }
  catch { return res.status(503).json({ error: "reconciliation_inspection_unavailable" }); }
}
export type Course360LaunchReadinessRecoveryInput =
  | { kind: "failed_event"; eventId: string; execute?: boolean; confirmation?: string }
  | { kind: "pending_mail"; reservationId: string; sessionId: string; execute?: boolean; confirmation?: string };
/** Server-only operator hook. Defaults to diagnosis; deliberately NOT mounted as a mutation route.
 * Integrator must supply the actual shared normal verified-Inbox dispatcher, including AFTER COMMIT delivery.
 * No arbitrary callback payload, stored-event replay, replacement Checkout, school claim or email identity adoption. */
export async function reconcileCourse360LaunchReadiness(req: Request, input: Course360LaunchReadinessRecoveryInput, options: {
  stripe?: Stripe;
  dispatchVerifiedPlatformEvent?: (event: Stripe.Event) => Promise<void>;
} = {}) {
  if (currentCourse360PaymentTransaction()) throw new Error("Standalone operator reconciliation required");
  const actorUserId = await resolveCourse360LaunchReadinessOperator(req);
  if (!actorUserId) throw new Error("Platform operator required");
  const stripe = options.stripe ?? getStripe();
  if (input.kind === "pending_mail") {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(input.reservationId) || !/^cs_[A-Za-z0-9_]{1,240}$/.test(input.sessionId)) throw new Error("Exact recovery reference required");
    const binding = { actorUserId, reservationId: input.reservationId, sessionId: input.sessionId };
    const inspection = await inspectCourse360LaunchOnboardingRecovery(binding, stripe);
    if (!input.execute) return { dryRun: true, inspection, sends: false };
    if (input.confirmation !== `retry_pending_mail:${input.reservationId}`) throw new Error("Exact pending-mail confirmation required");
    if (await resolveCourse360LaunchReadinessOperator(req) !== actorUserId) throw new Error("Recovery authority changed");
    await retryCourse360LaunchOnboardingRecovery(binding, stripe);
    return { dryRun: false, status: "retry_completed", deliveryGuarantee: "at_least_once" };
  }
  if (!/^evt_[A-Za-z0-9_]{1,240}$/.test(input.eventId)) throw new Error("Exact event reference required");
  const event = await retrieveCourse360LaunchOnboardingRecoveryEvent({ actorUserId, eventId: input.eventId }, stripe);
  const db = await getCourse360PaymentDb();
  const identity = getCourse360PaymentVerifiedIdentity();
  const [record] = await db.select({ id: course360PaymentInbox.id, state: course360PaymentInbox.state, payloadHash: course360PaymentInbox.payloadHash, leaseUntil: course360PaymentInbox.leaseUntil })
    .from(course360PaymentInbox).where(and(eq(course360PaymentInbox.eventId, event.id), eq(course360PaymentInbox.accountId, identity.accountId), eq(course360PaymentInbox.livemode, identity.livemode), eq(course360PaymentInbox.endpoint, "course360-platform-v1"))).limit(1);
  if (!record || record.payloadHash !== createHash("sha256").update(JSON.stringify(event)).digest("hex")) throw new Error("Saved exact-provider event binding unavailable; owner review required");
  const eligible = ["failed", "pending"].includes(record.state) || record.state === "processing" && (!record.leaseUntil || record.leaseUntil.getTime() <= Date.now());
  if (!input.execute) return { dryRun: true, state: record.state, eligible, dispatcherInstalled: !!options.dispatchVerifiedPlatformEvent, sends: false };
  if (!eligible || input.confirmation !== `replay_verified_event:${input.eventId}` || !options.dispatchVerifiedPlatformEvent) throw new Error("Confirmed eligible event and normal durable dispatcher required");
  if (await resolveCourse360LaunchReadinessOperator(req) !== actorUserId) throw new Error("Recovery authority changed");
  await db.insert(userActivityLogs).values({ userId: actorUserId, eventType: "course360_operational_replay", description: "Authorized exact-provider normal-Inbox reconciliation", metadata: { eventId: event.id, inboxId: record.id } });
  await options.dispatchVerifiedPlatformEvent(event);
  return { dryRun: false, status: "normal_dispatch_completed" };
}
