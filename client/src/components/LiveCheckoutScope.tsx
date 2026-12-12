/**
 * Marks public (live) pages for checkout buttons and in-page checkout blocks,
 * and tells them which product the page is about, read from the URL.
 * Editors are never wrapped, so buttons on an editor canvas don't navigate.
 */
import React from "react";
import { useLocation } from "wouter";
import { PageCheckoutProductProvider, type PageCheckoutProduct } from "@/lib/pageCheckoutProduct";

const LIVE_PREFIXES = [
  "/courses/", "/school", "/learn/", "/downloads/", "/shop/", "/product/", "/products/",
  "/webinar/", "/p/", "/funnel/", "/forms/", "/community/", "/collections", "/education-library",
  "/policies", "/my-courses",
];

/** Product a public URL is about, if any. Exported for tests. */
export function pageProductFromPath(path: string): PageCheckoutProduct | null {
  const seg = path.split("?")[0].split("/").filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch { return s; } });
  const [a, b, c] = seg;
  if (a === "courses" && b && !/^\d+$/.test(b)) return { contentType: "course", slug: b };
  if (a === "courses" && b && /^\d+$/.test(b)) return { contentType: "course", pickerType: "course", id: Number(b) };
  if (a === "school" && (b === "courses" || c === "courses")) {
    const id = b === "courses" ? seg[2] : seg[3];
    if (id && /^\d+$/.test(id)) return { contentType: "course", pickerType: "course", id: Number(id) };
  }
  if (a === "learn" && b && /^\d+$/.test(b)) return { contentType: "course", pickerType: "course", id: Number(b) };
  if ((a === "downloads" || a === "shop") && b) return { contentType: "download", slug: b };
  if ((a === "product" || a === "products") && b) return { contentType: "physical_product", slug: b };
  if (a === "webinar" && b) return { contentType: "webinar", slug: b };
  return null;
}

export function isLivePagePath(path: string): boolean {
  const clean = path.split("?")[0];
  if (clean === "/" || clean === "") return true;
  // Editors and builders are never live, even under a public-looking prefix.
  if (/\/(edit|editor|[a-z-]*builder|checkout-editor)(\/|$)/.test(clean)) return false;
  return LIVE_PREFIXES.some(prefix => clean === prefix.replace(/\/$/, "") || clean.startsWith(prefix));
}

export function LiveCheckoutScope({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  if (!isLivePagePath(location)) return <>{children}</>;
  return <PageCheckoutProductProvider product={pageProductFromPath(location)}>{children}</PageCheckoutProductProvider>;
}
