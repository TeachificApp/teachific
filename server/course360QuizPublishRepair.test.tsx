// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import * as schema from "../drizzle/schema";
import { course360LaunchLmsTestDb } from "./course360LaunchLmsTestDb";
import { nativeQuizRevision, nativeQuizSaveFields, readNativeQuizConfig } from "./lib/quizNativeConfigRuntime";
import { gradeQuizQuestion } from "../shared/quizScoring";

const state = vi.hoisted(() => ({ db: null as any, school: 9, race: false, denied: false, queries: [] as any[], save: vi.fn(), replace: vi.fn(), external: vi.fn(() => { throw new Error("Provider/database/network forbidden"); }) }));
vi.mock("./db", () => ({ getDb: async () => state.db, getOrCreateAccessToken: state.external }));
vi.mock("./lib/course360AppCapabilities", () => ({
  requireCourse360AppCapability: async () => { if (state.denied) throw new Error("Denied capability"); return { orgId: state.school }; },
  requireCourse360AppOrganization: async () => ({ orgId: state.school }),
}));
vi.mock("./lib/course360BuilderSchoolScope", () => ({
  course360BuilderRequestSchool: Symbol.for("publish-repair-school"), requireCourse360BuilderSchool: async () => ({ orgId: state.school }),
  assertCourse360BuilderCourse: async (_ctx: any, id: number) => { if (id !== 20) throw new Error("Foreign course"); return { orgId: state.school }; },
  assertCourse360BuilderSection: async (_ctx: any, id: number, course: number) => { if (id !== 30 || course !== 20) throw new Error("Foreign section"); },
  assertCourse360BuilderLesson: async (_ctx: any, id: number) => { if (id !== 31) throw new Error("Foreign lesson"); },
}));
vi.mock("./routers/lmsHelpers", () => ({ generateSlug: state.external, uniqueSlug: state.external, recalcProgress: state.external, issueCertificateIfEnabled: state.external }));
vi.mock("./_core/llm", () => ({ invokeLLM: state.external }));
vi.mock("./_core/imageGeneration", () => ({ generateImage: state.external }));
vi.mock("./storage", () => ({ storagePut: state.external, storagePresignedPut: state.external }));
vi.mock("./lib/certificateGenerator", () => ({ generateCertificatePdf: state.external }));
vi.mock("./lib/certificateEmail", () => ({ sendCertificateEmail: state.external }));
vi.mock("./lib/enrollmentEmail", () => ({ sendEnrollmentEmail: state.external }));
vi.mock("./_core/email", () => ({ sendEmail: state.external, buildFreePreviewConfirmationEmail: state.external }));
vi.mock("./lib/stripeClient", () => ({ getStripeClient: state.external }));
vi.mock("./lib/course360AiCourseSource", () => ({ buildCourseSourceContext: state.external }));
vi.mock("./lib/course360AiCourseSourceMessage", () => ({ buildCourse360SourceMessage: state.external }));
vi.mock("./lib/course360AiSourceProvider", () => ({ invokeCourse360SourceLLM: state.external }));
vi.mock("../client/src/lib/trpc", () => ({ trpc: {
  quizMaker: {
    saveQuiz: { useMutation: () => ({ mutateAsync: state.save, isPending: false }) },
    findAndReplaceText: { useMutation: () => ({ mutateAsync: state.replace, isPending: false }) },
    generateQuestionsFromSource: { useMutation: () => ({ mutate: state.external, isPending: false }) },
  }, useUtils: () => ({ quizMaker: { listQuizzes: { invalidate: async () => {} } } }),
} }));
import { quizMakerRouter } from "./quizMakerRouter";
import { lmsCourseBuilderRouter } from "./routers/lmsCourseBuilderRouter";
import { QuestionList } from "../client/src/quiz-creator/components/QuestionList";
import { useQuizStore } from "../client/src/quiz-creator/store/quizStore";

