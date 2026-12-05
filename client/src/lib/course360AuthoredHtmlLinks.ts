import { normalizeAuthoredLink } from "@shared/course360AuthoredLinks";

/** Normalize anchor destinations in a detached rendering copy, never persisted HTML.
 * Parsing does not execute scripts and is not a replacement for existing sanitization.
 * Keep the original bytes when no anchor actually needs correction.
 */
export function normalizeAuthoredHtmlLinks(html: string): string {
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
  return changed ? template.innerHTML : html;
}
