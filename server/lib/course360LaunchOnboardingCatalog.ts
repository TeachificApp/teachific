import type Stripe from "stripe";
import { COURSE360_PRICES, course360StripeCents } from "../../shared/course360Pricing";
import { getStripe, STRIPE_PRICE_IDS, getPlatformPaymentReadiness } from "../stripePlans";
import { course360PaymentLedgerReady, getCourse360PaymentVerifiedIdentity } from "./course360PaymentLedger";
import { getCourse360PaymentBootstrapStatus } from "./course360PaymentBootstrap";
import { isCourse360LaunchOnboardingConfigured } from "./course360CrossToolOnboardingReadiness";

export type Course360LaunchSchoolReadiness = {
  ready: boolean; onboardingReady: boolean; provisioningReady: boolean; catalogReady: boolean;
  checkedSchoolPrices: number; reason: string | null;
};
const plans = ["starter", "builder", "pro"] as const;
let cached: { fingerprint: string; until: number } | undefined;
export function assertCourse360LaunchOnboardingSchoolPrice(price: Stripe.Price, expectedId: string, plan: typeof plans[number], interval: "monthly" | "annual", livemode: boolean): void {
  const amount = course360StripeCents(COURSE360_PRICES[plan][interval]);
  if (price.id !== expectedId || !price.active || price.livemode !== livemode || price.currency !== "usd" || price.type !== "recurring"
    || price.unit_amount !== amount || (price.unit_amount_decimal != null && Number(price.unit_amount_decimal) !== amount)
    || price.billing_scheme !== "per_unit" || price.recurring?.interval !== (interval === "annual" ? "year" : "month")
    || price.recurring.interval_count !== 1 || price.recurring.usage_type !== "licensed" || price.transform_quantity
    || (price.metadata?.course360_tier ?? price.metadata?.teachific_tier) !== plan)
    throw new Error("School signup price does not match the approved catalog");
}
/** Read-only release/readiness seam, never provisioning or catalog creation.
 * Generic inline-payment ready remains independent; callers choose school signup readiness explicitly.
 */
export async function getCourse360LaunchOnboardingSchoolReadiness(): Promise<Course360LaunchSchoolReadiness> {
  const onboardingReady = isCourse360LaunchOnboardingConfigured();
  const provisioningReady = course360PaymentLedgerReady() && getPlatformPaymentReadiness().ready && getCourse360PaymentBootstrapStatus().state === "ready";
  const result = { ready: false, onboardingReady, provisioningReady, catalogReady: false, checkedSchoolPrices: 0, reason: null as string | null };
  if (!provisioningReady) return { ...result, reason: "Durable payment provisioning is not ready." };
  if (!onboardingReady) return { ...result, reason: "School account setup email is not configured." };
  const identity = getCourse360PaymentVerifiedIdentity();
  const selections = plans.flatMap(plan => (["monthly", "annual"] as const).map(interval => ({ plan, interval, id: STRIPE_PRICE_IDS[`${plan}_${interval}`] })));
  if (selections.some(s => !/^price_[A-Za-z0-9_]+$/.test(s.id ?? "")) || new Set(selections.map(s => s.id)).size !== 6)
    return { ...result, reason: "School Stripe catalog is not initialized." };
  const fingerprint = JSON.stringify({ identity, ids: selections.map(s => s.id) });
  if (cached?.fingerprint === fingerprint && cached.until > Date.now()) return { ...result, ready: true, catalogReady: true, checkedSchoolPrices: 6 };
  try {
    const stripe = getStripe();
    for (const { plan, interval, id } of selections) {
      const price = await stripe.prices.retrieve(id, {}, { timeout: 12000, maxNetworkRetries: 0 });
      assertCourse360LaunchOnboardingSchoolPrice(price, id, plan, interval, identity.livemode);
      const product = typeof price.product === "string" ? await stripe.products.retrieve(price.product, {}, { timeout: 12000, maxNetworkRetries: 0 }) : price.product;
      if (!product || "deleted" in product || !product.active) throw new Error("School signup product unavailable");
    }
    cached = { fingerprint, until: Date.now() + 60000 };
    return { ...result, ready: true, catalogReady: true, checkedSchoolPrices: 6 };
  } catch {
    cached = undefined;
    return { ...result, reason: "School Stripe catalog verification is unavailable or failed." };
  }
}
