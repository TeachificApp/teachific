import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type Stripe from "stripe";
import { organizations, orgSubscriptions, platformTrialSignupFulfillments, users } from "../../drizzle/schema";
import { getCourse360PlatformAppUrl } from "../../shared/brands";
import { accountSetupHtml, trialActivatedHtml } from "../emailTemplates";
import { sendEmail } from "../sendgrid";
import { currentCourse360PaymentTransaction, getCourse360PaymentDb, getCourse360PaymentVerifiedIdentity } from "./course360PaymentLedger";
import { course360PaymentCheckouts } from "./course360PaymentTables";
import { issueCourse360LaunchOnboardingSetupToken } from "./course360LaunchOnboardingSetupToken";

/** Fits the existing 500-character errorMessage column. Contains no mailbox or raw auth token. */
export type Course360LaunchOnboardingPending = {
  v: 1; kind: "course360_onboarding"; account: "new" | "existing";
  attempts: number; lease?: string; until?: number;
};
export function course360LaunchOnboardingPending(existingAccount: boolean): string {
  return JSON.stringify({ v: 1, kind: "course360_onboarding", account: existingAccount ? "existing" : "new", attempts: 0 });
}
export function parseCourse360LaunchOnboardingPending(value: string | null | undefined): Course360LaunchOnboardingPending | null {
  if (value === "cross_tool_email_pending:new" || value === "cross_tool_email_pending:existing")
    return { v: 1, kind: "course360_onboarding", account: value.endsWith(":new") ? "new" : "existing", attempts: 0 };
  try {
    const marker = JSON.parse(value ?? "null");
    if (marker?.v !== 1 || marker.kind !== "course360_onboarding" || !["new", "existing"].includes(marker.account) || !Number.isSafeInteger(marker.attempts) || marker.attempts < 0
      || (marker.lease !== undefined && (typeof marker.lease !== "string" || !Number.isFinite(marker.until)))) return null;
    return marker;
  } catch { return null; }
}
function changed(result: any) { return Number(result?.[0]?.affectedRows ?? result?.affectedRows ?? 0); }

/** AFTER COMMIT only. Duplicate verified events may retry pending delivery, never provisioning.
 * Provider acceptance is at-least-once: a crash after send/before acknowledgement may send again.
 * Call only after verified Inbox processing, or the authenticated exact-provider recovery hook.
 */
export async function deliverCourse360LaunchOnboardingSession(sessionId: string): Promise<void> {
  if (currentCourse360PaymentTransaction()) throw new Error("Onboarding delivery requires the paid transaction to commit first");
  const db = await getCourse360PaymentDb();
  const delivery = await db.transaction(async tx => {
    const [marker] = await tx.select().from(platformTrialSignupFulfillments)
      .where(eq(platformTrialSignupFulfillments.stripeCheckoutSessionId, sessionId)).for("update").limit(1);
    const pending = parseCourse360LaunchOnboardingPending(marker?.errorMessage);
    if (!marker || marker.status !== "completed" || !pending) return null;
    if (pending.lease && pending.until! > Date.now()) throw new Error("Onboarding delivery already leased; retry required");
    const [record] = await tx.select().from(course360PaymentCheckouts).where(eq(course360PaymentCheckouts.sessionId, sessionId)).limit(1);
    const verified = getCourse360PaymentVerifiedIdentity();
    if (!record || record.product !== "signup" || record.state !== "completed" || record.accountId !== verified.accountId || record.livemode !== verified.livemode
      || record.subscriptionId !== marker.stripeSubscriptionId || !marker.userId || !marker.orgId)
      throw new Error("Onboarding committed reservation identity mismatch");
    const spec = JSON.parse(record.spec);
    if (!["platform_trial_signup", "course360_cross_tool_v1"].includes(spec.metadata?.type)) throw new Error("Onboarding reservation product mismatch");
    // Lock the identity while checking password completion and issuing the setup token.
    const [user] = await tx.select().from(users).where(eq(users.id, marker.userId)).for("update").limit(1);
    const [school] = await tx.select().from(organizations).where(eq(organizations.id, marker.orgId)).limit(1);
    const [subscription] = await tx.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, marker.orgId)).limit(1);
    if (!user?.email || user.email.trim().toLowerCase() !== spec.metadata?.signup_email || school?.ownerId !== user.id || subscription?.stripeSubscriptionId !== record.subscriptionId)
      throw new Error("Onboarding committed school/mailbox identity mismatch; owner recovery required");
    const leased = JSON.stringify({ ...pending, attempts: pending.attempts + 1, lease: randomUUID(), until: Date.now() + 5 * 60000 });
    await tx.update(platformTrialSignupFulfillments).set({ errorMessage: leased }).where(eq(platformTrialSignupFulfillments.id, marker.id));
    // Never issue a reset for an existing account, or after a new account has chosen its password.
    const setupToken = pending.account === "new" && !user.passwordHash
      ? await issueCourse360LaunchOnboardingSetupToken(tx as any, user.id) : null;
    return { id: marker.id, leased, pending: JSON.stringify({ ...pending, attempts: pending.attempts + 1, lease: undefined, until: undefined }),
      email: user.email, name: user.name ?? "", plan: record.selection,
      trial: record.trial && subscription.status === "trialing" && !!subscription.trialEndsAt && subscription.trialEndsAt > new Date(),
      requiresClaim: pending.account === "existing", setupToken };
  });
  if (!delivery) return;
  const url = delivery.setupToken
    ? `${getCourse360PlatformAppUrl()}/reset-password?token=${encodeURIComponent(delivery.setupToken)}`
    : `${getCourse360PlatformAppUrl()}/login?returnTo=${encodeURIComponent("/account-setup")}`;
  let sent = false;
  try {
    sent = await sendEmail({ to: delivery.email,
      subject: delivery.setupToken ? "Set up your Course360™ account" : "Your Course360™ school is ready",
      html: delivery.setupToken
        ? accountSetupHtml(delivery.name, url, delivery.plan, { hasTrial: delivery.trial })
        : trialActivatedHtml(delivery.name, url, delivery.plan, { hasTrial: delivery.trial, requiresClaim: delivery.requiresClaim }) });
  } catch { /* Keep durable delivery pending; provider payloads/tokens never enter logs. */ }
  const result = await db.update(platformTrialSignupFulfillments).set({ errorMessage: sent ? null : delivery.pending })
    .where(and(eq(platformTrialSignupFulfillments.id, delivery.id), eq(platformTrialSignupFulfillments.errorMessage, delivery.leased)));
  if (!sent || changed(result) !== 1) throw new Error("Onboarding delivery must retry; paid grant is safely committed");
}

export async function deliverCourse360LaunchOnboarding(event: Stripe.Event): Promise<void> {
  const identity = getCourse360PaymentVerifiedIdentity();
  if (event.account || event.livemode !== identity.livemode) throw new Error("Onboarding verified event account/mode mismatch");
  if (event.type.startsWith("checkout.session.")) await deliverCourse360LaunchOnboardingSession((event.data.object as Stripe.Checkout.Session).id);
}
