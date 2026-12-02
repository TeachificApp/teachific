import type { Course360PurchaseApp, Course360PurchaseTier } from "@shared/course360AppPurchaseIntent";

/** Public acquisition UI only. Retained desktop/bundle licenses and billing are unaffected. */
export function course360PublicAppTier(app: Course360PurchaseApp, tier: Course360PurchaseTier): Course360PurchaseTier {
  return app === "quiz_creator" ? "web" : tier;
}
