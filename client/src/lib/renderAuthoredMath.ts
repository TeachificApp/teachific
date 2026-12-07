import katex from "katex";
import "katex/dist/katex.min.css";

const MATH_SELECTOR = '[data-type="block-math"][data-latex], [data-type="inline-math"][data-latex]';

/**
 * Render TipTap math nodes (`<div data-type="block-math" data-latex>` / `<span data-type="inline-math" data-latex>`)
 * with KaTeX inside a parsed fragment. Stored HTML keeps only the LaTeX source, so every read-only
 * view needs this step or equations show up blank.
 */
export function renderMathInFragment(root: ParentNode): boolean {
  let changed = false;
  root.querySelectorAll<HTMLElement>(MATH_SELECTOR).forEach((node) => {
    const latex = node.getAttribute("data-latex") ?? "";
    if (!latex.trim()) return;
    const displayMode = node.getAttribute("data-type") === "block-math";
    try {
      node.innerHTML = katex.renderToString(latex, { displayMode, throwOnError: false, output: "html", trust: false });
    } catch {
      node.textContent = latex;
    }
    node.classList.add(displayMode ? "c360-math-block" : "c360-math-inline");
    if (displayMode) node.style.overflowX = "auto";
    changed = true;
  });
  return changed;
}

/** Render math inside an HTML string. Returns the original string untouched when there is no math. */
export function renderAuthoredMath(html: string): string {
  if (!html || !html.includes("data-latex") || typeof document === "undefined") return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  return renderMathInFragment(template.content) ? template.innerHTML : html;
}
