import { getEffectiveSchoolSubscriptionPlan, type Course360SchoolSubscription } from "./subscriptionEntitlement";

export type MarketingIdentity = { id: number; role: string; isActive?: boolean; status?: string };
export type MarketingMembership = { orgId: number; userId: number; role: string; isActive?: boolean; status?: string };

/** Existing exact-school administrator grants; global actor strings never grant authority. */
export function canAdministerMarketingSchool(userId: number, orgId: number, identity: MarketingIdentity | null | undefined, membership: MarketingMembership | null | undefined): boolean {
  const active = (record: { isActive?: boolean; status?: string }) => record.isActive !== false && !["inactive", "suspended", "removed", "invited"].includes(record.status ?? "");
  if (!identity || identity.id !== userId || !active(identity)) return false;
  if (["site_owner", "site_admin"].includes(identity.role)) return true;
  return !!membership && membership.userId === userId && membership.orgId === orgId && active(membership)
    && ["org_super_admin", "org_admin", "sub_admin"].includes(membership.role);
}

export function marketingSchoolEntitlement(subscription: Course360SchoolSubscription | null | undefined, now = new Date()) {
  const plan = getEffectiveSchoolSubscriptionPlan(subscription, now);
  return { plan, automationAvailable: plan === "pro" || plan === "enterprise" };
}
