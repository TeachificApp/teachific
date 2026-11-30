// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ts from "typescript";
import * as icons from "lucide-react";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Course360BlockVisibilityEditor,
  Course360BlockVisibilityEditorContext,
  Course360BlockVisibilitySettings,
  Course360PublishedBlockBoundary,
  Course360PublishedVisibilityContext,
} from "../client/src/components/Course360BlockVisibility";
import {
  Course360BlockVisibilityRender,
  Course360BlockVisibilityRenderContext,
} from "../client/src/components/Course360BlockVisibilityIntegration";

const NOW = Date.parse("2026-11-30T19:00:42.123Z");
const paths = {
  preview: "client/src/components/BlockPreview.tsx",
  admin: "client/src/pages/admin/LandingPageBuilder.tsx",
  lms: "client/src/pages/lms/LandingPageBuilder.tsx",
  legacy: "client/src/components/PageBuilder.tsx",
  wysiwyg: "client/src/components/WysiwygPageBuilder.tsx",
  assignmentEditor: "client/src/components/AssignmentBlockEditor.tsx",
  player: "client/src/pages/lms/CoursePlayer.tsx",
  overview: "client/src/pages/lms/CourseOverview.tsx",
  assignment: "client/src/pages/AssignmentDetail.tsx",
};
const source = (path: string) => ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function declarations(path: string, names: string[]) {
  const file = source(path);
  return names.map(name => {
    const node = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
    if (!node) throw new Error(`Missing actual declaration ${path}:${name}`);
    return node.getText(file).replace(/^export\s+/, "");
  }).join("\n");
}
function evaluate(text: string, result: string, dependencies: Record<string, unknown>): any {
  const output = ts.transpileModule(text, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, module: ts.ModuleKind.None },
    fileName: "actual-visibility-mount.tsx",
  }).outputText;
  return new Function(...Object.keys(dependencies), `${output}\nreturn ${result};`)(...Object.values(dependencies));
}
function boundaryMounts(path: string) {
  const file = source(path);
  const mounts: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(file) === "Course360PublishedBlockBoundary") mounts.push(node.getText(file));
    ts.forEachChild(node, visit);
  }
  visit(file);
  return mounts;
}
const reactDependencies = { React, useCallback, useEffect, useMemo, useRef, useState };
const Input = ({ className, ...props }: any) => <input {...props} />;
const DebouncedInput = ({ onChange, ...props }: any) => <input {...props} onChange={event => onChange(event.target.value)} />;
const NullField = () => null;
const iconDependencies = Object.fromEntries(Object.entries(icons).filter(([name]) => name !== "default"));
const query = vi.fn(() => ({ data: [], mutateAsync: vi.fn() }));
const rpc: any = new Proxy(() => {}, { get: (_target, key) => key === "useQuery" || key === "useMutation" ? query : rpc });
const settingsDependencies = {
  ...reactDependencies, ...iconDependencies, Input, DebouncedInput,
  Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360BlockVisibilitySettings,
  trpc: rpc, getSubdomain: () => null, useSensor: () => ({}), useSensors: (...args: any[]) => args, PointerSensor: {},
  BSColorField: NullField, ColorField: NullField, NumberField: NullField, SelectField: NullField,
  TextField: NullField, BSAlignField: NullField,
  CATALOG_CATEGORIES: ["Layout"], BLOCK_CATALOG: [],
};
function actualSettings(path: string, nested = false) {
  return evaluate(declarations(path, nested ? ["BlockSettings", "ColumnBlockList"] : ["BlockSettings"]), "BlockSettings", settingsDependencies) as React.ComponentType<any>;
}
const auth = vi.fn(() => ({ user: null }));
const ActualPreview = evaluate(declarations(paths.preview, ["BlockPreview"]), "BlockPreview", {
  ...reactDependencies, Course360BlockVisibilityRender, Course360BlockVisibilityRenderContext,
  useAuth: auth, handleCtaBtnClick: vi.fn(),
  CC: ({ children, ...props }: any) => <div {...props}>{children}</div>,
}) as React.ComponentType<any>;
const range = (startsAt: unknown = NOW + 1000, endsAt: unknown = NOW + 2000) => ({ visibilitySchedule: { mode: "range", startsAt, endsAt } });
const textBlock = (id: string, data: Record<string, unknown> = {}) => ({ id, type: "text", data: { html: `<p>${id}</p>`, ...data } });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("actual shared BlockPreview published-only visibility integration", () => {
  it("retains expired and invalid blocks in default editor previews without timers", () => {
    const expired = textBlock("expired-editor", range(NOW - 2000, NOW - 1000));
    const invalid = textBlock("invalid-editor", range("bad", NOW + 1000));
    const before = JSON.stringify([expired, invalid]);
    const ui = render(<><ActualPreview block={expired} /><ActualPreview block={invalid} /></>);
    expect(ui.getByText("expired-editor")).toBeTruthy();
    expect(ui.getByText("invalid-editor")).toBeTruthy();
    expect(vi.getTimerCount()).toBe(0);
    expect(JSON.stringify([expired, invalid])).toBe(before);
  });

  it("recursively schedules nested columns while preserving an always-show sibling", () => {
    const scheduled = textBlock("nested-scheduled", range());
    const sibling = textBlock("nested-always");
    const columns = { id: "columns", type: "column_layout", data: { leftBlocks: [scheduled], rightBlocks: [sibling] } };
    const before = JSON.stringify(columns);
    const ui = render(<Course360PublishedBlockBoundary data={columns.data}><ActualPreview block={columns} /></Course360PublishedBlockBoundary>);
    expect(ui.queryByText("nested-scheduled")).toBeNull();
    expect(ui.getByText("nested-always")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1000));
    expect(ui.getByText("nested-scheduled")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1000));
    expect(ui.queryByText("nested-scheduled")).toBeNull();
    expect(ui.getByText("nested-always")).toBeTruthy();
    expect(JSON.stringify(columns)).toBe(before);
  });

  it("keeps all nested children visible in an editor even inside an expired container", () => {
    const columns = { id: "expired-columns", type: "column_layout", data: { ...range(0, 1), leftBlocks: [textBlock("repairable-child", range("bad", null))], rightBlocks: [textBlock("editor-sibling")] } };
    const ui = render(<ActualPreview block={columns} />);
    expect(ui.getByText("repairable-child")).toBeTruthy();
    expect(ui.getByText("editor-sibling")).toBeTruthy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never mounts original renderer hooks for an invalid published block", () => {
    const ui = render(<Course360PublishedVisibilityContext.Provider value={true}><ActualPreview block={textBlock("invalid-published", range(NOW, NOW))} /></Course360PublishedVisibilityContext.Provider>);
    expect(ui.queryByText("invalid-published")).toBeNull();
    expect(auth).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("supports rerenders from one saved block snapshot to another without hook-count changes", () => {
    const first = textBlock("first", range(0, 1));
    const ui = render(<ActualPreview block={first} />);
    ui.rerender(<ActualPreview block={textBlock("second")} />);
    expect(ui.queryByText("first")).toBeNull();
    expect(ui.getByText("second")).toBeTruthy();
    ui.rerender(<ActualPreview block={textBlock("third", range("bad", null))} />);
    expect(ui.getByText("third")).toBeTruthy();
  });
});

