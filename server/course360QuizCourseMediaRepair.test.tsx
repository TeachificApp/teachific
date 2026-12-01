// @vitest-environment jsdom
import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getTableColumns } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import * as schema from "../drizzle/schema";
import { nativeQuizSaveFields } from "./lib/quizNativeConfigRuntime";
const fixture = vi.hoisted(() => ({ selected: 9, author: false, rows: new Map<any, any[]>(), writes: [] as any[], nextId: 100, txTail: Promise.resolve() as Promise<any> }));
const rpc = vi.hoisted(() => ({ response: null as any, start: vi.fn(), save: vi.fn(), submit: vi.fn() }));
vi.mock("./lib/quizLearnerSelectedSchoolRuntime", () => ({ requireSelectedQuizLearnerSchool: vi.fn(async () => fixture.selected) }));
vi.mock("./lib/course360AppCapabilities", () => ({ requireCourse360AppOrganization: vi.fn(async () => { if (!fixture.author) throw new Error("Persisted author permission required"); return { orgId: fixture.selected }; }) }));
vi.mock("./db", () => ({ getDb: async () => mockDb, getOrgIdForUserWithFallback: vi.fn(() => { throw new Error("Fallback forbidden"); }), requireOrgAdmin: vi.fn(() => { throw new Error("Legacy admin forbidden"); }) }));
vi.mock("../client/src/lib/trpc", () => ({ trpc: { quiz: {
  getNativeCourseAttempt: { useQuery: () => ({ data: rpc.response, error: null }) },
  startNativeCourseAttempt: { useMutation: () => ({ mutateAsync: rpc.start, isPending: false }) },
  saveNativeCourseAnswers: { useMutation: () => ({ mutateAsync: rpc.save, isPending: false }) },
  submitNativeCourseAttempt: { useMutation: () => ({ mutateAsync: rpc.submit, isPending: false }) },
} } }));
const dialect = new MySqlDialect();
function checkFields(table: any, values: any) { const columns = getTableColumns(table); for (const key of Object.keys(values)) if (!columns[key]) throw new Error(`Unknown column ${key}`); }
function filter(table: any, condition: any) {
  const query = dialect.sqlToQuery(condition), columns = getTableColumns(table), rows = fixture.rows.get(table) ?? [];
  const constraints = [...query.sql.matchAll(/`[^`]+`\.`([^`]+)` = \?/g)];
  return rows.filter(row => constraints.every((match, index) => { const property = Object.entries(columns).find(([, c]: any) => c.name === match[1])?.[0]; return property && row[property] === query.params[index]; }));
}
function readChain(table: any) {
  let condition: any;
  const rows = () => condition ? filter(table, condition) : fixture.rows.get(table) ?? [];
  const chain: any = { where: (value: any) => { condition = value; return chain; }, orderBy: () => chain, limit: (n: number) => Promise.resolve(rows().slice(0, n)), for: () => Promise.resolve(rows()), then: (resolve: any, reject: any) => Promise.resolve(rows()).then(resolve, reject) };
  return chain;
}
const mockDb: any = {
  select: () => ({ from: (table: any) => readChain(table) }),
  insert: (table: any) => ({ values: async (values: any) => { checkFields(table, values); const id = fixture.nextId++; const rows = fixture.rows.get(table) ?? []; rows.push({ id, ...values }); fixture.rows.set(table, rows); fixture.writes.push({ table, values }); return [{ insertId: id }]; } }),
  update: (table: any) => ({ set: (values: any) => { checkFields(table, values); return { where: async (condition: any) => { const rows = filter(table, condition); for (const row of rows) Object.assign(row, values); fixture.writes.push({ table, values }); return [{ affectedRows: rows.length }]; } }; } }),
  transaction: (fn: any) => { const task = fixture.txTail.then(() => fn(mockDb)); fixture.txTail = task.catch(() => {}); return task; },
};
import { quizRouter } from "./routers/quizRouter";
import { assertCourse360NativeLessonCompletion } from "./lib/course360NativeCourseQuizRuntime";
import Course360NativeLessonQuizPlayer from "../client/src/components/Course360NativeLessonQuizPlayer";
import { Course360NativeLessonQuizControls } from "../client/src/components/Course360NativeLessonQuizControls";
import { course360NativeMediaUrl, course360NativeRequiredAnswerMissing } from "../shared/course360NativeQuizPresentation";
const context = { quizId: 44, courseSlug: "course-a", sourceLessonId: 31, authorPreview: false };
const caller = (userId = 5, hostname = "school-a.course360.app") => quizRouter.createCaller({ user: { id: userId, role: "user" }, req: { headers: {}, hostname } } as any);
const question = (extra: any = {}) => ({ id: "mc", type: "mcq", stem: "Select answer", required: true, points: .5, data: { multiSelect: false, choices: [{ id: "a", text: "A", correct: true, feedbackHtml: "SECRET choice rationale" }, { id: "b", text: "B", correct: false }, { id: "c", text: "C", correct: false }] }, ...extra });
function makeRow(questions: any[] = [question()], meta: any = {}) { return { id: 44, orgId: 9, title: "Native title", isPublished: true, visibility: "published", ...nativeQuizSaveFields({ title: "Native title", questionsJson: JSON.stringify(questions), settingsJson: JSON.stringify({ id: "native-uuid", passingScore: 70, allowRetry: true, maxAttempts: 3, ...meta }) }) }; }
const row = () => fixture.rows.get(schema.quizzes)![0];
const attemptRow = () => fixture.rows.get(schema.quizAttempts)![0];
const config = () => row().themeConfig.course360QuizNativeV1.config;
const submitInput = (started: any, answers: any, extra: any = {}) => ({ ...context, attemptId: started.attemptId, expectedAnswerRevision: 0, answers, ...extra });
const info = () => ({ title: "Native title", type: "mock_exam", questionCount: rpc.response.questions.length, passingScore: 70, attemptCount: 0, canAttempt: true, allowRetakes: true });
const result = { attemptId: 100, score: 100, earnedPoints: .5, totalPoints: .5, correctAnswers: 1, totalQuestions: 1, passed: true, gradingStatus: "graded", canCompleteLesson: true };
beforeEach(() => {
  vi.clearAllMocks(); fixture.rows.clear(); fixture.writes.length = 0; fixture.selected = 9; fixture.author = false; fixture.nextId = 100; fixture.txTail = Promise.resolve();
  fixture.rows.set(schema.organizations, [{ id: 9, slug: "school-a", isActive: true }, { id: 10, slug: "school-b", isActive: true }]);
  fixture.rows.set(schema.quizzes, [makeRow()]);
  fixture.rows.set(schema.lmsCourses, [{ id: 20, orgId: 9, slug: "course-a", status: "public" }]);
  fixture.rows.set(schema.lmsLessons, [{ id: 31, orgId: 9, courseId: 20, type: "quiz", standaloneQuizId: 44, previewMode: "none" }, { id: 33, orgId: 9, courseId: 20, type: "quiz", standaloneQuizId: 44, previewMode: "none" }]);
  fixture.rows.set(schema.lmsEnrollments, [{ id: 60, orgId: 9, userId: 5, courseId: 20, status: "active", enrollmentType: "full" }]); fixture.rows.set(schema.quizAttempts, []);
  rpc.response = { attemptId: 100, questions: [question()], settings: {}, deadlineAt: null, answerRevision: 0, answers: {}, result: null };
  rpc.start.mockImplementation(async () => rpc.response); let revision = 0; rpc.save.mockImplementation(async () => ({ answerRevision: ++revision })); rpc.submit.mockResolvedValue(result);
});
afterEach(() => { cleanup(); if (vi.isMockFunction(Math.random)) vi.mocked(Math.random).mockRestore(); });
async function startPlayer(extra: any = {}) { const view = render(<Course360NativeLessonQuizPlayer {...context} quizInfo={info()} {...extra} />); fireEvent.click(screen.getByRole("button", { name: "Start Quiz" })); await screen.findByText("Select answer"); return view; }

describe("actual course router safe frozen media and publication repair", () => {
  it("delivers only allowlisted non-answer media and presentation; freezes them across later author edits", async () => {
    const q = question({ image: { url: "/media/q.png", alt: "Image", privateKey: "SECRET nested" }, audio: { url: "/media/q.mp3", label: "Listen", answerKey: "SECRET audio" }, video: { url: "/media/q.mp4", type: "youtube", privateKey: "SECRET video" }, backgroundImageUrl: "/media/back.png", backgroundColor: "#ffffff", feedbackImage: { url: "/SECRET-solution.png" }, feedbackVideo: { url: "/SECRET-solution.mp4" }, explanation: "SECRET explanation", privateModel: "SECRET model" });
    fixture.rows.set(schema.quizzes, [makeRow([q], { allowBackNavigation: false, showProgressBar: true, branding: { primaryColor: "#0f766e", backgroundColor: "#ffffff", logoUrl: "/media/logo.png", backgroundMode: "gradient", backgroundGradient: "linear-gradient(90deg, #fff, #cffafe)", privateKey: "SECRET branding" }, introSlide: { enabled: true, title: "Introduction", description: "Welcome", imageUrl: "/media/intro.png", buttonText: "Begin", privateKey: "SECRET intro" }, resultSlide: { enabled: true, passTitle: "Success", showScore: false, showPassFail: true, showReviewButton: true, privateKey: "SECRET result" } })]);
    const started = await caller().startNativeCourseAttempt(context);
    expect(started.questions[0]).toMatchObject({ image: { url: "/media/q.png", alt: "Image" }, audio: { url: "/media/q.mp3", label: "Listen" }, video: { url: "/media/q.mp4" }, backgroundImageUrl: "/media/back.png", backgroundColor: "#ffffff" });
    expect(started.settings).toMatchObject({ allowBackNavigation: false, showProgressBar: true, branding: { primaryColor: "#0f766e", backgroundMode: "gradient" }, introSlide: { title: "Introduction" }, resultSlide: { showScore: false } });
    expect(JSON.stringify(started)).not.toContain("SECRET"); expect(JSON.stringify(started)).not.toContain('"correct"'); expect(started.settings.resultSlide).not.toHaveProperty("showReviewButton");
    expect(attemptRow().questionSnapshot.nativeConfig.questions[0].privateModel).toBe("SECRET model");
    config().questions[0].audio.url = "/changed.mp3"; config().meta.branding.primaryColor = "#000000";
    const resumed = await caller().getNativeCourseAttempt({ ...context, attemptId: started.attemptId }); expect(resumed).toEqual(started);
    const view = render(<Course360NativeLessonQuizControls question={resumed.questions[0]} answer={undefined} onAnswer={vi.fn()} />);
    expect(view.container.querySelector("audio")?.getAttribute("src")).toBe("/media/q.mp3"); expect(view.container.querySelector("video")?.getAttribute("src")).toBe("/media/q.mp4");
  });
  it("drops unsafe top-level, nested, logo and background URLs and unknown presentation fields", async () => {
    config().questions = [question({ image: { url: "javascript:alert(1)" }, audio: { url: "data:text/html;base64,aA==" }, video: { url: "//evil.invalid/video.mp4" }, backgroundImageUrl: "/\\evil.invalid/bg", backgroundColor: "url(https://evil.invalid)" })];
    config().questions[0].data.choices[0].imageUrl = "javascript:alert(1)";
    config().meta.branding = { logoUrl: "https://user:pass@evil.invalid/logo.png", backgroundImageUrl: "data:image/svg+xml;base64,aA==", backgroundGradient: "linear-gradient(red, url(https://evil.invalid))", fontFamily: "x; background: url(https://evil.invalid)", backgroundColor: "expression(alert(1))" };
    const started = await caller().startNativeCourseAttempt(context), q = started.questions[0];
    for (const key of ["image", "audio", "video", "backgroundImageUrl", "backgroundColor"]) expect(q).not.toHaveProperty(key);
    expect(q.data.choices[0]).not.toHaveProperty("imageUrl"); expect(started.settings.branding).toEqual({});
  });
  it("requires explicit isPublished true for new attempts even if visibility is stale published", async () => {
    row().isPublished = false; row().visibility = "published";
    await expect(caller().startNativeCourseAttempt(context)).rejects.toMatchObject({ code: "NOT_FOUND" }); expect(fixture.writes).toHaveLength(0);
  });
  it("preserves exact-source frozen open attempts and final results after unpublish but blocks a new retake", async () => {
    const started = await caller().startNativeCourseAttempt(context); row().isPublished = false; row().visibility = "private";
    expect(await caller().startNativeCourseAttempt(context)).toEqual(started);
    const graded = await caller().submitNativeCourseAttempt(submitInput(started, { mc: ["a"] })); expect(graded.canCompleteLesson).toBe(true);
    expect((await caller().getNativeCourseAttempt({ ...context, attemptId: started.attemptId })).result).toEqual(graded);
    expect(await caller().getLearnerQuizInfo(context)).toMatchObject({ canAttempt: false, allowRetakes: false, latestAttemptId: started.attemptId });
    await expect(caller().startNativeCourseAttempt(context)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(assertCourse360NativeLessonCompletion(mockDb, 5, 20, 31, 60, { user: { id: 5 }, req: { hostname: "school-a.course360.app", headers: {} }, courseSlug: "course-a" })).resolves.toBeUndefined();
  });
  it.each(["school", "host", "lesson", "enrollment"])("historical exception never bypasses exact %s scope", async mode => {
    const started = await caller().startNativeCourseAttempt(context); row().isPublished = false;
    if (mode === "school") fixture.selected = 10;
    if (mode === "enrollment") fixture.rows.get(schema.lmsEnrollments)![0].id = 61;
    await expect(caller(5, mode === "host" ? "school-b.course360.app" : "school-a.course360.app").getNativeCourseAttempt({ ...context, sourceLessonId: mode === "lesson" ? 33 : 31, attemptId: started.attemptId })).rejects.toThrow();
  });
  it("honors explicit per-question false, true and legacy lock without changing private order", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    config().meta.shuffleAnswers = true; config().questions = [question({ shuffleAnswerOptions: false }), question({ id: "default" }), question({ id: "lock", lockAnswerOrder: true, shuffleAnswerOptions: true })];
    const started = await caller().startNativeCourseAttempt(context);
    expect(started.questions[0].data.choices.map((c: any) => c.id)).toEqual(["a", "b", "c"]);
    expect(started.questions[1].data.choices.map((c: any) => c.id)).toEqual(["c", "b", "a"]);
    expect(started.questions[2].data.choices.map((c: any) => c.id)).toEqual(["a", "b", "c"]);
    expect(attemptRow().questionSnapshot.nativeConfig.questions[1].data.choices.map((c: any) => c.id)).toEqual(["a", "b", "c"]);
  });
  it("per-question true opts in when global shuffle is false", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0); config().meta.shuffleAnswers = false; config().questions[0].shuffleAnswerOptions = true;
    const started = await caller().startNativeCourseAttempt(context); expect(started.questions[0].data.choices.map((c: any) => c.id)).toEqual(["c", "b", "a"]);
  });
  it("rejects explicit submit with unanswered visible required questions, but not hidden dependencies", async () => {
    config().questions.push(question({ id: "child", showWhen: { parentQuestionId: "mc", expectedAnswer: "b" } }));
    const started = await caller().startNativeCourseAttempt(context);
    await expect(caller().submitNativeCourseAttempt(submitInput(started, {}))).rejects.toThrow("Review and answer"); expect(attemptRow().questionSnapshot.submittedAt).toBeNull();
    const graded = await caller().submitNativeCourseAttempt(submitInput(started, { mc: ["a"] })); expect(graded.totalQuestions).toBe(1); expect(graded.passed).toBe(true);
  });
  it("timeout remains server-saved-only even when required questions are missing", async () => {
    const started = await caller().startNativeCourseAttempt(context); attemptRow().questionSnapshot.deadlineAt = Date.now() - 1;
    const graded = await caller().submitNativeCourseAttempt(submitInput(started, { mc: ["a"] }, { submitSavedOnly: true })); expect(graded.score).toBe(0); expect(attemptRow().questionSnapshot.answers).toEqual({});
  });
  it("saved-only flag before expiry cannot bypass required-answer enforcement", async () => {
    const started = await caller().startNativeCourseAttempt(context);
    await expect(caller().submitNativeCourseAttempt(submitInput(started, { mc: ["a"] }, { submitSavedOnly: true }))).rejects.toThrow("Review and answer");
    expect(attemptRow().questionSnapshot.submittedAt).toBeNull();
  });
  it("media allowlist never releases matching map or image-labeling target answer identities", async () => {
    config().questions = [question({ id: "match", type: "matching", audio: { url: "/media/q.mp3" }, data: { pairs: [{ id: "p1", premise: "Term", response: "Definition", responseImageUrl: "/media/response.png" }] } }), question({ id: "label", type: "image_labeling", image: { url: "/media/labels.png" }, data: { labels: [{ id: "l1", text: "Label" }], targets: [{ id: "t1", x: 20, y: 30, labelId: "l1" }] } })];
    const started = await caller().startNativeCourseAttempt(context);
    expect(started.questions[0].data.pairs[0]).not.toHaveProperty("response");
    expect(started.questions[0].data.responses[0]).toMatchObject({ text: "Definition", imageUrl: "/media/response.png" });
    expect(started.questions[0].data.responses[0].id).not.toBe("p1"); expect(started).not.toHaveProperty("matchingMap");
    expect(started.questions[1].data.targets[0]).not.toHaveProperty("labelId");
    expect(started.questions[1].image.url).toBe("/media/labels.png");
  });
  it("manual response still cannot complete a lesson and frozen answer revision remains enforced", async () => {
    config().questions = [question({ type: "essay", data: { rubric: "SECRET manual" } })];
    const started = await caller().startNativeCourseAttempt(context);
    await expect(caller().submitNativeCourseAttempt(submitInput(started, { mc: "Response" }, { expectedAnswerRevision: 1 }))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await caller().submitNativeCourseAttempt(submitInput(started, { mc: "Response" }))).toMatchObject({ gradingStatus: "pending_manual", passed: false, canCompleteLesson: false });
  });
});

