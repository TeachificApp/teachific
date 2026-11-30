// @vitest-environment jsdom
import React, { useState } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Only API/tenant/route dependencies and unrelated rich-content children are mocked.
// The AI control, Radix dialog, shared patch allowlist and both builder update seams are real.
const m = vi.hoisted(() => ({
  generate: vi.fn(), save: vi.fn(), onApply: vi.fn(), navigate: vi.fn(),
  orgId: 11 as number | null, courseId: "41", page: null as any,
  fallback: { data: [], isLoading: false, refetch: vi.fn() },
}));
vi.mock("@/lib/trpc", () => {
  const utils = new Proxy({}, { get: () => utils });
  const noop = vi.fn();
  const utilsCallable = new Proxy(noop, { get: () => utilsCallable });
  const node = (path: string[] = []): any => new Proxy({}, {
    get: (_target, key: string) => {
      if (key === "useUtils") return () => utilsCallable;
      if (key === "useQuery") return () => path.join(".") === "lmsAdmin.getLandingPageBlocks"
        ? { data: m.page, isLoading: false } : m.fallback;
      if (key === "useMutation") return () => ({
        mutateAsync: path.join(".") === "lmsAdmin.aiReformatLandingBlock" ? m.generate : m.save,
        mutate: m.save, isPending: false,
      });
      return node([...path, key]);
    },
  });
  return { trpc: node() };
});
vi.mock("@/hooks/useOrgScope", () => ({ useOrgScope: () => ({ orgId: m.orgId }) }));
vi.mock("wouter", () => ({
  useParams: () => ({ courseId: m.courseId }),
  useLocation: () => ["/lms/courses/41/landing-builder", m.navigate],
  Link: ({ children, href, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/components/BlockPreview", () => ({
  BlockPreview: ({ block }: any) => <output data-testid={`block-${block.id}`}>{JSON.stringify(block)}</output>,
}));
vi.mock("@/components/RichTextEditor", () => ({
  default: ({ value, onChange }: any) => <textarea aria-label="Existing rich text settings" value={value ?? ""} onChange={event => onChange(event.target.value)} />,
}));
vi.mock("@/components/FunnelBlocks", () => ({ FunnelWorkflowBlock: () => null, InlineOrderBumpBlock: () => null, ProductOfferStackBlock: () => null }));
vi.mock("@/components/LessonQuizBlockEditor", () => ({ default: () => null }));
vi.mock("@/components/LessonFlashcardBlockEditor", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { Course360LandingBlockAi, type Course360LandingBlockAiProps } from "@/components/Course360LandingBlockAi";
import { applyLandingAiTextPatches, collectLandingAiTextSlots, type LandingAiBlock } from "../shared/course360LandingBlockAi";
import LmsBuilder from "@/pages/lms/LandingPageBuilder";
import AdminBuilder from "@/pages/admin/LandingPageBuilder";

function block(id = "copied-intro"): LandingAiBlock {
  return { id, type: "text", data: {
    html: "<p>Original copied introduction.</p>", align: "left", bgColor: "#ffffff",
    imageUrl: "/retained-image.jpg", ctaLink: "/enroll", price: 125,
    retained: { token: "synthetic-block-setting" },
  } };
}
function page(): LandingAiBlock[] {
  return [block(), { id: "surrounding", type: "bullets", data: { headline: "Unsaved surrounding draft", items: ["Current course context"] } }];
}
function props(overrides: Partial<Course360LandingBlockAiProps> = {}): Course360LandingBlockAiProps {
  const blocks = page();
  return { courseId: 41, orgId: 11, block: blocks[0], pageBlocks: blocks, onApply: m.onApply, ...overrides };
}
function response(input = props(), patches = [{ path: ["data", "html"], value: "<p>Clear current-course introduction.</p>" }] as any) {
  return { courseId: input.courseId, orgId: input.orgId, blockId: input.block.id, blockType: input.block.type, patches };
}
function deferred() {
  let resolve!: (value: any) => void, reject!: (value: any) => void;
  const promise = new Promise<any>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "Reformat this block with AI" }));
  return screen.getByRole("dialog", { name: "Reformat this block with AI" });
}
async function preview() {
  fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
  return screen.findByRole("button", { name: "Apply to this block" });
}
function confirm() { fireEvent.click(screen.getByRole("checkbox", { name: /I confirm: replace/ })); }
function Harness({ initial = page() }: { initial?: LandingAiBlock[] }) {
  const [blocks, setBlocks] = useState(initial);
  return <>
    <output aria-label="Current draft">{JSON.stringify(blocks)}</output>
    <Course360LandingBlockAi {...props({ block: blocks[0], pageBlocks: blocks })} onApply={data => {
      m.onApply(data);
      setBlocks(value => value.map((b, index) => index === 0 ? { ...b, data } : b));
    }} />
    <button onClick={() => setBlocks(value => value.map((b, index) => index === 0 ? { ...b, data: { ...b.data, html: "<p>Later manual edit.</p>" } } : b))}>Later manual edit</button>
    <button onClick={() => setBlocks(value => value.map((b, index) => index === 1 ? { ...b, data: { ...b.data, headline: "Later surrounding edit" } } : b))}>Later surrounding edit</button>
  </>;
}

