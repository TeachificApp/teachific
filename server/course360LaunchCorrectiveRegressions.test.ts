import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import * as schema from "../drizzle/schema";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { course360LaunchCorrectiveSeedAuthor } from "./course360LaunchCorrectiveRegressionFixtures";
import { course360LaunchCorrectiveCalledHelper } from "./course360LaunchCorrectiveRegressionSource";
let db: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;
vi.mock("./db", async () => { const { course360LaunchCorrectiveDbExports } = await import("./course360LaunchCorrectiveRegressionFixtures"); return course360LaunchCorrectiveDbExports(() => db); });
vi.mock("./lib/emailWorkflowEngine", () => ({ emitEmailWorkflowEvent: async (event: any) => { if (event.orgId !== 9 || event.recipientUserId !== 5) throw new Error("Unexpected corrective workflow identity"); db.journal.push({ syntheticWorkflow: event }); } }));
import { lmsLearnerRouter } from "./routers/lmsRouter";
const ctx: any = { user: { id: 5, role: "user", email: "synthetic@example.test", name: "Synthetic" }, req: { headers: { host: "synthetic-school.course360.app" } }, res: {} };
const caller = () => lmsLearnerRouter.createCaller(ctx);
beforeEach(() => {
  db = course360LaunchCorrectiveRegressionDb();
  course360LaunchCorrectiveSeedAuthor(db, 5, 9);
  db.seed(schema.lmsCourses, [{ id: 20, orgId: 9, slug: "synthetic-course", title: "Synthetic course", hasCertificate: false }]);
  db.seed(schema.lmsEnrollments, [{ id: 60, orgId: 9, userId: 5, courseId: 20, enrollmentType: "full", status: "active", progressPercent: "0" }]);
  db.seed(schema.lmsLessons, [{ id: 31, orgId: 9, courseId: 20, lessonStatus: "published", countTowardCompletion: true, previewMode: "none", type: "text", title: "Synthetic lesson", contentBlocks: "[]" }]);
});
describe("Course360 launch corrective strict regression adapters", () => {
  it("evaluates actual joined active-school selection instead of trusting browser/global claims", async () => {
    db.rows(schema.organizations)[0].isActive = false;
    const selected = await db.select({ orgId: schema.userActiveOrg.orgId }).from(schema.userActiveOrg).innerJoin(schema.organizations, eq(schema.organizations.id, schema.userActiveOrg.orgId)).where(and(eq(schema.userActiveOrg.userId, 5), eq(schema.organizations.isActive, true)));
    expect(selected).toEqual([]);
    db.rows(schema.organizations)[0].isActive = true;
    db.rows(schema.userActiveOrg)[0].orgId = 10;
    expect(await db.select().from(schema.userActiveOrg).innerJoin(schema.organizations, eq(schema.organizations.id, schema.userActiveOrg.orgId))).toEqual([]);
  });
  it("rejects unvetted predicates and raw SQL rather than dropping a denial condition", async () => {
    await expect(db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${"synthetic@example.test"}`)).rejects.toThrow("Unsupported corrective predicate");
    await expect(db.execute(sql`SELECT 1`)).rejects.toThrow("Unvetted raw SQL");
  });
  it("enforces unique and required columns and rolls back a failed transaction", async () => {
    await db.insert(schema.userActiveOrg).values({ userId: 99, orgId: 9 });
    await expect(db.insert(schema.userActiveOrg).values({ userId: 99, orgId: 9 })).rejects.toThrow("Duplicate corrective key");
    await expect(db.insert(schema.lmsLessonProgress).values({ enrollmentId: 60, lessonId: 31 })).rejects.toThrow("NOT NULL");
    await expect(db.transaction(async tx => { await tx.update(schema.users).set({ role: "site_owner" }).where(eq(schema.users.id, 5)); throw new Error("synthetic rollback"); })).rejects.toThrow("synthetic rollback");
    expect(db.rows(schema.users)[0].role).toBe("user");
  });
  it("refuses unrelated or uncalled helper source as evidence", () => {
    const source = "export const lmsLearnerRouter = router({ markLessonComplete: protectedProcedure.mutation(other) }); function expected() { return 'pass'; }";
    expect(() => course360LaunchCorrectiveCalledHelper(source, "markLessonComplete", "expected")).toThrow("actual handler");
    const dead = "const dead = { markLessonComplete: protectedProcedure.mutation(expected) }; export const lmsLearnerRouter = router({ markLessonComplete: protectedProcedure.mutation(other) }); function expected() { return 'pass'; }";
    expect(() => course360LaunchCorrectiveCalledHelper(dead, "markLessonComplete", "expected")).toThrow("actual handler");
  });
});
describe("Course360 launch corrective actual lesson authorization and concurrency", () => {
  it.each(["foreign-school", "expired", "preview", "wrong-enrollment-pass", "failed-pass"])("denies %s without completion writes", async kind => {
    db.rows(schema.lmsLessons)[0].contentBlocks = JSON.stringify([{ id: "required", type: "lesson_quiz", data: { questions: [{ question: "Q", options: ["A", "B"] }], requirePassToComplete: true } }]);
    if (kind === "foreign-school") db.rows(schema.userActiveOrg)[0].orgId = 10;
    if (kind === "expired") db.rows(schema.lmsEnrollments)[0].expiresAt = new Date(1);
    if (kind === "preview") db.rows(schema.lmsEnrollments)[0].enrollmentType = "free_preview";
    if (["wrong-enrollment-pass", "failed-pass"].includes(kind)) db.seed(schema.lmsInlineQuizAttempts, [{ id: 1, orgId: 9, userId: 5, courseId: 20, enrollmentId: kind === "wrong-enrollment-pass" ? 61 : 60, lessonId: 31, quizBlockId: "required", passed: kind !== "failed-pass" }]);
    await expect(caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" })).rejects.toThrow();
    expect(db.rows(schema.lmsLessonProgress)).toEqual([]);
    expect(db.rows(schema.lmsEnrollments)[0].completedAt).toBeNull();
  });
  it("concurrent quiz submissions admit one attempt and deny the second at the locked persisted limit", async () => {
    db.seed(schema.lmsQuizzes, [{ id: 40, orgId: 9, courseId: 20, lessonId: 31, title: "Synthetic assessment", passingScore: 70, attemptsAllowed: 1, allowRetakes: true, requirePassingToProgress: true }]);
    db.seed(schema.lmsQuizQuestions, [{ id: 41, orgId: 9, quizId: 40, question: "Synthetic?", type: "multiple_choice", points: 1, correctAnswer: "A", options: '["A","B"]' }]);
    const calls = await Promise.allSettled([caller().submitQuiz({ lessonId: 31, courseSlug: "synthetic-course", answers: { "41": "B" } }), caller().submitQuiz({ lessonId: 31, courseSlug: "synthetic-course", answers: { "41": "B" } })]);
    expect(calls.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(calls.filter(result => result.status === "rejected")).toHaveLength(1);
    expect(db.rows(schema.lmsLessonProgress)).toHaveLength(1);
    expect(db.rows(schema.lmsLessonProgress)[0]).toMatchObject({ attempts: 1, quizPassed: false, completedAt: null });
  });
  it("concurrent valid completions retain one durable row and its first saved timestamp", async () => {
    await Promise.all([caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" }), caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" })]);
    expect(db.rows(schema.lmsLessonProgress)).toHaveLength(1);
    const first = db.rows(schema.lmsLessonProgress)[0].completedAt;
    await caller().markLessonComplete({ lessonId: 31, courseSlug: "synthetic-course" });
    expect(db.rows(schema.lmsLessonProgress)[0].completedAt).toEqual(first);
    expect(db.rows(schema.lmsEnrollments)[0].progressPercent).toBe("100");
  });
});
