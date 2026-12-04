import {
  getEffectiveSchoolSubscriptionPlan,
  type Course360SchoolSubscription,
} from "../../shared/subscriptionEntitlement";

const TEACH_GAME_TIERS = ["pro", "enterprise"] as const;

export function hasTeachGamesEntitlement(
  subscription: Course360SchoolSubscription | null | undefined,
  now = new Date(),
): boolean {
  return TEACH_GAME_TIERS.includes(getEffectiveSchoolSubscriptionPlan(subscription, now) as (typeof TEACH_GAME_TIERS)[number]);
}
