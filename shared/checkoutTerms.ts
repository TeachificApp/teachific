/**
 * Checkout terms: what a buyer must see and agree to before paying a school.
 *
 * Modelled on the ultrasound-app setup (product-level override → site-wide
 * default → fallback), with the school as the "site" level:
 *
 *   item override  →  school (org) setting  →  platform fallback
 *
 * Three things are resolved:
 *   1. Whether the terms checkbox is shown before checkout at all
 *      (school switch "Show terms before checkout", item can force show/hide).
 *   2. The agreement sentence and its two links. Links fall back to the
 *      school's own Terms of Service / Privacy Policy when the school wrote
 *      them, and only then to the platform's URLs.
 *   3. Additional terms: an extra block of text for digital downloads or for
 *      products (physical products, bundles, memberships). Set school-wide,
 *      and replaceable or removable per item. Any item may also add its own.
 *
 * Pure module: used by the server (resolution + enforcement) and the client.
 */

export type CheckoutTermsDisplayMode = "inherit" | "show" | "hide";
export type CheckoutAdditionalTermsMode = "inherit" | "custom" | "none";

export const CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH = 5000;
export const CHECKOUT_TERMS_REQUIRED_MESSAGE =
  "Please review and accept this school's terms before checkout.";

export interface SchoolCheckoutTermsSettings {
  /** Extra terms shown when buying a digital download. Empty = none. */
  downloadTerms: string;
  /** Extra terms shown when buying a product (physical product, bundle, membership). Empty = none. */
  productTerms: string;
}

export interface ItemCheckoutTermsOverride {
  display: CheckoutTermsDisplayMode;
  additionalTermsMode: CheckoutAdditionalTermsMode;
  additionalTermsText: string;
}

export const DEFAULT_SCHOOL_CHECKOUT_TERMS: SchoolCheckoutTermsSettings = { downloadTerms: "", productTerms: "" };
export const DEFAULT_ITEM_CHECKOUT_TERMS: ItemCheckoutTermsOverride = { display: "inherit", additionalTermsMode: "inherit", additionalTermsText: "" };

export type CheckoutAdditionalTermsCategory = "download" | "product";

/** Which school-wide "additional terms" apply to a checkout content type, if any. */
export function checkoutAdditionalTermsCategory(contentType: string): CheckoutAdditionalTermsCategory | null {
  if (contentType === "download" || contentType === "digital_bundle") return "download";
  if (["physical_product", "bundle", "membership", "membership_plan"].includes(contentType)) return "product";
  return null;
}

const clip = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

/** Tolerant parser: unknown or malformed values fall back to the defaults. */
export function parseSchoolCheckoutTerms(raw: unknown): SchoolCheckoutTermsSettings {
  let value: any = raw;
  if (typeof raw === "string") { try { value = JSON.parse(raw); } catch { value = null; } }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ...DEFAULT_SCHOOL_CHECKOUT_TERMS };
  return {
    downloadTerms: clip(value.downloadTerms, CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH),
    productTerms: clip(value.productTerms, CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH),
  };
}

export function parseItemCheckoutTerms(raw: unknown): ItemCheckoutTermsOverride {
  let value: any = raw;
  if (typeof raw === "string") { try { value = JSON.parse(raw); } catch { value = null; } }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ...DEFAULT_ITEM_CHECKOUT_TERMS };
  return {
    display: ["inherit", "show", "hide"].includes(value.display) ? value.display : "inherit",
    additionalTermsMode: ["inherit", "custom", "none"].includes(value.additionalTermsMode) ? value.additionalTermsMode : "inherit",
    additionalTermsText: clip(value.additionalTermsText, CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH),
  };
}

export interface PurchaseTermsFields {
  purchaseTermsAgreement?: string | null;
  purchaseTermsLink1Label?: string | null;
  purchaseTermsLink1Url?: string | null;
  purchaseTermsLink2Label?: string | null;
  purchaseTermsLink2Url?: string | null;
}

export type CheckoutTermsLinkKind = "school_terms" | "school_privacy" | "url";

export interface CheckoutTermsLink {
  label: string;
  /** "school_*" links open the school's own policy text; "url" links open `url`. */
  kind: CheckoutTermsLinkKind;
  url: string | null;
}

