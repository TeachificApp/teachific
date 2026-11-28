import type { PlanTier } from "./tierLimits";

export const USABLE_SUBSCRIPTION_STATUSES = ["active", "trialing"] as const;

/** Status-only compatibility predicate; never sufficient for a provider-backed paid operation. */
export function hasUsableSubscriptionStatus(status: string | null | undefined): boolean {
  return (USABLE_SUBSCRIPTION_STATUSES as readonly string[]).includes(status ?? "");
}

export type Course360SchoolSubscription = {
  plan?: string | null; status?: string | null; rawStripeStatus?: string | null;
  stripeSubscriptionId?: string | null; assignedByUserId?: number | null;
  currentPeriodEnd?: Date | string | number | null; trialEndsAt?: Date | string | number | null;
  cancelAtPeriodEnd?: boolean | null;
};
function future(value: Date | string | number | null | undefined, now: Date): boolean {
  if (value == null) return false;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(time) && time > now.getTime();
}

/** Exact-school paid capability decision. Does not gate login, claims, billing or recovery.
 * Reviewed administrator assignments retain their existing optional expiry; Free
 * remains Free, never a fabricated paid grant. Unknown paid provenance fails closed.
 */
export function hasUsableSchoolSubscription(subscription: Course360SchoolSubscription | null | undefined, now = new Date()): boolean {
  if (!subscription || !Number.isFinite(now.getTime()) || !hasUsableSubscriptionStatus(subscription.status)
    || (subscription.rawStripeStatus && !hasUsableSubscriptionStatus(subscription.rawStripeStatus))) return false;
  const status = subscription.rawStripeStatus || subscription.status;
  if (status === "trialing") return future(subscription.trialEndsAt, now)
    && (subscription.currentPeriodEnd == null || future(subscription.currentPeriodEnd, now));
  if (subscription.stripeSubscriptionId) return future(subscription.currentPeriodEnd, now);
  if (subscription.assignedByUserId && subscription.status === "active")
    return subscription.currentPeriodEnd == null || future(subscription.currentPeriodEnd, now);
  return subscription.plan === "free"; // Retained legacy Free policy, no paid features.
}
export function getEffectiveSchoolSubscriptionPlan(subscription: Course360SchoolSubscription | null | undefined, now = new Date()): PlanTier {
  return hasUsableSchoolSubscription(subscription, now)
    ? getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status) : "free";
}

/** Converts a persisted plan to the entitlement tier that feature gates may use.
 * Pass the full saved subscription as the third argument at paid operation boundaries.
 * Two-argument compatibility is retained for existing callers pending integration.
 */
export function getEffectiveSubscriptionPlan(
  plan: string | null | undefined,
  status: string | null | undefined,
  subscription?: Course360SchoolSubscription | null,
  now = new Date(),
): PlanTier {
  if (subscription !== undefined) return getEffectiveSchoolSubscriptionPlan(subscription, now);
  if (!hasUsableSubscriptionStatus(status)) return "free";
  const candidate = plan as PlanTier | null | undefined;
  return candidate && ["free", "starter", "builder", "pro", "enterprise"].includes(candidate)
    ? candidate
    : "free";
}
