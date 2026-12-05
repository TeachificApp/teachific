type PriceRow = Record<string, unknown>;
export const COURSE360_CATALOG_PRICE_DETAILS = "See item details";
const currencies = new Set(Intl.supportedValuesOf("currency"));
const amountPattern = /^\d{1,8}(?:\.\d{1,2})?$/;
const periods: Record<string, string> = { monthly: "month", quarterly: "quarter", annual: "year" };
function zeroOrAbsent(value: unknown): boolean {
  return value == null || value === 0 || (typeof value === "string" && amountPattern.test(value) && Number(value) === 0);
}
function validTrialDays(value: unknown): boolean {
  if (zeroOrAbsent(value)) return true;
  return (typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value)))
    && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}
function ordinarySubscription(row: PriceRow): boolean {
  return validTrialDays(row.trialDays) && [row.downPayment, row.installmentCount, row.installmentAmount].every(zeroOrAbsent);
}
function restricted(row: PriceRow): boolean {
  return !!(row.bundleOnly || row.isFree || row.enrollmentClosed || row.hidePricingOptions || row.isTeamPricing || row.ctaUrl || (row.checkoutMode && row.checkoutMode !== "native"));
}
/** Database decimal/string amounts are DOLLARS, not Stripe minor units.
 * Keep the existing one-time label; recurring labels retain their actual period.
 * No estimated monthly equivalent, inferred interval, discount or model price. */
export function formatCourse360CatalogPrice(row: PriceRow, hasOptions = false): string {
  const details = COURSE360_CATALOG_PRICE_DETAILS;
  if (hasOptions || restricted(row)) return details;
  if (typeof row.price !== "string" || !amountPattern.test(row.price) || Number(row.price) <= 0 || typeof row.currency !== "string" || !/^[A-Za-z]{3}$/.test(row.currency)) return details;
  const currency = row.currency.toUpperCase();
  if (!currencies.has(currency)) return details;
  const amount = Number(row.price).toFixed(2);
  if (row.pricingType === "subscription") {
    const period = typeof row.subscriptionInterval === "string" && Object.hasOwn(periods, row.subscriptionInterval) ? periods[row.subscriptionInterval] : undefined;
    if (!period || !ordinarySubscription(row)) return details;
    // This is the ongoing recurring rate, not a trial/free-checkout promise.
    return `${currency === "USD" ? "$" : `${currency} `}${amount} per ${period}`;
  }
  if (row.pricingType && row.pricingType !== "one_time") return details;
  return `${currency} ${amount}`;
}
/** Only active, joined exact-parent/exact-school options may be fallback defaults.
 * Prefer a UNIQUE persisted default when the schema provides one. Otherwise a
 * single active option is unambiguous. Never invent a cheapest/first-sort default.
 * The current native LMS schema does not have isDefault. */
export function selectCourse360CatalogDefaultOption(options: PriceRow[], parentId: unknown, orgId: unknown): PriceRow | undefined {
  if (!Number.isSafeInteger(parentId) || Number(parentId) <= 0 || !Number.isSafeInteger(orgId) || Number(orgId) <= 0) return undefined;
  const active = options.filter(option => option.isActive === true && option.parentId === parentId && option.ownerOrgId === orgId);
  const defaults = active.filter(option => option.isDefault === true);
  if (defaults.length > 1) return undefined;
  if (defaults.length === 1) return defaults[0];
  return active.length === 1 ? active[0] : undefined;
}
/** Changes only supported LMS subscription pricing, leaving option-based one-time
 * behavior conservative. Parent visibility/free/closed guards cannot be bypassed
 * by a secondary option, and LMS options inherit the saved parent currency.
 * CourseLanding uses the saved base as primary unless a secondary is selected:
 * prefer that valid subscription price regardless of the number of options. */
export function course360CatalogCoursePrice(row: PriceRow, options: PriceRow[]): string {
  if (restricted(row) || (row.pricingType && !["one_time", "subscription"].includes(String(row.pricingType)))) return COURSE360_CATALOG_PRICE_DETAILS;
  if (row.pricingType === "subscription") {
    // Do not let a secondary option bypass parent trial/payment-plan guards.
    if (!ordinarySubscription(row)) return COURSE360_CATALOG_PRICE_DETAILS;
    const primary = formatCourse360CatalogPrice(row);
    if (primary !== COURSE360_CATALOG_PRICE_DETAILS) return primary;
  }
  if (!options.length) return formatCourse360CatalogPrice(row);
  const option = selectCourse360CatalogDefaultOption(options, row.id, row.orgId);
  if (!option || option.pricingType !== "subscription") return COURSE360_CATALOG_PRICE_DETAILS;
  return formatCourse360CatalogPrice({ ...option, currency: row.currency, trialDays: row.trialDays });
}
