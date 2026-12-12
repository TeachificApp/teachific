import { eq } from "drizzle-orm";
import { organizations, orgSubscriptions } from "../../drizzle/schema";
import { getEffectiveSubscriptionPlan } from "../../shared/subscriptionEntitlement";
import { getLimits } from "../../shared/tierLimits";

/**
 * Whether a school's learner-facing pages show "Powered by Course360™".
 * Course360 branding is always shown unless the school is on an active
 * Pro or Enterprise plan AND has switched on white-label in its settings.
 * A downgrade brings the branding back automatically.
 */
export async function schoolShowsCourse360Branding(db: any, orgId: number): Promise<boolean> {
  const [org] = await db.select({ hide: organizations.embedHideTeachificBranding })
    .from(organizations).where(eq(organizations.id, orgId)).limit(1);
  if (!org?.hide) return true;
  const [subscription] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status, subscription ?? null);
  return !getLimits(plan).whiteLabel;
}
