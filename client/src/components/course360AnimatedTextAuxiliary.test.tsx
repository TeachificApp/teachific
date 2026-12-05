import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import ts from "typescript";
import * as Icons from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createAnimatedTextDefaults } from "@shared/course360AnimatedText";
import { AnimatedTextSettings } from "@/components/AnimatedTextSettings";
import { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext } from "@/components/Course360BlockVisibility";
import { Input } from "@/components/ui/input";

const archive = "/home/ubuntu/course360-animated-text-2026-12-05/baseline.tar";
const paths = {
  success: "client/src/components/FormSuccessPageBlockEditor.tsx",
  assignment: "client/src/components/AssignmentBlockEditor.tsx",
  downloads: "client/src/pages/admin/DigitalDownloadsAdmin.tsx",
  adminBump: "client/src/pages/admin/OrderBumpsAdmin.tsx",
  lmsBump: "client/src/pages/lms/OrderBumpsAdmin.tsx",
};
const sharedCatalogPath = "client/src/pages/admin/LandingPageBuilder.tsx";
const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const baseline = (path: string) => execFileSync("tar", ["-xOf", archive, path], { encoding: "utf8" });
const originals = Object.fromEntries(Object.values(paths).map(path => [path, baseline(path)]));
function ast(path: string, text = source(path)) {
  const tree = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  expect(Reflect.get(tree, "parseDiagnostics")).toHaveLength(0);
  return tree;
}
function declaration(tree: ts.SourceFile, name: string): ts.FunctionDeclaration | ts.VariableDeclaration {
  let found: ts.FunctionDeclaration | ts.VariableDeclaration | undefined;
  const visit = (node: ts.Node) => {
    if ((ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) && node.name && ts.isIdentifier(node.name) && node.name.text === name) found = node;
    if (!found) ts.forEachChild(node, visit);
  };
  visit(tree);
  if (!found) throw new Error(`Missing actual production declaration ${name}`);
  return found;
}
// The old rich-text branch is not mounted in this feature suite. Bind it explicitly
// rather than importing its organization/provider hooks or leaving a free symbol.
function UnmountedRichTextFixture() { throw new Error("Unrelated rich text must not mount in auxiliary feature tests"); }
function UnmountedSpreadsheetFixture() { throw new Error("Unrelated spreadsheet must not mount in auxiliary feature tests"); }
const context: Record<string, any> = {
  React, ...Object.fromEntries(Object.entries(Icons).filter(([name]) => name !== "default")),
  createAnimatedTextDefaults, AnimatedTextSettings, Input,
  Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext,
  RichTextEditor: UnmountedRichTextFixture, PasteFromSpreadsheet: UnmountedSpreadsheetFixture,
  useState: React.useState, useCallback: React.useCallback,
};
function assertBound(js: string, bindings: Record<string, any>) {
  // Check the transpiled production fragment semantically; unresolved symbols
  // cannot hide in an old branch that this runtime fixture does not mount.
  const filename = resolve(process.cwd(), "course360AnimatedTextAuxiliary.virtual.ts");
  const text = Object.keys(bindings).map(name => `declare const ${name}: any;`).join("\n") + "\n" + js;
  const host = ts.createCompilerHost({});
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (path, version, onError, shouldCreate) => path === filename
    ? ts.createSourceFile(path, text, version, true) : getSourceFile(path, version, onError, shouldCreate);
  const program = ts.createProgram([filename], { noEmit: true, types: [], target: ts.ScriptTarget.ES2022, skipLibCheck: true }, host);
  const unbound = ts.getPreEmitDiagnostics(program).filter(item => item.file?.fileName === filename && [2304, 2552, 2503].includes(item.code));
  expect(unbound.map(item => ts.flattenDiagnosticMessageText(item.messageText, "\n"))).toEqual([]);
}
function load(path: string, names: string[], result: string, extra: Record<string, any> = {}, text = source(path), exposeHandlers = false): any {
  const tree = ast(path, text);
  const fragments = names.map(name => {
    const node = declaration(tree, name);
    if (exposeHandlers && ts.isFunctionDeclaration(node) && node.body) {
      // Keep actual state and handlers verbatim; replace only final JSX in memory.
      // No production exports, handlers, settings or business pages are modified.
      const finalReturn = [...node.body.statements].reverse().find(ts.isReturnStatement);
      if (!finalReturn) throw new Error(`Missing final editor return ${name}`);
      return tree.text.slice(node.getStart(tree), finalReturn.getStart(tree)).replace(/^export\s+default\s+/, "") +
        "return expose({ blocks, addBlock, updateBlock });\n}";
    }
    return ts.isVariableDeclaration(node) ? `const ${node.getText(tree)};` : node.getText(tree).replace(/^export\s+/, "");
  });
  const js = ts.transpileModule(fragments.join("\n"), {
    fileName: "course360AnimatedTextAuxiliary.actual.tsx",
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const bindings = { ...context, ...extra };
  assertBound(js, bindings);
  return new Function(...Object.keys(bindings), `${js}\nreturn ${result};`)(...Object.values(bindings));
}
const imports = 'import { createAnimatedTextDefaults } from "@shared/course360AnimatedText";\nimport { AnimatedTextSettings } from "@/components/AnimatedTextSettings";\n';
const getterEntry = '  { type: "animated_text", label: "Animated Text", icon: <Type size={14} />, get defaultData() { return createAnimatedTextDefaults(); } },\n';
const settingsCase = '    case "animated_text":\n      return <AnimatedTextSettings data={d} onChange={onUpdate} />;\n';
const bumpEntry = '  { type: "animated_text", label: "Animated Text", category: "Content" },\n';
const bumpDefaults = '    case "animated_text": return createAnimatedTextDefaults();\n';
const authorizedInsertions: Record<string, string[]> = {
  [paths.success]: [imports, getterEntry, '  if (block.type === "animated_text") {\n    return <AnimatedTextSettings data={d} onChange={onUpdate} />;\n  }\n\n'],
  [paths.assignment]: [imports, getterEntry, settingsCase],
  [paths.downloads]: ['    { type: "animated_text", label: "Animated Text", icon: "Aa" },\n'],
  [paths.adminBump]: [imports, bumpEntry, bumpDefaults, settingsCase],
  [paths.lmsBump]: [imports, bumpEntry, bumpDefaults, settingsCase],
};
const catalogs: Array<[string, string]> = [
  [paths.success, "SUCCESS_PAGE_BLOCKS"], [paths.assignment, "ASSIGNMENT_BLOCKS"],
  [paths.downloads, "MEMBER_BLOCK_TYPES"], [paths.adminBump, "BUMP_BLOCK_TYPES"], [paths.lmsBump, "BUMP_BLOCK_TYPES"],
];
const settingsHosts: Array<[string, string]> = [
  [paths.success, "BlockSettings"], [paths.assignment, "BlockSettings"],
  [paths.adminBump, "BlockDataEditor"], [paths.lmsBump, "BlockDataEditor"],
];
afterEach(cleanup);

describe("auxiliary exact additive preservation", () => {
  it.each(Object.values(paths))("retains every original byte, list, old field, handler, save and filter in %s", path => {
    let stripped = source(path);
    for (const addition of authorizedInsertions[path]) {
      expect(stripped.split(addition)).toHaveLength(2);
      expect(addition).not.toMatch(/mutate|useMutation|fetch\(|useQuery|STRIPE|DATABASE|purple|green/);
      stripped = stripped.replace(addition, "");
    }
    expect(stripped).toBe(originals[path]);
  });
  it.each(catalogs)("adds exactly one picker option and retains all old entries in order: %s", (path, name) => {
    const current = load(path, [name], name);
    const old = load(path, [name], name, {}, originals[path]);
    expect(current.filter((item: any) => item.type === "animated_text")).toHaveLength(1);
    expect(current.find((item: any) => item.type === "animated_text").label).toBe("Animated Text");
    expect(current.filter((item: any) => item.type !== "animated_text")).toEqual(old);
    const tree = ast(path), oldTree = ast(path, originals[path]);
    const entries = (declaration(tree, name) as ts.VariableDeclaration).initializer as ts.ArrayLiteralExpression;
    const oldEntries = (declaration(oldTree, name) as ts.VariableDeclaration).initializer as ts.ArrayLiteralExpression;
    expect(entries.elements.filter(node => !node.getText(tree).includes('type: "animated_text"')).map(node => node.getText(tree)))
      .toEqual(oldEntries.elements.map(node => node.getText(oldTree)));
  });
  it.each([paths.adminBump, paths.lmsBump])("retains every old defaults branch including hero buttons, FAQ items, colors and copy: %s", path => {
    const names = path === paths.lmsBump ? ["getOrgPrimaryColor", "getDefaultData"] : ["getDefaultData"];
    const getter = load(path, names, "getDefaultData");
    const oldGetter = load(path, names, "getDefaultData", {}, originals[path]);
    const entries = load(path, ["BUMP_BLOCK_TYPES"], "BUMP_BLOCK_TYPES", {}, originals[path]);
    for (const entry of entries) expect(getter(entry.type)).toEqual(oldGetter(entry.type));
    expect(getter("unknown_future_type")).toEqual(oldGetter("unknown_future_type"));
  });
});

describe("actual auxiliary fresh default paths", () => {
  it.each([[paths.success, "SUCCESS_PAGE_BLOCKS", "FormSuccessPageBlockEditor"], [paths.assignment, "ASSIGNMENT_BLOCKS", "AssignmentBlockEditor"]])("executes unchanged add/update callbacks with the fresh catalog getter in %s", (path, catalogName, editorName) => {
    const catalog = load(path, [catalogName], catalogName);
    const entry = catalog.find((item: any) => item.type === "animated_text");
    let handlers: any;
    const Editor = load(path, [editorName], editorName, { expose: (value: any) => { handlers = value; return null; } }, source(path), true);
    const old = { id: "old", type: "text", data: { html: "Keep", unknownMetadata: { retained: true } }, foreignEnvelope: "keep" };
    const oldBefore = JSON.stringify(old), onEdit = vi.fn();
    function Harness() {
      const [blocks, setBlocks] = React.useState([old]);
      return <Editor blocks={blocks} onChange={(next: any[]) => { onEdit(next); setBlocks(next); }} />;
    }
    render(<Harness />);
    expect(onEdit).not.toHaveBeenCalled();
    act(() => handlers.addBlock(entry.type, entry.defaultData));
    act(() => handlers.addBlock(entry.type, entry.defaultData));
    expect(handlers.blocks).toHaveLength(3); expect(handlers.blocks[0]).toBe(old);
    const [, first, second] = handlers.blocks;
    expect(first.type).toBe("animated_text"); expect(first.data).toEqual(createAnimatedTextDefaults());
    expect(first.id).not.toBe(second.id); expect(first.data.lines).not.toBe(second.data.lines);
    const next = { ...first.data, lines: ["Edited"], foreignData: { retained: true } };
    act(() => handlers.updateBlock(first.id, next));
    expect(handlers.blocks[0]).toBe(old); expect(handlers.blocks[1].data).toBe(next); expect(handlers.blocks[2]).toBe(second);
    expect(JSON.stringify(old)).toBe(oldBefore); expect(onEdit).toHaveBeenCalledTimes(3);
  });
  it.each([[paths.success, "SUCCESS_PAGE_BLOCKS"], [paths.assignment, "ASSIGNMENT_BLOCKS"]])("provides a per-entry getter that survives the existing shallow copy in %s", (path, name) => {
    const entry = load(path, [name], name).find((item: any) => item.type === "animated_text");
    expect(Object.getOwnPropertyDescriptor(entry, "defaultData")?.get).toBeTypeOf("function");
    const a = { ...entry.defaultData }, b = { ...entry.defaultData };
    expect(a).toEqual(createAnimatedTextDefaults());
    expect(a).not.toBe(b); expect(a.lines).not.toBe(b.lines);
    a.lines.push("Only first new block");
    expect(b).toEqual(createAnimatedTextDefaults()); expect(entry.defaultData).toEqual(createAnimatedTextDefaults());
  });
  it.each([paths.adminBump, paths.lmsBump])("executes the actual default getter without business calls in %s", path => {
    const names = path === paths.lmsBump ? ["getOrgPrimaryColor", "getDefaultData"] : ["getDefaultData"];
    const getter = load(path, names, "getDefaultData");
    const a = getter("animated_text"), b = getter("animated_text");
    expect(a).toEqual(createAnimatedTextDefaults()); expect(a.lines).not.toBe(b.lines);
    a.lines[0] = "Independent"; expect(b).toEqual(createAnimatedTextDefaults());
  });
  it("uses the unchanged download makeAddBlock with the actual shared catalog and independent line arrays", () => {
    const BLOCK_CATALOG = load(sharedCatalogPath, ["BLOCK_CATALOG"], "BLOCK_CATALOG");
    const makeAddBlock = load(paths.downloads, ["makeAddBlock"], "makeAddBlock", { BLOCK_CATALOG, uid: () => "fixture-download-block" });
    const old = { id: "existing", type: "text", data: { html: "Keep original", unknownMetadata: { retained: true } } };
    let blocks: Array<{ id: string; type: string; data: Record<string, any> }> = [old];
    const setter = vi.fn((update: (value: any[]) => any[]) => { blocks = update(blocks); });
    const select = vi.fn(), open = vi.fn();
    const add = makeAddBlock(setter, select, open);
    add("animated_text"); add("animated_text");
    expect(blocks[0]).toBe(old); expect(blocks).toHaveLength(3);
    expect(blocks[1]).toEqual({ id: "fixture-download-block", type: "animated_text", data: createAnimatedTextDefaults() });
    expect(blocks[1].data.lines).not.toBe(blocks[2].data.lines);
    expect(select).toHaveBeenCalledTimes(2); expect(open).toHaveBeenLastCalledWith(false);
    const before = blocks; add("unrecognized_block"); expect(blocks).toBe(before);
    expect(setter).toHaveBeenCalledTimes(2);
  });
});

describe.each(settingsHosts)("actual shared settings adapter in %s", (path, name) => {
  const Settings = load(path, path === paths.lmsBump ? ["getOrgPrimaryColor", name] : [name], name);
  it("binds the exact named defaults/settings imports", () => {
    expect(source(path)).toContain(imports.trim());
  });
  it("passes data and onUpdate unchanged and preserves unknown metadata through actual edits", () => {
    const schedule = { mode: "always", foreignScheduleField: "keep" };
    const initial = {
      ...createAnimatedTextDefaults(), lines: ["First", "Second"], visibilitySchedule: schedule,
      hidden: true, contentWidth: "lg", paddingTop: 9, paddingBottom: 13,
      metadata: { imported: true }, unknownArray: ["keep"], bodyHtml: "Do not reinterpret",
      triggerProductId: 17, bumpPrice: 21, paymentMetadata: { untouched: true },
    };
    const block = { id: "aux-block", type: "animated_text", visible: false, foreignEnvelope: "keep", data: initial };
    const old = { id: "old", type: "text", data: { html: "Original", copyFields: ["keep"] } };
    const before = JSON.stringify([old, block]);
    const onUpdate = vi.fn();
    let current: any[] = [old, block];
    function Harness() {
      const [blocks, setBlocks] = React.useState<Array<{ id: string; type: string; data: Record<string, any> }>>([old, block]);
      current = blocks;
      const selected = blocks[1];
      return <Settings block={selected} onUpdate={(data: Record<string, any>) => {
        onUpdate(data); setBlocks(prev => prev.map(item => item.id === selected.id ? { ...item, data } : item));
      }} />;
    }
    render(<Harness />);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.queryByText("Published visibility") !== null).toBe(path === paths.assignment);
    fireEvent.change(screen.getByRole("textbox", { name: "Text line 1" }), { target: { value: "Edited plain <b>text</b>" } });
    expect(onUpdate).toHaveBeenLastCalledWith({ ...initial, lines: ["Edited plain <b>text</b>", "Second"] });
    expect(current[0]).toBe(old); expect(current[1].visible).toBe(false); expect(current[1].foreignEnvelope).toBe("keep");
    expect(current[1].data.metadata).toBe(initial.metadata); expect(current[1].data.visibilitySchedule).toBe(schedule);
    fireEvent.click(screen.getByRole("button", { name: "Animation" }));
    fireEvent.click(screen.getByRole("button", { name: "Animation rise" }));
    expect(onUpdate.mock.lastCall?.[0]).toEqual({ ...initial, lines: ["Edited plain <b>text</b>", "Second"], animation: "rise" });
    expect(JSON.stringify([old, block])).toBe(before);
    for (const button of screen.getAllByRole("button")) expect((button as HTMLButtonElement).type).toBe("button");
  });
});

describe("existing pure callbacks and persisted envelopes", () => {
  it("keeps the success JSON parser accepting new blocks and unknown metadata without migrations", () => {
    const parse = load(paths.success, ["parseSuccessPageBlocks"], "parseSuccessPageBlocks");
    const blocks = [{ id: "old", type: "text", data: { html: "Keep" } }, { id: "animation", type: "animated_text", custom: "keep", data: { ...createAnimatedTextDefaults(), lines: ["{{name}}", ""], foreign: { nested: "keep" } } }];
    expect(parse(JSON.stringify(blocks))).toEqual(blocks);
    expect(parse("invalid-json")).toEqual([]); expect(parse("{}")).toEqual([]);
  });
  it("executes unchanged download local update callback preserving selected metadata and old object identity", () => {
    const update = load(paths.downloads, ["makeUpdateBlock"], "makeUpdateBlock");
    const old = { id: "old", type: "text", data: { html: "Keep" }, foreign: "retained" };
    const selected = { id: "animated", type: "animated_text", visible: false, foreign: "retained", data: { ...createAnimatedTextDefaults(), importedMetadata: { keep: true }, visibilitySchedule: { mode: "always" } } };
    const before = JSON.stringify([old, selected]); let blocks = [old, selected];
    const setter = (fn: (value: any[]) => any[]) => { blocks = fn(blocks); };
    act(() => update(setter)("animated", { lines: ["Updated"] }));
    expect(blocks[0]).toBe(old); expect(blocks[1]).toEqual({ ...selected, data: { ...selected.data, lines: ["Updated"] } });
    expect(JSON.stringify([old, selected])).toBe(before);
  });
  it("does not add mutation, provider, auth, billing, visibility or route imports to any auxiliary file", () => {
    for (const path of Object.values(paths)) {
      const importsIn = (text: string) => ast(path, text).statements.filter(ts.isImportDeclaration).map(node => node.getText());
      const old = new Set(importsIn(originals[path]));
      const added = importsIn(source(path)).filter(item => !old.has(item));
      expect(added).toEqual(path === paths.downloads ? [] : imports.trim().split("\n"));
    }
  });
});
