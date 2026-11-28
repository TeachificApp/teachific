import { describe, it, expect, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// Mock db
const mockDb = {
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
};

import { quizzes, quizAttempts, quizBanks, quizBankQuestions } from "../drizzle/schema";
import { course360LaunchCorrectiveQuestionBankReview } from "./lib/course360LaunchCorrectiveQuestionBank";
import { configureCourse360AppCapabilityLedger } from "./lib/course360AppCapabilities";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { course360LaunchCorrectiveSeedAuthor } from "./course360LaunchCorrectiveRegressionFixtures";
let syntheticDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;
// Legacy queued content remains explicit; new authority queries never consume it.
const chainable = (result: any) => {
  let table: any, predicate: any, projection: any, maximum: number | undefined;
  const ordering: any[] = [];
  const chain: any = {
    from: (t: any) => { table = t; return chain; },
    withProjection: (p: any) => { projection = p; return chain; },
    where: (p: any) => { predicate = p; return chain; },
    orderBy: (...values: any[]) => { ordering.push(...values); return chain; },
    limit: (value: number) => { maximum = value; return chain; },
    then: (resolve: any, reject: any) => {
      if (!table) throw new Error("Corrective queued query must name its schema table");
      syntheticDb.seed(table, result);
      const query = syntheticDb.select(projection).from(table).where(predicate);
      if (ordering.length) query.orderBy(...ordering);
      if (maximum !== undefined) query.limit(maximum);
      return query.then(resolve, reject);
    },
  };
  return chain;
};
vi.mock("./db", async () => { const { course360LaunchCorrectiveDbExports } = await import("./course360LaunchCorrectiveRegressionFixtures"); return ({
  ...course360LaunchCorrectiveDbExports(() => syntheticDb),
  getDb: async () => ({ ...syntheticDb, transaction: (work: any) => syntheticDb.transaction((tx: any) => work({ ...tx, insert: mockDb.insert, update: mockDb.update, delete: mockDb.delete })), select: (projection?: any) => ({ from: (table: any) =>
    [quizzes, quizAttempts, quizBanks, quizBankQuestions].includes(table)
      ? mockDb.select(projection).withProjection(projection).from(table)
      : syntheticDb.select(projection).from(table)
  }), insert: mockDb.insert, update: mockDb.update, delete: mockDb.delete }),
}); });
beforeEach(() => {
  syntheticDb = course360LaunchCorrectiveRegressionDb();
  course360LaunchCorrectiveSeedAuthor(syntheticDb);
  configureCourse360AppCapabilityLedger({ getDb: async () => syntheticDb, accountId: "acct_correctiveSynthetic", livemode: false });
  mockDb.select.mockReset();
  mockDb.insert.mockReset().mockImplementation(table => syntheticDb.insert(table));
  mockDb.update.mockReset().mockImplementation(table => syntheticDb.update(table));
  mockDb.delete.mockReset().mockImplementation(table => syntheticDb.delete(table));
});

vi.mock("./storage", () => ({
  storagePut: vi.fn().mockResolvedValue({ url: "https://s3.example.com/export.zip" }),
}));

vi.mock("./scormGenerator", () => ({
  generateScormPackage: vi.fn().mockResolvedValue(Buffer.from("fake-zip")),
}));

describe("Quiz Attempt Tracking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submitAttempt stores attempt for a published quiz", async () => {
    syntheticDb.seed(quizAttempts, [{ id: 41, quizId: 2, status: "completed", scorePercent: "0" }]);
    mockDb.select.mockReturnValue(
      chainable([{ id: 1, orgId: 5, visibility: "published", isPublished: true, shareToken: "abc123", instructions: JSON.stringify([{ id: "q1", type: "short_answer", stem: "Capital?", points: 1, data: { acceptedAnswers: ["Paris"] } }]) }])
    );

    const ctx = { user: null } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.submitAttempt({
      shareToken: "abc123",
      takerName: "John",
      takerEmail: "john@example.com",
      score: 8,
      totalPoints: 10,
      passed: true,
      timeTakenSeconds: 120,
      answersJson: JSON.stringify({ q1: "Paris" }),
    });

    expect(result.attemptId).toBe(42);
    expect(mockDb.insert).toHaveBeenCalled();
  });

  it("submitAttempt rejects for unpublished quiz", async () => {
    mockDb.select.mockReturnValue(chainable([]));

    const ctx = { user: null } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.quizMaker.submitAttempt({
        shareToken: "invalid",
        score: 5,
        totalPoints: 10,
        passed: false,
        answersJson: "{}",
      })
    ).rejects.toThrow("Quiz not found or not published");
  });

  it("getAttempts returns paginated attempts for quiz owner", async () => {
    mockDb.select
      .mockReturnValueOnce(chainable([{ id: 1, userId: 10, orgId: 5 }])) // org-owned quiz access check
      .mockReturnValueOnce(
        chainable([
          { quizId: 1, status: "completed", id: 1, takerName: "Alice", scorePct: 90, isPassed: true, startedAt: new Date() },
          { quizId: 1, status: "completed", id: 2, takerName: "Bob", scorePct: 60, isPassed: false, startedAt: new Date() },
        ])
      );

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.getAttempts({ quizId: 1, limit: 10, offset: 0 });

    expect(result.total).toBe(2);
    expect(result.attempts).toHaveLength(2);
  });

  it("getQuizAnalytics returns summary stats", async () => {
    mockDb.select
      .mockReturnValueOnce(chainable([{ id: 1, userId: 10, orgId: 5 }])) // org-owned quiz access
      .mockReturnValueOnce(
        chainable([
          { quizId: 1, status: "completed", scorePercent: "90", passed: true, timeSpentSeconds: 60 },
          { quizId: 1, status: "completed", scorePercent: "70", passed: true, timeSpentSeconds: 120 },
          { quizId: 1, status: "completed", scorePercent: "40", passed: false, timeSpentSeconds: 90 },
        ])
      );

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.getQuizAnalytics({ quizId: 1 });

    expect(result.totalAttempts).toBe(3);
    expect(result.passRate).toBeCloseTo(66.7, 0);
    expect(result.averageScore).toBeCloseTo(66.7, 0);
    expect(result.averageTime).toBe(90);
    expect(result.scoreDistribution).toHaveLength(10);
  });
});

