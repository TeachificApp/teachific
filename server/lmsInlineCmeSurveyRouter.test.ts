import { afterEach, describe, beforeEach, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { lmsCourses, lmsEnrollments, lmsInlineQuizAttempts, lmsInlineQuizResponses, lmsLessons, organizations } from "../drizzle/schema";
import { resetInlineLessonQuizSchemaAssuranceForTests } from "./lib/ensureInlineLessonQuizSchema";

const mockState = vi.hoisted(() => ({
  db: null as any,
  activeOrgId: 1,
}));

vi.mock("./db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./db")>();
  return {
    ...actual,
    getDb: vi.fn(async () => mockState.db),
    getOrgIdForUserWithFallback: vi.fn(async () => mockState.activeOrgId),
  };
});

const { lmsLearnerRouter } = await import("./routers/lmsRouter");

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createContext(): TrpcContext {
  const user: AuthenticatedUser = {
    id: 44,
    openId: "inline-cme-test-user",
    email: "learner@example.test",
    name: "Learner",
    loginMethod: "test",
    role: "member",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  return { user, req: {} as TrpcContext["req"], res: {} as TrpcContext["res"] };
}

function lessonSurveyBlocks() {
  return JSON.stringify([{
    id: "feedback-block",
    type: "lesson_quiz",
    data: {
      isSurvey: true,
      requireSurveyCompletion: true,
      questions: [{ id: "recommend", type: "survey_choice", question: "Recommend this course?", surveyRequired: true, options: ["Yes", "No"] }],
    },
  }]);
}

function lessonGradedQuizBlocks() {
  return JSON.stringify([{
    id: "knowledge-check",
    type: "lesson_quiz",
    data: {
      requirePassToComplete: true,
      passingScore: 70,
      questions: [{ id: "q1", type: "mcq", question: "Which answer is correct?", options: ["Correct", "Incorrect"], correctAnswer: 0 }],
    },
  }]);
}

function createDb({
  activeOrg = 1,
  cmeEnabled = true,
  completedAttempts = [] as string[],
  contentBlocks = lessonSurveyBlocks(),
  savedAttempt = null as { id: number; passed: boolean; score: number; submittedAt?: Date } | null,
  savedResponses = [] as Array<{ questionKey: string; questionType: string; answerValue: string | null }>,
} = {}) {
  const writes: Array<{ table: unknown; values: unknown }> = [];
  const recordWrite = (table: unknown, values: unknown) => { writes.push({ table, values }); };
  const db = {
    execute: async () => [],
    select: () => ({
      from: (table: unknown) => ({
      innerJoin: () => ({ where: () => ({ limit: async () => [{ id: 14, orgId: 1, courseId: 7, userId: 44, status: "active", enrollmentType: "full" }] }) }),
        where: () => ({
          limit: async () => {
            if (table === lmsCourses) return [{ id: 7, orgId: 1 }];
            if (table === organizations) return [{ cmeEnabled }];
            if (table === lmsEnrollments) return [{ id: 14, orgId: 1, courseId: 7 }];
            if (table === lmsLessons) return [{ id: 21, orgId: 1, courseId: 7, sectionId: null, lessonStatus: "published", contentBlocks }];
            return [];
          },
        }),
      }),
    }),
    transaction: async (callback: (tx: any) => Promise<unknown>) => callback({
      insert: (table: unknown) => ({
        values: (values: unknown) => {
          recordWrite(table, values);
          return table === lmsInlineQuizAttempts
            ? { $returningId: async () => [{ id: 91 }] }
            : Promise.resolve(undefined);
        },
      }),
    }),
  };
  // The completion guard uses a non-limited attempt query; specialize it without
  // weakening the submission-path mocks above.
  (db.select as any) = () => ({
    from: (table: unknown) => ({
      innerJoin: () => ({ where: () => ({ limit: async () => [{ id: 14, orgId: 1, courseId: 7, userId: 44, status: "active", enrollmentType: "full" }] }) }),
      where: () => ({
        limit: async () => {
          if (table === lmsCourses) return [{ id: 7, orgId: 1 }];
          if (table === organizations) return [{ cmeEnabled }];
          if (table === lmsEnrollments) return [{ id: 14, orgId: 1, courseId: 7 }];
          if (table === lmsLessons) return [{ id: 21, orgId: 1, courseId: 7, sectionId: null, lessonStatus: "published", contentBlocks }];
          return [];
        },
        then: undefined,
      }),
    }),
  });
  // Drizzle queries are awaitable after where() when no .limit() is used.
  const originalSelect = db.select;
  (db.select as any) = () => ({
    from: (table: unknown) => ({
      innerJoin: () => ({ where: () => ({ limit: async () => [{ id: 14, orgId: 1, courseId: 7, userId: 44, status: "active", enrollmentType: "full" }] }) }),
      where: () => {
        const result: any = {
          limit: async () => {
            if (table === lmsCourses) return [{ id: 7, orgId: 1 }];
            if (table === organizations) return [{ cmeEnabled }];
            if (table === lmsEnrollments) return [{ id: 14, orgId: 1, courseId: 7 }];
            if (table === lmsLessons) return [{ id: 21, orgId: 1, courseId: 7, sectionId: null, lessonStatus: "published", contentBlocks }];
            return [];
          },
        };
        if (table === lmsInlineQuizAttempts) {
          const rows = completedAttempts.map((quizBlockId) => ({ quizBlockId }));
          result.then = (resolve: (value: unknown) => unknown) => Promise.resolve(rows).then(resolve);
          result.orderBy = () => ({
            limit: async () => savedAttempt ? [savedAttempt] : [],
          });
        }
        if (table === lmsInlineQuizResponses) {
          result.then = (resolve: (value: unknown) => unknown) => Promise.resolve(savedResponses).then(resolve);
        }
        return result;
      },
    }),
  });
  return { db, writes, activeOrg };
}

describe("Course360 inline CME survey learner procedures", () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    mockState.activeOrgId = 1;
    mockState.db = null;
    resetInlineLessonQuizSchemaAssuranceForTests();
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => consoleErrorSpy.mockRestore());

  it("rejects an inline survey submission when the authenticated learner's active organization differs from the course", async () => {
    const fixture = createDb();
    mockState.db = fixture.db;
    mockState.activeOrgId = 2;
    const caller = lmsLearnerRouter.createCaller(createContext());
    await expect(caller.submitInlineLessonQuiz({
      courseSlug: "course-a", lessonId: 21, quizBlockId: "feedback-block",
      responses: [{ questionKey: "recommend", answerValue: "Yes" }],
    })).rejects.toMatchObject({ message: "This course is not available in the active organization" });
    expect(fixture.writes).toEqual([]);
  });

  it("accepts an authorized active-organization learner survey and persists only server-owned snapshots with organization ownership", async () => {
    const fixture = createDb();
    mockState.db = fixture.db;
    const caller = lmsLearnerRouter.createCaller(createContext());
    const result = await caller.submitInlineLessonQuiz({
      courseSlug: "course-a", lessonId: 21, quizBlockId: "feedback-block",
      responses: [{ questionKey: "recommend", answerValue: "Yes" }],
    });
    expect(result).toMatchObject({ attemptId: 91, passed: true, requiresSurveyCompletion: true, surveyCompleted: true });
    expect(fixture.writes).toEqual([
      expect.objectContaining({ table: lmsInlineQuizAttempts, values: expect.objectContaining({ orgId: 1, userId: 44, enrollmentId: 14, courseId: 7, lessonId: 21, quizBlockId: "feedback-block" }) }),
      expect.objectContaining({ table: lmsInlineQuizResponses, values: [expect.objectContaining({ orgId: 1, attemptId: 91, questionKey: "recommend", questionText: "Recommend this course?", questionType: "survey_choice", answerValue: "Yes" })] }),
    ]);
  });

  it("returns a safe retry message without writing an attempt when mixed-version schema assurance fails", async () => {
    const fixture = createDb();
    fixture.db.execute = vi.fn(async () => {
      throw new Error("table is unavailable during migration");
    });
    mockState.db = fixture.db;
    const caller = lmsLearnerRouter.createCaller(createContext());

    await expect(caller.submitInlineLessonQuiz({
      courseSlug: "course-a", lessonId: 21, quizBlockId: "feedback-block",
      responses: [{ questionKey: "recommend", answerValue: "Yes" }],
    })).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      message: "Lesson survey storage is temporarily unavailable. Please try again shortly.",
    });
    expect(fixture.writes).toEqual([]);
  });

  it("rejects direct lesson completion when an enabled CME survey has no completed authorized attempt", async () => {
    const fixture = createDb();
    mockState.db = fixture.db;
    const caller = lmsLearnerRouter.createCaller(createContext());
    await expect(caller.markLessonComplete({ courseSlug: "course-a", lessonId: 21 }))
      .rejects.toMatchObject({ message: "Complete each required lesson assessment and CME survey before course completion or a new certificate." });
  });

  it("rejects direct lesson completion when an active-organization graded inline quiz has not passed", async () => {
    const fixture = createDb({ cmeEnabled: false, contentBlocks: lessonGradedQuizBlocks() });
    mockState.db = fixture.db;
    const caller = lmsLearnerRouter.createCaller(createContext());
    await expect(caller.markLessonComplete({ courseSlug: "course-a", lessonId: 21 }))
      .rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
        message: "Complete each required lesson assessment and CME survey before course completion or a new certificate.",
      });
  });

  it("restores only the current learner's active-organization answers for the exact inline quiz block", async () => {
    const fixture = createDb({
      savedAttempt: { id: 91, passed: true, score: 0, submittedAt: new Date("2026-09-17T00:00:00.000Z") },
      savedResponses: [{ questionKey: "recommend", questionType: "survey_choice", answerValue: "Yes" }],
    });
    mockState.db = fixture.db;
    const caller = lmsLearnerRouter.createCaller(createContext());

    await expect(caller.getInlineLessonQuizAttempt({
      courseSlug: "course-a", lessonId: 21, quizBlockId: "feedback-block",
    })).resolves.toEqual({
      attempt: expect.objectContaining({ id: 91, passed: true, score: 0 }),
      feedback: [{ questionKey: "recommend" }],
      responses: [{ questionKey: "recommend", questionType: "survey_choice", answerValue: "Yes" }],
    });
  });

  it("does not disclose a saved inline quiz attempt across active organizations", async () => {
    const fixture = createDb({ savedAttempt: { id: 91, passed: true, score: 0 } });
    mockState.db = fixture.db;
    mockState.activeOrgId = 2;
    const caller = lmsLearnerRouter.createCaller(createContext());

    await expect(caller.getInlineLessonQuizAttempt({
      courseSlug: "course-a", lessonId: 21, quizBlockId: "feedback-block",
    })).rejects.toMatchObject({ message: "This course is not available in the active organization" });
  });
});
