// @vitest-environment jsdom
// Offline extracted-production coverage: no email/page module side effects or live RPC clients.
import { readFileSync } from "node:fs";
import React, { useCallback, useRef, useState } from "react";
import ts from "typescript";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Input } from "../client/src/components/ui/input";
import { DebouncedInput } from "../client/src/components/DebouncedInput";
import {
  Course360BlockVisibilityEditor,
  Course360BlockVisibilityEditorContext,
} from "../client/src/components/Course360BlockVisibility";

const EMAIL = "client/src/components/EmailBlockEditor.tsx";
const ADMIN = "client/src/pages/admin/LandingPageBuilder.tsx";
const BASELINE = "/home/ubuntu/course360-single-block-ai-2026-11-30/baseline/client/src/components/EmailBlockEditor.tsx";
const parse = (path: string) => ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const emailSource = parse(EMAIL);
const adminSource = parse(ADMIN);
function functionNode(file: ts.SourceFile, name: string) {
  const node = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  if (!node || !ts.isFunctionDeclaration(node)) throw new Error(`Missing production function ${name}`);
  return node;
}
function evaluate(text: string, result: string, dependencies: Record<string, unknown>): any {
  const output = ts.transpileModule(text, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, module: ts.ModuleKind.None },
    fileName: "actual-email-visibility-exclusion.tsx",
  }).outputText;
  return new Function(...Object.keys(dependencies), `${output}\nreturn ${result};`)(...Object.values(dependencies));
}
const rpcFixture: any = new Proxy(() => {}, {
  get: (_target, key) => key === "useQuery" ? () => ({ data: [] })
    : key === "useMutation" ? () => ({ mutateAsync: () => { throw new Error("Unexpected RPC mutation"); } })
    : rpcFixture,
});
const ActualSettings = evaluate(
  functionNode(adminSource, "BlockSettings").getText(adminSource).replace(/^export\s+/, ""),
  "BlockSettings",
  {
    React, useCallback, useRef, useState, Input, DebouncedInput,
    Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext,
    trpc: rpcFixture, getSubdomain: () => null,
    useSensor: () => ({}), useSensors: (...args: unknown[]) => args, PointerSensor: {},
  },
) as React.ComponentType<any>;

// Extract the real provider AND its original BlockSettings/onChange children, not a copied wrapper.
const emailInner = functionNode(emailSource, "EmailBlockEditorInner");
const settingsMounts: ts.JsxElement[] = [];
function findSettingsMount(node: ts.Node) {
  if (ts.isJsxElement(node) && node.openingElement.tagName.getText(emailSource) === "Course360BlockVisibilityEditorContext.Provider") settingsMounts.push(node);
  ts.forEachChild(node, findSettingsMount);
}
findSettingsMount(emailInner);
if (settingsMounts.length !== 1) throw new Error("Expected one actual selected-email settings provider");
const ActualEmailSettings = evaluate(
  `function SelectedEmailSettings({ selectedBlock, updateBlock }) { return (${settingsMounts[0].getText(emailSource)}); }`,
  "SelectedEmailSettings",
  { React, Course360BlockVisibilityEditorContext, BlockSettings: ActualSettings },
) as React.ComponentType<any>;
const updateStatement = emailInner.body?.statements.find(node => ts.isVariableStatement(node)
  && node.declarationList.declarations.some(declaration => declaration.name.getText(emailSource) === "updateBlock"));
if (!updateStatement) throw new Error("Missing actual email updateBlock declaration");
const ActualEmailUpdateFixture = evaluate(
  `function EmailUpdateFixture({ initialBlocks, observe }) {
    const [blocks, setBlocks] = useState(initialBlocks);
    ${updateStatement.getText(emailSource)}
    observe(blocks);
    return <SelectedEmailSettings selectedBlock={blocks[0]} updateBlock={updateBlock} />;
  }`,
  "EmailUpdateFixture",
  { React, useState, useCallback, SelectedEmailSettings: ActualEmailSettings },
) as React.ComponentType<any>;
function inheritedEmailBlocks() {
  const selected = Object.freeze({
    id: "inherited-email", type: "spacer", visible: false,
    arbitraryBlockMetadata: Object.freeze({ source: "saved-template", revision: 7 }),
    data: Object.freeze({
      height: 24, marginTop: "13px", html: "retained email content",
      arbitraryMetadata: Object.freeze({ nested: ["keep", null, { enabled: true }], externalId: 19 }),
      visibilitySchedule: Object.freeze({ mode: "range", startsAt: 0, endsAt: 1, arbitraryScheduleMetadata: { retained: true } }),
    }),
  });
  const sibling = Object.freeze({ id: "untouched-email", type: "spacer", data: Object.freeze({ height: 35, custom: "keep sibling" }) });
  return [selected, sibling] as const;
}
function expectNoVisibilityControls(container: HTMLElement) {
  expect(container.textContent).not.toContain("Published visibility");
  expect(container.textContent).not.toContain("Set date range");
  expect(container.textContent).not.toContain("Always show");
  expect(container.querySelector('input[type="datetime-local"]')).toBeNull();
  expect(container.querySelector('input[type="radio"]')).toBeNull();
}
afterEach(() => cleanup());