describe("Quiz Branding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updateBranding saves branding settings", async () => {
    mockDb.select.mockReturnValue(chainable([{ id: 1, userId: 10, orgId: 5 }]));

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.updateBranding({
      quizId: 1,
      brandPrimaryColor: "#ff0000",
      brandBgColor: "#ffffff",
      brandFontFamily: "Inter",
      completionMessage: "Great job!",
    });

    expect(result.success).toBe(true);
    expect(mockDb.update).toHaveBeenCalled();
  });

  it("getQuizBranding returns branding for published quiz", async () => {
    mockDb.select.mockReturnValue(
      chainable([{
        orgId: 5, shareToken: "abc123", visibility: "published", isPublished: true,
        brandPrimaryColor: "#ff0000",
        brandBgColor: "#ffffff",
        brandLogoUrl: "https://example.com/logo.png",
        brandFontFamily: "Inter",
        completionMessage: "Well done!",
      }])
    );

    const ctx = { user: null } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.getQuizBranding({ shareToken: "abc123" });

    expect(result).not.toBeNull();
    expect(result!.brandPrimaryColor).toBe("#ff0000");
    expect(result!.completionMessage).toBe("Well done!");
  });

  it("getQuizBranding returns null for non-existent quiz", async () => {
    mockDb.select.mockReturnValue(chainable([]));

    const ctx = { user: null } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.getQuizBranding({ shareToken: "invalid" });

    expect(result).toBeNull();
  });
});