const ctx: any = { user: { id: 5, role: "org_admin" }, req: { headers: {} }, res: {} };
const caller = () => quizMakerRouter.createCaller(ctx);
const builder = () => lmsCourseBuilderRouter.createCaller(ctx);
let memory: ReturnType<typeof course360LaunchLmsTestDb>;
const quiz = () => memory.rows.get(schema.quizzes)![0];
const questions = () => [
  { id: "needle-parent", type: "mcq", order: 1, points: 0.5, required: true, stem: "needle prompt", stemHtml: '<p id="needle" style="color:needle"><a href="https://example.invalid/needle">needle</a></p>', groupId: "needle-group", scoring: { partialCredit: true, wrongChoicePolicy: "subtract" }, image: { url: "https://example.invalid/needle.png", alt: "needle image" }, explanation: "needle explanation", feedback: { correct: "needle feedback" }, branchRules: [{ id: "needle-rule", priority: 0, condition: { type: "choice", choiceId: "needle-choice" }, target: { type: "question", questionId: "needle-child" } }], future: { text: "needle" }, data: { multiSelect: false, choices: [{ id: "needle-choice", text: "needle correct", correct: true, feedbackHtml: "<b>needle</b>" }, { id: "wrong", text: "Wrong", correct: false }] } },
  { id: "needle-child", type: "tf", order: 2, points: 1, required: true, stem: "needle child", explanation: "", showWhen: { parentQuestionId: "needle-parent", expectedAnswer: "needle-choice" }, data: { correct: true, trueFeedback: "needle yes" } },
  { id: "blank", type: "fill_blank", order: 3, points: 1, required: true, stem: "needle", data: { template: "needle {{needle-blank}}", blanks: [{ id: "needle-blank", acceptedAnswers: ["needle"], keywords: ["needle"], gradingMode: "exact", caseSensitive: false }] } },
  { id: "dropdown", type: "dropdown", order: 4, points: 1, required: true, stem: "Choose", data: { template: "needle {{needle-blank}}", blanks: [{ id: "needle-blank", options: ["needle", "Other"], correctIndex: 0 }] } },
];
const seed = (q = questions(), meta: any = {}) => {
  const previous: any = { id: 44, orgId: 9, title: "Retained", description: "Description", themeConfig: { historic: "keep" }, shareToken: "kept-token", visibility: "published", isPublished: true, mockExamEnabled: false };
  const row = { ...previous, ...nativeQuizSaveFields({ title: previous.title, questionsJson: JSON.stringify(q), settingsJson: JSON.stringify({ id: "local-native", title: previous.title, passingScore: 80.125, groups: [{ id: "needle-group", name: "needle group", color: "#123456" }], futureSetting: { keep: true }, ...meta }) }, previous) };
  memory.rows.set(schema.quizzes, [row]); return row;
};
const replace = (revision = nativeQuizRevision(quiz())) => caller().findAndReplaceText({ quizId: 44, find: "needle", replace: "new", expectedRevision: revision });
const attach = () => builder().createLesson({ courseId: 20, sectionId: 30, type: "quiz", title: "Assigned", standaloneQuizId: 44 });

beforeEach(() => {
  cleanup(); vi.clearAllMocks(); state.race = false; state.school = 9; state.denied = false; state.queries = [];
  memory = course360LaunchLmsTestDb(); state.db = memory.db;
  // A database SELECT returns a snapshot, not the same object subsequently mutated by UPDATE.
  const select = memory.db.select;
  memory.db.select = (selection: any) => ({ from: (table: any) => {
    const chain = select(selection).from(table), then = chain.then.bind(chain);
    chain.then = (resolve: any, reject: any) => then((rows: any) => resolve(structuredClone(rows)), reject);
    return chain;
  } });
  const update = memory.db.update;
  memory.db.update = (table: any) => ({ set: (values: any) => ({ where: async (condition: any) => {
    const query = new MySqlDialect().sqlToQuery(condition); state.queries.push(query);
    if (table === schema.quizzes && query.sql.includes("JSON_EXTRACT")) {
      if (state.race) { quiz().themeConfig.course360QuizNativeV1.revision++; state.race = false; }
      if (nativeQuizRevision(quiz()) !== query.params.at(-1)) return [{ affectedRows: 0 }];
    }
    return update(table).set(values).where(condition);
  } }) });
  memory.rows.set(schema.lmsCourses, [{ id: 20, orgId: 9, title: "Retained course" }]);
  memory.rows.set(schema.lmsLessons, [{ id: 31, orgId: 9, courseId: 20, type: "quiz", title: "Retained lesson", standaloneQuizId: 44, contentBlocks: "[]", position: 0 }]);
  memory.rows.set(schema.orgSubscriptions, [{ orgId: 9, plan: "free", status: "active" }]);
  memory.rows.set(schema.organizations, [{ id: 9, slug: "north", isActive: true }]);
  seed();
  useQuizStore.getState().loadQuiz(readNativeQuizConfig(quiz()) as any, "Retained");
  state.save.mockImplementation((input: any) => caller().saveQuiz(input));
  state.replace.mockImplementation((input: any) => caller().findAndReplaceText(input));
  vi.spyOn(window, "confirm").mockReturnValue(true); vi.spyOn(window, "alert").mockImplementation(() => {});
});
afterEach(() => { cleanup(); expect(state.external).not.toHaveBeenCalled(); });

