import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { digitalBundles, digitalBundleItems, digitalBundlePurchases, digitalProducts } from "../../drizzle/schema";
import { hasCourse360SourceEntitlement } from "./course360HostedCheckoutEntitlements";
import { course360DigitalBundleReservations as reservations, type DigitalBundleReservation } from "./course360LaunchContinuationDigitalBundleTables";

export const COURSE360_DIGITAL_BUNDLE_FAMILY = "course360_digital_bundle_v1";
export const digitalBundleHash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export type DigitalBundleSnapshot = {
  version: 1; bundleId: number; orgId: number; slug: string; title: string; subtitle: string | null; baseUrl: string;
  originalPrice: string; discountPrice: string; currency: string; grossMinor: number; discountMinor: number; amountMinor: number;
  feePercent: number; feeMinor: number; affiliateCode: string | null;
  promo: { id: number; code: string; type: "percentage" | "fixed"; value: number } | null;
  items: Array<{ itemId: number; productId: number; title: string; slug: string; accessDays: number | null; maxDownloads: number | null }>;
};
export function digitalBundleMinor(value: string): number {
  if (!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(value)) throw new Error("Invalid saved digital bundle decimal amount");
  const [whole, fraction = ""] = value.split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(result) || result > 99999999) throw new Error("Digital bundle amount is outside supported provider limits");
  return result;
}
export function readDigitalBundleSnapshot(row: DigitalBundleReservation): DigitalBundleSnapshot {
  const s: DigitalBundleSnapshot = JSON.parse(row.snapshot);
  if (s.version !== 1 || s.orgId !== row.orgId || s.bundleId !== row.bundleId || digitalBundleHash(s) !== row.fingerprint || !Array.isArray(s.items) || !s.items.length || new Set(s.items.map(i => i.productId)).size !== s.items.length || !Number.isSafeInteger(s.amountMinor) || s.amountMinor < 0 || s.grossMinor - s.discountMinor !== s.amountMinor) throw new Error("Digital bundle immutable snapshot mismatch");
  return s;
}
export function digitalBundleMetadata(row: DigitalBundleReservation): Record<string, string> {
  const s = readDigitalBundleSnapshot(row);
  return { type: COURSE360_DIGITAL_BUNDLE_FAMILY, digital_bundle_reservation_id: row.id, bundle_id: String(row.bundleId), org_id: String(row.orgId), user_id: String(row.userId), fingerprint: row.fingerprint, gateway: row.gateway, stripe_account_id: row.accountId, livemode: String(row.livemode), content_type: "digital_bundle", content_id: String(row.bundleId), trigger_order_type: "digital_bundle", ...(s.affiliateCode ? { affiliate_code: s.affiliateCode } : {}), ...(s.promo ? { internal_coupon_id: String(s.promo.id), internal_coupon_code: s.promo.code } : {}) };
}
/** Caller must already verify authenticated learner, selected school and host. Legacy receipt alone is not delivery authority. */
export async function hasCourse360DigitalBundleAuthority(db: any, input: { orgId: number; userId: number; bundleId: number }, now = Date.now()): Promise<boolean> {
  const [bundle] = await db.select().from(digitalBundles).where(and(eq(digitalBundles.id, input.bundleId), eq(digitalBundles.orgId, input.orgId))).limit(1);
  if (!bundle) return false;
  const receipts = await db.select().from(digitalBundlePurchases).where(and(eq(digitalBundlePurchases.bundleId, input.bundleId), eq(digitalBundlePurchases.userId, input.userId)));
  if (!receipts.length) return false;
  const managed = await db.select().from(reservations).where(and(eq(reservations.orgId, input.orgId), eq(reservations.userId, input.userId), eq(reservations.bundleId, input.bundleId)));
  const receiptCurrent = receipts.some((receipt: any) => {
    const linked = managed.filter((r: DigitalBundleReservation) => r.canonicalPurchaseId === receipt.id || r.stripeSessionId != null && r.stripeSessionId === receipt.stripeCheckoutSessionId);
    return linked.length ? linked.some((r: DigitalBundleReservation) => r.status === "completed" && r.canonicalPurchaseId === receipt.id) : true;
  });
  if (!receiptCurrent) return false;
  const items = await db.select().from(digitalBundleItems).where(eq(digitalBundleItems.bundleId, input.bundleId));
  if (!items.length) return false;
  for (const item of items) {
    const [product] = await db.select().from(digitalProducts).where(and(eq(digitalProducts.id, item.productId), eq(digitalProducts.orgId, input.orgId))).limit(1);
    if (!product || !await hasCourse360SourceEntitlement(db, { orgId: input.orgId, userId: input.userId, family: "download", resourceId: item.productId }, now)) return false;
  }
  return true;
}
