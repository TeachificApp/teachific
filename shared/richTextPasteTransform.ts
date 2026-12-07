import { mayContainMathText, normalizeLatex, splitTextWithMath, textHasPastedMath } from "./richTextMath";

const NON_STANDARD_ATTRS = ["containerstyle", "wrapperstyle", "containerStyle", "wrapperStyle"];
const BANNED_ATTR_PREFIXES = ["data-mce", "data-stringify", "data-sheets"];
const CHATGPT_ATTRS = ["data-start", "data-end", "data-is-only-node", "data-is-last-node"];

export function isEmojiOnlyText(text: string): boolean {
  if (!text.trim()) return false;
  return text.replace(/\p{Emoji}/gu, "").replace(/[\u200D\uFE0F\u20E3]/g, "").replace(/\s/g, "").length === 0;
}

/** Merge a standalone emoji line into the next content line for plain-text clipboard fallbacks. */
export function mergeEmojiOnlyPlainTextLines(text: string): string {
  const lines = text.split("\n");
  const merged: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const next = lines[index + 1];
    if (line.trim() && isEmojiOnlyText(line.trim()) && next?.trim()) {
      merged.push(`${line.trim()} ${next.trim()}`);
      index += 1;
    } else {
      merged.push(line);
    }
  }
  return merged.join("\n");
}

function pastedHtmlHasEmojiOnlyBlocks(html: string) {
  return /<(?:p|div|li)[^>]*>\s*(?:[\p{Emoji_Presentation}\u200D\uFE0F\u20E3\s]+)\s*<\/(?:p|div|li)>/mu.test(html);
}

/** Preserve normal rich HTML; use plaintext only when clipboard HTML is absent or malformed around emoji-only blocks. */
export function shouldFallbackToPlainTextEmojiPaste({ pastedHtml, pastedText, hasImage }: { pastedHtml: string; pastedText: string; hasImage: boolean }) {
  return !hasImage && Boolean(pastedText.trim()) && /\p{Emoji}/u.test(pastedText) && (!pastedHtml.trim() || pastedHtmlHasEmojiOnlyBlocks(pastedHtml));
}

