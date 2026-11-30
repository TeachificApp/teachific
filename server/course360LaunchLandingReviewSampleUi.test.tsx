// @vitest-environment jsdom
import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Course360LandingBlockAi, type Course360LandingBlockAiProps } from "@/components/Course360LandingBlockAi";
import { applyLandingAiReviewSamples, type LandingAiReviewSampleSuggestion } from "../shared/course360LandingReviewSamples";
import type { LandingAiBlock } from "../shared/course360LandingBlockAi";
import LmsBuilder from "@/pages/lms/LandingPageBuilder";

const m = vi.hoisted(() => ({ generate: vi.fn(), save: vi.fn(), apply: vi.fn(), page: null as any }));
vi.mock("@/lib/trpc", () => {
  const utils: any = new Proxy(() => undefined, { get: () => utils });
  const node = (path: string[] = []): any => new Proxy({}, { get: (_target, key: string) => {
    if (key === "useUtils") return () => utils;
    if (key === "useQuery") return () => path.join(".") === "lmsAdmin.getLandingPageBlocks"
      ? { data: m.page, isLoading: false } : { data: [], isLoading: false, refetch: vi.fn() };
    if (key === "useMutation") return () => ({ mutateAsync: path.join(".") === "lmsAdmin.aiReformatLandingBlock" ? m.generate : m.save, mutate: m.save, isPending: false });
    return node([...path, key]);
  } });
  return { trpc: node() };
});
vi.mock("@/hooks/useOrgScope", () => ({ useOrgScope: () => ({ orgId: 11 }) }));
vi.mock("wouter", () => ({ useParams: () => ({ courseId: "41" }), useLocation: () => ["/lms/courses/41/landing-builder", vi.fn()], Link: ({ children, href }: any) => <a href={href}>{children}</a> }));
vi.mock("@/components/BlockPreview", () => ({ BlockPreview: ({ block }: any) => <output data-testid={`sample-block-${block.id}`}>{JSON.stringify(block)}</output> }));
vi.mock("@/components/RichTextEditor", () => ({ default: ({ value, onChange }: any) => <textarea value={value ?? ""} onChange={event => onChange(event.target.value)} /> }));
vi.mock("@/components/FunnelBlocks", () => ({ FunnelWorkflowBlock: () => null, InlineOrderBumpBlock: () => null, ProductOfferStackBlock: () => null }));
vi.mock("@/components/LessonQuizBlockEditor", () => ({ default: () => null }));
vi.mock("@/components/LessonFlashcardBlockEditor", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const samples: LandingAiReviewSampleSuggestion[] = [
  { text: "An illustrative comment about exploring the course topics.", rating: 5 },
  { text: "A sample perspective on the course structure.", rating: 4 },
  { text: "An example response about reviewing the learning material.", rating: 3 },
];
const block = (): LandingAiBlock => ({ id: "reviews-selected", type: "reviews", visible: false, data: {
  headline: "Retained headline", bgColor: "#ffffff", cardBgColor: "#f9fafb", price: 125, link: "/retained-checkout",
  visibilitySchedule: { mode: "always", startsAt: 100, endsAt: 200 },
  reviews: [{ name: "Genuine reviewer", text: "Original feedback stays exactly as saved.", rating: 2, avatarUrl: "/original-avatar.jpg", verified: true }],
} });
const context = (selected = block()): Course360LandingBlockAiProps => ({ courseId: 41, orgId: 11, block: selected,
  pageBlocks: [selected, { id: "surrounding", type: "text", data: { html: "<p>Unsaved current course page.</p>" } }], onApply: m.apply });
const response = (input = context(), overrides: Record<string, unknown> = {}) => ({ courseId: input.courseId, orgId: input.orgId,
  blockId: input.block.id, blockType: input.block.type, patches: [], reviewSamples: samples, ...overrides });
function deferred() { let resolve!: (value: any) => void; const promise = new Promise<any>(done => { resolve = done; }); return { resolve, promise }; }
function open() { fireEvent.click(screen.getByRole("button", { name: "Generate review / star samples with AI" })); return screen.getByRole("dialog"); }
async function generate() { fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" })); return screen.findByRole("button", { name: "Apply to this block" }); }
function confirm() { fireEvent.click(screen.getByRole("checkbox", { name: /I confirm: add these labeled illustrative samples/ })); }
function Harness({ initial = context() }: { initial?: Course360LandingBlockAiProps }) {
  const [draft, setDraft] = useState(initial.pageBlocks);
  return <><output aria-label="Sample draft">{JSON.stringify(draft)}</output>
    <Course360LandingBlockAi {...initial} block={draft[0]} pageBlocks={draft} onApply={data => { m.apply(data); setDraft(value => value.map((item, index) => index === 0 ? { ...item, data } : item)); }} />
  </>;
}
const draft = () => JSON.parse(screen.getByLabelText("Sample draft").textContent!);

beforeEach(() => {
  m.generate.mockReset().mockResolvedValue(response()); m.apply.mockReset(); m.save.mockReset().mockResolvedValue({});
  m.page = { courseTitle: "Current course", courseSlug: "current-course", coursePrice: 125, blocks: context().pageBlocks };
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network forbidden in review sample UI checks"); }));
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
  Object.defineProperty(window, "matchMedia", { configurable: true, value: vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) });
  Element.prototype.scrollIntoView = vi.fn(); Element.prototype.scrollTo = vi.fn(); localStorage.clear(); sessionStorage.clear();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("review/star sample review-before-apply UI", () => {
  it("opens a focused scrollable dialog without generating or saving, with clear fictional disclosure", () => {
    render(<Harness />); const dialog = open();
    expect(dialog.textContent).toContain("not actual learner feedback"); expect(dialog.textContent).toContain("normal Save Page");
    expect(dialog.classList.contains("overflow-y-auto")).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Optional instructions" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Optional instructions" }), { target: { value: "Focus on structure" } });
    expect(m.generate).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled(); expect(m.apply).not.toHaveBeenCalled();
  });
  it("previews three separate labeled texts and numeric stars without altering the draft", async () => {
    render(<Harness />); const before = draft(); const dialog = open(); const apply = await generate();
    expect(within(dialog).getAllByText("AI-generated sample — illustrative, not actual learner feedback.")).toHaveLength(3);
    for (const item of samples) expect(dialog.textContent).toContain(item.text);
    expect(dialog.textContent).toContain("5 out of 5 stars"); expect((apply as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(apply); expect(draft()).toEqual(before); expect(m.apply).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
  });
  it.each([true, false])("appends selected draft samples only and retains all native details and visible=%s", async visible => {
    const selected = { ...block(), visible }, input = context(selected); render(<Harness initial={input} />); open(); const apply = await generate(); confirm(); fireEvent.click(apply);
    const actual = draft(); expect(actual[0]).toEqual(applyLandingAiReviewSamples(selected, samples)); expect(actual[1]).toEqual(input.pageBlocks[1]);
    expect(actual[0].data.reviews).toEqual(selected.data.reviews); expect(actual[0].data.aiReviewSamples.every((row: any) => row.showSampleLabel)).toBe(true);
    expect(m.apply).toHaveBeenCalledTimes(1); expect(m.save).not.toHaveBeenCalled(); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("restores exact original data after applying, including absence of new sample metadata", async () => {
    render(<Harness />); const before = draft(); open(); const apply = await generate(); confirm(); fireEvent.click(apply);
    fireEvent.click(screen.getByRole("button", { name: "Restore original block text" })); expect(draft()).toEqual(before); expect(m.save).not.toHaveBeenCalled();
  });
  it("discards a reviewed suggestion without any write", async () => {
    render(<Harness />); const before = draft(); open(); await generate(); fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(draft()).toEqual(before); expect(m.apply).not.toHaveBeenCalled();
  });
  it("discards a delayed response after closing the dialog", async () => {
    const delayed = deferred(); m.generate.mockReturnValue(delayed.promise); render(<Harness />); open(); fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" })); await act(async () => { delayed.resolve(response()); await delayed.promise; });
    expect(m.apply).not.toHaveBeenCalled(); expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
  });
  it.each([
    ["school", (p: Course360LandingBlockAiProps) => ({ ...p, orgId: 99 })],
    ["course", (p: Course360LandingBlockAiProps) => ({ ...p, courseId: 99 })],
    ["selected data", (p: Course360LandingBlockAiProps) => { const changed = { ...p.block, data: { ...p.block.data, headline: "Manual edit" } }; return { ...p, block: changed, pageBlocks: [changed, p.pageBlocks[1]] }; }],
    ["surrounding data", (p: Course360LandingBlockAiProps) => ({ ...p, pageBlocks: [...p.pageBlocks, { id: "later", type: "text", data: { html: "<p>New context</p>" } }] })],
  ] as const)("rejects delayed results after a %s change", async (_label, change) => {
    const input = context(), delayed = deferred(); m.generate.mockReturnValue(delayed.promise); const view = render(<Course360LandingBlockAi {...input} />); open();
    fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" })); view.rerender(<Course360LandingBlockAi {...change(input)} />);
    await act(async () => { delayed.resolve(response(input)); await delayed.promise; }); expect(m.apply).not.toHaveBeenCalled(); expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
  });
  it("rejects a delayed result after instructions change", async () => {
    const delayed = deferred(); m.generate.mockReturnValue(delayed.promise); render(<Harness />); open(); fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Optional instructions" }), { target: { value: "Different intent" } });
    await act(async () => { delayed.resolve(response()); await delayed.promise; }); expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull(); expect(m.apply).not.toHaveBeenCalled();
  });
  it.each([
    { reviewSamples: [{ text: "<img src=x onerror=alert(1)>", rating: 5 }, ...samples.slice(1)] },
    { reviewSamples: [{ text: "Only USD49", rating: 5 }, ...samples.slice(1)] },
    { reviewSamples: [{ text: "Hello {{learner}}", rating: 5 }, ...samples.slice(1)] },
    { reviewSamples: [{ text: "Valid text", rating: 6 }, ...samples.slice(1)] },
    { reviewSamples: [{ text: "Valid text", rating: 2.5 }, ...samples.slice(1)] },
    { reviewSamples: samples.slice(1) },
    { reviewSamples: samples.map(row => ({ ...row, name: "Claimed real learner" })) },
    { patches: [{ path: ["data", "reviews", 0, "text"], value: "Overwritten" }] },
    { courseId: 99 }, { orgId: 99 }, { blockId: "different" }, { blockType: "text" },
  ])("rejects an unsafe or mismatched preview %j without writes", async change => {
    m.generate.mockResolvedValue(response(context(), change)); render(<Harness />); const before = draft(); open(); fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    await screen.findByRole("alert"); expect(draft()).toEqual(before); expect(m.apply).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Apply to this block" })).toBeNull();
  });
  it("rejects sample content smuggled into a normal copy response", async () => {
    const selected = { id: "plain", type: "text", data: { html: "<p>Original</p>" } }, input = context(selected);
    m.generate.mockResolvedValue(response(input, { patches: [{ path: ["data", "html"], value: "<p>Changed</p>" }] }));
    render(<Course360LandingBlockAi {...input} />); fireEvent.click(screen.getByRole("button", { name: "Reformat this block with AI" })); fireEvent.click(screen.getByRole("button", { name: "Generate suggestion" }));
    await screen.findByRole("alert"); expect(m.apply).not.toHaveBeenCalled();
  });
  it("appends a new labeled batch without changing earlier owner-edited sample labels or stars", async () => {
    const selected = applyLandingAiReviewSamples(block(), samples);
    const old = selected.data.aiReviewSamples as Array<{ name: string; text: string; rating: number; showSampleLabel: boolean }>;
    old[0] = { name: "Owner supplied name", text: "Genuine replacement feedback.", rating: 1, showSampleLabel: false };
    render(<Harness initial={context(selected)} />); open(); const apply = await generate(); confirm(); fireEvent.click(apply);
    expect(draft()[0].data.aiReviewSamples.slice(0, 3)).toEqual(old); expect(draft()[0].data.aiReviewSamples.slice(3).every((row: any) => row.showSampleLabel)).toBe(true);
  });
  it("keeps the native review block disabled at sample capacity, without removing editable samples", () => {
    let selected = block(); for (let i = 0; i < 10; i++) selected = applyLandingAiReviewSamples(selected, samples);
    render(<Harness initial={context(selected)} />); expect((screen.getByRole("button", { name: "Generate review / star samples with AI" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/maximum 30/)).toBeTruthy(); expect(m.generate).not.toHaveBeenCalled();
  });
  it("retains ordinary unsupported malformed review behavior", () => {
    const selected = { id: "malformed", type: "reviews", data: { html: "<p>Retained</p>", quote: "Retained quote" } };
    render(<Course360LandingBlockAi {...context(selected)} />); expect((screen.getByRole("button", { name: "Reformat this block with AI" }) as HTMLButtonElement).disabled).toBe(true);
    expect(m.generate).not.toHaveBeenCalled();
  });
  it("edits genuine replacement feedback and removes only its sample label in the selected draft", async () => {
    render(<Harness />); open(); const apply = await generate(); confirm(); fireEvent.click(apply);
    const originalNative = draft()[0].data.reviews, originalOtherRows = draft()[0].data.aiReviewSamples.slice(1);
    fireEvent.change(screen.getByLabelText("Sample 1 name"), { target: { value: "Owner supplied genuine reviewer" } });
    fireEvent.change(screen.getByLabelText("Sample 1 text"), { target: { value: "Owner supplied genuine feedback." } });
    fireEvent.change(screen.getByLabelText("Sample 1 star value"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Sample 1 Show sample label" }));
    expect(draft()[0].data.aiReviewSamples[0]).toEqual({ name: "Owner supplied genuine reviewer", text: "Owner supplied genuine feedback.", rating: 2, showSampleLabel: false });
    expect(draft()[0].data.aiReviewSamples.slice(1)).toEqual(originalOtherRows);
    expect(draft()[0].data.reviews).toEqual(originalNative); expect(draft()[1]).toEqual(context().pageBlocks[1]);
    expect(screen.queryByRole("button", { name: "Restore original block text" })).toBeNull();
    expect(m.generate).toHaveBeenCalledTimes(1); expect(m.save).not.toHaveBeenCalled();
  });
});

describe("actual LMS review block selected draft integration", () => {
  it("uses the existing Undo seam and never auto-saves applied sample examples", async () => {
    const original = context().pageBlocks; render(<LmsBuilder />);
    fireEvent.click((await screen.findByTestId("sample-block-reviews-selected")).closest("[data-block-id]")!);
    open(); const apply = await generate(); confirm(); fireEvent.click(apply);
    expect(JSON.parse(screen.getByTestId("sample-block-reviews-selected").textContent!)).toEqual(applyLandingAiReviewSamples(original[0], samples));
    expect(JSON.parse(screen.getByTestId("sample-block-surrounding").textContent!)).toEqual(original[1]); expect(m.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTitle("Undo (Ctrl+Z)"));
    expect(JSON.parse(screen.getByTestId("sample-block-reviews-selected").textContent!)).toEqual(original[0]); expect(m.save).not.toHaveBeenCalled();
  });
});