describe("actual existing block settings decorated without replacing fields", () => {
  for (const [name, path] of [["admin shared", paths.admin], ["LMS shared", paths.lms], ["legacy PageBuilder", paths.legacy], ["assignment subset", paths.assignmentEditor]]) {
    it(`${name} exposes defaults and changes only the selected block's data`, () => {
      const Settings = actualSettings(path);
      const original = { id: "selected", type: name === "assignment subset" ? "text" : "spacer", visible: false, data: { height: 24, html: "retained HTML", customField: { keep: true }, ...range(1, 0) } };
      const sibling = { id: "sibling", type: "text", visible: true, data: { html: "unchanged sibling" } };
      let saved = [original, sibling];
      const update = vi.fn((next: any) => { saved = saved.map(block => block.id === original.id ? { ...block, data: next } : block); });
      const ui = render(<Settings block={original} onChange={update} onUpdate={update} courses={[]} />);
      expect(ui.getByText("Published visibility")).toBeTruthy();
      expect(ui.getByText("Invalid date ranges stay hidden on published pages until corrected.", { exact: false })).toBeTruthy();
      if (name === "assignment subset") expect(ui.getByDisplayValue("retained HTML")).toBeTruthy();
      fireEvent.click(ui.getByLabelText("Always show"));
      expect(update).toHaveBeenCalledOnce();
      expect(saved[0].data).toEqual({ ...original.data, visibilitySchedule: { mode: "always", startsAt: 1, endsAt: 0 } });
      expect(saved[0].visible).toBe(false);
      expect(saved[1]).toBe(sibling);
      expect(original.data.visibilitySchedule.mode).toBe("range");
      ui.rerender(<Settings block={{ ...original, id: "new-selected", data: { height: 42 } }} onChange={update} onUpdate={update} courses={[]} />);
      expect((ui.getByLabelText("Always show") as HTMLInputElement).checked).toBe(true);
      fireEvent.click(ui.getByLabelText("Set date range"));
      expect(update.mock.calls[1][0]).toMatchObject({ height: 42, visibilitySchedule: { mode: "range", startsAt: NOW, endsAt: NOW + 86400000 } });
    });
  }

  for (const [name, path] of [["admin", paths.admin], ["LMS", paths.lms]]) {
    it(`${name} nested column children get independent controls and preserve siblings`, () => {
      const Settings = actualSettings(path, true);
      const child = { id: "left-child", type: "spacer", data: { height: 19, ...range(0, 1) } };
      const sibling = { id: "right-child", type: "spacer", data: { height: 28 } };
      const parent = { id: "parent", type: "column_layout", data: { leftBlocks: [child], rightBlocks: [sibling], gap: 36 } };
      const update = vi.fn();
      const ui = render(<Settings block={parent} onChange={update} />);
      const controls = ui.getAllByRole("group");
      expect(controls).toHaveLength(3);
      fireEvent.click(within(controls[1]).getByLabelText("Always show"));
      const next = update.mock.calls[0][0];
      expect(next.gap).toBe(36);
      expect(next.leftBlocks[0]).toEqual({ ...child, data: { ...child.data, visibilitySchedule: { mode: "always", startsAt: 0, endsAt: 1 } } });
      expect(next.rightBlocks).toBe(parent.data.rightBlocks);
      expect(child.data.visibilitySchedule.mode).toBe("range");
    });
  }

  it("actual WYSIWYG properties retain the manual visibility toggle and original properties", () => {
    const Properties = evaluate(declarations(paths.wysiwyg, ["PropertiesPanel"]), "PropertiesPanel", {
      ...reactDependencies, ...iconDependencies, Course360BlockVisibilitySettings,
      ELEMENT_LIBRARY: [], ScrollArea: ({ children }: any) => <div>{children}</div>,
      Button: ({ children, variant, size, ...props }: any) => <button {...props}>{children}</button>,
      NumberProp: ({ label, field, data, onChange }: any) => <label>{label}<input type="number" value={data[field]} onChange={event => onChange({ ...data, [field]: Number(event.target.value) })} /></label>,
      ColorProp: NullField,
    }) as React.ComponentType<any>;
    const update = vi.fn();
    const toggle = vi.fn();
    const block = { id: "wysiwyg", type: "spacer", visible: false, data: { height: 24, backgroundColor: "navy" } };
    const ui = render(<Properties block={block} onChange={update} onToggleVisible={toggle} courses={[]} />);
    expect(ui.getByLabelText("Height (px)")).toBeTruthy();
    expect((ui.getByLabelText("Always show") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(ui.getByLabelText("Set date range"));
    expect(update.mock.calls[0][0]).toMatchObject({ height: 24, backgroundColor: "navy", visibilitySchedule: { mode: "range", startsAt: NOW } });
    fireEvent.click(ui.getByTitle("Show"));
    expect(toggle).toHaveBeenCalledOnce();
    expect(block.visible).toBe(false);
  });
});

function playerFixture(block: any, options: { preview?: boolean; completed?: boolean; pending?: boolean; complete?: boolean } = {}) {
  const mounts = boundaryMounts(paths.player);
  expect(mounts).toHaveLength(1);
  const progress = vi.fn();
  const invalidate = vi.fn();
  const completion = vi.fn().mockResolvedValue({ data: { complete: options.complete ?? true } });
  const quiz = vi.fn(() => <span>quiz mounted</span>);
  const flashcard = vi.fn(() => <span>flashcard mounted</span>);
  const certificate = vi.fn(() => <span>certificate mounted</span>);
  const live = vi.fn(() => <span>live mounted</span>);
  const element = evaluate(`const mount = (${mounts[0]});`, "mount", {
    React, Course360PublishedBlockBoundary, BlockPreview: ActualPreview, block,
    InlineLessonQuiz: quiz, InlineLessonFlashcardDeck: flashcard, CertificatePreviewBlock: certificate, InlineLiveSession: live,
    slug: "saved-course", lessonData: { id: 91 }, data: { isAdminPreview: options.preview ?? false, enrollment: { id: 17 } },
    refetchRequiredInlineSurveyCompletion: completion, utils: { lmsLearner: { getCoursePlayer: { invalidate } } },
    completedIds: new Set(options.completed ? [91] : []), markComplete: { mutate: progress, isPending: options.pending ?? false },
    registerInlineSurveySubmission: vi.fn(), adminBypass: false, course: { playerColor: "navy" }, primaryColor: "teal",
  }) as React.ReactElement<any>;
  return { element, progress, invalidate, completion, quiz, flashcard, certificate, live };
}

describe("actual learner mounts and completion guards", () => {
  for (const type of ["lesson_quiz", "lesson_flashcard", "lesson_certificate", "live_session", "text"]) {
    it(`${type} is blocked before dispatch outside its range and mounts at its inclusive start`, () => {
      const fixture = playerFixture({ id: `scheduled-${type}`, type, data: { html: "standard mounted", ...range() } });
      const ui = render(fixture.element);
      expect(ui.container.textContent).toBe("");
      expect(fixture.quiz).not.toHaveBeenCalled(); expect(fixture.flashcard).not.toHaveBeenCalled();
      expect(fixture.certificate).not.toHaveBeenCalled(); expect(fixture.live).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(1000));
      expect(ui.container.textContent).toContain("mounted");
      act(() => vi.advanceTimersByTime(1000));
      expect(ui.container.textContent).toBe("");
      expect(fixture.progress).not.toHaveBeenCalled();
      expect(fixture.completion).not.toHaveBeenCalled();
    });
  }

  it("retains quiz identifiers, successful completion payload and all existing callback guards", async () => {
    const block = { id: "saved-quiz", type: "lesson_quiz", data: {} };
    const active = playerFixture(block);
    const quizProps = active.element.props.children.props;
    expect(quizProps).toMatchObject({ courseSlug: "saved-course", lessonId: 91, quizBlockId: "saved-quiz", isAdminPreview: false });
    await quizProps.onSubmitted({ passed: true });
    expect(active.progress).toHaveBeenCalledWith({ lessonId: 91, courseSlug: "saved-course" });
    for (const options of [{ preview: true }, { completed: true }, { pending: true }, { complete: false }]) {
      const guarded = playerFixture(block, options);
      await guarded.element.props.children.props.onSubmitted({ passed: true });
      expect(guarded.progress).not.toHaveBeenCalled();
    }
    const failed = playerFixture(block);
    await failed.element.props.children.props.onSubmitted({ passed: false });
    expect(failed.progress).not.toHaveBeenCalled();
  });

  for (const [name, path, count] of [["course overview three zones", paths.overview, 3], ["assignment detail", paths.assignment, 1]] as const) {
    it(`${name} uses real boundaries and recursively hides invalid nested blocks`, () => {
      const mounts = boundaryMounts(path);
      expect(mounts).toHaveLength(count);
      const block = { id: "container", type: "column_layout", data: { leftBlocks: [textBlock("retained-published")], rightBlocks: [textBlock("invalid-nested", range(NOW, NOW))] } };
      for (const mount of mounts) {
        const element = evaluate(`const mount = (${mount});`, "mount", { React, Course360PublishedBlockBoundary, BlockPreview: ActualPreview, block });
        const ui = render(element);
        expect(ui.getByText("retained-published")).toBeTruthy();
        expect(ui.queryByText("invalid-nested")).toBeNull();
        ui.unmount();
      }
      expect(block.data.rightBlocks).toHaveLength(1);
    });
  }
});
