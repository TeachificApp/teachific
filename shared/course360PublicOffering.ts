/**
 * Owner-selected offering policy, November 30, 2026.
 * Studio/Creator implementations and catalog prices remain retained; this policy
 * controls discovery/acquisition, not deletion or subscription cancellation.
 */
export const COURSE360_PRIVATE_TOOL_PROFILE_SOURCE = "admin-profile-private-tools:v1";
export const COURSE360_PRIVATE_TOOL_PAYMENT_REQUIRED_SOURCE = `${COURSE360_PRIVATE_TOOL_PROFILE_SOURCE}:payment-required`;
export type Course360PrivateToolProfileMode = "disabled" | "complimentary" | "payment_required";
export const COURSE360_PRIVATE_TOOLS = ["studio", "creator"] as const;
export type Course360PrivateTool = typeof COURSE360_PRIVATE_TOOLS[number];
export type Course360PublicApp = "quiz_creator";

export function course360IsPrivateTool(value: unknown): value is Course360PrivateTool {
  return value === "studio" || value === "creator";
}

/** No Studio/Creator mode (including Desktop/Bundle) is publicly purchasable. */
export function course360IsPublicAppPurchase(value: unknown): value is Course360PublicApp {
  return value === "quiz_creator";
}

/** Package definitions remain stored but are not public acquisition paths. */
export function course360IsPublicCrossToolOffer(_value: unknown): boolean {
  return false;
}

export const COURSE360_PUBLIC_OFFERING = Object.freeze({
  school: true,
  quizCreator: true,
  studio: false,
  creator: false,
  creatorSchoolPackages: false,
});