beforeEach(() => {
  m.generate.mockReset().mockResolvedValue(response());
  m.save.mockReset().mockResolvedValue({}); m.onApply.mockReset(); m.navigate.mockReset();
  m.orgId = 11; m.courseId = "41";
  m.page = { courseTitle: "Synthetic current course", courseSlug: "current-course", coursePrice: 125, blocks: page() };
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network denied in single-block AI UI tests"); }));
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
  Object.defineProperty(window, "matchMedia", { configurable: true, value: vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) });
  Element.prototype.scrollIntoView = vi.fn(); Element.prototype.scrollTo = vi.fn();
  sessionStorage.clear(); localStorage.clear();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("single-block AI authoring control", () => {
  it("does not generate on render, opening, or typing; focuses optional instructions", () => {
    render(<Course360LandingBlockAi {...props()} />);
    expect(m.generate).not.toHaveBeenCalled();
    const dialog = openDialog();
    const input = screen.getByRole("textbox", { name: "Optional instructions" });
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: "Make it clearer" } });
    expect(m.generate).not.toHaveBeenCalled(); expect(m.onApply).not.toHaveBeenCalled();
    expect(dialog.classList.contains("overflow-y-auto")).toBe(true);
    expect(dialog.classList.contains("max-h-[85dvh]")).toBe(true);
    expect(dialog.textContent).toContain("normal Save Page");
  });

  it("sends only the contract payload with current unsaved page context and no browser context/tokens", async () => {
    localStorage.setItem("auth-token", "synthetic-do-not-forward");
    sessionStorage.setItem("course", "outdated-other-course");
    const input = props(); render(<Course360LandingBlockAi {...input} />); openDialog();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "  Be concise  " } });
    await preview();
    expect(m.generate.mock.calls).toEqual([[{
      courseId: 41, expectedOrgId: 11, block: input.block, pageBlocks: input.pageBlocks, instructions: "Be concise",
    }]]);
    expect(JSON.stringify(m.generate.mock.calls)).not.toContain("synthetic-do-not-forward");
    expect(JSON.stringify(m.generate.mock.calls)).not.toContain("outdated-other-course");
    expect(fetch).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled(); expect(m.onApply).not.toHaveBeenCalled();
  });

  it("previews old and suggested HTML as text; never applies before explicit confirmation", async () => {
    render(<Course360LandingBlockAi {...props()} />); const dialog = openDialog(); const apply = await preview();
    expect((apply as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByText("<p>Original copied introduction.</p>").tagName).toBe("PRE");
    expect(within(dialog).getByText("<p>Clear current-course introduction.</p>").tagName).toBe("PRE");
    expect(dialog.querySelector("pre p")).toBeNull();
    expect(dialog.querySelector("script,iframe,img")).toBeNull();
    fireEvent.click(apply); expect(m.onApply).not.toHaveBeenCalled();
    confirm(); fireEvent.click(apply);
    expect(m.onApply.mock.calls).toEqual([[{ ...block().data, html: "<p>Clear current-course introduction.</p>" }]]);
    expect(m.save).not.toHaveBeenCalled();
  });

  it("applies exactly one selected block and restores original text without touching surrounding blocks", async () => {
    const source = page(); render(<Harness initial={source} />); openDialog(); const apply = await preview(); confirm(); fireEvent.click(apply);
    const candidate = applyLandingAiTextPatches(source[0], response().patches);
    expect(JSON.parse(screen.getByLabelText("Current draft").textContent!)).toEqual([candidate, source[1]]);
    fireEvent.click(screen.getByRole("button", { name: "Restore original block text" }));
    expect(JSON.parse(screen.getByLabelText("Current draft").textContent!)).toEqual(source);
    expect(m.onApply).toHaveBeenCalledTimes(2); expect(m.save).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Restore original block text" })).toBeNull();
  });

  it("locks restore against same-tick duplicate activation", async () => {
    const input = props(); const view = render(<Course360LandingBlockAi {...input} />);
    openDialog(); const apply = await preview(); confirm(); fireEvent.click(apply);
    const candidate = applyLandingAiTextPatches(input.block, response().patches);
    view.rerender(<Course360LandingBlockAi {...input} block={candidate} pageBlocks={[candidate, input.pageBlocks[1]]} />);
    const restore = screen.getByRole("button", { name: "Restore original block text" });
    act(() => { fireEvent.click(restore); fireEvent.click(restore); });
    expect(m.onApply).toHaveBeenCalledTimes(2);
    expect(m.onApply.mock.calls[1]).toEqual([input.block.data]);
  });

  it("cannot restore original text into a switched school context", async () => {
    const input = props(); const view = render(<Course360LandingBlockAi {...input} />);
    openDialog(); const apply = await preview(); confirm(); fireEvent.click(apply);
    const candidate = applyLandingAiTextPatches(input.block, response().patches);
    view.rerender(<Course360LandingBlockAi {...input} orgId={12} block={candidate} pageBlocks={[candidate, input.pageBlocks[1]]} />);
    expect(screen.queryByRole("button", { name: "Restore original block text" })).toBeNull();
    expect(m.onApply).toHaveBeenCalledTimes(1);
  });

  it("checks the exact source again immediately before apply, even after in-place mutation without rerender", async () => {
    const input = props(); render(<Course360LandingBlockAi {...input} />);
    openDialog(); const apply = await preview(); confirm();
    input.pageBlocks[1].data.headline = "Changed in place just before apply";
    fireEvent.click(apply); expect(m.onApply).not.toHaveBeenCalled();
  });

  it.each(["empty", "unchanged", "duplicate"])("rejects %s patches without offering apply", async kind => {
    const patches = kind === "empty" ? [] : kind === "unchanged"
      ? [{ path: ["data", "html"], value: block().data.html }]
      : [...response().patches, ...response().patches];
    m.generate.mockResolvedValue(response(props(), patches));
    render(<Course360LandingBlockAi {...props()} />); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
    expect(m.onApply).not.toHaveBeenCalled();
  });

  it.each(["missing", "duplicate"])("rejects an ambiguous %s selected block before requesting provider work", async kind => {
    const input = props(); input.pageBlocks = kind === "missing" ? [] : [input.block, input.block];
    render(<Course360LandingBlockAi {...input} />); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    await screen.findByRole("alert"); expect(m.generate).not.toHaveBeenCalled(); expect(m.onApply).not.toHaveBeenCalled();
  });

  it.each(["Later manual edit", "Later surrounding edit"])("cannot restore over %s", async action => {
    render(<Harness />); openDialog(); const apply = await preview(); confirm(); fireEvent.click(apply);
    fireEvent.click(screen.getByRole("button", { name: action }));
    expect(screen.queryByRole("button", { name: "Restore original block text" })).toBeNull();
    expect(m.onApply).toHaveBeenCalledTimes(1);
  });

  it("discards a reviewed suggestion with no draft change and keeps optional instructions", async () => {
    render(<Course360LandingBlockAi {...props()} />); openDialog();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Keep my instruction" } });
    await preview(); fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("dialog")).toBeNull(); expect(m.onApply).not.toHaveBeenCalled();
    openDialog(); expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("Keep my instruction");
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
  });

  it("shows a redacted error, keeps the source unchanged, and supports retry", async () => {
    m.generate.mockRejectedValueOnce(new Error("synthetic-provider-token-do-not-render"));
    render(<Course360LandingBlockAi {...props()} />); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Your draft is unchanged");
    expect(document.body.textContent).not.toContain("synthetic-provider-token-do-not-render");
    expect(m.onApply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Retry suggestion" }));
    await screen.findByRole("button", { name: "Apply to this block" });
    expect(m.generate).toHaveBeenCalledTimes(2); expect(m.onApply).not.toHaveBeenCalled();
  });

  it("locks generation and apply against same-tick double clicks", async () => {
    const task = deferred(); m.generate.mockReturnValue(task.promise);
    render(<Course360LandingBlockAi {...props()} />); openDialog();
    const generate = screen.getByRole("button", { name: "Generate suggestion" });
    act(() => { fireEvent.click(generate); fireEvent.click(generate); });
    expect(m.generate).toHaveBeenCalledTimes(1);
    await act(async () => task.resolve(response()));
    confirm(); const apply = screen.getByRole("button", { name: "Apply to this block" });
    act(() => { fireEvent.click(apply); fireEvent.click(apply); });
    expect(m.onApply).toHaveBeenCalledTimes(1);
  });

  it.each(["Discard", "Close", "Escape"])("rejects a delayed result after %s dismissal", async method => {
    const task = deferred(); m.generate.mockReturnValue(task.promise);
    render(<Course360LandingBlockAi {...props()} />); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    if (method === "Escape") fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    else fireEvent.click(screen.getByRole("button", { name: method }));
    await act(async () => task.resolve(response()));
    expect(screen.queryByRole("dialog")).toBeNull(); expect(m.onApply).not.toHaveBeenCalled();
    openDialog(); expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
  });

  it("rejects a delayed result after unmount", async () => {
    const task = deferred(); m.generate.mockReturnValue(task.promise);
    const view = render(<Course360LandingBlockAi {...props()} />); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" })); view.unmount();
    await act(async () => task.resolve(response()));
    expect(m.onApply).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
  });

  const contexts = [
    ["page", (p: Course360LandingBlockAiProps) => ({ ...p, pageBlocks: [...p.pageBlocks, { id: "new", type: "text", data: { html: "<p>New unsaved context.</p>" } }] })],
    ["selected text", (p: Course360LandingBlockAiProps) => { const b = { ...p.block, data: { ...p.block.data, html: "<p>Manual change.</p>" } }; return { ...p, block: b, pageBlocks: [b, p.pageBlocks[1]] }; }],
    ["course", (p: Course360LandingBlockAiProps) => ({ ...p, courseId: 42 })],
    ["school", (p: Course360LandingBlockAiProps) => ({ ...p, orgId: 12 })],
    ["selection", (p: Course360LandingBlockAiProps) => ({ ...p, block: p.pageBlocks[1] })],
  ] as const;
  it.each(contexts)("rejects a delayed result after %s changes, even when context is restored", async (_name, change) => {
    const task = deferred(); m.generate.mockReturnValue(task.promise); const input = props();
    const view = render(<Course360LandingBlockAi {...input} />); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    view.rerender(<Course360LandingBlockAi {...change(input)} />);
    view.rerender(<Course360LandingBlockAi {...input} />);
    await act(async () => task.resolve(response(input)));
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull(); expect(m.onApply).not.toHaveBeenCalled();
  });

  it.each(contexts)("invalidates a reviewed suggestion when %s changes", async (_name, change) => {
    const input = props(); const view = render(<Course360LandingBlockAi {...input} />); openDialog(); await preview(); confirm();
    view.rerender(<Course360LandingBlockAi {...change(input)} />);
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull(); expect(m.onApply).not.toHaveBeenCalled();
  });

  it.each(["pending", "preview"])("invalidates %s on changed instructions and does not automatically retry", async phase => {
    const task = deferred(); if (phase === "pending") m.generate.mockReturnValue(task.promise);
    render(<Course360LandingBlockAi {...props()} />); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    if (phase === "preview") await screen.findByRole("button", { name: "Apply to this block" });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Different instructions" } });
    if (phase === "pending") await act(async () => task.resolve(response()));
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
    expect(m.generate).toHaveBeenCalledTimes(1); expect(m.onApply).not.toHaveBeenCalled();
  });

  it("ignores an older request after cancellation and a fresh request", async () => {
    const older = deferred(), newer = deferred(); m.generate.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    render(<Course360LandingBlockAi {...props()} />); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" })); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    await act(async () => older.resolve(response()));
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
    await act(async () => newer.resolve(response()));
    expect(screen.getByRole("button", { name: "Apply to this block" })).toBeTruthy();
  });

  it.each(["courseId", "orgId", "blockId", "blockType"])("rejects a mismatched response %s", async field => {
    m.generate.mockResolvedValue({ ...response(), [field]: "wrong-identity" });
    render(<Course360LandingBlockAi {...props()} />); openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    await screen.findByRole("alert"); expect(m.onApply).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
  });

  it.each([
    [["data", "price"], "0"], [["data", "ctaLink"], "/other"], [["data", "imageUrl"], "/new.jpg"],
    [["data", "html"], '<img src=x onerror="alert(1)">'], [["data", "html"], "<script>alert(1)</script>"],
    [["data", "__proto__", "polluted"], "yes"],
  ])("rejects unsafe/non-copy patch %j using the real shared helper", async (path, value) => {
    m.generate.mockResolvedValue(response(props(), [{ path, value }]));
    render(<Course360LandingBlockAi {...props()} />); const dialog = openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" })); await screen.findByRole("alert");
    expect(dialog.querySelector("script,img,iframe")).toBeNull(); expect(m.onApply).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
    expect(({} as any).polluted).toBeUndefined();
  });

  it.each(["testimonial", "reviews", "embed", "code", "instructor", "column_layout"])("keeps a disabled explanatory control for unsupported %s", type => {
    const unsupported = { id: "protected", type, data: { html: "<p>Existing content</p>", quote: "Original review" } };
    render(<Course360LandingBlockAi {...props({ block: unsupported, pageBlocks: [unsupported] })} />);
    expect((screen.getByRole("button", { name: "Reformat this block with AI" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/existing settings remain available below/)).toBeTruthy(); expect(m.generate).not.toHaveBeenCalled();
  });

  it.each([null, undefined, 0, -1])("requires a valid expected school context %s", orgId => {
    render(<Course360LandingBlockAi {...props({ orgId })} />);
    expect((screen.getByRole("button", { name: "Reformat this block with AI" }) as HTMLButtonElement).disabled).toBe(true);
    expect(m.generate).not.toHaveBeenCalled();
  });

  it("supports keyboard focus, Escape dismissal, and returns focus to its trigger", async () => {
    const user = userEvent.setup(); render(<Course360LandingBlockAi {...props()} />);
    const trigger = screen.getByRole("button", { name: "Reformat this block with AI" }); trigger.focus();
    await user.keyboard("{Enter}"); expect(document.activeElement).toBe(screen.getByRole("textbox"));
    await user.keyboard("{Escape}"); await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger); expect(m.generate).not.toHaveBeenCalled();
  });
});

