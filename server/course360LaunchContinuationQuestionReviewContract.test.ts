import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../drizzle/schema";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { course360LaunchCorrectiveSeedAuthor } from "./course360LaunchCorrectiveRegressionFixtures";
import { configureCourse360AppCapabilityLedger } from "./lib/course360AppCapabilities";
let db: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;
vi.mock("./db", async () => { const { course360LaunchCorrectiveDbExports } = await import("./course360LaunchCorrectiveRegressionFixtures"); return course360LaunchCorrectiveDbExports(() => db); });
import { quizMakerRouter } from "./quizMakerRouter";
const proposed = { id: "q1", type: "mcq", stem: "Proposed stem", data: { choices: [{ id: "a", text: "Proposed answer", correct: true }] }, lockAnswerOrder: true, points: 2 };
const input = { quizId: 1, targetBankId: 10, folderId: 4, questionIds: ["q1"], tagIds: [3] };
const caller = () => quizMakerRouter.createCaller({ user: { id: 10, role: "user" }, req: { headers: {} }, res: {} } as never);
beforeEach(() => {
 db = course360LaunchCorrectiveRegressionDb(); course360LaunchCorrectiveSeedAuthor(db); configureCourse360AppCapabilityLedger({ getDb: async () => db as never, accountId: "acct_correctiveSynthetic", livemode: false });
 db.seed(schema.quizzes, [{ id: 1, orgId: 5, createdBy: 10, title: "Synthetic quiz", instructions: JSON.stringify([proposed]) }]);
 db.seed(schema.quizBanks, [{ id: 10, orgId: 5, name: "Synthetic bank", questionCount: 1 }]);
 db.seed(schema.quizBankFolders, [{ id: 4, orgId: 5, bankId: 10, name: "Synthetic folder" }]);
 db.seed(schema.quizBankTags, [{ id: 3, orgId: 5, name: "Synthetic proposed tag" }]);
 db.seed(schema.quizBankQuestions, [{ id: 88, orgId: 5, bankId: 10, sourceQuizId: 1, sourceQuestionId: "q1", questionText: "Old question", points: 1, lockAnswerOrder: false }]);
 db.seed(schema.quizAnswerChoices, [{ id: 89, questionId: 88, choiceText: "Old answer", isCorrect: true }]);
 db.seed(schema.quizQuestionTags, [{ questionId: 88, tagId: 2 }]);
});
describe("mounted QuizMaker exact preview contract", () => {
 it("preview carries exact answers, tags, options and folder without a write", async () => { const original = JSON.stringify([db.rows(schema.quizBankQuestions), db.rows(schema.quizAnswerChoices), db.rows(schema.quizQuestionTags), db.rows(schema.quizBanks)]); const result = await caller().exportToQuestionBank({ ...input, previewMerge: true }); expect(result).toMatchObject({ exportedCount: 0, updatedCount: 0, mergeReview: [{ existing: { questionText: "Old question", lockAnswerOrder: false }, choices: [{ choiceText: "Old answer" }], tags: [{ tagId: 2 }], proposed, proposedChoices: [{ choiceText: "Proposed answer", isCorrect: true }], proposedTarget: { folderId: 4, tagIds: [3] } }] }); expect(JSON.stringify([db.rows(schema.quizBankQuestions), db.rows(schema.quizAnswerChoices), db.rows(schema.quizQuestionTags), db.rows(schema.quizBanks)])).toBe(original); });
 it("default nonoverwrite, explicit exact approval, stable bank identity and unchanged count remain", async () => { await expect(caller().exportToQuestionBank(input)).rejects.toThrow("explicitly approve"); const preview = await caller().exportToQuestionBank({ ...input, previewMerge: true }); const row = preview.mergeReview![0]; expect(await caller().exportToQuestionBank({ ...input, mergeApprovals: [{ questionId: row.questionId, reviewHash: row.reviewHash }] })).toMatchObject({ exportedCount: 0, updatedCount: 1 }); expect(db.rows(schema.quizBankQuestions)[0]).toMatchObject({ id: 88, questionText: "Proposed stem", lockAnswerOrder: true }); expect(db.rows(schema.quizBanks)[0].questionCount).toBe(1); });
 it.each(["bank-options", "answer", "tags", "proposed", "target"])("stale %s snapshot refuses replacement and fresh preview is read-only", async kind => { const preview = await caller().exportToQuestionBank({ ...input, previewMerge: true }); const row = preview.mergeReview![0]; let submit = { ...input }; if (kind === "bank-options") db.rows(schema.quizBankQuestions)[0].lockAnswerOrder = true; if (kind === "answer") db.rows(schema.quizAnswerChoices)[0].choiceText = "Later answer"; if (kind === "tags") db.rows(schema.quizQuestionTags)[0].tagId = 9; if (kind === "proposed") db.rows(schema.quizzes)[0].instructions = JSON.stringify([{ ...proposed, stem: "Later saved draft" }]); if (kind === "target") submit.folderId = undefined as never;
 const before = JSON.stringify([db.rows(schema.quizBankQuestions), db.rows(schema.quizAnswerChoices), db.rows(schema.quizQuestionTags)]); await expect(caller().exportToQuestionBank({ ...submit, mergeApprovals: [{ questionId: row.questionId, reviewHash: row.reviewHash }] })).rejects.toThrow("explicitly approve"); const fresh = await caller().exportToQuestionBank({ ...submit, previewMerge: true }); expect(fresh.mergeReview![0].reviewHash).not.toBe(row.reviewHash); expect(JSON.stringify([db.rows(schema.quizBankQuestions), db.rows(schema.quizAnswerChoices), db.rows(schema.quizQuestionTags)])).toBe(before); });
});
