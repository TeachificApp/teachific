/**
 * In-page checkout: a school's hosted checkout page (/checkout/:type/:slug)
 * framed inside any page, lesson or funnel so buyers never leave the page.
 *
 * The framed page runs with ?embed=1. It reports its height to the parent so
 * the frame grows with the form, and it sends full-page navigations (sign in,
 * "go to my course") to the top window.
 */

export const IN_PAGE_CHECKOUT_BLOCK_TYPE = "in_page_checkout" as const;
export const IN_PAGE_CHECKOUT_HEIGHT_MESSAGE = "course360:in-page-checkout:height";

/** Content types the hosted checkout page can sell. */
export const IN_PAGE_CHECKOUT_CONTENT_TYPES = [
  "course", "download", "physical_product", "webinar", "membership_plan", "workshop", "bundle",
] as const;
export type InPageCheckoutContentType = typeof IN_PAGE_CHECKOUT_CONTENT_TYPES[number];

export const IN_PAGE_CHECKOUT_TYPE_LABELS: Record<InPageCheckoutContentType, string> = {
  course: "Course",
  download: "Digital download",
  physical_product: "Physical product",
  webinar: "Webinar",
  membership_plan: "Membership plan",
  workshop: "Workshop",
  bundle: "Bundle",
};

export interface InPageCheckoutBlockData {
  /** Item to sell: hosted checkout content type + slug (numeric id for plans/bundles). */
  contentType?: InPageCheckoutContentType | "";
  slug?: string;
  /** Label kept for the editor and for email fallbacks. */
  itemTitle?: string;
  /** Optional heading shown above the frame. */
  heading?: string;
  /** Frame height before the checkout reports its own (px). */
  minHeight?: number;
  /** Max width of the frame (px); 0 = full width. */
  maxWidth?: number;
  /** Email fallback button (email can't run a checkout form). */
  emailButtonText?: string;
  emailButtonColor?: string;
}

export const IN_PAGE_CHECKOUT_DEFAULT_DATA: InPageCheckoutBlockData = {
  contentType: "",
  slug: "",
  itemTitle: "",
  heading: "",
  minHeight: 720,
  maxWidth: 1100,
  emailButtonText: "Buy now",
  emailButtonColor: "#179ca3",
};

export function inPageCheckoutPath(contentType: string, slug: string, embed = true): string {
  return `/checkout/${contentType}/${encodeURIComponent(slug)}${embed ? "?embed=1" : ""}`;
}

/** True when this checkout page was opened by an in-page checkout block. */
export function isInPageCheckoutEmbed(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("embed") === "1";
}

export function isFramed(): boolean {
  try { return window.self !== window.top; } catch { return true; }
}

/** Navigate the whole browser tab (not just the frame). */
export function navigateTop(url: string) {
  try {
    if (window.top && window.top !== window.self) {
      window.top.location.href = new URL(url, window.location.href).toString();
      return;
    }
  } catch {
    // Cross-origin parent: fall through to a top-level navigation request.
    window.open(new URL(url, window.location.href).toString(), "_top");
    return;
  }
  window.location.href = url;
}

/** Path of the page that holds the frame, when we are allowed to read it. */
export function parentPagePath(): string | null {
  try {
    if (window.top && window.top !== window.self) {
      return window.top.location.pathname + window.top.location.search + window.top.location.hash;
    }
  } catch { /* cross-origin parent */ }
  return null;
}

/**
 * Choose the frame src. Same host as the page → relative path, so the frame
 * shares the buyer's sign-in cookie. Otherwise (editor previews on the app
 * domain) → the school's absolute checkout URL.
 */
export function chooseInPageCheckoutSrc(target: { path: string; url: string; orgSlug: string; customDomain: string | null }, currentHost = typeof window !== "undefined" ? window.location.host : ""): string {
  const host = currentHost.toLowerCase();
  const customHost = (target.customDomain ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
  let targetHost = "";
  try { targetHost = new URL(target.url).host.toLowerCase(); } catch { /* ignore */ }
  const onSchoolHost =
    host === targetHost ||
    (!!customHost && host === customHost) ||
    host.startsWith(`${target.orgSlug.toLowerCase()}.`);
  const base = onSchoolHost ? target.path : target.url;
  return `${base}${base.includes("?") ? "&" : "?"}embed=1`;
}
