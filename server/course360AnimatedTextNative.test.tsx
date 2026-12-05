import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { nanoid } from "nanoid";
import * as Icons from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createAnimatedTextDefaults } from "@shared/course360AnimatedText";
import { AnimatedTextBlock } from "@/components/AnimatedTextBlock";
import { AnimatedTextSettings } from "@/components/AnimatedTextSettings";
import { normalizeAuthoredLink } from "@shared/course360AuthoredLinks";
import { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360BlockVisibilitySettings } from "@/components/Course360BlockVisibility";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";

const paths = {
  page: "client/src/components/PageBuilder.tsx",
  wysiwyg: "client/src/components/WysiwygPageBuilder.tsx",
};
const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
function ast(path: string) {
  const tree = ts.createSourceFile(path, source(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  expect(Reflect.get(tree, "parseDiagnostics")).toHaveLength(0);
  return tree;
}
// All new production imports are bound explicitly in every native AST mount.
// No global substitutions, application/server imports, network calls or live state.
const context = {
  React, ...Object.fromEntries(Object.entries(Icons).filter(([name]) => name !== "default")), nanoid, createAnimatedTextDefaults, AnimatedTextBlock, AnimatedTextSettings,
  normalizeAuthoredLink, Button, Input, Label, ScrollArea,
  Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360BlockVisibilitySettings,
  useState: React.useState, useRef: React.useRef, useEffect: React.useEffect, useCallback: React.useCallback,
  useSensors: () => [], useSensor: () => null, PointerSensor: {}, KeyboardSensor: {}, sortableKeyboardCoordinates: () => null,
};
function load(path: string, names: string[], result: string, extra: Record<string, unknown> = {}, state = false): any {
  const tree = ast(path);
  const declarations = names.map(name => {
    const node = tree.statements.find(node =>
      (ts.isFunctionDeclaration(node) && node.name?.text === name) ||
      (ts.isVariableStatement(node) && node.declarationList.declarations.some(item => ts.isIdentifier(item.name) && item.name.text === name)));
    if (!node) throw new Error(`Missing production declaration ${name}`);
    if (state && ts.isFunctionDeclaration(node) && ["PageBuilder", "WysiwygPageBuilder"].includes(name)) {
      // Only final JSX is replaced in memory to expose the production handlers.
      // Original state/effect/history/add/edit/delete/duplicate code is executed verbatim.
      const finalReturn = [...node.body!.statements].reverse().find(ts.isReturnStatement)!;
      return tree.text.slice(node.getStart(tree), finalReturn.getStart(tree)).replace(/^export\s+/, "") +
        "return expose({blocks, addBlock, updateBlockData, deleteBlock, duplicateBlock, toggleVisible, undo, redo, canUndo, canRedo});\n}";
    }
    return node.getText(tree).replace(/^export\s+/, "");
  });
  const js = ts.transpileModule(declarations.join("\n"), {
    fileName: "native-animated-text-actual-functions.tsx",
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const bindings = { ...context, ...extra };
  return new Function(...Object.keys(bindings), `${js}\nreturn ${result};`)(...Object.values(bindings));
}
const nativePreview = load(paths.page, ["BannerPreview", "renderBlockPreview"], "renderBlockPreview");
const nativeCanvas = load(paths.wysiwyg, ["getBgStyle", "InlineText", "BannerCanvas", "renderCanvasBlock"], "renderCanvasBlock");
const NativeSettings = load(paths.page, ["BlockSettings"], "BlockSettings");
const NativeProperties = load(paths.wysiwyg, ["ELEMENT_LIBRARY", "PropertiesPanel"], "PropertiesPanel");
const block = (data = { ...createAnimatedTextDefaults(), animation: "none", lines: ["Native authored text"] }, type = "animated_text") => ({ id: "native-animated", type, visible: true, data });
afterEach(cleanup);

describe.each(Object.entries(paths))("native %s catalog, type and fresh defaults", (_name, path) => {
  it("adds a valid union member and the exact named contract imports", () => {
    const tree = ast(path);
    const union = tree.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === "BlockType") as ts.TypeAliasDeclaration;
    expect(union.getText(tree)).toContain('| "animated_text"');
    const text = source(path);
    expect(text).toContain('import { createAnimatedTextDefaults } from "@shared/course360AnimatedText";');
    expect(text).toContain('import { AnimatedTextBlock } from "@/components/AnimatedTextBlock";');
    expect(text).toContain('import { AnimatedTextSettings } from "@/components/AnimatedTextSettings";');
  });
  it("exposes the visible Animated Text catalog tile with the existing Type icon", () => {
    const library = path === paths.page ? "BLOCK_LIBRARY" : "ELEMENT_LIBRARY";
    const entries = load(path, [library], library);
    const entry = entries.find((item: any) => item.type === "animated_text");
    expect(entry.label).toBe("Animated Text"); expect(entry.icon).toBe(Icons.Type);
    if (path === paths.wysiwyg) expect(entry.category).toBe("Content");
    expect(entries.some((item: any) => item.type === "banner")).toBe(true);
    expect(entries.some((item: any) => item.type === "catalog_comparison")).toBe(true);
  });
  it("returns fresh nested arrays through the original shallow-spread default path", () => {
    const defaults = load(path, ["BLOCK_DEFAULTS"], "BLOCK_DEFAULTS");
    const a = { ...defaults.animated_text }, b = { ...defaults.animated_text };
    expect(a).toEqual(createAnimatedTextDefaults()); expect(a).not.toBe(b); expect(a.lines).not.toBe(b.lines);
    a.lines[0] = "Independent owner change"; expect(b).toEqual(createAnimatedTextDefaults());
    expect(defaults.banner.headline).toBe("Welcome to Our Course");
  });
});

describe.each([
  ["PageBuilder preview", (input: any) => nativePreview(input)],
  ["WYSIWYG canvas", (input: any) => nativeCanvas(input, vi.fn())],
] as const)("actual %s dispatch", (_name, dispatch) => {
  it("returns the real AnimatedTextBlock with exact normalized-data and block-id props", () => {
    const input = block(), element = dispatch(input);
    expect(element.type).toBe(AnimatedTextBlock); expect(element.props.data).toBe(input.data); expect(element.props.blockId).toBe(input.id);
    const before = JSON.stringify(input); const view = render(element);
    expect(screen.getByRole("group", { name: "Animated text" })).toBeTruthy();
    expect(view.container.querySelector('[data-block-id="native-animated"]')).toBeTruthy();
    expect(screen.getByText("Native authored text")).toBeTruthy(); expect(JSON.stringify(input)).toBe(before);
    expect(view.container.querySelector("[contenteditable]")).toBeNull();
  });
  it("uses the original empty-data normalization rather than substituting contenteditable", () => {
    const input = { ...block(), data: undefined };
    const element = dispatch(input); expect(element.type).toBe(AnimatedTextBlock); expect(element.props.data).toEqual({});
    expect(element.props.blockId).toBe(input.id);
  });
  it("retains the original banner renderer beside animated text", () => {
    const input = block({ headline: "Existing native hero", backgroundColor: "#123456", height: "small" } as any, "banner");
    const view = render(<>{dispatch(input)}{dispatch(block())}</>);
    expect(screen.getByRole("heading", { name: "Existing native hero" })).toBeTruthy();
    expect(view.container.querySelector('[contenteditable]') !== null).toBe(_name === "WYSIWYG canvas");
    expect(screen.getByText("Native authored text")).toBeTruthy();
  });
});

describe("actual native settings branches", () => {
  it("PageBuilder mounts the real settings inside existing visibility controls", () => {
    const input = block(), change = vi.fn(); const before = JSON.stringify(input);
    render(<NativeSettings block={input} onChange={change} courses={[]} orgId={7} />);
    expect(screen.getByText("Published visibility")).toBeTruthy(); expect(change).not.toHaveBeenCalled();
    const editor = screen.getByDisplayValue("Native authored text");
    fireEvent.change(editor, { target: { value: "Page settings edit" } });
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ lines: ["Page settings edit"] }));
    expect(JSON.stringify(input)).toBe(before);
  });
  it("WYSIWYG PropertiesPanel uses real settings and retains header/visibility controls", () => {
    const input = block(), change = vi.fn(), duplicate = vi.fn(), remove = vi.fn(), visible = vi.fn();
    render(<NativeProperties block={input} onChange={change} onDelete={remove} onDuplicate={duplicate} onToggleVisible={visible} courses={[]} orgId={7} />);
    expect(screen.getByText("Published visibility")).toBeTruthy(); expect(change).not.toHaveBeenCalled();
    fireEvent.change(screen.getByDisplayValue("Native authored text"), { target: { value: "Property edit" } });
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ lines: ["Property edit"] }));
    fireEvent.click(screen.getByRole("button", { name: "Duplicate" })); expect(duplicate).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTitle("Hide")); expect(visible).toHaveBeenCalledTimes(1); expect(remove).not.toHaveBeenCalled();
  });
});