describe("actual quiz router publication repairs", () => {
  it("replaces only allow-listed content, preserves grading/structural IDs, template tokens, HTML attributes and unknown content", async () => {
    const before = readNativeQuizConfig(quiz()); const result = await replace(); const q = result.questions;
    expect(q[0]).toMatchObject({ id: "needle-parent", groupId: "needle-group", stem: "new prompt", scoring: before.questions[0].scoring, branchRules: before.questions[0].branchRules, future: { text: "needle" }, image: { url: "https://example.invalid/needle.png", alt: "new image" } });
    expect(q[0].stemHtml).toBe('<p id="needle" style="color:needle"><a href="https://example.invalid/needle">new</a></p>');
    expect(q[0].data.choices[0]).toMatchObject({ id: "needle-choice", text: "new correct", correct: true, feedbackHtml: "<b>new</b>" });
    expect(q[1].showWhen).toEqual(before.questions[1].showWhen); expect(q[1].data.correct).toBe(true);
    expect(q[2].data.template).toBe("new {{needle-blank}}"); expect(q[2].data.blanks).toEqual(before.questions[2].data.blanks);
    expect(q[3].data.blanks[0]).toEqual({ id: "needle-blank", options: ["new", "Other"], correctIndex: 0 });
    expect(gradeQuizQuestion(q[0], ["needle-choice"]).correct).toBe(true);
    expect(gradeQuizQuestion(q[2], { "needle-blank": "needle" }).correct).toBe(true);
    expect(result.builderConfig.meta).toMatchObject({ cloudId: 44, nativeRevision: 2, passingScore: 80.125, futureSetting: { keep: true } });
    expect(result.builderConfig.meta.groups).toEqual(before.meta.groups); expect(quiz().themeConfig.historic).toBe("keep");
    expect(state.queries[0].sql).toContain("JSON_EXTRACT"); expect(state.queries[0].sql).toContain("`orgId`");
  });
  it("escapes replacement markup in rich text without altering existing markup", async () => {
    const result = await caller().findAndReplaceText({ quizId: 44, find: "needle", replace: "<img>&", expectedRevision: 1 });
    expect(result.questions[0].stemHtml).toContain("&lt;img&gt;&amp;</a>"); expect(result.questions[0].stemHtml).not.toContain("<img>");
  });
  it("requires expectedRevision and rejects a stale revision without writes", async () => {
    await expect(caller().findAndReplaceText({ quizId: 44, find: "needle", replace: "new" } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(replace(0)).rejects.toMatchObject({ code: "CONFLICT" }); expect(memory.writes).toEqual([]);
  });
  it("detects an actual conditional-update race and never overwrites the concurrent revision", async () => {
    const original = quiz().instructions; state.race = true;
    await expect(replace()).rejects.toMatchObject({ code: "CONFLICT" }); expect(quiz().instructions).toBe(original); expect(nativeQuizRevision(quiz())).toBe(2); expect(memory.writes).toEqual([]);
  });
  it("returns unchanged canonical metadata/revision for a no-op", async () => {
    const result = await caller().findAndReplaceText({ quizId: 44, find: "no matches", replace: "", expectedRevision: 1 });
    expect(result).toMatchObject({ replacementCount: 0, revision: 1, builderConfig: { meta: { cloudId: 44, nativeRevision: 1 } } }); expect(memory.writes).toEqual([]);
  });
  it("rejects malformed legacy JSON without an empty canonical fallback", async () => {
    quiz().themeConfig = { historic: "keep" }; quiz().instructions = "{broken";
    await expect(replace(0)).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(memory.writes).toEqual([]);
  });
  it("retains valid legacy question identities and returns the first native revision", async () => {
    quiz().themeConfig = { historic: "keep" };
    const result = await replace(0); expect(result.revision).toBe(1); expect(result.questions[0].id).toBe("needle-parent"); expect(quiz().themeConfig.historic).toBe("keep");
  });
  it("does not rewrite answer-only keywords/model answers or split HTML entities", async () => {
    const q = questions(); q[0].stemHtml = "<p>&amp; needle</p>";
    seed([...q, { id: "short", type: "short_answer", stem: "Explain", points: 1, data: { sampleAnswer: "needle", keywords: ["needle"], acceptedVariants: ["needle"], autoGrade: true } }] as any);
    const result = await replace(); expect(result.questions.at(-1).data).toEqual({ sampleAnswer: "needle", keywords: ["needle"], acceptedVariants: ["needle"], autoGrade: true });
    const entity = await caller().findAndReplaceText({ quizId: 44, find: "amp", replace: "changed", expectedRevision: 2 }); expect(entity.questions[0].stemHtml).toBe("<p>&amp; new</p>"); expect(entity.replacementCount).toBe(0);
  });
  it.each(["missing-parent", "missing-answer", "backward-branch", "missing-choice"])("rejects invalid %s before rewriting saved content", async kind => {
    const q: any[] = questions();
    if (kind === "missing-parent") q[1].showWhen.parentQuestionId = "absent";
    if (kind === "missing-answer") q[1].showWhen.expectedAnswer = "absent";
    if (kind === "backward-branch") q[0].branchRules[0].target.questionId = q[0].id;
    if (kind === "missing-choice") q[0].branchRules[0].condition.choiceId = "absent";
    quiz().themeConfig.course360QuizNativeV1.config.questions = q;
    await expect(replace()).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(memory.writes).toEqual([]);
  });
  it.each([0, 10])("rejects foreign/unscoped school %s", async orgId => { quiz().orgId = orgId; await expect(replace()).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(memory.writes).toEqual([]); });
  it("keeps a canonical replacement usable by the next normal save", async () => {
    const result = await replace();
    await expect(caller().saveQuiz({ quizId: 44, title: result.builderConfig.meta.title, questionsJson: JSON.stringify(result.questions), settingsJson: JSON.stringify(result.builderConfig.meta), expectedRevision: result.revision })).resolves.toMatchObject({ revision: 3 });
  });
  it("unpublishes both share and course state, preserves token/lesson/history and requires explicit share re-publication", async () => {
    const lessons = structuredClone(memory.rows.get(schema.lmsLessons)); memory.rows.set(schema.quizAttempts, [{ id: 77, quizId: 44, status: "completed" }]);
    await caller().unpublish({ quizId: 44 }); expect(quiz()).toMatchObject({ isPublished: false, visibility: "private", shareToken: "kept-token" });
    expect(memory.rows.get(schema.lmsLessons)).toEqual(lessons); expect(memory.rows.get(schema.quizAttempts)).toEqual([{ id: 77, quizId: 44, status: "completed" }]);
    await expect(caller().publish({ quizId: 44 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await caller().publishQuiz({ quizId: 44 }); expect(quiz()).toMatchObject({ isPublished: true, visibility: "private" });
    await caller().publish({ quizId: 44, visibility: "hidden" }); expect(quiz()).toMatchObject({ isPublished: true, visibility: "hidden", shareToken: "kept-token" });
  });
});

describe("actual course builder native attachment preflight", () => {
  it("attaches an exact-school explicitly published native quiz without creating a legacy quiz or changing retained lessons", async () => {
    const result = await attach(); expect(result.id).toBeTruthy(); expect(memory.rows.get(schema.lmsLessons)).toHaveLength(2); expect(memory.rows.get(schema.lmsLessons)![0].title).toBe("Retained lesson"); expect(memory.rows.get(schema.lmsQuizzes)).toBeUndefined();
  });
  it("allows private share visibility when course publication is explicit", async () => { quiz().visibility = "private"; await expect(attach()).resolves.toHaveProperty("id"); });
  it.each(["draft", "foreign", "branching", "draw", "invalid-ids"])("rejects %s attachment without deleting or unpublishing retained lessons", async kind => {
    if (kind === "draft") quiz().isPublished = false;
    if (kind === "foreign") quiz().orgId = 10;
    if (kind === "branching") quiz().themeConfig.course360QuizNativeV1.config.meta.branchingEnabled = true;
    if (kind === "draw") quiz().themeConfig.course360QuizNativeV1.config.meta.drawConfig = { enabled: true };
    if (kind === "invalid-ids") quiz().themeConfig.course360QuizNativeV1.config.questions[0].id = "constructor";
    const retained = structuredClone(memory.rows.get(schema.lmsLessons));
    await expect(attach()).rejects.toThrow(); expect(memory.rows.get(schema.lmsLessons)).toEqual(retained); expect(memory.writes).toEqual([]);
  });
  it("guards update attachment while allowing unrelated updates to an existing draft-linked lesson", async () => {
    quiz().isPublished = false;
    await expect(builder().updateLesson({ id: 31, standaloneQuizId: 44 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(memory.writes).toEqual([]);
    await builder().updateLesson({ id: 31, title: "Renamed retained lesson" }); expect(memory.rows.get(schema.lmsLessons)![0].title).toBe("Renamed retained lesson");
  });
});

function openReplace() {
  fireEvent.click(screen.getByText("Find & replace"));
  fireEvent.change(screen.getByPlaceholderText("Find exact word or phrase"), { target: { value: "needle" } });
  fireEvent.change(screen.getByPlaceholderText("Replace with"), { target: { value: "new" } });
  fireEvent.click(screen.getByText("Replace in this quiz"));
}
describe("actual QuestionList with existing live-store cloud-save hook", () => {
  it("saves the dirty live draft first, sends the returned revision and installs canonical metadata for the next save", async () => {
    useQuizStore.getState().updateQuestion("needle-parent", { stem: "needle UNSAVED" });
    render(<QuestionList />); openReplace();
    await waitFor(() => expect(state.replace).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(useQuizStore.getState().quiz.meta.nativeRevision).toBe(3));
    expect(state.save.mock.invocationCallOrder[0]).toBeLessThan(state.replace.mock.invocationCallOrder[0]);
    expect(state.save.mock.calls[0][0].questionsJson).toContain("UNSAVED"); expect(state.replace.mock.calls[0][0]).toMatchObject({ expectedRevision: 2 });
    expect(useQuizStore.getState().quiz.questions[0].stem).toBe("new UNSAVED"); expect(useQuizStore.getState().isDirty).toBe(false);
    const config = useQuizStore.getState().quiz; await expect(caller().saveQuiz({ quizId: 44, title: config.meta.title, questionsJson: JSON.stringify(config.questions), settingsJson: JSON.stringify(config.meta), expectedRevision: config.meta.nativeRevision })).resolves.toMatchObject({ revision: 4 });
  });
  it("does not replace or lose a dirty draft after save failure", async () => {
    useQuizStore.getState().updateQuestion("needle-parent", { stem: "needle UNSAVED" }); state.save.mockRejectedValue(new Error("Save conflict"));
    render(<QuestionList />); openReplace(); await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Save conflict"));
    expect(state.replace).not.toHaveBeenCalled(); expect(useQuizStore.getState().quiz.questions[0].stem).toBe("needle UNSAVED"); expect(useQuizStore.getState().isDirty).toBe(true);
  });
  it("refuses replacement if edits happen during the initial save", async () => {
    let resolve: any; state.save.mockImplementation(() => new Promise(r => { resolve = r; })); render(<QuestionList />); openReplace();
    await waitFor(() => expect(state.save).toHaveBeenCalled()); act(() => useQuizStore.getState().updateQuestion("needle-parent", { stem: "newer draft" }));
    await act(async () => { resolve({ id: 44, revision: 2 }); });
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith(expect.stringContaining("New edits"))); expect(state.replace).not.toHaveBeenCalled(); expect(useQuizStore.getState().isDirty).toBe(true);
  });
  it("retains newer workspace edits during replacement rather than installing stale server content", async () => {
    let resolve: any; state.replace.mockImplementation(() => new Promise(r => { resolve = r; })); render(<QuestionList />); openReplace();
    await waitFor(() => expect(state.replace).toHaveBeenCalled()); act(() => useQuizStore.getState().updateQuestion("needle-parent", { stem: "intervening draft" }));
    await act(async () => { resolve({ replacementCount: 1, revision: 3, builderConfig: { ...readNativeQuizConfig(quiz()), questions: [] } }); });
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith(expect.stringContaining("newer workspace edits"))); expect(useQuizStore.getState().quiz.questions[0].stem).toBe("intervening draft"); expect(useQuizStore.getState().isDirty).toBe(true);
  });
  it("cancel leaves the current draft untouched without saving or replacing", async () => {
    vi.mocked(window.confirm).mockReturnValue(false); render(<QuestionList />); openReplace(); await act(async () => {}); expect(state.save).not.toHaveBeenCalled(); expect(state.replace).not.toHaveBeenCalled();
  });
});
