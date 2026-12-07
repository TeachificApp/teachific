import { normalizeAuthoredLink } from "@shared/course360AuthoredLinks";
import { renderMathInFragment } from "./renderAuthoredMath";

/** Normalize anchor destinations in a detached rendering copy, never persisted HTML.
 * Parsing does not execute scripts and is not a replacement for existing sanitization.
 * Keep the original bytes when no anchor actually needs correction.
 */
export function normalizeAuthoredHtmlLinks(html: string): string {
  return normalizeAuthoredHtml(html, { renderMath: true });
}

/** Links only (no math rendering): used before DOMPurify, which would strip KaTeX's SVG. */
export function normalizeAuthoredHtmlLinksOnly(html: string): string {
  return normalizeAuthoredHtml(html, { renderMath: false });
}

/** Also renders stored TipTap equations (data-latex) with KaTeX so read-only views show them. */
function normalizeAuthoredHtml(html: string, { renderMath }: { renderMath: boolean }): string {
  if (!html || typeof document === "undefined") return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  let changed = false;
  template.content.querySelectorAll("a[href], area[href]").forEach(anchor => {
    const original = anchor.getAttribute("href") ?? "";
    const normalized = normalizeAuthoredLink(original);
    if (normalized !== original) {
      anchor.setAttribute("href", normalized);
      changed = true;
    }
  });
  if (renderMath && html.includes("data-latex") && renderMathInFragment(template.content)) changed = true;
  return changed ? template.innerHTML : html;
}