describe.each([
  ["PageBuilder", paths.page], ["WysiwygPageBuilder", paths.wysiwyg],
] as const)("actual %s state/history/add retention", (name, path) => {
  function harness() {
    let current: any;
    const declarations = ["BLOCK_DEFAULTS", path === paths.page ? "BLOCK_LIBRARY" : "ELEMENT_LIBRARY"];
    if (path === paths.wysiwyg) declarations.push("getActiveOrganizationPrimary", "resolveBlockDefaults");
    declarations.push(name);
    const State = load(path, declarations, name, { expose: (value: any) => { current = value; return null; } }, true);
    const old = { id: "old", type: "banner", visible: true, data: { headline: "Original", unknownMetadata: { retained: true } } };
    const change = vi.fn(); render(<State initialBlocks={[old]} onChange={change} orgId={7} courses={[]} />);
    return { get state() { return current; }, old, change };
  }
  it("adds independent Animated Text defaults without altering existing blocks", () => {
    const host = harness(); act(() => host.state.addBlock("animated_text")); act(() => host.state.addBlock("animated_text"));
    expect(host.state.blocks).toHaveLength(3); expect(host.state.blocks[0]).toBe(host.old);
    const [, a, b] = host.state.blocks; expect(a.data).toEqual(createAnimatedTextDefaults()); expect(a.data.lines).not.toBe(b.data.lines);
    expect(a.id).not.toBe(b.id); expect(host.change).toHaveBeenCalledTimes(2);
  });
  it("edits only selected data and preserves the existing undo/redo/delete behavior", () => {
    const host = harness(); act(() => host.state.addBlock("animated_text"));
    const selected = host.state.blocks[1]; const edited = { ...selected.data, lines: ["Edited draft"] };
    act(() => host.state.updateBlockData(selected.id, edited)); expect(host.state.blocks[0]).toBe(host.old);
    expect(host.state.blocks[1].data).toBe(edited);
    act(() => host.state.undo()); expect(host.state.blocks[1].data).toEqual(createAnimatedTextDefaults());
    act(() => host.state.redo()); expect(host.state.blocks[1].data).toBe(edited);
    act(() => host.state.deleteBlock(selected.id)); expect(host.state.blocks).toEqual([host.old]);
  });
});
