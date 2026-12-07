import katex from "katex";
import "katex/dist/katex.min.css";
import { mayContainMathText, styledLatex } from "@shared/richTextMath";
import { convertDelimitedMathText } from "@shared/richTextPasteTransform";

const MATH_SELECTOR = '[data-type="block-math"][data-latex], [data-type="inline-math"][data-latex]';

/** Render one equation into `target` with KaTeX, honouring bold/color/alignment the author applied. */
export function renderMathInto(target: HTMLElement, latex: string, { displayMode, bold }: { displayMode: boolean; bold: boolean }) {
  try {
    katex.render(styledLatex(latex, { bold }), target, { displayMode, throwOnError: false, output: "html", trust: false });
  } catch {
    target.textContent = latex;
    return;
  }
  // KaTeX centers display math itself; let the block's own text-align (left/center/right) win.
  target.querySelectorAll<HTMLElement>(".katex-display, .katex-display > .katex").forEach((element) => {
    element.style.textAlign = "inherit";
  });
}

export function isMathBold(node: Element): boolean {
  return node.getAttribute("data-bold") === "true" || node.closest("strong, b") !== null;
}

/**
 * Render TipTap math nodes (`<div data-type="block-math" data-latex>` / `<span data-type="inline-math" data-latex>`)
 * with KaTeX inside a parsed fragment. Stored HTML keeps only the LaTeX source, so every read-only
 * view needs this step or equations show up blank. Equations saved as raw text by older pastes
 * (\[ … \], \( … \)) are converted first.
 */
export function renderMathInFragment(root: ParentNode): boolean {
  let changed = false;
  const doc = (root as Node).ownerDocument ?? document;
  if (mayContainMathText(root.textContent ?? "")) changed = convertDelimitedMathText(doc, { root: root as Node }) || changed;
  root.querySelectorAll<HTMLElement>(MATH_SELECTOR).forEach((node) => {
    const latex = node.getAttribute("data-latex") ?? "";
    if (!latex.trim()) return;
    const displayMode = node.getAttribute("data-type") === "block-math";
    renderMathInto(node, latex, { displayMode, bold: isMathBold(node) });
    node.classList.add(displayMode ? "c360-math-block" : "c360-math-inline");
    if (displayMode) {
      node.style.overflowX = "auto";
      if (!node.style.textAlign) node.style.textAlign = "center";
    }
    changed = true;
  });
  return changed;
}

/** Render math inside an HTML string. Returns the original string untouched when there is no math. */
export function renderAuthoredMath(html: string): string {
  if (!html || typeof document === "undefined") return html;
  if (!html.includes("data-latex") && !mayContainMathText(html)) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  return renderMathInFragment(template.content) ? template.innerHTML : html;
}
