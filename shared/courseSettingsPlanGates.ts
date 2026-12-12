import { requiredPlanFor, type TierLimits } from "./tierLimits";

/**
 * Course settings that depend on the school's plan. Used by the course
 * Settings tab (to lock the control and show an upgrade prompt) and by the
 * server (to refuse turning the setting on through the API).
 *
 * Settings already switched on before a downgrade stay on; only newly turning
 * them on is blocked.
 */
export const COURSE_SETTING_PLAN_FEATURES = {
  drip: { feature: "dripScheduling", label: "Drip content" },
  certificate: { feature: "certificates", label: "Certificates of completion" },
  upsell: { feature: "upsellFunnels", label: "After-purchase upsell offers" },
  teamPricing: { feature: "teamPricing", label: "Team pricing" },
  affiliates: { feature: "affiliates", label: "Affiliate tracking" },
} as const satisfies Record<string, { feature: keyof TierLimits; label: string }>;

export type CourseSettingPlanGate = keyof typeof COURSE_SETTING_PLAN_FEATURES;

export function courseSettingRequiredPlan(gate: CourseSettingPlanGate) {
  return requiredPlanFor(COURSE_SETTING_PLAN_FEATURES[gate].feature);
}
