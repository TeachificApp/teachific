import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "../drizzle/schema";
import { course360LaunchLmsTestDb } from "./course360LaunchLmsTestDb";
const state = vi.hoisted(() => ({ db: null as any, school: 9, pdf: vi.fn(), storage: vi.fn(), email: vi.fn(), workflow: vi.fn(), hosted: vi.fn(), guest: vi.fn() }));
vi.mock("./db", async original => ({ ...(await original<any>()), getDb: vi.fn(async () => state.db), getOrgIdForUserWithFallback: vi.fn(async () => state.school), requireOrgAdmin: vi.fn(async () => undefined) }));
vi.mock("./lib/publicOrgRequestScope", async original => ({ ...(await original<any>()), resolvePublicOrganizationScope: vi.fn(async () => ({ id: state.school })) }));
vi.mock("./lib/certificateGenerator", () => ({ generateCertificatePdf: state.pdf }));
vi.mock("./lib/certificateEmail", () => ({ sendCertificateEmail: state.email }));
vi.mock("./storage", () => ({ storagePut: state.storage }));
vi.mock("./lib/emailWorkflowEngine", () => ({ emitEmailWorkflowEvent: state.workflow }));
vi.mock("./lib/ensureInlineLessonQuizSchema", () => ({ ensureInlineLessonQuizSchema: vi.fn(async () => undefined) }));
vi.mock("./routers/lmsCheckoutRouter", () => ({ lmsCheckoutLearnerRouter: { createCaller: () => ({ createHostedCheckoutSession: state.hosted, course360LaunchSchoolCommerceGuestCheckout: state.guest }) } }));
import { lmsLearnerRouter } from "./routers/lmsRouter";
import { recalcProgress, issueCertificateIfEnabled } from "./routers/lmsHelpers";
import { course360LaunchLmsCertificateNumber, course360LaunchLmsGradeQuestion, course360LaunchLmsQuestionType, course360LaunchLmsRedactQuestion, course360LaunchLmsPercent } from "./lib/course360LaunchLms";
import { getActiveEnrollment, isEnrollmentAccessActive } from "./lib/enrollmentAccess";
let testDb: ReturnType<typeof course360LaunchLmsTestDb>;
const ctx: any = { user: { id: 5, role: "member", email: "synthetic@example.test", name: "Synthetic" }, req: { headers: { host: "synthetic.course360.app" } }, res: { cookie: vi.fn() } };
const caller = () => lmsLearnerRouter.createCaller(ctx);
const row = (table: any) => testDb.rows.get(table)![0];
beforeEach(() => {
  vi.clearAllMocks(); testDb = course360LaunchLmsTestDb(); state.db = testDb.db; state.school = 9;
  state.pdf.mockResolvedValue(Buffer.from("synthetic pdf")); state.storage.mockResolvedValue({ url: "https://synthetic.example.test/certificate.pdf" }); state.email.mockResolvedValue(undefined); state.workflow.mockResolvedValue(undefined);
  testDb.rows.set(schema.organizations, [{ id: 9, slug: "synthetic", name: "Synthetic School", isActive: true, cmeEnabled: false }]);
  testDb.rows.set(schema.lmsCourses, [{ id: 20, orgId: 9, slug: "synthetic-course", title: "Retained title", status: "public", isFree: true, price: "0", hasCertificate: false }]);
  testDb.rows.set(schema.lmsEnrollments, [{ id: 60, orgId: 9, userId: 5, courseId: 20, status: "active", enrollmentType: "full", progressPercent: "0", completedAt: null, expiresAt: null, accessExpiresAt: null }]);
  testDb.rows.set(schema.lmsSections, []);
  testDb.rows.set(schema.lmsLessons, [{ id: 31, orgId: 9, courseId: 20, sectionId: null, lessonStatus: "published", countTowardCompletion: true, previewMode: "none", type: "text", contentBlocks: "[]" }, { id: 32, orgId: 9, courseId: 20, sectionId: null, lessonStatus: "published", countTowardCompletion: true, previewMode: "none", type: "text", contentBlocks: "[]" }]);
  for (const table of [schema.lmsLessonProgress, schema.lmsQuizzes, schema.lmsQuizQuestions, schema.lmsCertificates, schema.lmsInlineQuizAttempts, schema.users, schema.lmsCertificateTemplates]) testDb.rows.set(table, []);
});
describe("Course360 launch LMS authoritative learner progress", () => {
  it("saves one of two lessons as 50%, reloads full player enrollment fields, and does not issue a certificate", async () => {
    await caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" });
    expect(row(schema.lmsEnrollments).progressPercent).toBe("50"); expect(row(schema.lmsEnrollments).completedAt).toBeNull();
    expect(await getActiveEnrollment(state.db, 5, 20)).toMatchObject({ orgId: 9, progressPercent: "50", enrollmentType: "full" });
    expect(state.storage).not.toHaveBeenCalled(); expect(state.email).not.toHaveBeenCalled();
  });
  it("saves the full denominator and preserves the first completed timestamp on retry", async () => {
    await caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" });
    await caller().markLessonComplete({ lessonId: 32, courseSlug: "synthetic-course" });
    const first = row(schema.lmsEnrollments).completedAt;
    await caller().markLessonComplete({ lessonId: 32, courseSlug: "synthetic-course" });
    expect(row(schema.lmsEnrollments).progressPercent).toBe("100"); expect(row(schema.lmsEnrollments).completedAt).toEqual(first); expect(testDb.rows.get(schema.lmsLessonProgress)).toHaveLength(2);
  });
  it.each(["draft", "coming_soon"])("rejects %s completion without progress writes", async status => {
    row(schema.lmsLessons).lessonStatus = status;
    await expect(caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" })).rejects.toMatchObject({ code: "NOT_FOUND" }); expect(testDb.writes).toEqual([]);
  });
  it("rejects unrelated lesson, preview, suspended and expired enrollments", async () => {
    row(schema.lmsLessons).courseId = 21;
    await expect(caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    row(schema.lmsLessons).courseId = 20; row(schema.lmsEnrollments).enrollmentType = "free_preview";
    await expect(caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    row(schema.lmsEnrollments).enrollmentType = "full"; row(schema.lmsEnrollments).status = "suspended";
    await expect(caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    row(schema.lmsEnrollments).status = "active"; row(schema.lmsEnrollments).expiresAt = new Date(1);
    await expect(caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(testDb.writes).toEqual([]);
  });
  it("checks required legacy pass before direct completion", async () => {
    testDb.rows.set(schema.lmsQuizzes, [{ id: 40, orgId: 9, courseId: 20, lessonId: 31, requirePassingToProgress: true }]);
    await expect(caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(testDb.writes).toEqual([]);
  });
  it("checks historical full progress against pending inline/CME policy before completion", async () => {
    row(schema.lmsLessons).contentBlocks = JSON.stringify([{ id: "required", type: "lesson_quiz", data: { questions: [{ question: "Q" }] } }]);
    testDb.rows.set(schema.lmsLessonProgress, [{ id: 100, orgId: 9, enrollmentId: 60, lessonId: 31, completedAt: new Date() }, { id: 101, orgId: 9, enrollmentId: 60, lessonId: 32, completedAt: new Date() }]);
    await expect(recalcProgress(state.db, 60)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(row(schema.lmsEnrollments).progressPercent).toBe("0");
  });
});
describe("Course360 launch assessment policy", () => {
  function quiz() { row(schema.lmsLessons).type = "quiz"; testDb.rows.set(schema.lmsQuizzes, [{ id: 40, orgId: 9, courseId: 20, lessonId: 31, passingScore: 70, attemptsAllowed: 1, allowRetakes: true, requirePassingToProgress: true, showAnswers: false, showCorrectAnswers: false }]); testDb.rows.set(schema.lmsQuizQuestions, [{ id: 41, orgId: 9, quizId: 40, question: "Synthetic?", type: "multiple_choice", points: 1, correctAnswer: "A", options: '["A","B"]', explanation: "private feedback" }]); }
  it("learner lesson payload redacts keys and nested correct markers before submission", async () => {
    quiz(); row(schema.lmsLessons).contentBlocks = JSON.stringify([{ id: "inline", type: "lesson_quiz", data: { questions: [{ question: "Private?", correctAnswer: 0, explanation: "private", options: ["A", "B"] }] } }]);
    const result = await caller().getLesson({ lessonId: 31 });
    expect(JSON.stringify(result)).not.toMatch(/correctAnswer|private feedback|"explanation"/); expect(row(schema.lmsQuizQuestions).correctAnswer).toBe("A");
  });
  it("failed/exhausted quiz cannot complete or expose hidden answers", async () => {
    quiz(); const result = await caller().submitQuiz({ lessonId: 31, courseSlug: "synthetic-course", answers: { "41": "B" } });
    expect(result).toMatchObject({ score: 0, passed: false, attemptsRemaining: 0 }); expect(result.results[0].correctAnswer).toBeUndefined(); expect(row(schema.lmsLessonProgress).completedAt).toBeNull();
    await expect(caller().submitQuiz({ lessonId: 31, courseSlug: "synthetic-course", answers: { "41": "A" } })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(row(schema.lmsLessonProgress).attempts).toBe(1);
  });
  it("successful server grading delegates to trusted completion and uses real denominator", async () => {
    quiz(); const result = await caller().submitQuiz({ lessonId: 31, courseSlug: "synthetic-course", answers: { "41": "A" } });
    expect(result).toMatchObject({ passed: true, completionRequired: null }); expect(row(schema.lmsEnrollments).progressPercent).toBe("50"); expect(row(schema.lmsLessonProgress).quizPassed).toBe(true);
  });
  it("normalizes enum aliases without mutating stored rows and grades multi-select/matching/hotspot/fill blank", () => {
    expect(course360LaunchLmsQuestionType("mcq")).toBe("multiple_choice"); expect(course360LaunchLmsQuestionType("truefalse")).toBe("true_false");
    expect(course360LaunchLmsGradeQuestion({ type: "multiple_choice", correctAnswers: "[0,2]" }, "[2,0]")).toBe(true);
    expect(course360LaunchLmsGradeQuestion({ type: "matching", matchingPairs: '[{"left":"A","right":"B"}]' }, '{"A":"B"}')).toBe(true);
    expect(course360LaunchLmsGradeQuestion({ type: "hotspot", hotspotMarkers: '[{"x":10,"y":10,"radius":5,"isCorrect":true}]' }, '{"x":11,"y":11}')).toBe(true);
    expect(course360LaunchLmsGradeQuestion({ type: "fill_blank", fillBlankAnswers: '[["yes"]]' }, '["YES"]')).toBe(true);
  });
});
describe("Course360 launch certificate safety", () => {
  function completed() { row(schema.lmsCourses).hasCertificate = true; row(schema.lmsCourses).creditHours = "1.50"; row(schema.lmsEnrollments).progressPercent = "100"; row(schema.lmsEnrollments).completedAt = new Date(); testDb.rows.set(schema.lmsLessonProgress, [31,32].map((id, i) => ({ id: 100+i, orgId: 9, lessonId: id, enrollmentId: 60, completedAt: new Date() }))); testDb.rows.set(schema.users, [{ id: 5, name: "Synthetic", email: "synthetic@example.test" }]); }
  it("persists stable schema-required number, is idempotent, and retains fractional credits", async () => {
    completed(); await issueCertificateIfEnabled(state.db, 60, 5, 20, "full"); await issueCertificateIfEnabled(state.db, 60, 5, 20, "full");
    expect(testDb.rows.get(schema.lmsCertificates)).toHaveLength(1); expect(row(schema.lmsCertificates).certificateNumber).toBe(course360LaunchLmsCertificateNumber(9,60)); expect(state.storage).toHaveBeenCalledTimes(1); expect(state.pdf).toHaveBeenCalledWith(expect.objectContaining({ creditHours: "1.50" }));
  });
  it("failed force reissue preserves old certificate until replacement succeeds", async () => {
    completed(); testDb.rows.set(schema.lmsCertificates, [{ id: 77, orgId: 9, userId: 5, courseId: 20, enrollmentId: 60, certificateNumber: "OLD-NUMBER", certificateUrl: "https://synthetic.example.test/old.pdf" }]);
    state.storage.mockRejectedValueOnce(new Error("synthetic storage unavailable"));
    await expect(issueCertificateIfEnabled(state.db,60,5,20,"full",true)).rejects.toThrow("synthetic storage unavailable"); expect(row(schema.lmsCertificates).certificateUrl).toContain("old.pdf"); expect(testDb.writes.filter(w => w.table === schema.lmsCertificates)).toEqual([]);
    await issueCertificateIfEnabled(state.db,60,5,20,"full",true); expect(row(schema.lmsCertificates).certificateNumber).toBe("OLD-NUMBER"); expect(row(schema.lmsCertificates).certificateUrl).toContain("old.pdf"); expect(testDb.rows.get(schema.lmsCertificates)).toHaveLength(2); expect(testDb.rows.get(schema.lmsCertificates)![1].certificateNumber).toBe(course360LaunchLmsCertificateNumber(9,60,"OLD-NUMBER"));
  });
  it("incomplete manual issuance has no external effects", async () => { row(schema.lmsCourses).hasCertificate = true; await expect(issueCertificateIfEnabled(state.db,60,5,20,"full")).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(state.pdf).not.toHaveBeenCalled(); expect(state.email).not.toHaveBeenCalled(); });
});
describe("Course360 launch compatibility and schema contracts", () => {
  it("delegates retained checkout names to durable seams without creating an email-derived session", async () => {
    row(schema.lmsCourses).isFree = false; row(schema.lmsCourses).pricingType = "one_time"; row(schema.lmsCourses).price = "50";
    testDb.rows.set(schema.lmsEnrollments, []); testDb.rows.set(schema.orgMembers, [{ id: 1, orgId: 9, userId: 5, role: "member" }]);
    state.hosted.mockResolvedValue({ type: "redirect", checkoutUrl: "https://synthetic.example.test/checkout", sessionId: "synthetic" }); state.guest.mockRejectedValue(new Error("secure proof recovery required"));
    expect(await caller().createCheckout({ courseSlug: "synthetic-course", origin: "https://synthetic.course360.app", seats: 2, orderBumpId: 88 })).toMatchObject({ url: "https://synthetic.example.test/checkout" }); expect(state.hosted).toHaveBeenCalledWith(expect.objectContaining({ contentType: "course", slug: "synthetic-course", seatCount: 2, selectedBumpIds: [88] }));
    await expect(caller().guestCheckoutRegister({ courseSlug: "synthetic-course", name: "Synthetic", email: "synthetic@example.test", origin: "https://synthetic.course360.app" })).rejects.toThrow("secure proof recovery required"); expect(ctx.res.cookie).not.toHaveBeenCalled(); expect(testDb.writes).toEqual([]);
  });
  it("uses true persisted schema progress/quiz/certificate columns in compiled SQL with no execution", () => {
    const db = drizzle({ client: {} as any });
    const progress = db.update(schema.lmsEnrollments).set({ progressPercent: "50" }).toSQL(); expect(progress.sql).toContain("progress_percent"); expect(progress.params).toContain("50");
    const certificate = db.insert(schema.lmsCertificates).values({ orgId:9,enrollmentId:60,userId:5,courseId:20,certificateNumber:course360LaunchLmsCertificateNumber(9,60) }).toSQL(); expect(certificate.params).toContain(course360LaunchLmsCertificateNumber(9,60));
    expect(course360LaunchLmsPercent([1,2],[1,1,99])).toBe(50); expect(isEnrollmentAccessActive({ enrollmentType:"free_preview",expiresAt:new Date(1) })).toBe(false);
  });
});

describe("Course360 launch current player reload and free-enroll authority", () => {
  it("current player exposes persisted progressPercent alias after completion and includes top-level lessons", async () => {
    await caller().markLessonComplete({lessonId:31,courseSlug:"synthetic-course"});
    const result = await caller().getCoursePlayer({slug:"synthetic-course"});
    expect(result.enrollment).toMatchObject({id:60,orgId:9,progressPercent:"50",progressPct:50});
    expect(result.topLevelLessons.map((lesson:any)=>lesson.id)).toEqual([31,32]);
  });
  it.each(["paid", "unpublished", "closed", "foreign", "expired-existing"])("rejects %s direct free enrollment without entitlement write", async kind => {
    if(kind==="paid") {row(schema.lmsCourses).isFree=false;row(schema.lmsCourses).price="50";}
    if(kind==="unpublished") row(schema.lmsCourses).status="draft";
    if(kind==="closed") row(schema.lmsCourses).enrollmentClosed=true;
    if(kind==="foreign") state.school=10;
    if(kind==="expired-existing") row(schema.lmsEnrollments).expiresAt=new Date(1);
    await expect(caller().enrollFree({courseSlug:"synthetic-course"})).rejects.toThrow();
    expect(testDb.writes).toEqual([]);
  });
  it("new current free enrollment writes only server-resolved school/course and full enrollment defaults", async () => {
    testDb.rows.set(schema.lmsEnrollments,[]);
    await expect(caller().enrollFree({courseSlug:"synthetic-course"})).resolves.toMatchObject({alreadyEnrolled:false});
    expect(testDb.rows.get(schema.lmsEnrollments)?.[0]).toMatchObject({orgId:9,userId:5,courseId:20});
  });
  it("required CME survey blocks completion without trusted saved survey", async () => {
    row(schema.organizations).cmeEnabled=true;
    row(schema.lmsLessons).contentBlocks=JSON.stringify([{id:"cme",type:"lesson_quiz",data:{isSurvey:true,requireSurveyCompletion:true,questions:[{id:"review",question:"Review?",type:"survey_choice"}]}}]);
    await expect(caller().markLessonComplete({lessonId:31,courseSlug:"synthetic-course"})).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
    expect(testDb.writes).toEqual([]);
  });
});
