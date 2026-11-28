import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

import { configureCourse360AppCapabilityLedger } from "./lib/course360AppCapabilities";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { course360LaunchCorrectiveSeedAuthor } from "./course360LaunchCorrectiveRegressionFixtures";
let syntheticDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;
vi.mock("./db", async () => { const { course360LaunchCorrectiveDbExports } = await import("./course360LaunchCorrectiveRegressionFixtures"); return course360LaunchCorrectiveDbExports(() => syntheticDb); });
beforeEach(() => {
  syntheticDb = course360LaunchCorrectiveRegressionDb();
  course360LaunchCorrectiveSeedAuthor(syntheticDb, 1, 1);
  configureCourse360AppCapabilityLedger({ getDb: async () => syntheticDb, accountId: "acct_correctiveSynthetic", livemode: false });
});

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAuthContext(userId = 1): TrpcContext {
  const user: AuthenticatedUser = {
    id: userId,
    openId: "test-user-" + userId,
    email: "test@example.com",
    name: "Test User",
    loginMethod: "manus",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  return {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as TrpcContext["res"],
  };
}

function createAnonContext(): TrpcContext {
  return {
    user: null,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as TrpcContext["res"],
  };
}

describe("quizMaker router", () => {
  describe("saveQuiz", () => {
    it("creates a new quiz when no quizId is provided", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.quizMaker.saveQuiz({
        title: "Test Quiz",
        description: "A test quiz",
        questionsJson: JSON.stringify([
          {
            id: "q1",
            type: "mcq",
            order: 1,
            points: 1,
            required: true,
            stem: "What is 2+2?",
            data: {
              choices: [
                { id: "c1", text: "4", correct: true },
                { id: "c2", text: "5", correct: false },
              ],
              multiSelect: false,
            },
          },
        ]),
        settingsJson: JSON.stringify({ passingScore: 70 }),
      });

      expect(result).toHaveProperty("id");
      expect(typeof result.id).toBe("number");
    });

    it("requires a title", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      await expect(
        caller.quizMaker.saveQuiz({
          title: "",
          questionsJson: "[]",
        })
      ).rejects.toThrow();
    });

    it("requires questionsJson", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      await expect(
        (caller.quizMaker.saveQuiz as any)({
          title: "Test",
        })
      ).rejects.toThrow();
    });
  });

  describe("listQuizzes", () => {
    it("requires authentication", async () => {
      const ctx = createAnonContext();
      const caller = appRouter.createCaller(ctx);

      await expect(caller.quizMaker.listQuizzes()).rejects.toThrow();
    });

    it("returns an array when authenticated", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.quizMaker.listQuizzes();
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe("deleteQuiz", () => {
    it("requires authentication", async () => {
      const ctx = createAnonContext();
      const caller = appRouter.createCaller(ctx);

      await expect(
        caller.quizMaker.deleteQuiz({ quizId: 1 })
      ).rejects.toThrow();
    });
  });

  describe("input validation", () => {
    it("saveQuiz rejects title longer than 500 chars", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      await expect(
        caller.quizMaker.saveQuiz({
          title: "x".repeat(501),
          questionsJson: "[]",
        })
      ).rejects.toThrow();
    });

    it("saveQuiz accepts valid input with optional fields", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.quizMaker.saveQuiz({
        title: "Minimal Quiz",
        questionsJson: "[]",
      });

      expect(result).toHaveProperty("id");
    });
  });
});