describe("SCORM Export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exportScorm generates a SCORM 1.2 package and uploads to S3", async () => {
    mockDb.select.mockReturnValue(
      chainable([{
        id: 1,
        userId: 10,
        orgId: 5,
        title: "Test Quiz",
        description: "A test",
        instructions: JSON.stringify([{ id: "q1", type: "mcq", stem: "Q1", data: { choices: [{ id: "a", text: "A", correct: true }] } }]),
        passingScore: 70,
        timeLimit: null,
        shuffleQuestions: false,
      }])
    );

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.exportScorm({ quizId: 1, format: "scorm12" });

    expect(result.downloadUrl).toBe("https://s3.example.com/export.zip");
  });

  it("exportScorm rejects quiz with no questions", async () => {
    mockDb.select.mockReturnValue(
      chainable([{
        id: 1,
        userId: 10,
        orgId: 5,
        title: "Empty Quiz",
        description: "",
        instructions: JSON.stringify([]),
        passingScore: 70,
        timeLimit: null,
        shuffleQuestions: false,
      }])
    );

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.quizMaker.exportScorm({ quizId: 1, format: "scorm12" })
    ).rejects.toThrow("Quiz has no questions");
  });

  it("exportScorm supports SCORM 2004 format", async () => {
    mockDb.select.mockReturnValue(
      chainable([{
        id: 1,
        userId: 10,
        orgId: 5,
        title: "Test Quiz",
        description: "A test",
        instructions: JSON.stringify([{ id: "q1", type: "mcq", stem: "Q1", data: { choices: [{ id: "a", text: "A", correct: true }] } }]),
        passingScore: 80,
        timeLimit: 30,
        shuffleQuestions: true,
      }])
    );

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.exportScorm({ quizId: 1, format: "scorm2004" });

    expect(result.downloadUrl).toBe("https://s3.example.com/export.zip");
  });
});

