import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../drizzle/schema";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { course360LaunchCorrectiveSeedAuthor } from "./course360LaunchCorrectiveRegressionFixtures";
import { configureCourse360AppCapabilityLedger } from "./lib/course360AppCapabilities";
let db: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;
vi.mock("./db", async () => { const { course360LaunchCorrectiveDbExports } = await import("./course360LaunchCorrectiveRegressionFixtures"); return course360LaunchCorrectiveDbExports(() => db); });
import { quizMakerRouter } from "./quizMakerRouter";
const ctx: any = { user: { id: 10, role: "user" }, req: { headers: { host: "synthetic-school.course360.app" } }, res: {} };
const input = { quizId: 1, targetBankId: 10, questionIds: ["q1"], tagIds: [] };
const question = { id: "q1", type: "mcq", stem: "Updated authored content", lockAnswerOrder: true, data: { choices: [{ id: "a", text: "Answer", correct: true }] } };
const caller = () => quizMakerRouter.createCaller(ctx);
function existing() {
  db.seed(schema.quizBankQuestions, [{ id: 88, orgId: 5, bankId: 10, sourceQuizId: 1, sourceQuestionId: "q1", questionText: "Independent bank edit", sourceQuizPayload: { id: "q1", stem: "Older author content" } }]);
  db.seed(schema.quizAnswerChoices, [{ id: 101, questionId: 88, choiceText: "Independent choice" }]);
}
beforeEach(() => {
  db = course360LaunchCorrectiveRegressionDb(); course360LaunchCorrectiveSeedAuthor(db);
  configureCourse360AppCapabilityLedger({ getDb: async () => db, accountId: "acct_correctiveSynthetic", livemode: false });
  db.seed(schema.quizzes, [{ id: 1, orgId: 5, userId: 10, title: "Synthetic quiz", instructions: JSON.stringify([question]) }]);
  db.seed(schema.quizBanks, [{ id: 10, orgId: 5, name: "Owned bank", questionCount: 0 }]);
});
describe("Course360 launch corrective integrator canonical Question Bank", () => {
  it("uses the MySQL tuple identity for first export and all retained media/choices", async () => {
    expect(await caller().exportToQuestionBank(input)).toEqual({ exportedCount: 1, updatedCount: 0, bankId: 10 });
    expect(db.rows(schema.quizAnswerChoices)[0].questionId).toBe(db.rows(schema.quizBankQuestions)[0].id);
    expect(db.rows(schema.quizBankQuestions)[0]).toMatchObject({ questionText: question.stem, lockAnswerOrder: true });
    expect(db.rows(schema.quizBanks)[0].questionCount).toBe(1);
  });
  it("retains independently edited copies without explicit review approval", async () => {
    existing(); await expect(caller().exportToQuestionBank(input)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(db.rows(schema.quizBankQuestions)[0].questionText).toBe("Independent bank edit");
    expect(db.rows(schema.quizAnswerChoices)[0].choiceText).toBe("Independent choice");
  });
  it("preview is read-only and exposes exact current/proposed content for approval", async () => {
    existing(); const preview = await caller().exportToQuestionBank({ ...input, previewMerge: true });
    expect(preview.mergeReview?.[0]).toMatchObject({ existing: { questionText: "Independent bank edit" }, proposed: question });
    expect(db.rows(schema.quizBankQuestions)[0].questionText).toBe("Independent bank edit");
    expect(db.journal.filter((entry: any) => entry.insert || entry.update || entry.delete)).toEqual([]);
  });
  it("explicit exact-snapshot approval updates canonical identity without raising count", async () => {
    existing(); db.rows(schema.quizBanks)[0].questionCount = 1;
    const preview = await caller().exportToQuestionBank({ ...input, previewMerge: true });
    const approval = preview.mergeReview![0];
    expect(await caller().exportToQuestionBank({ ...input, mergeApprovals: [{ questionId: approval.questionId, reviewHash: approval.reviewHash }] })).toEqual({ exportedCount: 0, updatedCount: 1, bankId: 10 });
    expect(db.rows(schema.quizBankQuestions)[0]).toMatchObject({ id: 88, questionText: question.stem });
    expect(db.rows(schema.quizBanks)[0].questionCount).toBe(1);
    expect(db.rows(schema.quizAnswerChoices)).toHaveLength(1);
    expect(db.rows(schema.quizAnswerChoices)[0]).toMatchObject({ questionId: 88, choiceText: "Answer" });
  });
  it.each(["bank", "choice", "tag", "authored"])("rejects stale %s approval without overwriting current content", async kind => {
    existing(); const preview = await caller().exportToQuestionBank({ ...input, previewMerge: true }); const approval = preview.mergeReview![0];
    if (kind === "bank") db.rows(schema.quizBankQuestions)[0].questionText = "Concurrent independent edit";
    if (kind === "choice") db.rows(schema.quizAnswerChoices)[0].choiceText = "Concurrent answer edit";
    if (kind === "tag") db.seed(schema.quizQuestionTags, [{ questionId: 88, tagId: 99 }]);
    if (kind === "authored") db.rows(schema.quizzes)[0].instructions = JSON.stringify([{ ...question, stem: "Concurrent source edit" }]);
    await expect(caller().exportToQuestionBank({ ...input, mergeApprovals: [{ questionId: approval.questionId, reviewHash: approval.reviewHash }] })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(db.rows(schema.quizBankQuestions)[0].questionText).not.toBe(question.stem);
  });
  it("rolls back first export and count if a child answer insert fails", async () => {
    const original = db.insert; db.insert = ((table: any) => table === schema.quizAnswerChoices ? { values: async () => { throw new Error("synthetic child insert failure"); } } : original(table)) as any;
    await expect(caller().exportToQuestionBank(input)).rejects.toThrow("synthetic child insert failure");
    expect(db.rows(schema.quizBankQuestions)).toEqual([]); expect(db.rows(schema.quizBanks)[0].questionCount).toBe(0);
  });
  it("concurrent first exports create one canonical copy and leave the second review-required", async () => {
    const outcomes = await Promise.allSettled([caller().exportToQuestionBank(input), caller().exportToQuestionBank(input)]);
    expect(outcomes.filter(value => value.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.filter(value => value.status === "rejected")).toHaveLength(1);
    expect(db.rows(schema.quizBankQuestions)).toHaveLength(1); expect(db.rows(schema.quizBanks)[0].questionCount).toBe(1);
  });
});
