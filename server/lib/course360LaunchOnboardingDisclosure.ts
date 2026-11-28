import type Stripe from "stripe";
import { COURSE360_PRICES, course360StripeCents, type Course360PriceKey } from "../../shared/course360Pricing";
import { COURSE360_CROSS_TOOL_OFFERS, type Course360CrossToolOfferKey } from "../../shared/course360CrossToolOffers";

export type Course360LaunchBillingDisclosure = {
  trialEligible: boolean; trialDays: 0 | 14; cardRequired: true;
  interval: "monthly" | "annual"; currency: "usd";
  firstChargeTiming: "after_trial" | "at_checkout";
  firstChargeAt: number | null; amountDueNowCents: number | null;
  catalogRecurringAmountCents: number | null;
  providerConfirmationRequired: true;
};
/** Derived from the immutable persisted reservation, never the caller's requested trial.
 * No policy change: abandoned reservations still consume trial history. Stripe's
 * final confirmation supplies taxes/discounts and the exact trial-end charge date.
 */
export function course360LaunchCheckoutBillingDisclosure(
  record: { trial: boolean; interval: string; selection: string; product: string; spec: string },
  session?: Pick<Stripe.Checkout.Session, "amount_total" | "subscription">,
): Course360LaunchBillingDisclosure {
  if (!["monthly", "annual"].includes(record.interval)) throw new Error("Invalid immutable billing interval");
  const interval = record.interval as "monthly" | "annual";
  const spec = JSON.parse(record.spec);
  const offer = COURSE360_CROSS_TOOL_OFFERS[spec.metadata?.cross_tool_offer as Course360CrossToolOfferKey];
  const key = (["platform", "signup"].includes(record.product) ? record.selection : `${record.product === "quiz_creator" ? "quiz_creator" : record.product}_${record.selection}`) as Course360PriceKey;
  const dollars = offer ? offer[interval] : COURSE360_PRICES[key]?.[interval];
  const sub = session?.subscription;
  return { trialEligible: record.trial, trialDays: record.trial ? 14 : 0, cardRequired: true, interval, currency: "usd",
    firstChargeTiming: record.trial ? "after_trial" : "at_checkout",
    firstChargeAt: record.trial && sub && typeof sub !== "string" && !("deleted" in sub) ? sub.trial_end ?? null : null,
    amountDueNowCents: typeof session?.amount_total === "number" ? session.amount_total : null,
    catalogRecurringAmountCents: dollars == null ? null : course360StripeCents(dollars), providerConfirmationRequired: true };
}
