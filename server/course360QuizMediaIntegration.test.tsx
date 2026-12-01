// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({
  school: 11 as number | null, schoolError: null as any, schoolFetching: false, listError: null as any, fetching: false,
  injected: [] as any[],
  rows: [] as any[], queries: [] as any[], upload: vi.fn(), tags: vi.fn(), remove: vi.fn(), refetch: vi.fn(),
}));
vi.mock("@/lib/trpc", () => ({ trpc: {
  orgs: { getActiveOrg: { useQuery: () => ({ data: api.school ? { orgId: api.school } : null, error: api.schoolError, isLoading: false, isFetching: api.schoolFetching }) } },
  forms: { media: {
    list: { useQuery: (input: any, options: any) => {
      if (options.enabled) api.queries.push(input);
      const rows = api.rows.filter(row => row.orgId === input.orgId && (!input.mimeType || row.mimeType.startsWith(input.mimeType)) && (!input.tag || JSON.parse(row.tags || "[]").includes(input.tag)));
      return { data: { items: [...rows.slice((input.page - 1) * input.pageSize, input.page * input.pageSize), ...api.injected], total: rows.length }, isLoading: false, isFetching: api.fetching, error: api.listError, refetch: api.refetch };
    } },
    upload: { useMutation: () => ({ mutate: api.upload }) },
    updateTags: { useMutation: () => ({ mutate: api.tags }) },
    delete: { useMutation: () => ({ mutate: api.remove }) },
  } },
} }));
// The real editor, Zustand store, target mapping, picker, dialog, filters, and paging remain mounted.
// Tiptap's rich-text implementation is unrelated to media selection and replaced at its boundary.
vi.mock("@/components/RichTextEditor", () => ({ default: ({ value, onChange }: any) => <textarea aria-label="Rich content" value={value} onChange={e => onChange(e.target.value)} /> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { QuestionEditor } from "../client/src/quiz-creator/components/QuestionEditor";
import { MediaLibraryPicker } from "../client/src/components/MediaLibraryPicker";
import * as mediaPickerModule from "../client/src/components/MediaLibraryPicker";
import { useQuizStore } from "../client/src/quiz-creator/store/quizStore";

function row(id: number, orgId: number, kind: string, n: number) {
  return { id, orgId, filename: `${kind}-${n}.${kind === "image" ? "png" : kind === "audio" ? "mp3" : "mp4"}`, mimeType: `${kind}/${kind === "image" ? "png" : kind === "audio" ? "mpeg" : "mp4"}`, url: `https://media.invalid/org-${orgId}/${kind}-${n}`, altText: `Owned ${kind} ${n}`, tags: '["shared"]', fileSize: 123, createdAt: new Date(0) };
}
function question(id = "q-one") {
  return { id, type: "tf" as const, stem: "Original question", order: 1, points: .25, required: true, image: null, explanation: "Preserved rationale", data: { correct: true }, futureExtension: { retain: true } };
}
function current() { return useQuizStore.getState().quiz.questions[0]; }
function openTarget(label: string) { fireEvent.click(screen.getByRole("button", { name: `${label} · Media Library` })); }
function selectFile(kind: string, n: number) { fireEvent.click(screen.getByRole("button", { name: `Select ${kind}-${n}.${kind === "image" ? "png" : kind === "audio" ? "mp3" : "mp4"}` })); fireEvent.click(screen.getByRole("button", { name: "Insert Selected" })); }

beforeEach(() => {
  vi.clearAllMocks(); api.school = 11; api.schoolError = null; api.schoolFetching = false; api.listError = null; api.fetching = false; api.queries = []; api.injected = [];
  api.rows = [11, 22].flatMap((org, oi) => ["image", "audio", "video"].flatMap((kind, ki) => Array.from({ length: 35 }, (_, i) => row(oi * 1000 + ki * 100 + i + 1, org, kind, i + 1))));
  useQuizStore.setState({ quiz: { meta: { ...useQuizStore.getState().quiz.meta, id: "quiz-one", cloudId: 101, teachificOrgId: 11, title: "Retained title", branchingEnabled: false }, questions: [question(), question("q-two")] } as any, activeQuestionId: "q-one", isDirty: false });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("actual Quiz Creator main-account media integration", () => {
  it.each([
    ["Question image", "image", "image"], ["Question audio", "audio", "audio"], ["Question video", "video", "video"],
    ["Feedback image", "image", "feedbackImage"], ["Feedback video", "video", "feedbackVideo"], ["Background image", "image", "backgroundImageUrl"],
  ])("selects %s beyond the first 30 rows without losing authored content", (label, kind, field) => {
    const original = structuredClone(current()); render(<QuestionEditor />); expect(api.queries).toHaveLength(0);
    openTarget(label); expect(api.queries.at(-1)).toMatchObject({ orgId: 11, page: 1, pageSize: 30, mimeType: `${kind}/` });
    expect(screen.queryByRole("button", { name: new RegExp(`Select ${kind}-31\\.`) })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(api.queries.at(-1)).toMatchObject({ orgId: 11, page: 2, pageSize: 30, mimeType: `${kind}/` });
    selectFile(kind, 31);
    const value = (current() as any)[field];
    expect(field === "backgroundImageUrl" ? value : value.url).toBe(`https://media.invalid/org-11/${kind}-31`);
    if (field === "image" || field === "feedbackImage") expect(value.alt).toBe(`Owned image 31`);
    if (field === "audio") expect(value.label).toBe("audio-31.mp3");
    if (field === "video" || field === "feedbackVideo") expect(value.type).toBe("file");
    const { [field]: _new, ...preserved } = current() as any;
    const { [field]: _old, ...before } = original as any;
    expect(preserved).toEqual(before); expect(useQuizStore.getState().quiz.questions[1]).toEqual(question("q-two"));
    expect(useQuizStore.getState().isDirty).toBe(true); expect(api.upload).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("keeps local FileReader attachments and clearly distinguishes them from library uploads", async () => {
    render(<QuestionEditor />);
    expect(screen.getByText(/Local draft attachments below are embedded/)).toBeTruthy();
    const originalCreate = document.createElement.bind(document); let fileInput: HTMLInputElement | null = null;
    const createSpy = vi.spyOn(document, "createElement").mockImplementation(((tag: string, options?: any) => { const element = originalCreate(tag, options); if (tag === "input") { fileInput = element as HTMLInputElement; vi.spyOn(element as HTMLInputElement, "click").mockImplementation(() => {}); } return element; }) as any);
    fireEvent.click(screen.getByRole("button", { name: "Local Audio" }));
    expect(fileInput!.accept).toBe("audio/*");
    Object.defineProperty(fileInput!, "files", { value: [new File(["sample"], "draft.mp3", { type: "audio/mpeg" })] });
    fireEvent.change(fileInput!);
    await waitFor(() => expect(current().audio?.url).toMatch(/^data:audio\/mpeg;base64,/));
    expect(api.upload).not.toHaveBeenCalled(); expect(current().stem).toBe("Original question");
    createSpy.mockRestore();
  });
  it("does not infer a school or fetch a library when the persisted selection is absent", () => {
    api.school = null; render(<QuestionEditor />);
    expect(screen.getByText(/Select a school in the main account/)).toBeTruthy(); expect(api.queries).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Question image · Media Library" })).toBeNull();
  });
  it("closes an old school selection and prevents its insertion after a school change", () => {
    const view = render(<QuestionEditor />); openTarget("Question audio");
    fireEvent.click(screen.getByRole("button", { name: "Select audio-1.mp3" }));
    api.school = 22; view.rerender(<QuestionEditor />);
    expect(screen.queryByRole("dialog")).toBeNull(); expect(current().audio).toBeUndefined();
    expect(screen.queryByRole("button", { name: "Question audio · Media Library" })).toBeNull();
    // Reopening school B's picker requires an explicitly separate school-B draft.
    act(() => useQuizStore.getState().loadQuiz({ meta: { ...useQuizStore.getState().quiz.meta, id: "quiz-school-b", cloudId: 202, teachificOrgId: 22 }, questions: [question(), question("q-two")] }));
    openTarget("Question audio"); expect(api.queries.at(-1)).toMatchObject({ orgId: 22, page: 1 });
    selectFile("audio", 1); expect(current().audio?.url).toBe("https://media.invalid/org-22/audio-1");
  });
  it("closes stale question selection without mutating either question", () => {
    render(<QuestionEditor />); openTarget("Question image");
    fireEvent.click(screen.getByRole("button", { name: "Select image-1.png" }));
    act(() => useQuizStore.getState().setActiveQuestion("q-two"));
    expect(screen.queryByRole("dialog")).toBeNull(); expect(useQuizStore.getState().quiz.questions.every(q => q.image === null)).toBe(true);
  });
  it("blocks insertion on authorization/list failure and preserves the draft", () => {
    api.listError = new Error("Switch to the requested organization before managing media.");
    render(<QuestionEditor />); openTarget("Question image");
    expect(screen.getByRole("alert").textContent).toContain("Switch to the requested organization");
    expect((screen.getByRole("button", { name: "Insert Selected" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Select image-1.png" })).toBeNull();
    expect(useQuizStore.getState().isDirty).toBe(false);
  });
});

describe("draft-bound media destination integrity (IR-1)", () => {
  it("cannot open school B's library into school A's cloud draft, preserves it, and works again on return to A", () => {
    const original = structuredClone(useQuizStore.getState().quiz);
    const view = render(<QuestionEditor />);
    api.school = 22; view.rerender(<QuestionEditor />);
    expect(screen.queryByRole("button", { name: "Question image · Media Library" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Associate local draft/ })).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Return to that school");
    expect(screen.getByRole("alert").textContent).toContain("start/import a separate draft");
    expect(api.queries).toHaveLength(0);
    expect(useQuizStore.getState().quiz).toEqual(original);
    expect(useQuizStore.getState().isDirty).toBe(false);
    api.school = 11; view.rerender(<QuestionEditor />);
    openTarget("Question image"); selectFile("image", 1);
    expect(current().image?.url).toBe("https://media.invalid/org-11/image-1");
    expect(useQuizStore.getState().quiz.meta).toEqual(original.meta);
    expect(useQuizStore.getState().isDirty).toBe(true);
    expect(api.queries.every(query => query.orgId === 11)).toBe(true);
  });

  it("denies an old onSelect callback after a school change and after returning to the original school", () => {
    // A transparent spy captures the integration callback; the real picker still renders.
    const picker = vi.spyOn(mediaPickerModule, "MediaLibraryPicker");
    const view = render(<QuestionEditor />);
    const oldSelect = picker.mock.calls.find(([props]) => props.accept === "image")![0].onSelect;
    openTarget("Question image");
    expect(screen.getByRole("dialog")).toBeTruthy();
    api.school = 22; view.rerender(<QuestionEditor />);
    act(() => oldSelect({ ...row(1, 11, "image", 1), tags: [] }));
    expect(current().image).toBeNull(); expect(useQuizStore.getState().isDirty).toBe(false);
    api.school = 11; view.rerender(<QuestionEditor />);
    act(() => oldSelect({ ...row(1, 11, "image", 1), tags: [] }));
    expect(current().image).toBeNull(); expect(useQuizStore.getState().isDirty).toBe(false);
    openTarget("Question image"); selectFile("image", 2);
    expect(current().image?.url).toBe("https://media.invalid/org-11/image-2");
  });

  it.each([
    ["quiz ID", { id: "quiz-other" }],
    ["cloud ID", { cloudId: 909 }],
  ])("denies a retained onSelect callback after changing %s and after restoring its old identity", (_label, patch) => {
    const picker = vi.spyOn(mediaPickerModule, "MediaLibraryPicker");
    render(<QuestionEditor />);
    const oldSelect = picker.mock.calls.find(([props]) => props.accept === "image")![0].onSelect;
    const originalMeta = { ...useQuizStore.getState().quiz.meta };
    act(() => {
      const state = useQuizStore.getState();
      state.loadQuiz({ meta: { ...state.quiz.meta, ...patch }, questions: [question(), question("q-two")] });
    });
    act(() => oldSelect({ ...row(1, 11, "image", 1), tags: [] }));
    expect(current().image).toBeNull(); expect(useQuizStore.getState().isDirty).toBe(false);
    act(() => useQuizStore.getState().loadQuiz({ meta: originalMeta, questions: [question(), question("q-two")] }));
    act(() => oldSelect({ ...row(1, 11, "image", 1), tags: [] }));
    expect(current().image).toBeNull(); expect(useQuizStore.getState().isDirty).toBe(false);
  });

  it("requires explicit user adoption of an unbound local draft, updates only metadata through the dirty store path, then permits the library", () => {
    const state = useQuizStore.getState();
    useQuizStore.setState({ quiz: { ...state.quiz, meta: { ...state.quiz.meta, cloudId: undefined, teachificOrgId: null } } });
    const original = structuredClone(useQuizStore.getState().quiz);
    const updateMeta = vi.spyOn(useQuizStore.getState(), "updateMeta");
    render(<QuestionEditor />);
    expect(screen.queryByRole("button", { name: "Question image · Media Library" })).toBeNull();
    expect(api.queries).toHaveLength(0);
    expect(useQuizStore.getState().quiz).toEqual(original);
    expect(useQuizStore.getState().isDirty).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Associate local draft with school #11" }));
    expect(updateMeta).toHaveBeenCalledTimes(1);
    expect(updateMeta).toHaveBeenCalledWith({ teachificOrgId: 11 });
    expect(useQuizStore.getState().quiz.meta.teachificOrgId).toBe(11);
    expect(useQuizStore.getState().quiz.meta.cloudId).toBeUndefined();
    const { teachificOrgId: _org, updatedAt: _updated, ...adoptedMeta } = useQuizStore.getState().quiz.meta;
    const { teachificOrgId: _originalOrg, updatedAt: _originalUpdated, ...originalMeta } = original.meta;
    expect(adoptedMeta).toEqual(originalMeta);
    expect(useQuizStore.getState().quiz.questions).toEqual(original.questions);
    expect(useQuizStore.getState().isDirty).toBe(true);
    expect(api.queries).toHaveLength(0);
    openTarget("Question image"); selectFile("image", 1);
    expect(current().image?.url).toBe("https://media.invalid/org-11/image-1");
    expect(api.upload).not.toHaveBeenCalled();
    updateMeta.mockRestore();
  });

  it("does not reassign a school-bound local draft when the selected school changes", () => {
    const state = useQuizStore.getState();
    useQuizStore.setState({ quiz: { ...state.quiz, meta: { ...state.quiz.meta, cloudId: undefined } } });
    const original = structuredClone(useQuizStore.getState().quiz);
    api.school = 22; render(<QuestionEditor />);
    expect(screen.queryByRole("button", { name: /Associate local draft/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Question image · Media Library" })).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Return to that school");
    expect(api.queries).toHaveLength(0);
    expect(useQuizStore.getState().quiz).toEqual(original);
    expect(useQuizStore.getState().isDirty).toBe(false);
  });

  it("refuses a stale local-adoption click when a cloud draft arrives during that event", () => {
    const state = useQuizStore.getState();
    useQuizStore.setState({ quiz: { ...state.quiz, meta: { ...state.quiz.meta, cloudId: undefined, teachificOrgId: null } } });
    render(<QuestionEditor />);
    const adopt = screen.getByRole("button", { name: "Associate local draft with school #11" });
    adopt.addEventListener("click", () => {
      const currentState = useQuizStore.getState();
      useQuizStore.setState({ quiz: { ...currentState.quiz, meta: { ...currentState.quiz.meta, id: "arriving-cloud", cloudId: 404 } } });
    }, { capture: true, once: true });
    fireEvent.click(adopt);
    expect(useQuizStore.getState().quiz.meta).toMatchObject({ id: "arriving-cloud", cloudId: 404, teachificOrgId: null });
    expect(useQuizStore.getState().quiz.questions).toEqual([question(), question("q-two")]);
    expect(useQuizStore.getState().isDirty).toBe(false);
    expect(screen.queryByRole("button", { name: /Associate local draft/ })).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("cloud draft has no verified school association");
    expect(api.queries).toHaveLength(0);
  });

  it.each([101, 0])("denies cloud draft %s with no school rather than implicitly adopting or reassigning it", cloudId => {
    const state = useQuizStore.getState();
    useQuizStore.setState({ quiz: { ...state.quiz, meta: { ...state.quiz.meta, cloudId, teachificOrgId: null } } });
    const original = structuredClone(useQuizStore.getState().quiz);
    render(<QuestionEditor />);
    expect(screen.getByRole("alert").textContent).toContain("cloud draft has no verified school association");
    expect(screen.queryByRole("button", { name: /Associate local draft/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Question image · Media Library" })).toBeNull();
    expect(api.queries).toHaveLength(0);
    expect(useQuizStore.getState().quiz).toEqual(original);
    expect(useQuizStore.getState().isDirty).toBe(false);
  });

  it.each([
    ["quiz ID", { id: "quiz-another" }],
    ["cloud ID", { cloudId: 202 }],
    ["both quiz and cloud IDs", { id: "quiz-another", cloudId: 202 }],
  ])("remounts a picker on changed %s despite identical question IDs and discards its selection", (_label, patch) => {
    render(<QuestionEditor />); openTarget("Question image");
    fireEvent.click(screen.getByRole("button", { name: "Select image-1.png" }));
    act(() => {
      const state = useQuizStore.getState();
      state.loadQuiz({ meta: { ...state.quiz.meta, ...patch }, questions: [question(), question("q-two")] });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(current().image).toBeNull(); expect(useQuizStore.getState().isDirty).toBe(false);
    openTarget("Question image");
    expect((screen.getByRole("button", { name: "Insert Selected" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Select image-1.png" }).getAttribute("aria-pressed")).toBe("false");
    selectFile("image", 2);
    expect(current().image?.url).toBe("https://media.invalid/org-11/image-2");
  });

  it.each([
    ["quiz ID", { id: "quiz-in-flight" }],
    ["cloud ID", { cloudId: 303 }],
    ["school binding", { teachificOrgId: 22 }],
    ["removed school binding", { teachificOrgId: null }],
  ])("rechecks live %s during the actual confirmation event before React can remount", (_label, patch) => {
    render(<QuestionEditor />); openTarget("Question image");
    fireEvent.click(screen.getByRole("button", { name: "Select image-1.png" }));
    const confirm = screen.getByRole("button", { name: "Insert Selected" });
    // Native capture runs before the real picker's React onClick, in one event batch.
    confirm.addEventListener("click", () => {
      const state = useQuizStore.getState();
      useQuizStore.setState({ quiz: { ...state.quiz, meta: { ...state.quiz.meta, ...patch } } });
    }, { capture: true, once: true });
    fireEvent.click(confirm);
    expect(current().image).toBeNull();
    expect(useQuizStore.getState().quiz.questions).toEqual([question(), question("q-two")]);
    expect(useQuizStore.getState().quiz.meta).toMatchObject(patch);
    expect(useQuizStore.getState().isDirty).toBe(false);
  });

  it("rechecks the active question during in-flight confirmation rather than updating the previous one", () => {
    render(<QuestionEditor />); openTarget("Question image");
    fireEvent.click(screen.getByRole("button", { name: "Select image-1.png" }));
    const confirm = screen.getByRole("button", { name: "Insert Selected" });
    confirm.addEventListener("click", () => useQuizStore.getState().setActiveQuestion("q-two"), { capture: true, once: true });
    fireEvent.click(confirm);
    expect(useQuizStore.getState().activeQuestionId).toBe("q-two");
    expect(useQuizStore.getState().quiz.questions).toEqual([question(), question("q-two")]);
    expect(useQuizStore.getState().isDirty).toBe(false);
  });

  it("closes selections during selected-school refresh and requires a fresh selection after recovery", () => {
    const view = render(<QuestionEditor />); openTarget("Question image");
    fireEvent.click(screen.getByRole("button", { name: "Select image-1.png" }));
    api.schoolFetching = true; view.rerender(<QuestionEditor />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Loading selected school");
    expect(screen.queryByRole("button", { name: "Question image · Media Library" })).toBeNull();
    expect(current().image).toBeNull(); expect(useQuizStore.getState().isDirty).toBe(false);
    api.schoolFetching = false; view.rerender(<QuestionEditor />); openTarget("Question image");
    expect((screen.getByRole("button", { name: "Insert Selected" }) as HTMLButtonElement).disabled).toBe(true);
    selectFile("image", 2); expect(current().image?.url).toBe("https://media.invalid/org-11/image-2");
  });
});

describe("actual shared picker pagination and filter contract", () => {
  it("rejects foreign-school and incompatible-type rows even if an API boundary returns them", () => {
    api.injected = [row(9998, 22, "audio", 88), row(9999, 11, "video", 88)];
    const insert = vi.fn(); render(<MediaLibraryPicker orgId={11} accept="audio" onSelect={insert} />);
    fireEvent.click(screen.getByRole("button", { name: "Media Library" }));
    expect(screen.queryByRole("button", { name: "Select audio-88.mp3" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Select video-88.mp4" })).toBeNull();
    expect(insert).not.toHaveBeenCalled();
  });
  it("clears old selections on page and local search changes and never sends an unsupported search parameter", () => {
    const insert = vi.fn(); render(<MediaLibraryPicker orgId={11} accept="audio" onSelect={insert} />);
    fireEvent.click(screen.getByRole("button", { name: "Media Library" }));
    expect(screen.queryByRole("button", { name: "Select video-1.mp4" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Select audio-1.mp3" }));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect((screen.getByRole("button", { name: "Insert Selected" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Select audio-31.mp3" }));
    fireEvent.change(screen.getByPlaceholderText("Search files on this page..."), { target: { value: "audio-35" } });
    expect(screen.queryByRole("button", { name: "Select audio-31.mp3" })).toBeNull();
    expect(screen.getByRole("button", { name: "Select audio-35.mp3" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Insert Selected" }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.queries.at(-1)).toEqual({ orgId: 11, page: 2, pageSize: 30, mimeType: "audio/", tag: undefined });
    expect(screen.getByText(/Filename search and document filtering apply to this page/)).toBeTruthy();
    expect(insert).not.toHaveBeenCalled();
  });
  it("keeps existing library upload service and audio file acceptance", () => {
    render(<MediaLibraryPicker orgId={11} accept="audio" onSelect={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Media Library" }));
    expect((document.querySelector('input[type="file"]') as HTMLInputElement).accept).toBe("audio/*");
    expect(api.upload).not.toHaveBeenCalled(); expect(api.tags).not.toHaveBeenCalled(); expect(api.remove).not.toHaveBeenCalled();
  });
  it("does not permit confirmation while the query is fetching", () => {
    render(<MediaLibraryPicker orgId={11} accept="image" onSelect={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Media Library" }));
    fireEvent.click(screen.getByRole("button", { name: "Select image-1.png" }));
    api.fetching = true;
    fireEvent.change(screen.getByPlaceholderText("Search files on this page..."), { target: { value: "image" } });
    expect(screen.getByRole("status").textContent).toContain("Loading library");
    expect((screen.getByRole("button", { name: "Insert Selected" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