describe("actual LMS builder integration", () => {
  it("retains existing settings and applies only the selected draft block through its real onApply seam", async () => {
    const source = page(); render(<LmsBuilder />);
    await screen.findByTestId("block-copied-intro");
    fireEvent.click(screen.getByTestId("block-copied-intro").closest('[data-block-id]')!);
    const tools = screen.getByRole("region", { name: "Selected block AI tools" });
    expect(tools).toBeTruthy(); expect(screen.getByRole("textbox", { name: "Existing rich text settings" })).toBeTruthy();
    expect(m.generate).not.toHaveBeenCalled(); openDialog(); const apply = await preview();
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(source[0]);
    expect(m.save).not.toHaveBeenCalled(); confirm(); fireEvent.click(apply);
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(applyLandingAiTextPatches(source[0], response().patches));
    expect(JSON.parse(screen.getByTestId("block-surrounding").textContent!)).toEqual(source[1]);
    expect(m.save).not.toHaveBeenCalled();
    const undo = screen.getByTitle("Undo (Ctrl+Z)"); expect((undo as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(undo);
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(source[0]);
    expect(JSON.parse(screen.getByTestId("block-surrounding").textContent!)).toEqual(source[1]);
  });

  it("includes a manually edited, unsaved surrounding block as current generation context", async () => {
    m.page.blocks = [block(), block("surrounding-text")];
    render(<LmsBuilder />); await screen.findByTestId("block-surrounding-text");
    fireEvent.click(screen.getByTestId("block-surrounding-text").closest('[data-block-id]')!);
    fireEvent.change(screen.getByRole("textbox", { name: "Existing rich text settings" }), { target: { value: "<p>Unsaved current-page context.</p>" } });
    fireEvent.click(screen.getByTestId("block-copied-intro").closest('[data-block-id]')!);
    openDialog(); await preview();
    expect(m.generate.mock.calls[0][0].pageBlocks[1].data.html).toBe("<p>Unsaved current-page context.</p>");
    expect(m.generate.mock.calls[0][0].block.id).toBe("copied-intro");
    expect(m.save).not.toHaveBeenCalled();
  });

  it("applies and restores one copied column child without changing its container, sibling, or page", async () => {
    const layout = { id: "layout", type: "column_layout", data: { leftBlocks: [block()], rightBlocks: [block("sibling")], leftRatio: 40, gap: 24, bgColor: "#ffffff" } };
    const source: LandingAiBlock[] = [
      layout,
      page()[1],
    ];
    m.page.blocks = source;
    render(<LmsBuilder />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit block settings copied-intro" }));
    openDialog(); const apply = await preview();
    expect(m.generate.mock.calls[0][0].pageBlocks).toEqual(source);
    expect(m.generate.mock.calls[0][0].block).toEqual(layout.data.leftBlocks[0]);
    confirm(); fireEvent.click(apply);
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(applyLandingAiTextPatches(block(), response().patches));
    expect(JSON.parse(screen.getByTestId("block-sibling").textContent!)).toEqual(block("sibling"));
    expect(JSON.parse(screen.getByTestId("block-surrounding").textContent!)).toEqual(source[1]);
    fireEvent.click(screen.getByRole("button", { name: "Restore original block text" }));
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(block());
    expect(m.save).not.toHaveBeenCalled();
  });

  it("keeps the existing compact settings panel and gives mobile review its own scrollable dialog", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 375 });
    Object.defineProperty(window, "matchMedia", { configurable: true, value: vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })) });
    render(<LmsBuilder />); await screen.findByTestId("block-copied-intro");
    fireEvent.click(screen.getByTestId("block-copied-intro").closest('[data-block-id]')!);
    expect(screen.getByRole("textbox", { name: "Existing rich text settings" })).toBeTruthy();
    const dialog = openDialog();
    expect(dialog.classList.contains("overflow-y-auto")).toBe(true);
    expect(dialog.classList.contains("overscroll-contain")).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Optional instructions" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByRole("textbox", { name: "Existing rich text settings" })).toBeTruthy();
    expect(m.generate).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
  });

  it("documents the retained alternate's pre-existing missing handleSave runtime blocker without masking or repairing it", () => {
    // This alternate is not mounted by App.tsx. Its selected-block source seam is
    // verified below; runtime verification is blocked by the archived defect.
    // A global handleSave mock would make this integration falsely appear healthy.
    expect(() => render(<AdminBuilder />)).toThrow(/handleSave is not defined/);
    expect(m.generate).not.toHaveBeenCalled(); expect(m.onApply).not.toHaveBeenCalled();
  });
});

