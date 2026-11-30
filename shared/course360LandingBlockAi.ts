/** Single-block AI changes copy only. Paths are relative to the block, including `data`.
 * Keep this explicit allowlist aligned with BlockPreview and the landing catalogs:
 * never recursively discover strings in arbitrary editor/provider configuration. */
export type LandingAiBlock = { id: string; type: string; visible?: boolean; data: Record<string, unknown> };
export type LandingAiTextPatch = { path: Array<string | number>; value: string };
export const LANDING_AI_MAX_PATCHES = 120;
export const LANDING_AI_MAX_TEXT_LENGTH = 12_000;
export const LANDING_AI_MAX_OUTPUT_LENGTH = 32_000;
type Slot = LandingAiTextPatch & { html: boolean };
const own = (value: object, key: string | number) => Object.prototype.hasOwnProperty.call(value, key);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const forbiddenPath = new Set(["__proto__", "prototype", "constructor"]);
const safeTags = new Set(["p", "br", "strong", "b", "em", "i", "u", "s", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "span", "div", "sup", "sub"]);
/** Deliberately small HTML grammar: formatting tags only, no attributes, links,
 * URLs, comments, declarations, scripts, styles or browser error-recovery tricks. */
export function isLandingAiSafeHtml(value: string): boolean {
  const tags = value.match(/<[^>]*>/g) ?? [];
  if (value.replace(/<[^>]*>/g, "").includes("<")) return false;
  const stack: string[] = [];
  for (const tag of tags) {
    const match = /^<(\/?)([a-z][a-z0-9]*)(\s*\/?)>$/i.exec(tag);
    if (!match || !safeTags.has(match[2].toLowerCase())) return false;
    const name = match[2].toLowerCase();
    if (name === "br") { if (match[1]) return false; continue; }
    if (match[3].includes("/")) return false;
    if (match[1]) { if (stack.pop() !== name) return false; }
    else stack.push(name);
  }
  return stack.length === 0;
}
// Detection only: never render HTML, decode into the saved copy, or loosen the
// original HTML grammar. Fixed-size entity names/code points and two passes bound
// canonicalization; unknown/invalid entities remain literal. This is a conservative
// display-text guard, not a claim to recognize every semantic expression of price.
const displayEntities: Readonly<Record<string, string>> = {
  dollar: "$", euro: "€", pound: "£", yen: "¥", curren: "¤", nbsp: " ",
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", colon: ":", sol: "/", period: ".",
  lbrace: "{", rbrace: "}", lcub: "{", rcub: "}", lsqb: "[", rsqb: "]",
  ensp: " ", emsp: " ", thinsp: " ", numsp: " ", puncsp: " ", hairsp: " ", tab: "\t", newline: "\n",
};
function canonicalDisplayText(value: string): string {
  // Inline formatting may split a currency code (U<strong>S</strong>D). Keep
  // actual block/line boundaries as whitespace rather than joining distinct words.
  let text = value.replace(/<\/?(p|br|h[1-6]|ul|ol|li|blockquote|div)\s*\/?>/gi, " ")
    .replace(/<\/?(?:strong|b|em|i|u|s|span|sup|sub)\s*>/gi, "");
  for (let pass = 0; pass < 2; pass++) {
    text = text.replace(/&#(x[0-9a-f]{1,6}(?![0-9a-f])|[0-9]{1,7}(?![0-9]));?|&([a-z][a-z0-9]{1,31});/gi, (entity, numeric: string | undefined, named: string | undefined) => {
      if (named) return displayEntities[named.toLowerCase()] ?? entity;
      const point = numeric?.toLowerCase().startsWith("x") ? parseInt(numeric.slice(1), 16) : Number(numeric);
      // HTML's legacy numeric replacement maps U+0080 to the euro symbol.
      if (point === 0x80) return "€";
      return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
        ? String.fromCodePoint(point) : entity;
    });
  }
  return text;
}
// Explicit currency codes avoid treating arbitrary three-letter words as money.
// Symbols use Unicode Sc, covering leading/trailing currencies beyond $/€/£/¥.
const currencyCodes = "AED|AFN|ALL|AMD|ANG|AOA|ARS|AUD|AWG|AZN|BAM|BBD|BDT|BGN|BHD|BIF|BMD|BND|BOB|BRL|BSD|BTN|BWP|BYN|BZD|CAD|CDF|CHF|CLP|CNY|COP|CRC|CUP|CVE|CZK|DJF|DKK|DOP|DZD|EGP|ERN|ETB|EUR|FJD|FKP|GBP|GEL|GHS|GIP|GMD|GNF|GTQ|GYD|HKD|HNL|HTG|HUF|IDR|ILS|INR|IQD|IRR|ISK|JMD|JOD|JPY|KES|KGS|KHR|KMF|KPW|KRW|KWD|KYD|KZT|LAK|LBP|LKR|LRD|LSL|LYD|MAD|MDL|MGA|MKD|MMK|MNT|MOP|MRU|MUR|MVR|MWK|MXN|MYR|MZN|NAD|NGN|NIO|NOK|NPR|NZD|OMR|PAB|PEN|PGK|PHP|PKR|PLN|PYG|QAR|RON|RSD|RUB|RWF|SAR|SBD|SCR|SDG|SEK|SGD|SHP|SLE|SLL|SOS|SRD|SSP|STN|SVC|SYP|SZL|THB|TJS|TMT|TND|TOP|TRY|TTD|TWD|TZS|UAH|UGX|USD|UYU|UZS|VES|VND|VUV|WST|XAF|XCD|XOF|XPF|YER|ZAR|ZMW|ZWG|ZWL";
const monetaryText = new RegExp(`(?:\\p{Sc}\\s*[+-]?\\s*(?:\\p{Nd}|[.,]\\p{Nd}))|(?:\\p{Nd}\\s*\\p{Sc})|(?:(?:^|[^\\p{L}])(?:${currencyCodes})\\s*[+-]?\\s*(?:\\p{Nd}|[.,]\\p{Nd}))|(?:\\p{Nd}\\s*(?:${currencyCodes})(?!\\p{L}))`, "iu");
const operationalText = /\{\{|\}\}|\$\{|\{%|%\}|\[\[|\]\]|https?:|javascript:|data:|mailto:|tel:|www\./i;
// Entire strings containing operational tokens, URLs or monetary amounts are
// protected rather than asking a model to reproduce embedded protected values.
function protectedText(value: string): boolean {
  if (operationalText.test(value) || monetaryText.test(value)) return true;
  const display = canonicalDisplayText(value);
  return operationalText.test(display) || monetaryText.test(display);
}
function slotsFor(block: LandingAiBlock): Slot[] {
  if (!record(block?.data)) return [];
  const d = block.data, result: Slot[] = [];
  const add = (object: Record<string, unknown>, key: string, path: Array<string | number>, html = false) => {
    if (!own(object, key) || typeof object[key] !== "string") return;
    const value = object[key] as string;
    if (value.length > LANDING_AI_MAX_TEXT_LENGTH || protectedText(value)
      || (html ? !isLandingAiSafeHtml(value) : /[<>]/.test(value))) return;
    result.push({ path: [...path, key], value, html });
  };
  const fields = (names: string[], html = false) => names.forEach(key => add(d, key, ["data"], html));
  const rows = (key: string, names: string[], htmlNames: string[] = [], strings = false) => {
    if (!Array.isArray(d[key])) return;
    (d[key] as unknown[]).forEach((row, i) => {
      if (strings && typeof row === "string") {
        if (row.length <= LANDING_AI_MAX_TEXT_LENGTH && !protectedText(row) && !/[<>]/.test(row)) {
          result.push({ path: ["data", key, i], value: row, html: false });
        }
      } else if (record(row)) {
        names.forEach(name => add(row, name, ["data", key, i]));
        htmlNames.forEach(name => add(row, name, ["data", key, i], true));
      }
    });
  };
  switch (block.type) {
    case "hero":
      fields(["headline", "headline2", "subheadline"], true); fields(["ctaText"]); rows("buttons", ["text"]); break;
    case "banner":
      fields(["headline", "headline2", "subheadline", "subtext", "ctaText", "ctaSecondaryText"]); rows("buttons", ["text"]); break;
    case "text":
      fields(["html"], true); fields(["heading", "body"]); break;
    case "ai_content": fields(["html"], true); break;
    case "heading": fields(["text", "headline", "heading"]); break;
    case "bullets": case "numbered_list": case "checklist":
      fields(["headline", "subHeading"], true); fields(["heading"]); rows("items", ["text"], [], true); break;
    case "faq":
      fields(["headline"], true); fields(["heading"]); rows("items", ["q", "question", "answer"], ["a"]); break;
    case "cta":
      fields(["headline", "headline2", "subtext", "heading", "subheading", "ctaText"]); rows("buttons", ["text"]); break;
    case "pricing_cta": case "cta_standalone":
      fields(["headline", "subtext"], true); fields(["ctaText"]); rows("buttons", ["text"]); break;
    case "text_media": case "image_text": case "text_image":
      fields(["headline", "heading", "body", "text", "ctaText"]); fields(["html"], true); break;
    case "text_block": case "bg_section": fields(["headline", "body"]); break;
    case "icon_grid": fields(["headline"], true); rows("items", ["title", "text"]); break;
    case "icon_list": fields(["headline"]); rows("items", ["text"]); break;
    case "feature_grid": fields(["headline"]); rows("features", ["title", "description"]); break;
    case "numbered_steps": case "checklist_steps": fields(["headline"]); rows("steps", ["title", "description"]); break;
    case "flip_cards": fields(["headline"], true); rows("cards", ["front", "back"]); break;
    case "alert": fields(["text"]); break;
    case "ticker": rows("items", [], [], true); break;
    case "button": fields(["text"]); break;
    case "curriculum_auto": case "pricing_options_auto": case "included_items_auto": fields(["headline"], true); break;
    case "course_outline": case "pricing": fields(["headline"]); break;
    case "two_column":
      for (const side of ["left", "right"]) {
        if (d[`${side}Type`] === "rich_text" || d[`${side}Type`] === undefined) fields([`${side}Html`], true);
        if (d[`${side}Type`] === "cta") fields([`${side}CtaText`]);
      }
      break;
    case "divided_columns": rows("columns", [], ["html"]); break;
    case "three_column": fields(["col1Html", "col2Html", "col3Html"], true); break;
    // Reviews/testimonials, instructors/hosts, code, media, checkout, automation,
    // integrations and containers of independent blocks are intentionally absent.
    default: break;
  }
  return result;
}
export function collectLandingAiTextSlots(block: LandingAiBlock): LandingAiTextPatch[] {
  return slotsFor(block).map(({ path, value }) => ({ path, value }));
}
export function landingAiTextSlotIsHtml(block: LandingAiBlock, path: Array<string | number>): boolean {
  return slotsFor(block).some(slot => JSON.stringify(slot.path) === JSON.stringify(path) && slot.html);
}
/** Atomic validation before any cloning or patch application; no structure, array
 * length, new field or protected value can change. Also used on the client. */
export function applyLandingAiTextPatches(block: LandingAiBlock, patches: LandingAiTextPatch[]): LandingAiBlock {
  if (!Array.isArray(patches) || !patches.length || patches.length > LANDING_AI_MAX_PATCHES) throw new Error("Invalid copy patches");
  const allowed = new Map(slotsFor(block).map(slot => [JSON.stringify(slot.path), slot]));
  const seen = new Set<string>(); let total = 0;
  for (const patch of patches) {
    if (!record(patch) || Object.keys(patch).sort().join(",") !== "path,value" || !Array.isArray(patch.path)
      || patch.path.some(part => typeof part === "string" ? forbiddenPath.has(part) : !Number.isSafeInteger(part) || part < 0)
      || typeof patch.value !== "string") throw new Error("Invalid copy patch");
    const key = JSON.stringify(patch.path), slot = allowed.get(key);
    total += patch.value.length;
    if (!slot || seen.has(key) || !patch.value.trim() || patch.value.length > LANDING_AI_MAX_TEXT_LENGTH
      || total > LANDING_AI_MAX_OUTPUT_LENGTH || protectedText(patch.value)
      || (slot.html ? !isLandingAiSafeHtml(patch.value) : /[<>]/.test(patch.value))) throw new Error("Unsafe or protected copy patch");
    seen.add(key);
  }
  const copy = (node: any, path: Array<string | number>, value: string): any => {
    const [key, ...rest] = path;
    if (!own(node, key)) throw new Error("Missing copy path");
    const next = Array.isArray(node) ? [...node] : { ...node };
    next[key] = rest.length ? copy(node[key], rest, value) : value;
    return next;
  };
  return patches.reduce((result, patch) => copy(result, patch.path, patch.value), block);
}
