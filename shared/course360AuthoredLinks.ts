/** Resolve an explicitly authored bare external domain without rewriting internal links.
 * This is a presentation helper, not an authorization check or a URL allowlist.
 * Stored copy, query strings, paths, fragments and explicit schemes remain intact.
 */
export function normalizeAuthoredLink(value: string | null | undefined): string {
  if (typeof value !== "string") return value ?? "";
  const candidate = value.trim();
  if (!candidate || /^[/.?#]/.test(candidate) || /[\\\u0000-\u001f\u007f]/u.test(candidate)) return value;
  const authority = candidate.split(/[/?#]/, 1)[0];
  // User-info is never inferred; a plain email address is not a web domain.
  if (authority.includes("@") || /\s/u.test(authority)) return value;
  const host = authority.replace(/:\d{1,5}$/, "").replace(/\.$/, "");
  // Preserve explicit schemes, local route names and ordinary relative files.
  if (host.includes(":")) return value;
  const lastLabel = host.split(".").at(-1) ?? "";
  if (/^(?:html?|pdf|docx?|xlsx?|pptx?|csv|tsv|txt|md|rtf|odt|ods|odp|epub|ics|json|xml|ya?ml|zip|tar|gz|bz2|xz|rar|png|jpe?g|gif|svg|webp|ico|avif|bmp|tiff?|mp[34]|m4[av]|webm|mov|avi|mkv|wav|ogg|oga|flac|aac|css|js|mjs|cjs|tsx?|jsx|map|woff2?|ttf|otf)$/i.test(lastLabel)) return value;
  try {
    const parsed = new URL(`https://${candidate}`);
    const labels = parsed.hostname.replace(/\.$/, "").split(".");
    if (labels.length < 2 || !labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) return value;
    if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/i.test(labels.at(-1) ?? "")) return value;
    if (parsed.username || parsed.password) return value;
    return `https://${candidate}`;
  } catch {
    return value;
  }
}
