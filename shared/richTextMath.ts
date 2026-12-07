/**
 * Math helpers for pasting AI-generated content (ChatGPT, Claude, Gemini…) into
 * TipTap rich-text editors.
 *
 * Plain-text clipboards from chat assistants carry equations as LaTeX with a few
 * different delimiter styles, depending on whether the markdown escaping survived:
 *   \[ … \]   $$ … $$   [ … ]   (block / display)
 *   \( … \)   ( … )               (inline)
 * These helpers turn that text into TipTap math nodes:
 *   <div data-type="block-math" data-latex="…"></div>
 *   <span data-type="inline-math" data-latex="…"></span>
 * Pure string functions: safe to run in the browser, server and tests.
 */

const LATEX_COMMAND = /\\[a-zA-Z]+/;

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Clean LaTeX for KaTeX: trim and escape bare `%`, which KaTeX treats as a comment. */
export function normalizeLatex(latex: string): string {
  return latex
    .replace(/​/g, "")
    .trim()
    .replace(/(^|[^\\])%/g, "$1\\%")
    .replace(/(^|[^\\])%/g, "$1\\%");
}

export function blockMathHtml(latex: string): string {
  return `<div data-type="block-math" data-latex="${escapeHtml(normalizeLatex(latex))}"></div>`;
}

export function inlineMathHtml(latex: string): string {
  return `<span data-type="inline-math" data-latex="${escapeHtml(normalizeLatex(latex))}"></span>`;
}

/** Explicit, unambiguous LaTeX delimiters: \[ \], \( \), $$ $$. */
export function hasExplicitMathDelimiters(text: string): boolean {
  return /\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$\$[\s\S]+?\$\$/.test(text);
}

/** A whole line like `[ \varepsilon=\frac{L-L_0}{L_0} ]` — ChatGPT display math whose backslashes were lost. */
const BARE_BLOCK_LINE = /^\s*\[\s+([\s\S]+?)\s+\]\s*$/;

function looksLikeLatex(content: string): boolean {
  return LATEX_COMMAND.test(content) || /[_^]/.test(content) || (/=/.test(content) && !/[a-zA-Z]{4,}\s+[a-zA-Z]{4,}/.test(content));
}

function isBareBlockLine(line: string): boolean {
  const match = line.match(BARE_BLOCK_LINE);
  return Boolean(match && looksLikeLatex(match[1]));
}

/** True when pasted plain text carries LaTeX math we can rebuild into equations. */
export function textHasPastedMath(text: string): boolean {
  if (!text || !LATEX_COMMAND.test(text) && !/\$\$/.test(text) && !/[_^]/.test(text)) return false;
  if (hasExplicitMathDelimiters(text)) return true;
  return text.split(/\r?\n/).some(isBareBlockLine);
}

/** Strip the readable words out of `\text{…}` etc. so prose detection only sees the rest. */
function withoutTextCommands(content: string): string {
  return content.replace(/\\(?:text|mathrm|textbf|operatorname)\{[^{}]*\}/g, "");
}

function isBareInlineMath(content: string, allowSimple: boolean): boolean {
  const trimmed = content.trim();
  if (!trimmed || trimmed.length > 120) return false;
  const rest = withoutTextCommands(trimmed);
  // Prose like "(see the attached figure)" is never math.
  if (/[a-zA-Z]{3,}\s+[a-zA-Z]{3,}/.test(rest) && !LATEX_COMMAND.test(rest)) return false;
  if (LATEX_COMMAND.test(trimmed)) return true;
  if (/[a-zA-Z0-9}]\s*[_^]\s*[{a-zA-Z0-9]/.test(trimmed)) return true;
  // "(L) = …" in a "Where:" list: a single symbol being defined.
  return allowSimple && /^[A-Za-z][A-Za-z0-9']{0,2}$/.test(trimmed);
}

type Placeholders = { values: string[]; put(html: string): string };

function createPlaceholders(): Placeholders {
  const values: string[] = [];
  return {
    values,
    put(html: string) {
      values.push(html);
      return `\u0000${values.length - 1}\u0000`;
    },
  };
}

function restorePlaceholders(text: string, placeholders: Placeholders): string {
  return text.replace(/\u0000(\d+)\u0000/g, (_match, index) => placeholders.values[Number(index)] ?? "");
}

/** Replace inline math delimiters in one line of text with placeholders. */
function extractInlineMath(line: string, placeholders: Placeholders, allowBareParens: boolean): string {
  let out = line
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, latex: string) => placeholders.put(inlineMathHtml(latex)))
    .replace(/\$\$([^$\n]+?)\$\$/g, (_m, latex: string) => placeholders.put(inlineMathHtml(latex)));
  if (!allowBareParens) return out;
  // ( … ) with up to one level of nested parentheses, e.g. (\text{Strain (%)}).
  const isDefinition = /^\s*(?:[*\-•]|\d+[.)])?\s*\([^()]*\)\s*[=:–-]/.test(out);
  out = out.replace(/\(((?:[^()\n\u0000]|\([^()\n\u0000]*\))+)\)/g, (match, content: string, offset: number) => {
    const atDefinition = isDefinition && out.slice(0, offset).replace(/^\s*(?:[*\-•]|\d+[.)])?\s*/, "") === "";
    return isBareInlineMath(content, atDefinition) ? placeholders.put(inlineMathHtml(content)) : match;
  });
  return out;
}

function formatInlineMarkdown(escaped: string): string {
  return escaped
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_\n]+?)__/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?!\*)/g, "$1<em>$2</em>");
}

