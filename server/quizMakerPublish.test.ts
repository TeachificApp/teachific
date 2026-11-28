import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

import { quizzes } from "../drizzle/schema";
import { configureCourse360AppCapabilityLedger } from "./lib/course360AppCapabilities";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { course360LaunchCorrectiveSeedAuthor } from "./course360LaunchCorrectiveRegressionFixtures";
let quizIdCounter = 0;
let quizzesStore: any[] = [];
let syntheticDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;
vi.mock("./db", async () => { const { course360LaunchCorrectiveDbExports } = await import("./course360LaunchCorrectiveRegressionFixtures"); return course360LaunchCorrectiveDbExports(() => syntheticDb); });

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
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as TrpcContext["res"],
  };
}

function createAnonContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as TrpcContext["res"],
  };
}

describe("quizMaker publish procedures", () => {
  beforeEach(() => {
    syntheticDb = course360LaunchCorrectiveRegressionDb();
    course360LaunchCorrectiveSeedAuthor(syntheticDb, 1, 1);
    configureCourse360AppCapabilityLedger({ getDb: async () => syntheticDb, accountId: "acct_correctiveSynthetic", livemode: false });
    quizzesStore = syntheticDb.rows(quizzes);
    quizIdCounter = 0;
    quizzesStore.length = 0;
    // Seed a quiz owned by user 1
    quizIdCounter++;
    quizzesStore.push({
      id: 1,
      userId: 1,
      orgId: 1,
      visibility: "published",
      legacyCreatedBy: 1,
      title: "Test Quiz",
      description: "A test",
      instructions: JSON.stringify([{ id: "q1", type: "mcq", stem: "What?", points: 1, data: { choices: [{ id: "c1", text: "A", correct: true }], multiSelect: false } }]),
      legacyPassingScore: 70,
      timeLimitSeconds: null,
      maxAttempts: null,
      legacyShuffleQuestions: false,
      legacyShuffleAnswers: false,
      legacyShowFeedbackImmediately: true,
      showCorrectAnswers: true,
      isPublished: false,
      shareToken: null,
      publishedAt: null,
    });
  });

  describe("publish", () => {
    it("requires authentication", async () => {
      const ctx = createAnonContext();
      const caller = appRouter.createCaller(ctx);
      await expect(caller.quizMaker.publish({ quizId: 1 })).rejects.toThrow();
    });

    it("publishes a quiz and returns a shareToken", async () => {
      // Preserve the legacy 16-character saved credential; new credentials use stronger entropy.
      quizzesStore[0].shareToken = "1234567890abcdef";
      const ctx = createAuthContext(1);
      const caller = appRouter.createCaller(ctx);
      const result = await caller.quizMaker.publish({ quizId: 1 });
      expect(result).toHaveProperty("shareToken");
      expect(typeof result.shareToken).toBe("string");
      expect(result.shareToken.length).toBe(16);
      expect(result.shareUrl).toBe(`https://northwind.course360.app/quiz/${result.shareToken}`);
    });

    it("sets isPublished to true on the quiz", async () => {
      const ctx = createAuthContext(1);
      const caller = appRouter.createCaller(ctx);
      await caller.quizMaker.publish({ quizId: 1 });
      expect(quizzesStore[0].isPublished).toBe(true);
    });

    it("sets publishedAt timestamp", async () => {
      const ctx = createAuthContext(1);
      const caller = appRouter.createCaller(ctx);
      await caller.quizMaker.publish({ quizId: 1 });
      expect(quizzesStore[0].publishedAt).toBeInstanceOf(Date);
    });
  });

  describe("unpublish", () => {
    it("requires authentication", async () => {
      const ctx = createAnonContext();
      const caller = appRouter.createCaller(ctx);
      await expect(caller.quizMaker.unpublish({ quizId: 1 })).rejects.toThrow();
    });

    it("sets isPublished to false", async () => {
      const ctx = createAuthContext(1);
      const caller = appRouter.createCaller(ctx);
      // First publish
      await caller.quizMaker.publish({ quizId: 1 });
      expect(quizzesStore[0].isPublished).toBe(true);
      // Then unpublish
      await caller.quizMaker.unpublish({ quizId: 1 });
      expect(quizzesStore[0].isPublished).toBe(false);
    });
  });

  describe("getPublishedQuiz", () => {
    it("works without authentication (public procedure)", async () => {
      const ctx = createAnonContext();
      const caller = appRouter.createCaller(ctx);
      // Publish first
      quizzesStore[0].isPublished = true;
      quizzesStore[0].shareToken = "testtoken12345678";

      const result = await caller.quizMaker.getPublishedQuiz({ shareToken: "testtoken12345678" });
      expect(result).toHaveProperty("title", "Test Quiz");
      expect(result).toHaveProperty("questions");
      expect(Array.isArray(result.questions)).toBe(true);
    });

    it("returns quiz settings", async () => {
      const ctx = createAnonContext();
      const caller = appRouter.createCaller(ctx);
      quizzesStore[0].isPublished = true;
      quizzesStore[0].shareToken = "testtoken12345678";

      const result = await caller.quizMaker.getPublishedQuiz({ shareToken: "testtoken12345678" });
      expect(result).toHaveProperty("passingScore", 70);
      expect(result).toHaveProperty("shuffleQuestions", false);
      expect(result).toHaveProperty("showCorrectAnswers", true);
    });

    it("does not deliver a published quiz through another organization's learner domain", async () => {
      const ctx = createAnonContext();
      ctx.req = { hostname: "other-school.course360.app", headers: {} } as TrpcContext["req"];
      const caller = appRouter.createCaller(ctx);
      quizzesStore[0].isPublished = true;
      quizzesStore[0].shareToken = "testtoken12345678";

      await expect(caller.quizMaker.getPublishedQuiz({ shareToken: "testtoken12345678" }))
        .rejects.toThrow("Quiz not found or not published");
    });

    it("rejects empty shareToken", async () => {
      const ctx = createAnonContext();
      const caller = appRouter.createCaller(ctx);
      await expect(caller.quizMaker.getPublishedQuiz({ shareToken: "" })).rejects.toThrow();
    });
  });

  describe("getPublishStatus", () => {
    it("requires authentication", async () => {
      const ctx = createAnonContext();
      const caller = appRouter.createCaller(ctx);
      await expect(caller.quizMaker.getPublishStatus({ quizId: 1 })).rejects.toThrow();
    });

    it("returns publish status for authenticated user", async () => {
      const ctx = createAuthContext(1);
      const caller = appRouter.createCaller(ctx);
      const result = await caller.quizMaker.getPublishStatus({ quizId: 1 });
      expect(result).toHaveProperty("isPublished", false);
      expect(result).toHaveProperty("shareToken", null);
      expect(result).toHaveProperty("publishedAt", null);
    });
  });
});