describe("additive source contracts", () => {
  it.each(["lms", "admin"])("preserves every archived %s builder line and existing settings/panel seam", scope => {
    const relative = `client/src/pages/${scope}/LandingPageBuilder.tsx`;
    const current = readFileSync(resolve(relative), "utf8");
    const baseline = readFileSync(resolve("/home/ubuntu/course360-single-block-ai-2026-11-30/baseline", relative), "utf8");
    const lines = current.split("\n"); let cursor = 0;
    for (const line of baseline.split("\n")) {
      while (cursor < lines.length && lines[cursor] !== line) cursor++;
      expect(cursor, `Archived line missing or modified: ${line}`).toBeLessThan(lines.length); cursor++;
    }
    expect(current).toContain('import { Course360LandingBlockAi } from "@/components/Course360LandingBlockAi";');
    expect(current.match(/<Course360LandingBlockAi\b/g)).toHaveLength(1);
    const seam = current.slice(current.indexOf("<Course360LandingBlockAi"));
    expect(seam).toMatch(/key=\{`\$\{orgId\}:\$\{numericCourseId\}:\$\{selectedBlock.id\}`\}/);
    expect(seam).toContain("courseId={numericCourseId} orgId={orgId} block={selectedBlock} pageBlocks={blocks}");
    expect(seam).toContain('<BlockSettings block={selectedBlock} onChange={(data) => updateBlock(selectedBlock.id, data)} courseId={numericCourseId} />');
    expect(current).toContain("<ResponsiveEditorPanel");
    if (scope === "lms") expect(seam).toContain("pushUndo(blocks); updateBlock(selectedBlock.id, data);");
  });

  it("uses the real shared text-slot allowlist and no AI save/provider/browser credential plumbing", () => {
    expect(collectLandingAiTextSlots(block())).toEqual([{ path: ["data", "html"], value: "<p>Original copied introduction.</p>" }]);
    const source = readFileSync(resolve("client/src/components/Course360LandingBlockAi.tsx"), "utf8");
    expect(source).toContain("trpc.lmsAdmin.aiReformatLandingBlock.useMutation()");
    expect(source).toContain("applyLandingAiTextPatches(capture.block, response.patches)");
    expect(source).not.toMatch(/dangerouslySetInnerHTML|saveLandingPageBlocks|localStorage|sessionStorage|document.cookie|import.meta.env|fetch\(/);
    expect(source).not.toMatch(/purple|violet|bg-green/);
  });
});

describe("rendered AI metadata and monetary regressions", () => {
  it.each([true, false])("the actual LMS selected copied block retains visible=%s through request, apply and restore", async visible => {
    const selected: LandingAiBlock = { ...block(), visible }, source = [selected, page()[1]];
    m.page.blocks = source; render(<LmsBuilder />);
    fireEvent.click((await screen.findByTestId("block-copied-intro")).closest('[data-block-id]')!);
    openDialog(); const apply = await preview();
    expect(m.generate.mock.calls[0][0].block).toEqual(selected);
    expect(m.generate.mock.calls[0][0].pageBlocks).toEqual(source);
    confirm(); fireEvent.click(apply);
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(applyLandingAiTextPatches(selected, response().patches));
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!).visible).toBe(visible);
    expect(JSON.parse(screen.getByTestId("block-surrounding").textContent!)).toEqual(source[1]);
    fireEvent.click(screen.getByRole("button", { name: "Restore original block text" }));
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(selected);
    expect(m.save).not.toHaveBeenCalled();
  });
  it.each([true, false])("the actual native selection accepts copied surrounding visible=%s unchanged", async visible => {
    const source: LandingAiBlock[] = [block(), { ...page()[1], visible }]; m.page.blocks = source;
    render(<LmsBuilder />);
    fireEvent.click((await screen.findByTestId("block-copied-intro")).closest('[data-block-id]')!);
    openDialog(); const apply = await preview();
    expect(m.generate.mock.calls[0][0].block).toEqual(source[0]);
    expect(m.generate.mock.calls[0][0].pageBlocks[1]).toEqual(source[1]);
    confirm(); fireEvent.click(apply);
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).not.toHaveProperty("visible");
    expect(JSON.parse(screen.getByTestId("block-surrounding").textContent!)).toEqual(source[1]);
    expect(m.save).not.toHaveBeenCalled();
  });
  it("retains copied nested child and surrounding/container visibility metadata through real LMS apply", async () => {
    const child: LandingAiBlock = { ...block(), visible: false };
    const layout = { id: "layout", type: "column_layout", visible: false, data: { leftBlocks: [child], rightBlocks: [{ ...block("sibling"), visible: true }], gap: 24 } };
    const source = [layout, { ...page()[1], visible: true }]; m.page.blocks = source;
    render(<LmsBuilder />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit block settings copied-intro" }));
    openDialog(); const apply = await preview();
    expect(m.generate.mock.calls[0][0].block).toEqual(child); expect(m.generate.mock.calls[0][0].pageBlocks).toEqual(source);
    confirm(); fireEvent.click(apply);
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(applyLandingAiTextPatches(child, response().patches));
    expect(JSON.parse(screen.getByTestId("block-sibling").textContent!)).toEqual(layout.data.rightBlocks[0]);
    expect(JSON.parse(screen.getByTestId("block-surrounding").textContent!)).toEqual(source[1]);
    fireEvent.click(screen.getByRole("button", { name: "Restore original block text" }));
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(child);
    expect(m.save).not.toHaveBeenCalled();
  });
  it.each(["USD49", "49€", "&#36;49", "&dollar;49", "49&euro;", "U<strong>S</strong>D 49"])("does not offer an apply action for newly invented displayed money %s", async money => {
    m.generate.mockResolvedValue(response(props(), [{ path: ["data", "html"], value: `<p>Only ${money}</p>` }]));
    render(<Course360LandingBlockAi {...props()} />); const dialog = openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" })); await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
    expect(dialog.querySelector("pre p,script,img,iframe")).toBeNull();
    expect(m.onApply).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
  });
  it.each(["USD49", "49€", "&#36;49"])("disables rewrite of an entirely protected monetary source %s", money => {
    const selected = { ...block(), data: { ...block().data, html: `<p>Only ${money}</p>` } };
    render(<Course360LandingBlockAi {...props({ block: selected, pageBlocks: [selected] })} />);
    expect((screen.getByRole("button", { name: "Reformat this block with AI" }) as HTMLButtonElement).disabled).toBe(true);
    expect(m.generate).not.toHaveBeenCalled(); expect(m.onApply).not.toHaveBeenCalled();
  });
});

