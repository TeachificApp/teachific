import type Stripe from "stripe";
import type { DigitalBundleReservation } from "./course360LaunchContinuationDigitalBundleTables";
import { readDigitalBundleSnapshot, digitalBundleMetadata } from "./course360LaunchContinuationDigitalBundleAuthority";

/** No customer email/current configuration enters the idempotent request. Redirects never authorize access. */
export function digitalBundleProviderRequest(row: DigitalBundleReservation): NonNullable<Parameters<Stripe["checkout"]["sessions"]["create"]>[0]> {
  const s = readDigitalBundleSnapshot(row);
  return { mode: "payment", client_reference_id: String(row.userId), metadata: digitalBundleMetadata(row), line_items: [{ price_data: { currency: s.currency, product_data: { name: s.title, ...(s.subtitle ? { description: s.subtitle } : {}) }, unit_amount: s.amountMinor }, quantity: 1 }], ...(s.feeMinor ? { payment_intent_data: { application_fee_amount: s.feeMinor } } : {}), expires_at: Math.floor(new Date(row.expiresAt).getTime() / 1000), success_url: `${s.baseUrl}/my-downloads?success=1`, cancel_url: `${s.baseUrl}/bundles/${encodeURIComponent(s.slug)}` };
}
export const digitalBundleProviderKey = (row: DigitalBundleReservation) => `course360_digital_bundle:${row.id}`;
