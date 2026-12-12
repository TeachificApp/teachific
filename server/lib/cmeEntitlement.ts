/**
 * CME is a Pro-and-above feature that only a platform admin can switch on for a
 * school (Lara, 2026-12-12). A school counts as CME-enabled only while the
 * platform switch is on AND its plan is still Pro or Enterprise.
 */
import { eq } from "drizzle-orm";
import { organizations, orgSubscriptions } from "../../drizzle/schema";
import { getEffectiveSubscriptionPlan } from "../../shared/subscriptionEntitlement";
import { getDb } from "../db";

export const CME_PLAN_MESSAGE = "CME is available on Pro and Enterprise plans.";

export function cmePlanAllowed(subscription: { plan?: string | null; status?: string | null } | null | undefined): boolean {
  if (!subscription) return false;
  const plan = getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription as any);
  return plan === "pro" || plan === "enterprise";
}

export async function getSchoolCmePlanAllowed(orgId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const [subscription] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
  return cmePlanAllowed(subscription ?? null);
}

/** True when the platform switch is on and the school's plan still allows CME. */
export async function isSchoolCmeActive(orgId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const [org] = await db.select({ cmeEnabled: organizations.cmeEnabled }).from(organizations).where(eq(organizations.id, orgId)).limit(1);
  if (!org?.cmeEnabled) return false;
  return getSchoolCmePlanAllowed(orgId);
}