describe("real LMS sparse-column normalization and exact restore context", () => {
  it("predicts the existing updater's normalization, restores only selected text, and retains original-page Undo", async () => {
    const sparse: LandingAiBlock = { id: "sparse", type: "column_layout", data: { leftBlocks: [], gap: 24 } };
    const source = [block(), sparse, page()[1]]; m.page.blocks = source;
    render(<LmsBuilder />);
    fireEvent.click((await screen.findByTestId("block-copied-intro")).closest('[data-block-id]')!);
    const readDraftThroughRealRequest = async () => {
      m.generate.mockResolvedValueOnce(response(props(), [{ path: ["data", "html"], value: "<p>Read-only context inspection.</p>" }]));
      openDialog(); await preview();
      const draft = m.generate.mock.calls.at(-1)![0].pageBlocks;
      fireEvent.click(screen.getByRole("button", { name: "Discard" }));
      return draft;
    };
    openDialog(); const apply = await preview();
    expect(m.generate.mock.calls[0][0].pageBlocks).toEqual(source);
    confirm(); fireEvent.click(apply);
    expect((await readDraftThroughRealRequest())[1]).toEqual({ ...sparse, data: { ...sparse.data, rightBlocks: [] } });
    fireEvent.click(screen.getByRole("button", { name: "Restore original block text" }));
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(source[0]);
    expect(JSON.parse(screen.getByTestId("block-surrounding").textContent!)).toEqual(source[2]);
    expect((await readDraftThroughRealRequest())[1]).toEqual({ ...sparse, data: { ...sparse.data, rightBlocks: [] } });
    fireEvent.click(screen.getByTitle("Undo (Ctrl+Z)"));
    fireEvent.click(screen.getByTitle("Undo (Ctrl+Z)"));
    expect(await readDraftThroughRealRequest()).toEqual(source);
    expect(JSON.parse(screen.getByTestId("block-copied-intro").textContent!)).toEqual(source[0]);
    expect(m.save).not.toHaveBeenCalled();
  });
  it("does not forgive a subsequent sparse-column edit when deciding whether restore is current", async () => {
    const sparse: LandingAiBlock = { id: "sparse", type: "column_layout", data: { leftBlocks: [], gap: 24 } };
    const input = props({ pageBlocks: [block(), sparse] }); const view = render(<Course360LandingBlockAi {...input} />);
    openDialog(); const apply = await preview(); confirm(); fireEvent.click(apply);
    const candidate = applyLandingAiTextPatches(input.block, response().patches);
    const normalized = { ...sparse, data: { ...sparse.data, rightBlocks: [] } };
    view.rerender(<Course360LandingBlockAi {...input} block={candidate} pageBlocks={[candidate, normalized]} />);
    expect(screen.getByRole("button", { name: "Restore original block text" })).toBeTruthy();
    view.rerender(<Course360LandingBlockAi {...input} block={candidate} pageBlocks={[candidate, { ...normalized, data: { ...normalized.data, gap: 30 } }]} />);
    expect(screen.queryByRole("button", { name: "Restore original block text" })).toBeNull();
    expect(m.onApply).toHaveBeenCalledTimes(1);
  });
});
