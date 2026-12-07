/**
 * TipTap math nodes that take the editor's formatting: bold, color and alignment.
 * - Inline equations sit inside text, so bold/color/underline marks wrap them like any text.
 * - Display equations are blocks, so they keep color/bold as attributes and use TextAlign's textAlign.
 * Single click selects an equation (so toolbar formatting applies to it); double click edits its LaTeX.
 */
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import { NodeSelection } from "@tiptap/pm/state";
import { renderMathInto } from "@/lib/renderAuthoredMath";

type EditHandler = (kind: "block" | "inline", latex: string, pos: number) => void;

function attachHandlers(dom: HTMLElement, editor: any, getPos: () => number | undefined, onEdit: () => void) {
  const select = (event: MouseEvent) => {
    if (!editor.isEditable) return;
    const pos = getPos();
    if (pos == null) return;
    event.preventDefault();
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
    editor.view.focus();
  };
  const edit = (event: MouseEvent) => {
    if (!editor.isEditable) return;
    event.preventDefault();
    onEdit();
  };
  dom.addEventListener("mousedown", select);
  dom.addEventListener("dblclick", edit);
  return () => {
    dom.removeEventListener("mousedown", select);
    dom.removeEventListener("dblclick", edit);
  };
}

export function createStyledMathExtensions(onEdit: EditHandler) {
  const StyledBlockMath = BlockMath.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        color: {
          default: null,
          parseHTML: (element: HTMLElement) => element.style.color || null,
          renderHTML: (attributes: Record<string, any>) => (attributes.color ? { style: `color: ${attributes.color}` } : {}),
        },
        bold: {
          default: false,
          parseHTML: (element: HTMLElement) => element.getAttribute("data-bold") === "true",
          renderHTML: (attributes: Record<string, any>) => (attributes.bold ? { "data-bold": "true" } : {}),
        },
      };
    },
    addNodeView() {
      return ({ node, getPos, editor }) => {
        const dom = document.createElement("div");
        dom.className = "tiptap-mathematics-render c360-math-block";
        if (editor.isEditable) dom.classList.add("tiptap-mathematics-render--editable");
        dom.dataset.type = "block-math";
        dom.setAttribute("data-latex", node.attrs.latex);
        dom.style.textAlign = node.attrs.textAlign || "center";
        if (node.attrs.color) dom.style.color = node.attrs.color;
        dom.title = "Click to select and format, double-click to edit the equation";
        renderMathInto(dom, node.attrs.latex, { displayMode: true, bold: Boolean(node.attrs.bold) });
        const detach = attachHandlers(dom, editor, getPos as () => number | undefined, () => {
          const pos = (getPos as () => number | undefined)();
          if (pos != null) onEdit("block", node.attrs.latex, pos);
        });
        return { dom, destroy: detach };
      };
    },
  });

  const StyledInlineMath = InlineMath.extend({
    addNodeView() {
      return ({ node, getPos, editor }) => {
        const dom = document.createElement("span");
        dom.className = "tiptap-mathematics-render c360-math-inline";
        if (editor.isEditable) dom.classList.add("tiptap-mathematics-render--editable");
        dom.dataset.type = "inline-math";
        dom.setAttribute("data-latex", node.attrs.latex);
        dom.title = "Click to select and format, double-click to edit the equation";
        const bold = node.marks.some((mark) => mark.type.name === "bold");
        renderMathInto(dom, node.attrs.latex, { displayMode: false, bold });
        const detach = attachHandlers(dom, editor, getPos as () => number | undefined, () => {
          const pos = (getPos as () => number | undefined)();
          if (pos != null) onEdit("inline", node.attrs.latex, pos);
        });
        return { dom, destroy: detach };
      };
    },
  });

  return [StyledBlockMath, StyledInlineMath];
}
