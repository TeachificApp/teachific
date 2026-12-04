// @vitest-environment jsdom
/** Destination races in real React/shadcn controls; no physical browser/layout certification. */
import React, { act } from "react";
import { TextEncoder as NodeTextEncoder } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const m = vi.hoisted(() => ({
  scope: {
    ready: true,
    orgId: 7,
    actorId: 42,
    switching: false,
    key: "42:7:0",
    isCurrent: () => true,
  },
  school: {
    orgId: 7,
    schoolName: "Target regression school",
    baseUrl: "https://school.example",
    accentColor: "#124455",
    canCreateStandalone: true,
  },
  items: [] as any[],
  scopeQuery: vi.fn(),
  listQuery: vi.fn(),
  module: vi.fn(),
  page: vi.fn(),
  validate: vi.fn(),
  create: vi.fn(),
}));
// Stub only school scope and RPC; importantly, never stub the real target hook.
vi.mock("@/hooks/useCourse360CatalogScope", () => ({
  useCourse360CatalogScope: () => m.scope,
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    catalogComparison: {
      scope: {
        useQuery: (...args: unknown[]) => {
          m.scopeQuery(...args);
          return { data: m.school, error: null };
        },
      },
      listCatalogLandingItems: {
        useQuery: (...args: unknown[]) => {
          m.listQuery(...args);
          return { data: m.items, error: null, isLoading: false, refetch: vi.fn() };
        },
      },
      generateCatalogComparisonFeatures: { useMutation: () => ({ mutateAsync: m.module }) },
      generateCatalogLandingDraft: { useMutation: () => ({ mutateAsync: m.page }) },
      validateReview: { useMutation: () => ({ mutateAsync: m.validate }) },
      createCatalogLandingPage: { useMutation: () => ({ mutateAsync: m.create }) },
    },
  },
}));
// Heavy renderer is unrelated to these races; builders and all authoring inputs remain real.
vi.mock("@/components/BlockPreview", () => ({
  BlockPreview: ({ block }: any) => <div data-preview-id={block.id}>{block.type}</div>,
}));

import { useCourse360CatalogTarget } from "../client/src/hooks/useCourse360CatalogTarget";
import { Course360CatalogPageControls } from "../client/src/components/Course360CatalogPageControls";
import { CatalogLandingPageDialog } from "../client/src/components/CatalogLandingPageDialog";
import { CatalogComparisonModuleSettings } from "../client/src/components/CatalogComparisonModuleSettings";
import { createCatalogComparisonData } from "../shared/catalogComparisonModule";
import type { CatalogLandingDraft, CatalogLandingItem } from "../shared/catalogLanding";

