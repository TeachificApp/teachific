import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../drizzle/schema";
import { course360LaunchLmsTestDb } from "./course360LaunchLmsTestDb";
const state = vi.hoisted(() => ({ db: null as any, school: 9, synced: vi.fn(), ai: vi.fn() }));
vi.mock("./db", async original => ({ ...(await original<any>()), getDb: vi.fn(async () => state.db), getOrgIdForUserWithFallback: vi.fn(async () => state.school), requireOrgAdmin: vi.fn(async () => undefined) }));
vi.mock("./lib/course360BuilderSchoolScope", () => ({ course360BuilderRequestSchool: Symbol.for("synthetic-school"), requireCourse360BuilderSchool: vi.fn(async () => ({ orgId: state.school })), assertCourse360BuilderCourse: vi.fn(async (_ctx, id) => { if (id !== 20) throw new Error("foreign course"); return { orgId: state.school }; }), assertCourse360BuilderSection: vi.fn(async () => undefined) }));
vi.mock("./lib/lessonQuizQuestionBankSync", () => ({ syncLegacyLessonQuizQuestionToBank: state.synced, syncLessonQuizBlocksToQuestionBank: vi.fn(async () => undefined) }));
vi.mock("./_core/llm", () => ({ invokeLLM: state.ai }));
import { lmsCourseBuilderRouter } from "./routers/lmsCourseBuilderRouter";
import { lmsAdminRouter } from "./routers/lmsAdminRouter";
let testDb: ReturnType<typeof course360LaunchLmsTestDb>;
const context: any = { user: { id: 5, role: "org_super_admin" }, req: { headers: {} }, res: {} };
beforeEach(() => {
  vi.clearAllMocks(); testDb = course360LaunchLmsTestDb(); state.db = testDb.db; state.school = 9;
  testDb.rows.set(schema.lmsCourses, [{ id:20, orgId:9, title:"Preserved course" }]);
  for (const table of [schema.lmsLessons,schema.lmsSections,schema.lmsQuizzes,schema.lmsQuizQuestions]) testDb.rows.set(table, []);
});
describe("Course360 launch called builder lesson creation", () => {
  it("creates ordinary quiz lesson and owned quiz in one transaction with schema-required values", async () => {
    const result = await lmsCourseBuilderRouter.createCaller(context).createLesson({ courseId:20,title:"Synthetic quiz",type:"quiz" });
    expect(testDb.rows.get(schema.lmsLessons)).toHaveLength(1); expect(testDb.rows.get(schema.lmsQuizzes)).toHaveLength(1);
    expect(testDb.rows.get(schema.lmsLessons)![0]).toMatchObject({ orgId:9,courseId:20,type:"quiz",title:"Synthetic quiz" });
    expect(testDb.rows.get(schema.lmsQuizzes)![0]).toMatchObject({ orgId:9,courseId:20,lessonId:result.id,title:"Synthetic quiz" });
  });
  it("failed quiz insertion rolls back the newly created lesson without deleting retained curriculum", async () => {
    testDb.rows.set(schema.lmsLessons,[{id:31,orgId:9,courseId:20,title:"Retained lesson",position:0}]); const original = structuredClone(testDb.rows.get(schema.lmsLessons));
    const insert = state.db.insert; state.db.insert = (table:any) => { if (table===schema.lmsQuizzes) throw new Error("synthetic insertion failure"); return insert(table); };
    await expect(lmsCourseBuilderRouter.createCaller(context).createLesson({courseId:20,title:"New quiz",type:"quiz"})).rejects.toThrow("synthetic insertion failure");
    expect(testDb.rows.get(schema.lmsLessons)).toEqual(original); expect(testDb.rows.get(schema.lmsQuizzes)).toEqual([]);
  });
});
describe("Course360 launch actually mounted retained quiz editor", () => {
  function ownedQuiz() { testDb.rows.set(schema.lmsLessons,[{id:31,orgId:9,courseId:20,title:"Lesson quiz"}]); testDb.rows.set(schema.lmsQuizzes,[{id:40,orgId:9,courseId:20,lessonId:31,title:"Owned quiz",passingScore:70,allowRetakes:true}]); }
  it("mounts all actual lesson editor APIs without overriding native paths", () => {
    for (const name of ["getQuiz","updateQuiz","addQuestion","updateQuestion","deleteQuestion","aiGenerateQuizQuestions","bulkInsertQuizQuestions"]) expect(lmsAdminRouter._def.procedures[name]).toBeDefined();
    expect(lmsAdminRouter._def.procedures.createLesson).toBeDefined(); expect(lmsAdminRouter._def.procedures.manualIssueCertificate).toBeDefined();
  });
  it("saves and reopens settings/questions using canonical database types and resolved org", async () => {
    ownedQuiz(); const caller=lmsAdminRouter.createCaller(context);
    await caller.updateQuiz({lessonId:31,passingScore:85,allowRetakes:false,requirePassingToProgress:true,attemptsAllowed:2});
    const result=await caller.addQuestion({quizId:40,type:"mcq",question:"Synthetic?",options:["A","B"],correctAnswer:"A"});
    expect(testDb.rows.get(schema.lmsQuizQuestions)![0]).toMatchObject({id:result.id,orgId:9,type:"multiple_choice",options:'["A","B"]'});
    expect(await caller.getQuiz({lessonId:31})).toMatchObject({passingScore:85,allowRetakes:false,requirePassingToProgress:true,attemptsAllowed:2,questions:[expect.objectContaining({type:"multiple_choice"})]});
  });
  it("writes true-false and bulk questions with enum-safe org ownership", async () => {
    ownedQuiz(); await lmsAdminRouter.createCaller(context).bulkInsertQuizQuestions({quizId:40,questions:[{question:"True?",type:"truefalse",correctAnswer:"True"},{question:"Select",type:"mcq",correctAnswer:"A"}]});
    expect(testDb.rows.get(schema.lmsQuizQuestions)?.map(q=>[q.orgId,q.type])).toEqual([[9,"true_false"],[9,"multiple_choice"]]);
  });
  it("rejects foreign quiz ownership before any question write or AI call", async () => {
    ownedQuiz(); state.school=10;
    await expect(lmsAdminRouter.createCaller(context).addQuestion({quizId:40,type:"mcq",question:"Foreign?",correctAnswer:"A"})).rejects.toMatchObject({code:"FORBIDDEN"}); expect(testDb.writes).toEqual([]); expect(state.ai).not.toHaveBeenCalled();
  });
});
