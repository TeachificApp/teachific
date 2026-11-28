import { hasUsableSubscriptionStatus, hasUsableSchoolSubscription, type Course360SchoolSubscription } from "../../shared/subscriptionEntitlement";

export const AI_COURSE_GENERATOR_TIERS = ["starter", "builder", "pro", "enterprise"] as const;

/** Complete curriculum generation is a paid-organization feature, including an active Starter trial. */
export function canUseAiCourseGenerator(
  plan: string | null | undefined,
  status: string | null | undefined,
  subscription?: Course360SchoolSubscription | null,
): boolean {
  return (
    (AI_COURSE_GENERATOR_TIERS as readonly string[]).includes(plan ?? "free")
    && (subscription === undefined ? hasUsableSubscriptionStatus(status) : hasUsableSchoolSubscription(subscription))
  );
}