const fingerprint = "a".repeat(64);
const refs = [{ type: "course" as const, id: 2 }, { type: "product" as const, id: 2 }];
function sources(): CatalogLandingItem[] {
  return refs.map(({ type, id }) => ({
    orgId: 7, type, id,
    title: type === "course" ? "Course Two" : "Product Two",
    href: `https://school.example/${type === "course" ? "courses" : "product"}/${type}-2`,
    description: `Saved ${type} description`,
    imageUrl: "/media/resource.png",
    priceLabel: "$29.00 USD",
    features: [{ label: "Access", value: "Lifetime" }],
  }));
}
function draft(items: CatalogLandingItem[] = m.items): CatalogLandingDraft {
  return {
    title: "Generated catalog", seoTitle: "Generated SEO",
    seoDescription: "Generated description", seoKeywords: "catalog, resource",
    headline: "Generated headline", introduction: "Generated introduction",
    closingHeadline: "Generated closing", closingText: "Generated next steps",
    comparisonLayout: "cards",
    items: items.map(({ type, id }) => ({
      type, id, summary: "Generated summary",
      featureBullets: ["Clear goals", "Self paced", "Guided practice"],
    })),
  };
}
function pageResponse() {
  return { orgId: 7, draft: draft(), sources: structuredClone(m.items), sourceFingerprint: fingerprint };
}
function moduleResponse() {
  return {
    orgId: 7,
    data: createCatalogComparisonData(m.items, m.items.map(() => ["Clear goals", "Self paced", "Guided practice"])),
    sources: structuredClone(m.items), sourceFingerprint: fingerprint,
  };
}
function checkedResponse() {
  return { orgId: 7, sources: structuredClone(m.items), sourceFingerprint: fingerprint, accentColor: "#124455" };
}
function oldData() {
  return {
    orgId: 7, presentation: "catalog", layout: "cards",
    headline: "Manual heading", subtext: "Manual introduction", visible: false,
    visibility: { desktop: false, mobile: true }, customFutureKey: { retain: [1, 2] },
    accentColor: "#112233",
    columns: [
      { label: "Old first", description: "Manual description", featureBullets: ["Manual feature"], buttonLink: "/manual" },
      { label: "Old second", description: "Manual second description" },
    ],
    rows: [{ feature: "Manual row", values: ["x", "y"] }],
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => { resolve = yes; });
  return { promise, resolve };
}
async function click(element: HTMLElement) {
  await act(async () => { fireEvent.click(element); });
}
function button(name: string | RegExp) { return screen.getByRole("button", { name }); }
function reviewPage() { return screen.getByRole("checkbox", { name: /I have reviewed the generated comparison/ }); }
function confirmModule() { return screen.getByRole("checkbox", { name: /I confirm replacing only this block/ }); }
async function choosePage() {
  const browser = screen.getByRole("region", { name: "Catalog browser" });
  await click(within(browser).getByRole("checkbox", { name: /Course Two/ }));
  await click(screen.getByRole("tab", { name: "Products" }));
  await click(within(browser).getByRole("checkbox", { name: /Product Two/ }));
}
async function generatePage() {
  await choosePage();
  await click(button("Generate comparison draft"));
  expect(screen.getByLabelText("SEO title")).toBeTruthy();
}
async function generateModule() {
  await click(screen.getByRole("checkbox", { name: "Select Course: Course Two" }));
  await click(screen.getByRole("checkbox", { name: "Select Product: Product Two" }));
  await click(button("Generate features"));
  expect(screen.getByRole("region", { name: "Generated comparison draft" })).toBeTruthy();
}