export function plainTextToPasteHtml(text: string): string {
  return mergeEmojiOnlyPlainTextLines(text).split(/\n{2,}/).map((paragraph) => {
    const inner = paragraph.split("\n").map((line) => line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")).join("<br>");
    return `<p>${inner}</p>`;
  }).join("");
}

function normalizeInlineStyleSpans(doc: Document) {
  const spans = Array.from(doc.body.querySelectorAll<HTMLSpanElement>("span[style]")).reverse();
  for (const span of spans) {
    const style = span.getAttribute("style") ?? "";
    const formats = [
      [/font-weight:\s*(bold|[6-9]00|bolder)/i.test(style), "strong"],
      [/font-style:\s*italic/i.test(style), "em"],
      [/text-decoration(?:-line)?:\s*[^;]*underline/i.test(style), "u"],
    ] as const;
    if (!formats.some(([enabled]) => enabled)) continue;
    let target: HTMLElement = span;
    for (const [enabled, tag] of formats) {
      if (!enabled) continue;
      const wrapper = doc.createElement(tag);
      while (target.firstChild) wrapper.appendChild(target.firstChild);
      target.replaceWith(wrapper);
      target = wrapper;
    }
  }
}

function mergeEmojiOnlyBlocks(doc: Document) {
  const blocks = Array.from(doc.body.querySelectorAll<HTMLElement>("p, li, div"));
  for (let index = 0; index < blocks.length - 1; index += 1) {
    const block = blocks[index];
    const next = blocks[index + 1];
    if (!block.parentNode || block.parentNode !== next.parentNode) continue;
    const text = block.textContent?.trim() ?? "";
    if (text && isEmojiOnlyText(text)) {
      next.insertBefore(doc.createTextNode(`${text} `), next.firstChild);
      block.remove();
      index -= 1;
    }
  }
}

function createMathNode(doc: Document, latex: string, isBlock: boolean, source?: Element | null) {
  const node = doc.createElement(isBlock ? "div" : "span");
  node.setAttribute("data-type", isBlock ? "block-math" : "inline-math");
  node.setAttribute("data-latex", normalizeLatex(latex));
  // A display equation is lifted out of its paragraph, so carry over the color/bold/alignment it had.
  if (isBlock && source) {
    const color = (source.closest("[style*='color']") as HTMLElement | null)?.style?.color;
    if (color) node.style.color = color;
    if (source.closest("strong, b")) node.setAttribute("data-bold", "true");
    const align = (source.closest("[style*='text-align']") as HTMLElement | null)?.style?.textAlign;
    if (align) node.style.textAlign = align;
  }
  return node;
}

const MATH_IMAGE_SRC = /(?:latex\.codecogs\.com|codecogs\.com\/(?:png|svg|gif)\.latex|chart\.googleapis\.com\/chart\?.*cht=tx|wikimedia\.org\/api\/rest_v1\/media\/math|\/math\/render\/|mathurl|quicklatex|latex2png|i\.upmath\.me)/i;

function looksLikeLatexSource(text: string): boolean {
  return /\\[a-zA-Z]+/.test(text) || /[_^]\{/.test(text) || /^[A-Za-z0-9\s+\-*/=().,_^{}]+$/.test(text) && /[_^=]/.test(text);
}

/** LaTeX behind an equation picture (Wikipedia, CodeCogs, Google Docs, MathJax fallbacks), if any. */
export function latexFromMathImage(img: HTMLImageElement): string | null {
  const explicit = img.getAttribute("data-latex") ?? img.getAttribute("data-tex") ?? img.getAttribute("data-equation") ?? img.getAttribute("data-math");
  if (explicit?.trim()) return explicit.trim();
  const className = img.getAttribute("class") ?? "";
  const src = img.getAttribute("src") ?? "";
  const alt = (img.getAttribute("alt") ?? "").trim().replace(/^\{\\displaystyle\s*([\s\S]*)\}$/, "$1").replace(/^\$+|\$+$/g, "").trim();
  const isMathImage = /\b(?:mwe-math|math|latex|katex|mathjax|tex|equation|formula)\b/i.test(className) || MATH_IMAGE_SRC.test(src);
  if (isMathImage && alt) return alt;
  if (isMathImage && /\?/.test(src)) {
    try {
      const query = decodeURIComponent(src.slice(src.indexOf("?") + 1)).replace(/^chl=|.*[?&]chl=/, "").replace(/&.*$/, "");
      if (query.trim()) return query.trim();
    } catch { /* fall through */ }
  }
  if (alt && looksLikeLatexSource(alt) && /\\[a-zA-Z]+/.test(alt)) return alt;
  return null;
}

/** Equations that arrive as pictures become editable math, so only real pictures stay images. */
function convertMathImagesToTipTap(doc: Document) {
  doc.body.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    const latex = latexFromMathImage(img);
    if (!latex) return;
    const parent = img.parentElement;
    const alone = parent !== null && /^(P|DIV|CENTER|FIGURE|DD)$/.test(parent.tagName) && !parent.textContent?.trim() && parent.querySelectorAll("img").length === 1;
    const isBlock = alone || /display|block/i.test(img.getAttribute("class") ?? "");
    img.replaceWith(createMathNode(doc, latex, isBlock));
  });
}

/**
 * ChatGPT/KaTeX HTML carries each equation twice: hidden MathML (with the LaTeX source in an
 * <annotation>) and a visual `.katex-html` copy. Replace the whole KaTeX wrapper with one
 * TipTap math node so the visual copy never leaks in as fragmented text.
 */
function convertMathMlToTipTap(doc: Document) {
  doc.body.querySelectorAll<HTMLElement>("math").forEach((math) => {
    if (!math.isConnected) return;
    const latex = math.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim() ?? "";
    if (!latex) return;
    const display = math.closest(".katex-display, .math-display, [data-display='block']");
    const isBlock = math.getAttribute("display") === "block" || display !== null;
    const wrapper = display ?? math.closest(".katex, .math, .math-inline") ?? math;
    wrapper.replaceWith(createMathNode(doc, latex, isBlock));
  });
  // Visual-only KaTeX output with no MathML source left: drop the duplicate glyph soup.
  doc.body.querySelectorAll(".katex-html[aria-hidden='true']").forEach((element) => element.remove());
}