describe("actual native player media, presentation and required-review repair", () => {
  it("renders question image/audio/video, authored background and frozen logo using native controls without autoplay or iframes", async () => {
    rpc.response.questions[0] = question({ image: { url: "/media/q.png", alt: "Stem image" }, audio: { url: "data:audio/mpeg;base64,aA==", label: "Listen now" }, video: { url: "/media/q.mp4" }, backgroundImageUrl: "/media/back.png" });
    rpc.response.settings = { branding: { primaryColor: "#0f766e", logoUrl: "/media/logo.png", backgroundColor: "#ffffff" }, showProgressBar: true };
    const view = await startPlayer(); expect(screen.getByAltText("Stem image")).toBeTruthy(); expect(screen.getByAltText("Quiz logo")).toBeTruthy();
    const audio = view.container.querySelector("audio")!, video = view.container.querySelector("video")!;
    expect(audio.getAttribute("src")).toBe("data:audio/mpeg;base64,aA=="); expect(audio.hasAttribute("controls")).toBe(true); expect(audio.getAttribute("preload")).toBe("none");
    expect(video.getAttribute("src")).toBe("/media/q.mp4"); expect(video.hasAttribute("controls")).toBe(true); expect(view.container.querySelector("[autoplay],iframe,script")).toBeNull();
    expect(view.container.querySelector('div[style*="back.png"]')).toBeTruthy(); expect(view.container.querySelector('[style*="--org-primary"]')).toBeTruthy();
  });
  it("authored intro and result display controls are honored without answer review exposure", async () => {
    rpc.response.settings = { resultSlide: { enabled: true, passTitle: "Well done", passMessage: "Continue learning", passImageUrl: "/media/pass.png", showScore: false, showPassFail: true, showReviewButton: true } };
    const quizInfo = { ...info(), presentation: { introSlide: { enabled: true, title: "Welcome aboard", description: "Introduction copy", imageUrl: "/media/intro.png", buttonText: "Begin activity" } } };
    const complete = vi.fn(); render(<Course360NativeLessonQuizPlayer {...context} quizInfo={quizInfo} onComplete={complete} />);
    expect(screen.getByText("Welcome aboard")).toBeTruthy(); expect(screen.getByAltText("Welcome aboard")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Begin activity" })); await screen.findByText("Select answer"); fireEvent.click(screen.getByRole("button", { name: "A" })); fireEvent.click(screen.getByRole("button", { name: "Submit exam" }));
    await screen.findByText("Well done"); expect(screen.getByText("Continue learning")).toBeTruthy(); expect(screen.getByAltText("Quiz result")).toBeTruthy(); expect(screen.queryByText("100%")).toBeNull(); expect(screen.queryByRole("button", { name: /review answers/i })).toBeNull(); expect(complete).toHaveBeenCalledTimes(1);
  });
  it("back navigation false removes Prev and prevents skipping an unanswered required current question", async () => {
    rpc.response.settings.allowBackNavigation = false; rpc.response.questions.push(question({ id: "q2", stem: "Second question", required: false }));
    await startPlayer(); expect(screen.queryByRole("button", { name: "Prev" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save & Next" })); await screen.findByRole("alert", { name: "Required question review" }); expect(screen.queryByText("Second question")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "A" })); fireEvent.click(screen.getByRole("button", { name: "Save & Next" })); await screen.findByText("Second question"); expect(screen.queryByRole("button", { name: "Prev" })).toBeNull();
  });
  it("explicit submit opens unanswered required review; learner can return and answer before server submit", async () => {
    rpc.response.questions.push(question({ id: "q2", stem: "Second question", required: false })); await startPlayer();
    fireEvent.click(screen.getByRole("button", { name: "Save & Next" })); await screen.findByText("Second question"); fireEvent.click(screen.getByRole("button", { name: "Submit exam" }));
    await screen.findByRole("alert", { name: "Required question review" }); expect(rpc.submit).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole("button", { name: "Question 1: Select answer" })); await screen.findByText("Select answer");
    fireEvent.click(screen.getByRole("button", { name: "A" })); fireEvent.click(screen.getByRole("button", { name: "Submit exam" })); await screen.findByText("Quiz Passed!"); expect(rpc.submit).toHaveBeenCalledTimes(1);
  });
  it("timeout bypasses required review and submits only saved answers with frozen revision", async () => {
    rpc.response.deadlineAt = Date.now() - 1000; rpc.response.answerRevision = 7; await startPlayer();
    fireEvent.click(await screen.findByRole("button", { name: "Submit saved answers" })); await screen.findByText("Quiz Passed!"); expect(rpc.save).not.toHaveBeenCalled(); expect(rpc.submit.mock.calls[0][0]).toMatchObject({ submitSavedOnly: true, answers: {}, expectedAnswerRevision: 7 }); expect(screen.queryByRole("alert", { name: "Required question review" })).toBeNull();
  });
  it("hostile media schemes never mount active content even in defensive client rendering", () => {
    const view = render(<Course360NativeLessonQuizControls question={question({ image: { url: "javascript:alert(1)" }, audio: { url: "data:text/html;base64,aA==" }, video: { url: "/\\evil.invalid/video.mp4" }, backgroundImageUrl: "javascript:alert(1)" })} answer={undefined} onAnswer={vi.fn()} />);
    expect(view.container.querySelector("img,audio,video,iframe,script")).toBeNull();
  });
  it.each([["tf", false], ["numeric", 0], ["numeric", "0"]])("required %s accepts false/zero without evaluating correctness", (type, answer) => { expect(course360NativeRequiredAnswerMissing(question({ type }), answer)).toBe(false); });
  it("requires all map fields but excludes non-required informational activity", () => {
    expect(course360NativeRequiredAnswerMissing(question({ type: "fill_blank", data: { blanks: [{ id: "a" }, { id: "b" }] } }), { a: "one", b: " " })).toBe(true);
    expect(course360NativeRequiredAnswerMissing(question({ type: "image_comparison" }), undefined)).toBe(false);
  });
  it.each(["//evil.invalid/a", "/\\evil.invalid/a", "https://user:pass@evil.invalid/a", "javascript:alert(1)", "data:image/svg+xml;base64,aA=="])("rejects unsafe media URL %s", raw => { expect(course360NativeMediaUrl(raw)).toBeUndefined(); });
});