export interface ResolvedCheckoutTerms {
  /** True when the buyer must tick the agreement box before checkout. */
  required: boolean;
  /** True when the agreement sentence + policy links are shown (school/item setting). */
  showPolicies: boolean;
  agreementText: string;
  links: CheckoutTermsLink[];
  /** Extra terms text (downloads / products / item-specific). Null when none apply. */
  additionalTerms: string | null;
}

export interface ResolveCheckoutTermsInput {
  contentType: string;
  /** School switch "Show terms before checkout" (organizations.requireTermsAgreement). */
  schoolShowsTerms: boolean;
  schoolHasTermsOfService: boolean;
  schoolHasPrivacyPolicy: boolean;
  /** Item-level agreement sentence + links (existing per-item override fields). */
  itemPurchaseTerms?: PurchaseTermsFields | null;
  /** School-level agreement sentence + links (org payment settings). */
  schoolPurchaseTerms?: PurchaseTermsFields | null;
  platformTermsUrl?: string | null;
  platformPrivacyUrl?: string | null;
  school: SchoolCheckoutTermsSettings;
  item: ItemCheckoutTermsOverride;
}

const firstText = (...values: Array<string | null | undefined>) => {
  for (const value of values) {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (trimmed) return trimmed;
  }
  return "";
};

export function resolveCheckoutTerms(input: ResolveCheckoutTermsInput): ResolvedCheckoutTerms {
  const itemTerms = input.itemPurchaseTerms ?? {};
  const schoolTerms = input.schoolPurchaseTerms ?? {};

  const showPolicies = input.item.display === "show" ? true
    : input.item.display === "hide" ? false
    : input.schoolShowsTerms;

  const agreementText = firstText(itemTerms.purchaseTermsAgreement, schoolTerms.purchaseTermsAgreement) || "I agree to the";

  const link = (
    n: 1 | 2,
    defaultLabel: string,
    schoolKind: CheckoutTermsLinkKind,
    schoolHasDoc: boolean,
    platformUrl: string | null | undefined,
  ): CheckoutTermsLink | null => {
    const itemUrl = firstText(n === 1 ? itemTerms.purchaseTermsLink1Url : itemTerms.purchaseTermsLink2Url);
    const schoolUrl = firstText(n === 1 ? schoolTerms.purchaseTermsLink1Url : schoolTerms.purchaseTermsLink2Url);
    const label = firstText(
      n === 1 ? itemTerms.purchaseTermsLink1Label : itemTerms.purchaseTermsLink2Label,
      n === 1 ? schoolTerms.purchaseTermsLink1Label : schoolTerms.purchaseTermsLink2Label,
    ) || defaultLabel;
    if (itemUrl || schoolUrl) return { label, kind: "url", url: itemUrl || schoolUrl };
    if (schoolHasDoc) return { label, kind: schoolKind, url: null };
    const fallback = firstText(platformUrl);
    if (fallback) return { label, kind: "url", url: fallback };
    return null;
  };

  const links = [
    link(1, "Terms of Service", "school_terms", input.schoolHasTermsOfService, input.platformTermsUrl),
    link(2, "Privacy Policy", "school_privacy", input.schoolHasPrivacyPolicy, input.platformPrivacyUrl),
  ].filter((entry): entry is CheckoutTermsLink => entry !== null);

  let additionalTerms: string | null = null;
  if (input.item.additionalTermsMode === "custom") {
    additionalTerms = input.item.additionalTermsText.trim() || null;
  } else if (input.item.additionalTermsMode === "inherit") {
    const category = checkoutAdditionalTermsCategory(input.contentType);
    const text = category === "download" ? input.school.downloadTerms
      : category === "product" ? input.school.productTerms
      : "";
    additionalTerms = text.trim() || null;
  }

  return {
    required: showPolicies || additionalTerms !== null,
    showPolicies,
    agreementText,
    links,
    additionalTerms,
  };
}

/** Page-builder checkout blocks name products loosely; map them to checkout content types. */
export function embeddedProductTypeToCheckoutContentType(productType: string | null | undefined): string {
  switch (productType) {
    case "course": case "quiz": return "course";
    case "download": return "download";
    case "bundle": return "digital_bundle";
    case "physical": return "physical_product";
    case "membership": return "membership";
    default: return "other";
  }
}

/** Where a school's own policy page lives (works on the main domain and on school subdomains). */
export function schoolPolicyPath(orgSlug: string, tab: "terms" | "privacy") {
  return `/policies/${encodeURIComponent(orgSlug)}?tab=${tab}`;
}
