import React, { createContext, useContext, useState } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { AnimatedTextBlock } from "@/components/AnimatedTextBlock";
import { Course360PublishedBlockBoundary } from "@/components/Course360BlockVisibility";
import { Course360PublishedBlockContent } from "@/components/Course360PublishedVisibilityAdapters";
import { CatalogComparisonCards } from "@/components/CatalogComparisonCards";
import { normalizeAuthoredLink } from "@shared/course360AuthoredLinks";
import { normalizeAuthoredHtmlLinks } from "@/lib/course360AuthoredHtmlLinks";
import { sanitize } from "@/lib/sanitize";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Star, BookOpen, Play, ChevronDown, ChevronUp, CheckCircle2, Lock, Check } from "lucide-react";

const paths = {
  digital: "client/src/pages/DigitalProductSalesPage.tsx",
  physical: "client/src/pages/lms/PublicPhysicalProductSalesPage.tsx",
  course: "client/src/pages/lms/CourseSalesPage.tsx",
};
const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
function ast(path: string) {
  const tree = ts.createSourceFile(path, source(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  expect(Reflect.get(tree, "parseDiagnostics")).toHaveLength(0);
  return tree;
}

// Every production import referenced by the extracted renderer declarations is
// explicitly bound to its real module. No page/application/server import, global
// substitution, provider, save, or route is needed to execute these functions.
const imports = {
  React, createContext, useContext, useState, AnimatedTextBlock,
  Course360PublishedBlockBoundary, Course360PublishedBlockContent, CatalogComparisonCards,
  normalizeAuthoredLink, normalizeAuthoredHtmlLinks, sanitize,
  Button, Badge, Checkbox, Dialog, DialogContent, DialogHeader, DialogTitle, ScrollArea,
  Star, BookOpen, Play, ChevronDown, ChevronUp, CheckCircle2, Lock, Check,
};
function compile(tree: ts.SourceFile, text: string, result: string, extra: Record<string, unknown> = {}): any {
  const js = ts.transpileModule(text, {
    fileName: "actual-sales-renderers.tsx",
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const bindings = { ...imports, ...extra };
  // Fail rather than silently omit a relevant named/default production import.
  const identifiers = new Set<string>();
  const output = ts.createSourceFile("actual-sales-renderers.js", js, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  function visit(node: ts.Node) {
    if (ts.isIdentifier(node)) identifiers.add(node.text);
    ts.forEachChild(node, visit);
  }
  visit(output);
  for (const statement of tree.statements) {
    if (!ts.isImportDeclaration(statement) || !statement.importClause || statement.importClause.isTypeOnly) continue;
    const clause = statement.importClause;
    const names = clause.name ? [clause.name.text] : [];
    if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      names.push(...clause.namedBindings.elements.filter(item => !item.isTypeOnly).map(item => item.name.text));
    }
    for (const name of names) {
      if (identifiers.has(name) && !(name in bindings)) throw new Error(`Unbound production import ${name}`);
    }
  }
  return new Function(...Object.keys(bindings), `${js}\nreturn ${result};`)(...Object.values(bindings));
}
function declaration(tree: ts.SourceFile, name: string): string {
  let found: ts.Node | undefined;
  function visit(node: ts.Node) {
    if ((ts.isFunctionDeclaration(node) && node.name?.text === name) ||
      (ts.isVariableStatement(node) && node.declarationList.declarations.some(item => ts.isIdentifier(item.name) && item.name.text === name))) {
      if (found) throw new Error(`Duplicate production declaration ${name}`);
      found = node;
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  if (!found) throw new Error(`Missing production declaration ${name}`);
  return found.getText(tree).replace(/^export\s+/, "");
}
const digitalTree = ast(paths.digital);
const digital = compile(digitalTree, [
  "DigitalCatalogComparisonOrgContext", "DigitalCatalogComparisonCards", "renderBlock",
].map(name => declaration(digitalTree, name)).join("\n"), "renderBlock");
const physicalTree = ast(paths.physical);
const physical = compile(physicalTree, ["htmlToPlainText", "renderLandingBlock"].map(name => declaration(physicalTree, name)).join("\n"), "renderLandingBlock", {
  product: { orgId: 7 }, primary: "#189aa1", scrollToCheckout: () => { throw new Error("Checkout is outside the bounded renderer test"); },
});
const courseTree = ast(paths.course);
const CourseRenderer = compile(courseTree, declaration(courseTree, "RenderBlock"), "RenderBlock");
// Execute the exact existing published map callback too, including its boundary
// and layout wrapper. This is extracted, not reimplemented in the test harness.
function coursePublishedMap() {
  const callbacks: ts.ArrowFunction[] = [];
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
      node.expression.expression.getText(courseTree) === "blocks" && node.expression.name.text === "map" &&
      node.arguments[0] && ts.isArrowFunction(node.arguments[0])) callbacks.push(node.arguments[0]);
    ts.forEachChild(node, visit);
  }
  visit(courseTree);
  expect(callbacks).toHaveLength(1);
  return compile(courseTree, `const published = ${callbacks[0].getText(courseTree)};`, "published", {
    RenderBlock: CourseRenderer, primaryColor: "#189aa1", curriculum: [], pricing: [],
    legalDocs: undefined, handleEnroll: () => { throw new Error("Enrollment is outside the bounded renderer test"); }, course: { orgId: 7 },
  });
}
const course = coursePublishedMap();
const surfaces = [
  { name: "digital sales", path: paths.digital, dispatch: (block: any) => digital(block, 0), plainType: "text_media", plainData: { heading: "Retained digital heading", text: "Retained digital body" } },
  { name: "physical sales", path: paths.physical, dispatch: (block: any) => physical(block), plainType: "text", plainData: { heading: "Retained physical heading", text: "Retained physical body" } },
  { name: "course sales", path: paths.course, dispatch: (block: any) => course(block), plainType: "text", plainData: { heading: "Retained course heading", body: "Retained course body" } },
];
const animated = (id: string, lines: string[], extra: Record<string, unknown> = {}) => ({
  id, type: "animated_text", data: { lines, animation: "none", ...extra },
});
function moduleNode(container: HTMLElement, id: string): HTMLElement {
  const node = container.querySelector(`[data-animated-text="true"][data-block-id="${id}"]`);
  expect(node).not.toBeNull();
  return node as HTMLElement;
}
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe.each(surfaces)("actual $name published rendering", surface => {
  it("imports the real named component and passes only the nested data/id props", () => {
    expect(source(surface.path)).toContain('import { AnimatedTextBlock } from "@/components/AnimatedTextBlock";');
    const input = animated("nested-props", ["Nested source wins"], { fontSize: 42, effect: "glow", effectColor: "#4ad9e0" });
    Object.assign(input, { lines: ["Top-level lines must be ignored"], animation: "typewriter", textColor: "#ff0000" });
    const view = render(surface.dispatch(input));
    const node = moduleNode(view.container, input.id);
    expect(node.style.getPropertyValue("--c360-at-size")).toBe("42px");
    expect(node.querySelector(".c360-at-effect-glow")).not.toBeNull();
    expect(within(node).getByText("Nested source wins")).toBeTruthy();
    expect(view.container.textContent).not.toContain("Top-level lines must be ignored");
    expect(view.container.querySelector("[contenteditable]")).toBeNull();
  });

  it.each([["One field"], ["First field", "Second field", "Third field"]])("renders nested single/multiple plain-text fields without interpreting markup: %j", (...lines: string[]) => {
    const input = animated("plain-fields", [...lines, '<img src=x onerror="unsafe()"> literal', "<script>literal text</script>"]);
    const before = JSON.stringify(input);
    const view = render(surface.dispatch(input));
    const node = moduleNode(view.container, input.id);
    expect(within(node).getAllByRole("listitem").map(item => item.textContent)).toEqual(input.data.lines);
    expect(node.querySelector("img, script, iframe")).toBeNull();
    expect(node.innerHTML).toContain("&lt;script&gt;");
    expect(JSON.stringify(input)).toBe(before);
  });

  it("retains the pre-existing text branch beside the new module with unchanged data", () => {
    const old = { id: "old-text", type: surface.plainType, data: surface.plainData };
    const next = animated("new-text", ["New module beside retained text"]);
    const before = JSON.stringify([old, next]);
    const view = render(<>{surface.dispatch(old)}{surface.dispatch(next)}</>);
    expect(within(view.container).getByRole("heading", { name: surface.plainData.heading })).toBeTruthy();
    expect(view.container.textContent).toContain(surface.plainData.text ?? surface.plainData.body);
    expect(moduleNode(view.container, next.id)).toBeTruthy();
    expect(JSON.stringify([old, next])).toBe(before);
  });

  it("preserves the default/fallback behavior for unrelated unknown block types", () => {
    const view = render(surface.dispatch({ id: "unknown", type: "unknown_existing_type", data: {} }));
    expect(view.container.querySelector('[data-animated-text="true"]')).toBeNull();
    expect(view.container.textContent).toBe("");
  });

  it("preserves the existing published visibility boundary for new and retained text", () => {
    vi.useFakeTimers(); vi.setSystemTime(1_000_000);
    const hidden = { visibilitySchedule: { mode: "range", startsAt: 1_010_000, endsAt: 1_020_000 } };
    const newBlock = animated("scheduled-new", ["Scheduled new text"], hidden);
    const old = { id: "scheduled-old", type: surface.plainType, data: { ...surface.plainData, ...hidden } };
    const before = JSON.stringify([newBlock, old]);
    const view = render(<>{surface.dispatch(newBlock)}{surface.dispatch(old)}</>);
    expect(view.container.textContent).toBe("");
    expect(view.container.querySelector('[data-animated-text="true"]')).toBeNull();
    act(() => vi.advanceTimersByTime(10_000));
    expect(moduleNode(view.container, newBlock.id)).toBeTruthy();
    expect(view.container.textContent).toContain(surface.plainData.heading);
    act(() => vi.advanceTimersByTime(10_000));
    expect(view.container.textContent).toBe("");
    expect(JSON.stringify([newBlock, old])).toBe(before);
    view.unmount(); expect(vi.getTimerCount()).toBe(0);
  });

  it("uses the real per-block animation timer, pause, resume and unmount cleanup", () => {
    vi.useFakeTimers();
    const input = animated("animated-cycle", ["Cycle one", "Cycle two"], { animation: "fade", animateOn: "enter", durationMs: 200, holdMs: 1000 });
    const before = JSON.stringify(input);
    const view = render(surface.dispatch(input));
    const node = moduleNode(view.container, input.id);
    expect(node.querySelector("[data-animated-text-line]")?.getAttribute("data-animated-text-line")).toBe("0");
    act(() => vi.advanceTimersByTime(200));
    fireEvent.click(within(node).getByRole("button", { name: "Pause animation" }));
    expect(vi.getTimerCount()).toBe(0);
    act(() => vi.advanceTimersByTime(5000));
    expect(node.querySelector("[data-animated-text-line]")?.getAttribute("data-animated-text-line")).toBe("0");
    fireEvent.click(within(node).getByRole("button", { name: "Resume animation" }));
    act(() => vi.advanceTimersByTime(1000));
    expect(node.querySelector("[data-animated-text-line]")?.getAttribute("data-animated-text-line")).toBe("1");
    expect(JSON.stringify(input)).toBe(before);
    view.unmount(); expect(vi.getTimerCount()).toBe(0);
  });
});

describe("sales data-envelope safeguards", () => {
  it.each([surfaces[0], surfaces[2]])("$name keeps its new empty-data fallback nested", surface => {
    const view = render(surface.dispatch({ id: "no-data", type: "animated_text", lines: ["Never use top-level content"] }));
    expect(moduleNode(view.container, "no-data")).toBeTruthy();
    expect(view.container.textContent).not.toContain("Never use top-level content");
  });
  it("physical sales preserves its parser's existing object-data boundary", () => {
    const parse = compile(physicalTree, declaration(physicalTree, "parseLandingBlocks"), "parseLandingBlocks");
    const valid = animated("parsed-new", ["Parsed nested line"]);
    const retained = { id: "parsed-old", type: "text", data: { text: "Parsed retained text" } };
    const parsed = parse(JSON.stringify([valid, retained, { id: "no-data", type: "animated_text", lines: ["Not nested"] }]));
    expect(parsed).toEqual([valid, retained]);
    const view = render(<>{parsed.map((block: any) => physical(block))}</>);
    expect(moduleNode(view.container, valid.id)).toBeTruthy();
    expect(view.container.textContent).toContain("Parsed retained text");
  });
  it.each(surfaces)("$name renders sibling animation instances independently", surface => {
    const a = animated("sibling-a", ["Sibling A"]), b = animated("sibling-b", ["Sibling B", "Sibling B extra"]);
    const view = render(<>{surface.dispatch(a)}{surface.dispatch(b)}</>);
    const first = moduleNode(view.container, a.id), second = moduleNode(view.container, b.id);
    expect(within(first).getAllByRole("listitem").map(item => item.textContent)).toEqual(a.data.lines);
    expect(within(second).getAllByRole("listitem").map(item => item.textContent)).toEqual(b.data.lines);
    expect(first.querySelector("ul")?.id).not.toBe(second.querySelector("ul")?.id);
  });
});
