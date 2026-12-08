/**
 * When a course is copied, its landing page blocks are copied verbatim. Any
 * enrollment CTA that was set up as a direct checkout for the ORIGINAL course
 * would keep selling the original course from the copy's page. This module
 * rewrites those CTAs so they point at the copied course's default checkout.
 *
 * Handled:
 *  - "Direct Checkout" product pickers (checkoutProductType/Id, and the hero /
 *    link variants) that target the original course.
 *  - "Pricing Option Checkout" CTAs that target the original course. Pricing
 *    options are not copied, so these become a direct checkout of the copy.
 *  - Hard-coded checkout URLs to the original course's slug
 *    (/checkout/<slug>, /checkout/course/<slug>, /courses/<slug>?checkout=1).
 *    Option/tier query params belong to the original course and are dropped.
 *
 * CTAs that point at any other product are left alone.
 */

export interface CopiedCourseCheckoutRemap {
  oldCourseId: number;
  newCourseId: number;
  oldSlug?: string | null;
  newSlug?: string | null;
  /** lms_courses.type of the copy, used as the product type for converted pricing-option CTAs. */
  courseType?: string | null;
}

// Product types the CTA product picker uses for rows of lms_courses.
const COURSE_PRODUCT_TYPES = new Set(["", "course", "cohort", "quiz"]);

const CHECKOUT_PRODUCT_KEYS: Array<[typeKey: string, idKey: string]> = [
  ["checkoutProductType", "checkoutProductId"],
  ["heroCheckoutProductType", "heroCheckoutProductId"],
  ["linkCheckoutProductType", "linkCheckoutProductId"],
];

const PRICING_OPTION_KEYS: Array<{ behavior: string; courseId: string; optionId: string; productType: string; productId: string }> = [
  { behavior: "ctaBehavior", courseId: "ctaPricingOptionCourseId", optionId: "ctaPricingOptionId", productType: "checkoutProductType", productId: "checkoutProductId" },
  { behavior: "behavior", courseId: "pricingOptionCourseId", optionId: "pricingOptionId", productType: "checkoutProductType", productId: "checkoutProductId" },
  { behavior: "heroBehavior", courseId: "heroPricingOptionCourseId", optionId: "heroPricingOptionId", productType: "heroCheckoutProductType", productId: "heroCheckoutProductId" },
  { behavior: "linkBehavior", courseId: "linkPricingOptionCourseId", optionId: "linkPricingOptionId", productType: "linkCheckoutProductType", productId: "linkCheckoutProductId" },
];

const COURSE_SPECIFIC_QUERY_PARAMS = new Set(["option", "tier", "pricingOptionId", "pricing_option_id"]);

function sameId(value: unknown, id: number): boolean {
  if (value === null || value === undefined || value === "") return false;
  return Number(value) === id;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function productTypeFor(courseType?: string | null): string {
  return courseType === "cohort" || courseType === "quiz" ? courseType : "course";
}

function cleanQuery(query: string | undefined): string {
  if (!query) return "";
  const sep = query.includes("&amp;") ? "&amp;" : "&";
  const kept = query
    .slice(1)
    .split(/&amp;|&/)
    .filter(part => part && !COURSE_SPECIFIC_QUERY_PARAMS.has(part.split("=")[0]));
  return kept.length ? `?${kept.join(sep)}` : "";
}

/** Rewrites checkout URLs for the original course's slug inside a string (plain URL or HTML). */
export function remapCheckoutUrlsInString(value: string, remap: CopiedCourseCheckoutRemap): string {
  const { oldSlug, newSlug } = remap;
  if (!oldSlug || !newSlug || oldSlug === newSlug || !value.includes(oldSlug)) return value;
  const slug = escapeRegExp(oldSlug);
  const query = `(\\?[^\\s"'<>#)]*)?`;
  const end = `(?![A-Za-z0-9_-])`;
  let out = value.replace(
    new RegExp(`/checkout/((?:course|cohort|quiz)/)?${slug}${end}${query}`, "g"),
    (_m, typeSegment: string | undefined, q: string | undefined) => `/checkout/${typeSegment ?? ""}${newSlug}${cleanQuery(q)}`,
  );
  out = out.replace(
    new RegExp(`/courses/${slug}${end}(\\?[^\\s"'<>#)]*)`, "g"),
    (m, q: string) => (/(?:^|[?&;])checkout=(?:1|true)\b/.test(q) ? `/courses/${newSlug}${cleanQuery(q)}` : m),
  );
  return out;
}

function remapObject(obj: Record<string, unknown>, remap: CopiedCourseCheckoutRemap): Record<string, unknown> {
  const { oldCourseId, newCourseId } = remap;
  const next: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) next[k] = remapValue(v, remap);

  for (const [typeKey, idKey] of CHECKOUT_PRODUCT_KEYS) {
    if (sameId(next[idKey], oldCourseId) && COURSE_PRODUCT_TYPES.has(String(next[typeKey] ?? ""))) {
      next[idKey] = newCourseId;
    }
  }

  for (const keys of PRICING_OPTION_KEYS) {
    if (!sameId(next[keys.courseId], oldCourseId)) continue;
    if (next[keys.behavior] === "pricing_option") {
      next[keys.behavior] = "direct_checkout";
      next[keys.productType] = productTypeFor(remap.courseType);
      next[keys.productId] = newCourseId;
    }
    next[keys.courseId] = null;
    next[keys.optionId] = null;
  }
  return next;
}

function remapValue(value: unknown, remap: CopiedCourseCheckoutRemap): unknown {
  if (typeof value === "string") return remapCheckoutUrlsInString(value, remap);
  if (Array.isArray(value)) return value.map(v => remapValue(v, remap));
  if (value && typeof value === "object") return remapObject(value as Record<string, unknown>, remap);
  return value;
}

/**
 * Rewrites a stored blocks column (JSON text, parsed JSON, or HTML/plain text)
 * so checkout CTAs for the original course point to the copy. Returns the same
 * shape it was given.
 */
export function remapCopiedCourseCheckoutCtas<T>(value: T, remap: CopiedCourseCheckoutRemap): T {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        return JSON.stringify(remapValue(JSON.parse(value), remap)) as T;
      } catch {
        // Not JSON; fall through to plain string handling.
      }
    }
    return remapCheckoutUrlsInString(value, remap) as T;
  }
  return remapValue(value, remap) as T;
}