/**
 * Convert plain text / markdown copied from an AI chat into TipTap-ready HTML,
 * rebuilding equations as math nodes and keeping headings, lists and bold text.
 */
export function pastedMathTextToHtml(text: string): string {
  const placeholders = createPlaceholders();
  const allowBareParens = textHasPastedMath(text) && (LATEX_COMMAND.test(text) || text.split(/\r?\n/).some(isBareBlockLine));

  // 1. Display math, which may span several lines.
  let source = text.replace(/\r\n?/g, "\n");
  source = source
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, latex: string) => `\n${placeholders.put(blockMathHtml(latex))}\n`)
    .replace(/^[ \t]*\$\$([\s\S]+?)\$\$[ \t]*$/gm, (_m, latex: string) => `\n${placeholders.put(blockMathHtml(latex))}\n`);

  const lines = source.split("\n");
  const html: string[] = [];
  let list: { tag: "ul" | "ol"; items: string[]; start: number } | null = null;
  const flushList = () => {
    if (!list) return;
    const startAttr = list.tag === "ol" && list.start !== 1 ? ` start="${list.start}"` : "";
    html.push(`<${list.tag}${startAttr}>${list.items.map((item) => `<li><p>${item}</p></li>`).join("")}</${list.tag}>`);
    list = null;
  };
  const inline = (value: string) => {
    const withMath = extractInlineMath(value, placeholders, allowBareParens);
    return restorePlaceholders(formatInlineMarkdown(escapeHtml(withMath)), placeholders);
  };

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    const line = raw.trim();
    if (!line) {
      continue;
    }
    // A line that is only a display-math placeholder.
    if (/^\u0000\d+\u0000$/.test(line)) {
      flushList();
      html.push(restorePlaceholders(line, placeholders));
      continue;
    }
    const bareBlock = line.match(BARE_BLOCK_LINE);
    if (bareBlock && looksLikeLatex(bareBlock[1])) {
      flushList();
      html.push(blockMathHtml(bareBlock[1]));
      continue;
    }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushList();
      html.push("<hr>");
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushList();
      const level = Math.min(Math.max(heading[1].length, 2), 4);
      html.push(`<h${level}>${inline(heading[2].replace(/^\*\*(.+)\*\*$/, "$1"))}</h${level}>`);
      continue;
    }
    const bullet = line.match(/^[*\-•+]\s+(.+)$/);
    if (bullet) {
      if (list?.tag !== "ul") {
        flushList();
        list = { tag: "ul", items: [], start: 1 };
      }
      list.items.push(inline(bullet[1]));
      continue;
    }
    const numbered = line.match(/^(\d+)[.)]\s+(.+)$/);
    if (numbered) {
      const nextLine = lines.slice(index + 1).find((candidate) => candidate.trim())?.trim() ?? "";
      const nextIsNumbered = /^\d+[.)]\s+/.test(nextLine);
      // ChatGPT section titles ("1. The Strain Equation") lose their heading markup in plain text.
      if (list?.tag !== "ol" && !nextIsNumbered && line.length <= 80 && !/[.:;!?]$/.test(numbered[2])) {
        flushList();
        html.push(`<h3>${inline(line.replace(/\*\*/g, ""))}</h3>`);
        continue;
      }
      if (list?.tag !== "ol") {
        flushList();
        list = { tag: "ol", items: [], start: Number(numbered[1]) || 1 };
      }
      list.items.push(inline(numbered[2]));
      continue;
    }
    flushList();
    html.push(`<p>${inline(line)}</p>`);
  }
  flushList();
  return html.join("");
}

export type MathTextPart = { type: "text"; value: string } | { type: "inline" | "block"; latex: string };

/**
 * Split one text string into text and math parts. Explicit delimiters (\[…\], \(…\), $$…$$) always
 * count. With `bare`, also a whole `[ \latex ]` string (ChatGPT display math that lost its
 * backslashes) and `( … )` groups that contain a LaTeX command such as \varepsilon.
 */
export function splitTextWithMath(text: string, { bare = false }: { bare?: boolean } = {}): MathTextPart[] {
  if (bare) {
    const whole = text.match(BARE_BLOCK_LINE);
    if (whole && LATEX_COMMAND.test(whole[1])) return [{ type: "block", latex: whole[1] }];
  }
  const parts: MathTextPart[] = [];
  const pattern = bare
    ? /\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$|\\\(([\s\S]+?)\\\)|\(((?:[^()\n]|\([^()\n]*\))*\\[a-zA-Z]+(?:[^()\n]|\([^()\n]*\))*)\)/g
    : /\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$|\\\(([\s\S]+?)\\\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match[4] !== undefined && !isBareInlineMath(match[4], false)) continue;
    const index = match.index ?? 0;
    if (index > last) parts.push({ type: "text", value: text.slice(last, index) });
    if (match[3] !== undefined || match[4] !== undefined) parts.push({ type: "inline", latex: (match[3] ?? match[4]) as string });
    else parts.push({ type: "block", latex: (match[1] ?? match[2]) as string });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  return parts;
}

/** Quick check for text that `splitTextWithMath(text, { bare: true })` could turn into math. */
export function mayContainMathText(text: string): boolean {
  return hasExplicitMathDelimiters(text) || (LATEX_COMMAND.test(text) && /[[(]/.test(text));
}

/** LaTeX as KaTeX should render it, with styling a reader applied in the editor. */
export function styledLatex(latex: string, { bold = false }: { bold?: boolean } = {}): string {
  // \boldsymbol leaves \text{} words regular, so make those \textbf too.
  return bold ? `\\boldsymbol{${latex.replace(/\\text\{/g, "\\textbf{")}}` : latex;
}