describe("Question Bank Export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.select.mockReset();
    mockDb.insert.mockClear();
    mockDb.update.mockClear();
    mockDb.delete.mockClear();
  });

  it("rejects a target Question Bank owned by another organization", async () => {
    mockDb.select
      .mockReturnValueOnce(chainable([{
        id: 1,
        userId: 10,
        orgId: 5,
        title: "Scoped Quiz",
        instructions: JSON.stringify([{ id: "q1", type: "mcq", stem: "Question", data: { choices: [] } }]),
      }]))
      .mockReturnValueOnce(chainable([{ id: 12, orgId: 6, name: "Other organization bank" }]));

    const ctx = { user: { id: 10, role: "org_admin" } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    await expect(caller.quizMaker.exportToQuestionBank({
      quizId: 1,
      targetBankId: 12,
      questionIds: ["q1"],
      tagIds: [],
    })).rejects.toThrow("The selected Question Bank belongs to another organisation.");
  });

  it("copies question media, answer choices, and authored answer order into the target bank", async () => {
    mockDb.select
      .mockReturnValueOnce(chainable([{
        id: 1,
        userId: 10,
        orgId: 5,
        title: "Scoped Quiz",
        instructions: JSON.stringify([{
          id: "q1",
          type: "mcq",
          stem: "Choose the correct image",
          image: { url: "https://cdn.example.com/stem.png", alt: "Stem image" },
          points: 2,
          lockAnswerOrder: true,
          data: {
            multiSelect: false,
            choices: [
              { id: "a", text: "First", correct: true, imageUrl: "https://cdn.example.com/a.png" },
              { id: "b", text: "Second", correct: false },
            ],
          },
        }]),
      }]))
      .mockReturnValueOnce(chainable([{ id: 10, orgId: 5, name: "Owned bank" }]))
      .mockReturnValueOnce(chainable([]))
      .mockReturnValueOnce(chainable([]));

    const ctx = { user: { id: 10, role: "org_admin" } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    await expect(caller.quizMaker.exportToQuestionBank({
      quizId: 1,
      targetBankId: 10,
      questionIds: ["q1"],
      tagIds: [],
    })).resolves.toEqual({ exportedCount: 1, updatedCount: 0, bankId: 10 });

    expect(mockDb.insert).toHaveBeenCalledWith(expect.anything());
    const questionInsert = mockDb.insert.mock.results[0]?.value;
    expect(questionInsert).toBeDefined();
  });

  it("updates the canonical question in place on a repeated export without increasing bank count", async () => {
    mockDb.select
      .mockReturnValueOnce(chainable([{
        id: 1,
        userId: 10,
        orgId: 5,
        title: "Scoped Quiz",
        instructions: JSON.stringify([{
          id: "q1",
          type: "mcq",
          stem: "Updated question",
          image: { url: "https://cdn.example.com/updated-stem.png", alt: "Updated stem image" },
          data: { choices: [{ id: "a", text: "Updated answer", correct: true, imageUrl: "https://cdn.example.com/updated-answer.png" }] },
        }]),
      }]))
      .mockReturnValueOnce(chainable([{ id: 10, orgId: 5, name: "Owned bank" }]))
      .mockReturnValueOnce(chainable([{ id: 88, orgId: 5, bankId: 10, sourceQuizId: 1, sourceQuestionId: "q1" }]));

    syntheticDb.seed(quizBankQuestions, [{ id: 88, orgId: 5, bankId: 10, sourceQuizId: 1, sourceQuestionId: "q1", questionText: "Previous authored question" }]);
    const proposed = { id: "q1", type: "mcq", stem: "Updated question", image: { url: "https://cdn.example.com/updated-stem.png", alt: "Updated stem image" }, data: { choices: [{ id: "a", text: "Updated answer", correct: true, imageUrl: "https://cdn.example.com/updated-answer.png" }] } };
    const reviewHash = course360LaunchCorrectiveQuestionBankReview({ quizId: 1, bankId: 10, question: proposed, existing: syntheticDb.rows(quizBankQuestions)[0], choices: [], tags: [], folderId: null, tagIds: [] });
    const ctx = { user: { id: 10, role: "org_admin" } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    await expect(caller.quizMaker.exportToQuestionBank({
      quizId: 1,
      targetBankId: 10,
      questionIds: ["q1"],
      tagIds: [],
      mergeApprovals: [{ questionId: "q1", reviewHash }],
    })).resolves.toEqual({ exportedCount: 0, updatedCount: 1, bankId: 10 });

    expect(mockDb.update).toHaveBeenCalledTimes(1);
    expect(mockDb.delete).toHaveBeenCalledTimes(2);
    expect(mockDb.insert).toHaveBeenCalledTimes(1);
  });

  it("rejects unsaved question data before creating a non-idempotent Question Bank record", async () => {
    mockDb.select
      .mockReturnValueOnce(chainable([{
        id: 1,
        userId: 10,
        orgId: 5,
        title: "Scoped Quiz",
        instructions: JSON.stringify([{ type: "mcq", stem: "Unsaved", data: { choices: [] } }]),
      }]))
      .mockReturnValueOnce(chainable([{ id: 10, orgId: 5, name: "Owned bank" }]));

    const ctx = { user: { id: 10, role: "org_admin" } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    await expect(caller.quizMaker.exportToQuestionBank({
      quizId: 1,
      targetBankId: 10,
      tagIds: [],
    })).rejects.toThrow("Every quiz question must be saved before it can synchronize to the Question Bank.");
    expect(mockDb.insert).not.toHaveBeenCalled();
  });
});

describe("Question-Level Analytics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getQuestionAnalytics returns per-question stats with option breakdown", async () => {
    const questionsJson = JSON.stringify([
      {
        id: "q1",
        type: "mcq",
        stem: "What is 2+2?",
        points: 1,
        data: {
          choices: [
            { id: "a", text: "3", correct: false },
            { id: "b", text: "4", correct: true },
            { id: "c", text: "5", correct: false },
          ],
          multiSelect: false,
        },
      },
      {
        id: "q2",
        type: "tf",
        stem: "The sky is blue",
        points: 1,
        data: { correct: true },
      },
    ]);

    // Mock: first call = quiz ownership, second call = attempts
    mockDb.select
      .mockReturnValueOnce(chainable([{ id: 1, userId: 10, orgId: 5, instructions: questionsJson }]))
      .mockReturnValueOnce(
        chainable([
          { quizId: 1, status: "completed", answersJson: JSON.stringify({ q1: ["b"], q2: true }) },   // correct, correct
          { quizId: 1, status: "completed", answersJson: JSON.stringify({ q1: ["a"], q2: true }) },   // incorrect, correct
          { quizId: 1, status: "completed", answersJson: JSON.stringify({ q1: ["b"], q2: false }) },  // correct, incorrect
        ])
      );

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.getQuestionAnalytics({ quizId: 1 });

    expect(result.questions).toHaveLength(2);

    // Q1: 2 correct, 1 incorrect
    const q1 = result.questions[0];
    expect(q1.id).toBe("q1");
    expect(q1.stem).toBe("What is 2+2?");
    expect(q1.correctCount).toBe(2);
    expect(q1.incorrectCount).toBe(1);
    expect(q1.correctRate).toBeCloseTo(66.7, 0);
    expect(q1.totalResponses).toBe(3);
    // Option breakdown
    expect(q1.optionBreakdown).toHaveLength(3);
    const optB = q1.optionBreakdown.find((o: any) => o.optionId === "b");
    expect(optB!.count).toBe(2);
    expect(optB!.isCorrect).toBe(true);
    const optA = q1.optionBreakdown.find((o: any) => o.optionId === "a");
    expect(optA!.count).toBe(1);
    expect(optA!.isCorrect).toBe(false);

    // Q2: 2 correct, 1 incorrect
    const q2 = result.questions[1];
    expect(q2.id).toBe("q2");
    expect(q2.type).toBe("tf");
    expect(q2.correctCount).toBe(2);
    expect(q2.incorrectCount).toBe(1);
    expect(q2.optionBreakdown).toHaveLength(2);
    const trueOpt = q2.optionBreakdown.find((o: any) => o.optionId === "true");
    expect(trueOpt!.count).toBe(2);
    expect(trueOpt!.isCorrect).toBe(true);
  });

  it("getQuestionAnalytics returns empty stats when no attempts", async () => {
    const questionsJson = JSON.stringify([
      { id: "q1", type: "mcq", stem: "Test Q", points: 1, data: { choices: [{ id: "a", text: "A", correct: true }] } },
    ]);

    mockDb.select
      .mockReturnValueOnce(chainable([{ id: 1, userId: 10, orgId: 5, instructions: questionsJson }]))
      .mockReturnValueOnce(chainable([]));

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.getQuestionAnalytics({ quizId: 1 });

    expect(result.questions).toHaveLength(1);
    expect(result.questions[0].totalResponses).toBe(0);
    expect(result.questions[0].correctRate).toBe(0);
    expect(result.questions[0].optionBreakdown).toHaveLength(0);
  });

  it("getQuestionAnalytics returns empty when quiz has no questions", async () => {
    mockDb.select
      .mockReturnValueOnce(chainable([{ id: 1, userId: 10, orgId: 5, instructions: JSON.stringify([]) }]));

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.getQuestionAnalytics({ quizId: 1 });

    expect(result.questions).toHaveLength(0);
  });

  it("getQuestionAnalytics handles malformed answersJson gracefully", async () => {
    const questionsJson = JSON.stringify([
      { id: "q1", type: "mcq", stem: "Q1", points: 1, data: { choices: [{ id: "a", text: "A", correct: true }] } },
    ]);

    mockDb.select
      .mockReturnValueOnce(chainable([{ id: 1, userId: 10, orgId: 5, instructions: questionsJson }]))
      .mockReturnValueOnce(
        chainable([
          { quizId: 1, status: "completed", answersJson: "invalid json{{{" },
          { quizId: 1, status: "completed", answersJson: JSON.stringify({ q1: ["a"] }) },
        ])
      );

    const ctx = { user: { id: 10 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    const result = await caller.quizMaker.getQuestionAnalytics({ quizId: 1 });

    // Should still process the valid attempt
    expect(result.questions[0].totalResponses).toBe(1);
    expect(result.questions[0].correctCount).toBe(1);
  });

  it("getQuestionAnalytics rejects for non-owner", async () => {
    course360LaunchCorrectiveSeedAuthor(syntheticDb, 999, 5);
    mockDb.select.mockReturnValue(chainable([{ id: 1, userId: 10, orgId: 6 }]));

    const ctx = { user: { id: 999 } } as unknown as TrpcContext;
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.quizMaker.getQuestionAnalytics({ quizId: 1 })
    ).rejects.toThrow("Quiz is not owned by the explicitly selected school");
  });
});