/**
 * Turn equations typed out as text inside HTML into math nodes: \[…\], \(…\), $$…$$ and,
 * with `bare`, ChatGPT's backslash-less `[ \latex ]` / `(\latex)` forms.
 */
export function convertDelimitedMathText(doc: Document, { bare = true, root }: { bare?: boolean; root?: Node } = {}): boolean {
  const walker = doc.createTreeWalker(root ?? doc.body, 4 /* NodeFilter.SHOW_TEXT */);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);
  let changed = false;
  for (const textNode of textNodes) {
    const value = textNode.nodeValue ?? "";
    if (!mayContainMathText(value) || textNode.parentElement?.closest("code, pre, [data-latex], .katex")) continue;
    const parts = splitTextWithMath(value, { bare });
    if (!parts.some((part) => part.type !== "text")) continue;
    const fragment = doc.createDocumentFragment();
    for (const part of parts) {
      if (part.type === "text") fragment.appendChild(doc.createTextNode(part.value));
      else fragment.appendChild(createMathNode(doc, part.latex, part.type === "block", textNode.parentElement));
    }
    textNode.replaceWith(fragment);
    changed = true;
  }
  if (changed) {
    // A paragraph that only held a display equation becomes just the equation (no empty lines around it).
    const scope = (root ?? doc.body) as ParentNode;
    scope.querySelectorAll("p").forEach((paragraph) => {
      const blocks = Array.from(paragraph.querySelectorAll('div[data-type="block-math"]'));
      if (blocks.length && !paragraph.textContent?.trim() && !paragraph.querySelector('img, [data-type="inline-math"]')) paragraph.replaceWith(...blocks);
    });
  }
  return changed;
}

/** Upgrade stored HTML whose equations were saved as raw LaTeX text (older pastes) to math nodes. */
export function upgradeMathTextInHtml(html: string): string {
  if (!html || !mayContainMathText(html) || typeof DOMParser === "undefined") return html;
  try {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return convertDelimitedMathText(doc) ? doc.body.innerHTML : html;
  } catch {
    return html;
  }
}

/**
 * Prefer rebuilding from plain text when the clipboard HTML lost the LaTeX source (e.g. ChatGPT's
 * markdown escaping turned \[ … \] into [ … ]) but the plain text still has recognizable math.
 */
export function shouldUsePlainTextMathPaste({ pastedHtml, pastedText, hasImage }: { pastedHtml: string; pastedText: string; hasImage: boolean }) {
  if (hasImage || !pastedText.trim()) return false;
  if (/application\/x-tex/.test(pastedHtml)) return false;
  return textHasPastedMath(pastedText);
}

/** True when pasted HTML holds real pictures (not equation images, which become editable math). */
export function pastedHtmlHasRealImages(normalizedHtml: string): boolean {
  return /<img\b/i.test(normalizedHtml);
}

/** True when the clipboard HTML carries real content (text or equations), not just a copied picture. */
export function pastedHtmlHasContent(normalizedHtml: string): boolean {
  if (!normalizedHtml.trim()) return false;
  if (/data-type="(?:block|inline)-math"/.test(normalizedHtml)) return true;
  return Boolean(new DOMParser().parseFromString(normalizedHtml, "text/html").body.textContent?.trim());
}

/** Normalize paste-only external markup before TipTap parses it. */
export function normalizePastedRichTextHtml(html: string): string {
  if (!html.trim()) return html;
  try {
    const doc = new DOMParser().parseFromString(html, "text/html");
    convertMathMlToTipTap(doc);
    convertMathImagesToTipTap(doc);
    convertDelimitedMathText(doc);
    doc.body.querySelectorAll("*").forEach((element) => {
      NON_STANDARD_ATTRS.forEach((attr) => element.removeAttribute(attr));
      CHATGPT_ATTRS.forEach((attr) => element.removeAttribute(attr));
      Array.from(element.attributes).forEach((attribute) => {
        if (BANNED_ATTR_PREFIXES.some((prefix) => attribute.name.startsWith(prefix))) element.removeAttribute(attribute.name);
      });
    });
    normalizeInlineStyleSpans(doc);
    mergeEmojiOnlyBlocks(doc);
    return doc.body.innerHTML;
  } catch {
    return html;
  }
}
