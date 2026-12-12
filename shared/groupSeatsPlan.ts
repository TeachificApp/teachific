import type { PlanTier } from "./tierLimits";

/**
 * Group seats, group managers and group admin sign-up are on Pro and above
 * (Lara, 2026-12-12). Kept separate from TIER_LIMITS so the gate can't drift
 * when tier tables change.
 */
export const GROUP_SEATS_MIN_PLAN: PlanTier = "pro";
export const GROUP_SEATS_PLANS: readonly PlanTier[] = ["pro", "enterprise"];

export function planIncludesGroupSeats(plan: string | null | undefined): boolean {
  return (GROUP_SEATS_PLANS as readonly string[]).includes(plan ?? "");
}

export const GROUP_SEATS_UPGRADE_MESSAGE =
  "Groups are available on the Pro plan and above. Upgrade your school's plan to sell group seats and let group admins sign up.";

/** Most managers a single group can have (same limit as ultrasound-app teams). */
export const MAX_GROUP_MANAGERS = 5;