beforeEach(() => {
  vi.stubGlobal("TextEncoder", NodeTextEncoder);
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/author/course/90?tab=landing");
  m.items = sources();
  m.scope = { ready: true, orgId: 7, actorId: 42, switching: false, key: "42:7:0", isCurrent: () => true };
  m.module.mockImplementation(async () => moduleResponse());
  m.page.mockImplementation(async () => pageResponse());
  m.validate.mockImplementation(async () => checkedResponse());
  m.create.mockResolvedValue({ orgId: 7, id: 80, pageIds: [81] });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Guard = ReturnType<typeof useCourse360CatalogTarget>;
function TargetProbe({ target, capture }: { target: readonly unknown[]; capture: (guard: Guard) => void }) {
  const guard = useCourse360CatalogTarget(target);
  capture(guard); // Intentionally inspect captured closures during render, before effect cleanup.
  return <output>{guard.key}</output>;
}

describe("Actual destination hook: synchronous identity, route, and epoch invalidation", () => {
  it("keeps a captured closure current across equivalent same-destination rerenders", () => {
    const guards: Guard[] = [];
    const capture = (guard: Guard) => { guards.push(guard); };
    const r = render(<TargetProbe target={[7, 90, 100, false]} capture={capture} />);
    const first = guards[0];
    expect(first.isCurrent()).toBe(true);
    r.rerender(<TargetProbe target={[7, 90, 100, false]} capture={capture} />);
    expect(first.isCurrent()).toBe(true);
    expect(guards.at(-1)!.key).toBe(first.key);
    r.unmount();
    expect(first.isCurrent()).toBe(false);
  });

  it("invalidates the captured A closure synchronously inside the B render before cleanup", () => {
    let current!: Guard;
    const duringRender: boolean[] = [];
    const capture = (guard: Guard) => {
      if (current) duringRender.push(current.isCurrent());
      current = guard;
    };
    const r = render(<TargetProbe target={[7, 90]} capture={capture} />);
    const a = current;
    expect(a.isCurrent()).toBe(true);
    r.rerender(<TargetProbe target={[7, 91]} capture={capture} />);
    expect(duringRender).toEqual([false]);
    expect(a.isCurrent()).toBe(false);
    expect(current.isCurrent()).toBe(true);
  });

  it("uses an epoch so A→B→A never revives either previously captured operation", () => {
    let current!: Guard;
    const capture = (guard: Guard) => { current = guard; };
    const r = render(<TargetProbe target={[7, 90]} capture={capture} />);
    const a = current;
    r.rerender(<TargetProbe target={[7, 91]} capture={capture} />);
    const b = current;
    r.rerender(<TargetProbe target={[7, 90]} capture={capture} />);
    expect(a.isCurrent()).toBe(false);
    expect(b.isCurrent()).toBe(false);
    expect(current.isCurrent()).toBe(true);
    expect(current.key).not.toBe(a.key);
  });

  it.each([
    "/author/course/91?tab=landing",
    "/author/course/90?tab=settings",
  ])("checks live history.pushState route %s before any React rerender", route => {
    let current!: Guard;
    const capture = vi.fn((guard: Guard) => { current = guard; });
    render(<TargetProbe target={[7, 90]} capture={capture} />);
    const captured = current;
    expect(captured.isCurrent()).toBe(true);
    window.history.pushState({}, "", route);
    expect(capture).toHaveBeenCalledOnce();
    expect(captured.isCurrent()).toBe(false);
  });

  it("increments the epoch on observed route A→B→A even with unchanged target IDs", () => {
    let current!: Guard;
    const capture = (guard: Guard) => { current = guard; };
    const tree = () => <TargetProbe target={[7, 90]} capture={capture} />;
    const r = render(tree());
    const a = current;
    window.history.pushState({}, "", "/author/course/91?tab=landing");
    r.rerender(tree());
    const b = current;
    window.history.pushState({}, "", "/author/course/90?tab=landing");
    r.rerender(tree());
    expect(a.isCurrent()).toBe(false);
    expect(b.isCurrent()).toBe(false);
    expect(current.isCurrent()).toBe(true);
    expect(new Set([a.key, b.key, current.key]).size).toBe(3);
  });
});

type EditorBlock = { id: string; type: string; data: Record<string, any> };
function destination(label: string, courseId: number, pageId?: number, native = false) {
  const initial: EditorBlock[] = [{
    id: `${label}_manual`, type: native ? "html" : "text",
    data: { html: `${label} current content`, orgId: 7, untouched: { label } },
  }];
  const state = { courseId, pageId, native, current: initial };
  const update = vi.fn((fn: (previous: EditorBlock[]) => EditorBlock[]) => { state.current = fn(state.current); });
  return { ...state, state, initial, snapshot: structuredClone(initial), update };
}
type Destination = ReturnType<typeof destination>;
function controls(d: Destination) {
  return <>
    <Course360CatalogPageControls
      expectedOrgId={7} targetCourseId={d.courseId} targetPageId={d.pageId}
      native={d.native} pageTitle="Parent title" blocks={d.state.current} onUpdateBlocks={d.update}
    />
    <output data-testid="current-editor-content">{JSON.stringify(d.state.current)}</output>
  </>;
}
async function startPageApply() {
  await click(button("Compare items"));
  await generatePage();
  await click(reviewPage());
  await click(button("Add Comparison Sections"));
}

describe("Page controls: old validation cannot commit to a new editor destination", () => {
  it.each([
    { name: "course A→B in the same organization", aCourse: 90, bCourse: 91, aPage: undefined, bPage: undefined, aNative: false, bNative: false, returnA: false },
    { name: "course A→B→A with each destination rerendered", aCourse: 90, bCourse: 91, aPage: undefined, bPage: undefined, aNative: false, bNative: false, returnA: true },
    { name: "native pageId A→B with identical course/org", aCourse: 90, bCourse: 90, aPage: 100, bPage: 101, aNative: true, bNative: true, returnA: false },
    { name: "course mode→native mode with identical IDs", aCourse: 90, bCourse: 90, aPage: 100, bPage: 100, aNative: false, bNative: true, returnA: false },
    { name: "native mode→course mode with identical IDs", aCourse: 90, bCourse: 90, aPage: 100, bPage: 100, aNative: true, bNative: false, returnA: false },
  ])("suppresses deferred validateReview after $name", async c => {
    const pending = deferred<ReturnType<typeof checkedResponse>>();
    m.validate.mockReturnValueOnce(pending.promise);
    const a = destination("A", c.aCourse, c.aPage, c.aNative);
    const b = destination("B", c.bCourse, c.bPage, c.bNative);
    const r = render(controls(a));
    await startPageApply();
    expect(m.validate).toHaveBeenCalledOnce();
    expect(m.validate.mock.calls[0][0]).toEqual({
      expectedOrgId: 7, items: refs, sourceFingerprint: fingerprint,
      targetCourseId: c.aCourse, ...(c.aPage ? { targetPageId: c.aPage } : {}),
    });
    expect(a.update).not.toHaveBeenCalled();

    // Same mounted controls, same org/scope; B supplies its own real blocks and setter.
    r.rerender(controls(b));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("current-editor-content").textContent).toBe(JSON.stringify(b.snapshot));
    if (c.returnA) r.rerender(controls(a));
    const active = c.returnA ? a : b;
    await act(async () => { pending.resolve(checkedResponse()); });

    expect(a.update).not.toHaveBeenCalled();
    expect(b.update).not.toHaveBeenCalled();
    expect(a.state.current).toBe(a.initial);
    expect(b.state.current).toBe(b.initial);
    expect(a.state.current).toEqual(a.snapshot);
    expect(b.state.current).toEqual(b.snapshot);
    expect(screen.getByTestId("current-editor-content").textContent).toBe(JSON.stringify(active.snapshot));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(m.scope.key).toBe("42:7:0");
    expect(m.scope.isCurrent()).toBe(true);
    expect(m.create).not.toHaveBeenCalled();
  });

  it.each([false, true])("native=%s: unchanged destination still applies after deferred validation and equivalent rerender", async native => {
    const pending = deferred<ReturnType<typeof checkedResponse>>();
    m.validate.mockReturnValueOnce(pending.promise);
    const a = destination("A", 90, 100, native);
    const r = render(controls(a));
    await startPageApply();
    r.rerender(controls(a));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(a.update).not.toHaveBeenCalled();
    await act(async () => { pending.resolve(checkedResponse()); });
    expect(a.update).toHaveBeenCalledOnce();
    expect(a.state.current[0]).toBe(a.initial[0]);
    expect(a.state.current[0]).toEqual(a.snapshot[0]);
    const comparison = a.state.current.find(block => block.type === (native ? "catalog_comparison" : "comparison_table"));
    expect(comparison!.data.columns.map((column: any) => column.itemRef)).toEqual(refs);
    expect(a.state.current.length).toBeGreaterThan(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(m.create).not.toHaveBeenCalled();
  });

  it("a functional updater captured for A cannot mutate B if the editor defers invoking it", async () => {
    let captured!: (previous: EditorBlock[]) => EditorBlock[];
    const a = destination("A", 90), b = destination("B", 91);
    a.update.mockImplementation(fn => { captured = fn; });
    const r = render(controls(a));
    await startPageApply();
    expect(a.update).toHaveBeenCalledOnce();
    expect(a.state.current).toBe(a.initial);
    r.rerender(controls(b));
    await act(async () => { b.state.current = captured(b.state.current); });
    expect(b.state.current).toBe(b.initial);
    expect(b.state.current).toEqual(b.snapshot);
    expect(b.update).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  });
});

describe("Landing dialog: destination-bound generation and Apply callbacks", () => {
  it.each(["courseId", "pageId"] as const)("late page Generate cannot populate the replacement %s destination", async changed => {
    const pending = deferred<ReturnType<typeof pageResponse>>();
    m.page.mockReturnValueOnce(pending.promise);
    const applyA = vi.fn(), applyB = vi.fn(), onCreated = vi.fn(), onClose = vi.fn();
    const tree = (b: boolean) => <CatalogLandingPageDialog
      expectedOrgId={7} targetCourseId={b && changed === "courseId" ? 91 : 90}
      targetPageId={b && changed === "pageId" ? 101 : 100}
      initialTitle={b ? "B title" : "A title"}
      onApply={b ? applyB : applyA} onCreated={onCreated} onClose={onClose}
    />;
    const r = render(tree(false));
    await choosePage();
    await click(button("Generate comparison draft"));
    expect(m.page).toHaveBeenCalledWith({
      expectedOrgId: 7, input: { title: "A title", details: "", audience: "", goal: "", items: refs },
    });
    r.rerender(tree(true));
    await act(async () => { pending.resolve(pageResponse()); });
    expect((screen.getByLabelText("Page title *") as HTMLInputElement).value).toBe("B title");
    expect(screen.queryByLabelText("SEO title")).toBeNull();
    expect(document.querySelectorAll("[data-selected-catalog-item]")).toHaveLength(0);
    expect(button("Generate comparison draft").hasAttribute("disabled")).toBe(true);
    expect(applyA).not.toHaveBeenCalled();
    expect(applyB).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(m.validate).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  });

  it.each(["courseId", "pageId"] as const)("late dialog Apply validation calls neither A nor B callback after %s changes", async changed => {
    const pending = deferred<ReturnType<typeof checkedResponse>>();
    m.validate.mockReturnValueOnce(pending.promise);
    const applyA = vi.fn(), applyB = vi.fn(), closeA = vi.fn(), closeB = vi.fn();
    const tree = (b: boolean) => <CatalogLandingPageDialog
      expectedOrgId={7} targetCourseId={b && changed === "courseId" ? 91 : 90}
      targetPageId={b && changed === "pageId" ? 101 : 100}
      initialTitle={b ? "B title" : "A title"}
      onApply={b ? applyB : applyA} onClose={b ? closeB : closeA}
    />;
    const r = render(tree(false));
    await generatePage();
    await click(reviewPage());
    await click(button("Apply Comparison Sections"));
    expect(m.validate).toHaveBeenCalledWith({ expectedOrgId: 7, items: refs, sourceFingerprint: fingerprint, targetCourseId: 90, targetPageId: 100 });
    r.rerender(tree(true));
    await act(async () => { pending.resolve(checkedResponse()); });
    expect(applyA).not.toHaveBeenCalled();
    expect(applyB).not.toHaveBeenCalled();
    expect(closeA).not.toHaveBeenCalled();
    expect(closeB).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("SEO title")).toBeNull();
    expect((screen.getByLabelText("Page title *") as HTMLInputElement).value).toBe("B title");
    expect(m.create).not.toHaveBeenCalled();
  });

  it("live route navigation suppresses deferred Apply even before React sees new props", async () => {
    const pending = deferred<ReturnType<typeof checkedResponse>>();
    m.validate.mockReturnValueOnce(pending.promise);
    const onApply = vi.fn(), onClose = vi.fn();
    render(<CatalogLandingPageDialog expectedOrgId={7} targetCourseId={90} initialTitle="A title" onApply={onApply} onClose={onClose} />);
    await generatePage();
    await click(reviewPage());
    await click(button("Apply Comparison Sections"));
    window.history.pushState({}, "", "/author/course/91?tab=landing");
    await act(async () => { pending.resolve(checkedResponse()); });
    expect(onApply).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  });
});

describe("Module settings: course identity is distinct even for identical blockId and data", () => {
  it.each([false, true])("ignores deferred module generation after course A→B%s", async returnA => {
    const pending = deferred<ReturnType<typeof moduleResponse>>();
    m.module.mockReturnValueOnce(pending.promise);
    const data = oldData(), snapshot = structuredClone(data), changeA = vi.fn(), changeB = vi.fn();
    const tree = (courseId: number, onChange: typeof changeA) => <CatalogComparisonModuleSettings
      expectedOrgId={7} courseId={courseId} blockId="same-block-id" data={data} onChange={onChange}
    />;
    const r = render(tree(90, changeA));
    await click(screen.getByRole("checkbox", { name: "Select Course: Course Two" }));
    await click(screen.getByRole("checkbox", { name: "Select Product: Product Two" }));
    await click(button("Generate features"));
    expect(m.module).toHaveBeenCalledWith({ expectedOrgId: 7, input: { items: refs } });
    r.rerender(tree(91, changeB));
    if (returnA) r.rerender(tree(90, changeA));
    await act(async () => { pending.resolve(moduleResponse()); });
    expect(screen.queryByRole("region", { name: "Generated comparison draft" })).toBeNull();
    expect(document.querySelectorAll("[data-selected-catalog-item]")).toHaveLength(0);
    expect((screen.getByLabelText("Comparison heading") as HTMLInputElement).value).toBe(data.headline);
    expect(changeA).not.toHaveBeenCalled();
    expect(changeB).not.toHaveBeenCalled();
    expect(data).toEqual(snapshot);
    expect(m.validate).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  });

  it.each([false, true])("ignores deferred module Apply validation after course A→B%s", async returnA => {
    const pending = deferred<ReturnType<typeof checkedResponse>>();
    m.validate.mockReturnValueOnce(pending.promise);
    const data = oldData(), snapshot = structuredClone(data), changeA = vi.fn(), changeB = vi.fn();
    const tree = (courseId: number, onChange: typeof changeA) => <CatalogComparisonModuleSettings
      expectedOrgId={7} courseId={courseId} blockId="same-block-id" data={data} onChange={onChange}
    />;
    const r = render(tree(90, changeA));
    await generateModule();
    await click(confirmModule());
    await click(button("Apply to this block"));
    expect(m.validate).toHaveBeenCalledWith({ expectedOrgId: 7, items: refs, sourceFingerprint: fingerprint, targetCourseId: 90 });
    expect(changeA).not.toHaveBeenCalled();
    r.rerender(tree(91, changeB));
    if (returnA) r.rerender(tree(90, changeA));
    await act(async () => { pending.resolve(checkedResponse()); });
    expect(changeA).not.toHaveBeenCalled();
    expect(changeB).not.toHaveBeenCalled();
    expect(data).toEqual(snapshot);
    expect(screen.queryByRole("region", { name: "Generated comparison draft" })).toBeNull();
    expect((screen.getByLabelText("Card 1 title") as HTMLInputElement).value).toBe("Old first");
    expect(m.scope.key).toBe("42:7:0");
    expect(m.create).not.toHaveBeenCalled();
  });

  it("unchanged module course/block/data still applies after deferred review and equivalent rerender", async () => {
    const pending = deferred<ReturnType<typeof checkedResponse>>();
    m.validate.mockReturnValueOnce(pending.promise);
    const data = oldData(), snapshot = structuredClone(data), onChange = vi.fn();
    const tree = () => <CatalogComparisonModuleSettings expectedOrgId={7} courseId={90} blockId="same-block-id" data={data} onChange={onChange} />;
    const r = render(tree());
    await generateModule();
    await click(confirmModule());
    await click(button("Apply to this block"));
    r.rerender(tree());
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => { pending.resolve(checkedResponse()); });
    expect(onChange).toHaveBeenCalledOnce();
    const applied = onChange.mock.calls[0][0];
    expect(applied.selectedItems).toEqual(refs);
    expect(applied.columns.map((column: any) => column.label)).toEqual(["Course Two", "Product Two"]);
    expect(applied.headline).toBe(data.headline);
    expect(applied.visibility).toEqual(data.visibility);
    expect(applied.customFutureKey).toEqual(data.customFutureKey);
    expect(data).toEqual(snapshot);
    expect(m.create).not.toHaveBeenCalled();
  });
});