describe("actual email-only published visibility exclusion", () => {
  it("renders selected email's original settings without visibility/range controls or data changes", () => {
    const blocks = inheritedEmailBlocks();
    const before = JSON.stringify(blocks);
    const updateBlock = vi.fn();
    const ui = render(<ActualEmailSettings selectedBlock={blocks[0]} updateBlock={updateBlock} />);
    expect(ui.getByText("Height (px)")).toBeTruthy();
    expect((ui.getByRole("spinbutton") as HTMLInputElement).value).toBe("24");
    expect(ui.getByText("Spacing")).toBeTruthy();
    expect(ui.getByText("Margin Top")).toBeTruthy();
    expect(ui.getByDisplayValue("13px")).toBeTruthy();
    expectNoVisibilityControls(ui.container);
    expect(updateBlock).not.toHaveBeenCalled();
    expect(JSON.stringify(blocks)).toBe(before);
  });

  it("still renders published visibility and both date inputs for the same block in page settings", () => {
    const block = inheritedEmailBlocks()[0];
    const onChange = vi.fn();
    const email = render(<ActualEmailSettings selectedBlock={block} updateBlock={vi.fn()} />);
    const page = render(<ActualSettings block={block} onChange={onChange} />);
    expectNoVisibilityControls(email.container);
    expect(page.getByRole("group", { name: "Published visibility" })).toBeTruthy();
    expect((page.getByLabelText("Set date range") as HTMLInputElement).checked).toBe(true);
    expect(page.getByLabelText("Start date and time")).toBeTruthy();
    expect(page.getByLabelText("Removal date and time")).toBeTruthy();
    expect(page.container.querySelectorAll('input[type="datetime-local"]')).toHaveLength(2);
    expect(page.container.textContent).toContain("Height (px)");
    expect(page.container.textContent).toContain("Spacing");
    fireEvent.click(page.getByLabelText("Always show"));
    expect(onChange).toHaveBeenCalledWith({ ...block.data, visibilitySchedule: { ...block.data.visibilitySchedule, mode: "always" } });
    expect(block.data.visibilitySchedule.mode).toBe("range");
    expectNoVisibilityControls(email.container);
  });

  it("retains inherited schedule/arbitrary metadata and sibling identity through the actual email updater", () => {
    const initialBlocks = inheritedEmailBlocks();
    const before = JSON.stringify(initialBlocks);
    let saved: any[] = [];
    const ui = render(<ActualEmailUpdateFixture initialBlocks={initialBlocks} observe={(blocks: any[]) => { saved = blocks; }} />);
    expect(saved).toBe(initialBlocks);
    fireEvent.change(ui.getByRole("spinbutton"), { target: { value: "72" } });
    expect(saved[0]).toEqual({ ...initialBlocks[0], data: { ...initialBlocks[0].data, height: 72 } });
    expect(saved[0].visible).toBe(false);
    expect(saved[0].arbitraryBlockMetadata).toBe(initialBlocks[0].arbitraryBlockMetadata);
    expect(saved[0].data.arbitraryMetadata).toBe(initialBlocks[0].data.arbitraryMetadata);
    expect(saved[0].data.visibilitySchedule).toBe(initialBlocks[0].data.visibilitySchedule);
    expect(saved[1]).toBe(initialBlocks[1]);
    expect(JSON.stringify(initialBlocks)).toBe(before);
    expect((ui.getByRole("spinbutton") as HTMLInputElement).value).toBe("72");
    expectNoVisibilityControls(ui.container);
  });

  it("keeps native column_layout out of the actual email-safe catalog filter", () => {
    const names = ["EMAIL_SAFE_TYPES", "EMAIL_AUTO_BLOCKS", "EMAIL_BLOCK_CATALOG"];
    const declarations = names.map(name => {
      const statement = emailSource.statements.find(node => ts.isVariableStatement(node)
        && node.declarationList.declarations.some(declaration => declaration.name.getText(emailSource) === name));
      if (!statement) throw new Error(`Missing actual catalog declaration ${name}`);
      return statement.getText(emailSource);
    }).join("\n");
    const catalog = evaluate(declarations, "({ safe: EMAIL_SAFE_TYPES, catalog: EMAIL_BLOCK_CATALOG })", {
      BLOCK_CATALOG: [{ type: "spacer" }, { type: "column_layout" }],
    });
    expect(catalog.safe).toContain("spacer");
    expect(catalog.safe).not.toContain("column_layout");
    expect(catalog.catalog.map((block: any) => block.type)).toContain("spacer");
    expect(catalog.catalog.map((block: any) => block.type)).not.toContain("column_layout");
  });

  it("retains every original email editor baseline line in order with only the three additive exclusion lines", () => {
    const baseline = readFileSync(BASELINE, "utf8").split("\n");
    const current = readFileSync(EMAIL, "utf8").split("\n");
    const additions: string[] = [];
    let retained = 0;
    for (const line of current) {
      if (line === baseline[retained]) retained += 1;
      else additions.push(line);
    }
    expect(retained).toBe(baseline.length);
    expect(current).toHaveLength(baseline.length + 3);
    expect(additions.map(line => line.trim())).toEqual([
      'import { Course360BlockVisibilityEditorContext } from "@/components/Course360BlockVisibility";',
      "<Course360BlockVisibilityEditorContext.Provider value={selectedBlock.id}>",
      "</Course360BlockVisibilityEditorContext.Provider>",
    ]);
  });
});
