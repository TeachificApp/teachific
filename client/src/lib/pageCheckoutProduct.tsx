/**
 * The product a public page is about (a course sales page, a download page,
 * a webinar page, a lesson's course…). Checkout buttons and in-page checkout
 * blocks that have no product picked fall back to it.
 */
import React, { createContext, useContext, useEffect } from "react";

export interface PageCheckoutProduct {
  /** Hosted checkout content type (course, download, webinar, …). */
  contentType: string;
  /** Hosted checkout slug (numeric id for membership plans and bundles). */
  slug?: string;
  /** When only a database id is known (e.g. /learn/:courseId): picker type + id. */
  pickerType?: string;
  id?: number;
}

const PageCheckoutProductContext = createContext<PageCheckoutProduct | null>(null);

// Mirror for imperative click handlers (rich-text CTA buttons) that run outside React.
let currentPageProduct: PageCheckoutProduct | null = null;
// Count of live (public) pages mounted. Editors never mount the provider, so
// clicking a checkout button on an editor canvas never navigates away.
let livePages = 0;

export function isLiveCheckoutPage(): boolean {
  return livePages > 0;
}

export function getPageCheckoutProduct(): PageCheckoutProduct | null {
  return currentPageProduct;
}

export function usePageCheckoutProduct(): PageCheckoutProduct | null {
  return useContext(PageCheckoutProductContext);
}

export function PageCheckoutProductProvider({ product, children }: { product: PageCheckoutProduct | null | undefined; children: React.ReactNode }) {
  const value = product?.contentType && (product.slug || (product.pickerType && product.id)) ? product : null;
  const key = value ? `${value.contentType}:${value.slug ?? ""}:${value.id ?? ""}` : "";
  useEffect(() => {
    livePages += 1;
    return () => { livePages -= 1; };
  }, []);
  useEffect(() => {
    if (!value) return;
    const previous = currentPageProduct;
    currentPageProduct = value;
    return () => { if (currentPageProduct === value) currentPageProduct = previous; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const parent = useContext(PageCheckoutProductContext);
  return (
    <PageCheckoutProductContext.Provider value={value ?? parent}>
      {children}
    </PageCheckoutProductContext.Provider>
  );
}

/** Hosted checkout URL for a button's explicitly picked product (picker type + id). */
export function checkoutGoUrl(type: string, id: number | string, pricingOptionId?: number | null): string {
  const option = pricingOptionId ? `?option=${pricingOptionId}` : "";
  return `/api/checkout/go/${encodeURIComponent(type)}/${encodeURIComponent(String(id))}${option}`;
}

export function pageProductCheckoutUrl(product: PageCheckoutProduct): string {
  if (product.slug) return `/checkout/${product.contentType}/${encodeURIComponent(product.slug)}`;
  return checkoutGoUrl(product.pickerType ?? product.contentType, product.id ?? 0);
}

/**
 * Where a "checkout" button should send the buyer: its own picked product
 * first, else the page's product. Null when neither is known.
 */
export function resolveButtonCheckoutUrl(picked: { type?: string | null; id?: number | string | null } | null | undefined, fallback = getPageCheckoutProduct()): string | null {
  if (!isLiveCheckoutPage()) return null;
  if (picked?.type && picked.id != null && picked.id !== "" && Number(picked.id) > 0) return checkoutGoUrl(picked.type, picked.id);
  if (fallback) return pageProductCheckoutUrl(fallback);
  return null;
}

/**
 * Link for a page-builder call-to-action: the URL the author typed, or — when
 * it's left empty — the checkout for the product this page is about. Only
 * live pages have a page product, so editor canvases keep "#".
 */
export function ctaHrefOrPageCheckout(url: string | null | undefined, pageProduct: PageCheckoutProduct | null, normalize: (url: string) => string = (u) => u): string {
  const trimmed = (url ?? "").trim();
  if ((!trimmed || trimmed === "#") && pageProduct) return pageProductCheckoutUrl(pageProduct);
  return normalize(trimmed || "#");
}
