import { z } from "zod";
import { router, protectedProcedure, publicProcedure } from "./_core/trpc";
import { getDb } from "./db";
import { requireSelectedQuizLearnerSchool } from "./lib/quizLearnerSelectedSchoolRuntime";
import { randomBytes } from "node:crypto";
import { course360LaunchCorrectiveQuestionBankReview } from "./lib/course360LaunchCorrectiveQuestionBank";
import { requireCourse360AppCapability, requireCourse360AppOrganization } from "./lib/course360AppCapabilities";
import { nativeQuizSaveFields, readNativeQuizConfig, nativeQuizPlayerSettings, nativeQuizRevision, redactNativeQuizQuestions } from "./lib/quizNativeConfigRuntime";
import { TRPCError } from "@trpc/server";
import { quizzes, quizQuestions, quizAnswerChoices, organizations, orgMembers, orgSubscriptions, quizAttempts, quizBanks, quizBankFolders, quizBankQuestions, quizBankTags, quizQuestionTags, quizWidgetLaunches, lmsQuizzes, lmsCourses } from "../drizzle/schema";
import { eq, and, asc, desc, gt, inArray, isNull, sql } from "drizzle-orm";
import { invokeLLM } from "./_core/llm";
import { fetchPublicSourceText } from "./lib/publicSourceUrl";
import { canUseMockExamSubscription } from "./lib/mockExamEntitlement";
import { validateImageLabelingQuestions } from "./lib/imageLabelingQuestion";
import { validateImageComparisonQuestions } from "./lib/imageComparisonQuestion";
import { getOrgBaseUrl, getOrgQuizUrl } from "./lib/orgUrl";
import { assertPublicQuizDeliveryHost } from "./lib/publicQuizDeliveryScope";
import { gradeQuizQuestion, scoreNativeQuizAttempt } from "../shared/quizScoring";
import { validateQuizQuestionDependencies } from "../shared/quizQuestionDependency";
import { course360QuizStructureError, replaceCourse360QuizText } from "./lib/course360QuizTextReplacement";
import {
  buildQuizWidgetEmbed,
  createQuizWidgetToken,
  DEFAULT_QUIZ_WIDGET_EXPIRY_DAYS,
  hashQuizWidgetToken,
  MAX_QUIZ_WIDGET_EXPIRY_DAYS,
} from "./lib/quizWidgetLaunch";

type QuizMakerContext = { user: { id: number; role: string } };
type PublicQuizContext = { user?: { id: number; role: string } | null };

/** A public share credential may open published or unlisted quizzes, never private or retired content. */
function isPublicQuizDeliveryVisible(quiz: { visibility?: string | null }) {
  return !["draft", "private", "archived"].includes(quiz.visibility ?? "published");
}

async function getMockExamAvailability(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  orgId: number,
) {
  const [subscription] = await db
    .select()
    .from(orgSubscriptions)
    .where(eq(orgSubscriptions.orgId, orgId))
    .limit(1);
  if (!subscription) return { plan: "free", canUseMockExams: false };
  return {
    plan: subscription.plan,
    canUseMockExams: canUseMockExamSubscription(subscription.plan, subscription.status, subscription ?? null),
  };
}

async function resolveQuizMakerOrg(ctx: QuizMakerContext) {
  return (await requireCourse360AppCapability(ctx.user.id, "quiz_creator", "web")).orgId;
}

/** Resolve the active organization that owns a public QuizMaker delivery. */
async function getPublicQuizOrganization(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  orgId: number | null | undefined,
) {
  if (!orgId || orgId < 1) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Quiz not found or not published" });
  }
  const [organization] = await db.select({
    id: organizations.id,
    slug: organizations.slug,
    customDomain: organizations.customDomain,
    domainVerificationStatus: organizations.domainVerificationStatus,
  }).from(organizations).where(and(
    eq(organizations.id, orgId),
    eq(organizations.isActive, true),
  )).limit(1);
  if (!organization) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Quiz not found or not published" });
  }
  return organization;
}

async function requireMockExamPlan(ctx: QuizMakerContext, quizOrgId: number) {
  const activeOrgId = await resolveQuizMakerOrg(ctx);
  if (activeOrgId !== quizOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "Switch to the quiz school before changing mock-exam settings." });
  const db = (await getDb())!;
  const availability = await getMockExamAvailability(db, quizOrgId);
  if (!availability.canUseMockExams) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Mock exams are available on Pro and Enterprise plans. Upgrade this organization to enable mock-exam delivery.",
    });
  }
  return { db, activeOrgId, availability };
}

/** Ordinary authoring never adopts, rehomes or exposes unscoped legacy raw records. */
async function requireQuizMakerAccess(ctx: QuizMakerContext, quizId: number) {
  const orgId = await resolveQuizMakerOrg(ctx);
  const db = (await getDb())!;
  const [quiz] = await db.select().from(quizzes).where(and(eq(quizzes.id, quizId), eq(quizzes.orgId, orgId))).limit(1);
  if (!quiz || !quiz.orgId || quiz.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Quiz is not owned by the explicitly selected school. Legacy unscoped records require a separate reviewed recovery workflow." });
  return quiz;
}

async function requireQuizMakerQuestionAccess(ctx: QuizMakerContext, questionId: number) {
  const db = (await getDb())!;
  const [question] = await db.select({ id: quizQuestions.id, quizId: quizQuestions.quizId })
    .from(quizQuestions).where(eq(quizQuestions.id, questionId)).limit(1);
  if (!question) throw new TRPCError({ code: "NOT_FOUND", message: "Question not found" });
  await requireQuizMakerAccess(ctx, question.quizId);
  return question;
}

async function requireQuizMakerChoiceAccess(ctx: QuizMakerContext, choiceId: number) {
  const db = (await getDb())!;
  const [choice] = await db.select({ id: quizAnswerChoices.id, questionId: quizAnswerChoices.questionId })
    .from(quizAnswerChoices).where(eq(quizAnswerChoices.id, choiceId)).limit(1);
  if (!choice) throw new TRPCError({ code: "NOT_FOUND", message: "Answer choice not found" });
  await requireQuizMakerQuestionAccess(ctx, choice.questionId);
  return choice;
}

async function resolveWidgetQuiz(ctx: PublicQuizContext, rawToken: string) {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in to access this embedded quiz." });
  }
  const db = (await getDb())!;
  const [launch] = await db.select({
    orgId: quizWidgetLaunches.orgId,
    quizId: quizWidgetLaunches.quizId,
  }).from(quizWidgetLaunches).where(and(
    eq(quizWidgetLaunches.tokenHash, hashQuizWidgetToken(rawToken)),
    eq(quizWidgetLaunches.isActive, true),
    isNull(quizWidgetLaunches.revokedAt),
    gt(quizWidgetLaunches.expiresAt, new Date()),
  )).limit(1);
  if (!launch) {
    throw new TRPCError({ code: "NOT_FOUND", message: "This quiz widget is unavailable." });
  }
  const activeOrgId = await requireSelectedQuizLearnerSchool(ctx.user.id);
  if (!activeOrgId || activeOrgId !== launch.orgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This quiz widget is not available in the active organization." });
  }
  const [quiz] = await db.select().from(quizzes).where(and(
    eq(quizzes.id, launch.quizId),
    eq(quizzes.orgId, launch.orgId),
    eq(quizzes.isPublished, true),
  )).limit(1);
  const visibility = (quiz as any)?.visibility ?? "published";
  if (!quiz || visibility === "archived" || visibility === "draft") {
    throw new TRPCError({ code: "NOT_FOUND", message: "This quiz widget is unavailable." });
  }
  return { db, quiz, launch };
}

function buildVisualQuizConfig(quiz: typeof quizzes.$inferSelect, mockExamEnabled: boolean) {
  const config = readNativeQuizConfig(quiz);
  return { ...config, meta: { ...config.meta, mockExamEnabled } };
}

type SerializedQuizQuestion = {
  id?: string;
  type?: string;
  stem?: string;
  stemHtml?: string;
  image?: { url?: string; alt?: string } | null;
  video?: { url?: string } | null;
  explanation?: string;
  explanationHtml?: string;
  points?: number;
  lockAnswerOrder?: boolean;
  data?: Record<string, any>;
};

function mapQuestionBankType(question: SerializedQuizQuestion): NonNullable<typeof quizBankQuestions.$inferInsert["questionType"]> {
  const type = question.type;
  const data = question.data ?? {};
  if (type === "mcq") return data.multiSelect ? "ms" : "mc";
  if (type === "image_choice") return data.multiSelect ? "ms" : "mc";
  if (type === "tf") return "tf";
  if (type === "matching") return "matching";
  if (type === "hotspot") return "hotspot";
  if (type === "ordering") return "sequence";
  if (type === "drag_drop") return "puzzle";
  if (type === "numeric") return "numeric";
  if (type === "short_answer" || type === "essay" || type === "fill_blank" || type === "drag_words" || type === "dropdown") return "short_answer";
  return "info_slide";
}

function quizMakerChoicesForBank(question: SerializedQuizQuestion) {
  const data = question.data ?? {};
  if (question.type === "mcq") {
    return (data.choices ?? []).map((choice: any, index: number) => ({
      choiceText: choice.text ?? "",
      mediaType: choice.imageUrl ? "image" as const : "none" as const,
      mediaUrl: choice.imageUrl || undefined,
      isCorrect: Boolean(choice.correct),
      sortOrder: index,
    }));
  }
  if (question.type === "image_choice") {
    return (data.choices ?? []).map((choice: any, index: number) => ({
      choiceText: choice.label ?? "",
      mediaType: choice.imageUrl ? "image" as const : "none" as const,
      mediaUrl: choice.imageUrl || undefined,
      isCorrect: Boolean(choice.correct),
      sortOrder: index,
    }));
  }
  if (question.type === "tf") {
    return [
      { choiceText: "True", mediaType: "none" as const, isCorrect: data.correct === true, sortOrder: 0 },
      { choiceText: "False", mediaType: "none" as const, isCorrect: data.correct === false, sortOrder: 1 },
    ];
  }
  if (question.type === "matching") {
    return [
      ...(data.pairs ?? []).flatMap((pair: any, index: number) => [
        { choiceText: pair.premise ?? "", mediaType: pair.premiseImageUrl ? "image" as const : "none" as const, mediaUrl: pair.premiseImageUrl || undefined, isCorrect: true, sortOrder: index * 2, matchPairId: pair.id, matchSide: "left" as const },
        { choiceText: pair.response ?? "", mediaType: pair.responseImageUrl ? "image" as const : "none" as const, mediaUrl: pair.responseImageUrl || undefined, isCorrect: true, sortOrder: index * 2 + 1, matchPairId: pair.id, matchSide: "right" as const },
      ]),
      ...(data.extraDistractors ?? []).map((text: string, index: number) => ({ choiceText: text, mediaType: "none" as const, isCorrect: false, sortOrder: (data.pairs?.length ?? 0) * 2 + index, matchSide: "right" as const })),
    ];
  }
  if (question.type === "ordering") {
    return (data.items ?? []).map((item: any, index: number) => ({
      choiceText: item.text ?? "",
      mediaType: item.imageUrl ? "image" as const : "none" as const,
      mediaUrl: item.imageUrl || undefined,
      isCorrect: true,
      sortOrder: index,
    }));
  }
  return [];
}

// ─── QuizMaker Web Editor Router ─────────────────────────────────────────────
// Full CRUD for standalone quizzes owned by a user (userId-based, not org-based)

export const quizMakerRouter = router({
  // ── Quiz CRUD ──────────────────────────────────────────────────────────────

  /** Course lesson records remain a distinct school-owned source, not native QuizMaker grading. */
  listSchoolLessonQuizzes: protectedProcedure.query(async ({ ctx }) => {
    const orgId = await resolveQuizMakerOrg(ctx), db = (await getDb())!;
    return db.select({ id: lmsQuizzes.id, title: lmsQuizzes.title, courseId: lmsQuizzes.courseId, courseTitle: lmsCourses.title, passingScore: lmsQuizzes.passingScore }).from(lmsQuizzes).innerJoin(lmsCourses, and(eq(lmsQuizzes.courseId, lmsCourses.id), eq(lmsCourses.orgId, orgId))).where(eq(lmsQuizzes.orgId, orgId));
  }),
  /** List all quizzes owned by the current user */
  listQuizzes: protectedProcedure.query(async ({ ctx }) => {
    const db = (await getDb())!;
    const orgId = await resolveQuizMakerOrg(ctx);
    const rows = await db
      .select()
      .from(quizzes)
      .where(eq(quizzes.orgId, orgId))
      .orderBy(desc(quizzes.updatedAt));
    return rows;
  }),

  /** Get a single quiz with all its questions and answer choices */
  getQuiz: protectedProcedure
    .input(z.object({ quizId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      const mockExamAvailability = await getMockExamAvailability(db, quiz.orgId);

      const questions = await db
        .select()
        .from(quizQuestions)
        .where(eq(quizQuestions.quizId, input.quizId))
        .orderBy(asc(quizQuestions.sortOrder));

      const questionIds = questions.map((q: any) => q.id);
      let choices: any[] = [];
      if (questionIds.length > 0) {
        const allChoices = await db.select().from(quizAnswerChoices);
        choices = allChoices.filter((c: any) => questionIds.includes(c.questionId));
      }

      const choicesByQuestion: Record<number, any[]> = {};
      for (const c of choices) {
        if (!choicesByQuestion[c.questionId]) choicesByQuestion[c.questionId] = [];
        choicesByQuestion[c.questionId].push(c);
      }

      return {
        ...quiz,
        mockExamEntitlement: mockExamAvailability.canUseMockExams,
        builderConfig: buildVisualQuizConfig(
          quiz,
          Boolean(quiz.mockExamEnabled && mockExamAvailability.canUseMockExams),
        ),
        questions: questions.map((q: any) => ({
          ...q,
          choices: (choicesByQuestion[q.id] || []).sort((a: any, b: any) => a.sortOrder - b.sortOrder),
        })),
      };
    }),

  /** Create a new quiz */
  createQuiz: protectedProcedure
    .input(
      z.object({
        title: z.string().min(1).max(500),
        description: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const orgId = await resolveQuizMakerOrg(ctx);
      const [result] = await db.insert(quizzes).values({
        title: input.title,
        description: input.description || null,
        orgId,
        legacyCreatedBy: ctx.user.id,
        userId: ctx.user.id,
        legacyPassingScore: 70,
        passScorePercent: 70,
        legacyShuffleQuestions: false,
        legacyShuffleAnswers: false,
        legacyShowFeedbackImmediately: true,
        showCorrectAnswers: true,
        isPublished: false,
      });
      return { id: result.insertId };
    }),

  /** Update quiz settings */
  updateQuiz: protectedProcedure
    .input(
      z.object({
        quizId: z.number(),
        title: z.string().min(1).max(500).optional(),
        description: z.string().optional(),
        instructions: z.string().optional(),
        passingScore: z.number().min(0).max(100).optional(),
        timeLimit: z.number().nullable().optional(),
        maxAttempts: z.number().nullable().optional(),
        shuffleQuestions: z.boolean().optional(),
        shuffleAnswers: z.boolean().optional(),
        showFeedbackImmediately: z.boolean().optional(),
        showCorrectAnswers: z.boolean().optional(),
        mockExamEnabled: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const { quizId, ...data } = input;
      const quiz = await requireQuizMakerAccess(ctx, quizId);

      const updateData: any = {};
      if (data.title !== undefined) updateData.title = data.title;
      if (data.description !== undefined) updateData.description = data.description;
      if (data.instructions !== undefined) updateData.instructions = data.instructions;
      if (data.passingScore !== undefined) { updateData.legacyPassingScore = data.passingScore; updateData.passScorePercent = Math.round(data.passingScore); }
      if (data.timeLimit !== undefined) { updateData.timeLimitSeconds = data.timeLimit; }
      if (data.maxAttempts !== undefined) updateData.maxAttempts = data.maxAttempts;
      if (data.shuffleQuestions !== undefined) { updateData.legacyShuffleQuestions = data.shuffleQuestions; updateData.randomizeQuestions = data.shuffleQuestions; }
      if (data.shuffleAnswers !== undefined) { updateData.legacyShuffleAnswers = data.shuffleAnswers; updateData.randomizeAnswers = data.shuffleAnswers; }
      if (data.showFeedbackImmediately !== undefined) { updateData.legacyShowFeedbackImmediately = data.showFeedbackImmediately; updateData.feedbackMode = data.showFeedbackImmediately ? "immediate" : "end"; }
      if (data.showCorrectAnswers !== undefined) updateData.showCorrectAnswers = data.showCorrectAnswers;
      if (data.mockExamEnabled !== undefined) {
        if (data.mockExamEnabled) await requireMockExamPlan(ctx, quiz.orgId);
        updateData.mockExamEnabled = data.mockExamEnabled;
      }

      if (Object.keys(updateData).length > 0) {
        const config = readNativeQuizConfig(quiz);
        const meta = { ...config.meta, ...data, timeLimit: data.timeLimit === undefined ? config.meta.timeLimit : data.timeLimit == null ? null : data.timeLimit / 60, showFeedback: data.showFeedbackImmediately === undefined ? config.meta.showFeedback : data.showFeedbackImmediately ? "immediate" : "deferred" };
        let nativeQuestions = config.questions;
        if (data.instructions !== undefined) { try { const parsed = JSON.parse(data.instructions); if (Array.isArray(parsed)) nativeQuestions = parsed; } catch { /* Raw legacy instructions are retained below. */ } }
        const fields = nativeQuizSaveFields({ title: data.title ?? quiz.title, description: data.description ?? quiz.description ?? "", questionsJson: JSON.stringify(nativeQuestions), settingsJson: JSON.stringify(meta) }, quiz);
        await db.update(quizzes).set({ ...fields, ...updateData }).where(and(eq(quizzes.id, quizId), eq(quizzes.orgId, quiz.orgId)));
      }
      return { success: true };
    }),

  /** Delete a quiz and all its questions/choices */
  deleteQuiz: protectedProcedure
    .input(z.object({ quizId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerAccess(ctx, input.quizId);

      const questions = await db.select().from(quizQuestions).where(eq(quizQuestions.quizId, input.quizId));
      for (const q of questions) {
        await db.delete(quizAnswerChoices).where(eq(quizAnswerChoices.questionId, q.id));
      }
      await db.delete(quizQuestions).where(eq(quizQuestions.quizId, input.quizId));
      await db.delete(quizzes).where(eq(quizzes.id, input.quizId));
      return { success: true };
    }),

  // ── Question CRUD ──────────────────────────────────────────────────────────

  /** Add a question to a quiz */
  addQuestion: protectedProcedure
    .input(
      z.object({
        quizId: z.number(),
        questionType: z.enum([
          "multiple_choice", "true_false", "short_answer", "long_answer",
          "matching", "multiple_select", "hotspot", "ordering",
          "fill_blank", "numeric", "rating_scale",
        ]),
        questionText: z.string().default("New Question"),
        points: z.number().default(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerAccess(ctx, input.quizId);

      const existing = await db
        .select()
        .from(quizQuestions)
        .where(eq(quizQuestions.quizId, input.quizId));
      const nextOrder = existing.length;

      const [result] = await db.insert(quizQuestions).values({
        quizId: input.quizId,
        sortOrder: nextOrder,
        questionType: input.questionType,
        questionText: input.questionText,
        points: input.points,
      });

      const qId = result.insertId;
      if (input.questionType === "multiple_choice") {
        await db.insert(quizAnswerChoices).values([
          { questionId: qId, sortOrder: 0, choiceText: "Option A", isCorrect: true },
          { questionId: qId, sortOrder: 1, choiceText: "Option B", isCorrect: false },
          { questionId: qId, sortOrder: 2, choiceText: "Option C", isCorrect: false },
          { questionId: qId, sortOrder: 3, choiceText: "Option D", isCorrect: false },
        ]);
      } else if (input.questionType === "true_false") {
        await db.insert(quizAnswerChoices).values([
          { questionId: qId, sortOrder: 0, choiceText: "True", isCorrect: true },
          { questionId: qId, sortOrder: 1, choiceText: "False", isCorrect: false },
        ]);
      } else if (input.questionType === "multiple_select") {
        await db.insert(quizAnswerChoices).values([
          { questionId: qId, sortOrder: 0, choiceText: "Option A", isCorrect: true },
          { questionId: qId, sortOrder: 1, choiceText: "Option B", isCorrect: true },
          { questionId: qId, sortOrder: 2, choiceText: "Option C", isCorrect: false },
          { questionId: qId, sortOrder: 3, choiceText: "Option D", isCorrect: false },
        ]);
      }

      return { id: qId };
    }),

  /** Update a question */
  updateQuestion: protectedProcedure
    .input(
      z.object({
        questionId: z.number(),
        questionText: z.string().optional(),
        questionType: z.enum([
          "multiple_choice", "true_false", "short_answer", "long_answer",
          "matching", "multiple_select", "hotspot", "ordering",
          "fill_blank", "numeric", "rating_scale",
        ]).optional(),
        points: z.number().optional(),
        explanation: z.string().nullable().optional(),
        imageUrl: z.string().nullable().optional(),
        orderingItemsJson: z.string().nullable().optional(),
        fillBlankAnswersJson: z.string().nullable().optional(),
        numericAnswer: z.number().nullable().optional(),
        numericTolerance: z.number().nullable().optional(),
        ratingMin: z.number().optional(),
        ratingMax: z.number().optional(),
        ratingLabelsJson: z.string().nullable().optional(),
        branchOnCorrect: z.number().nullable().optional(),
        branchOnIncorrect: z.number().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerQuestionAccess(ctx, input.questionId);
      const { questionId, ...data } = input;
      const updateData: any = {};
      for (const [key, val] of Object.entries(data)) {
        if (val !== undefined) updateData[key] = val;
      }
      if (Object.keys(updateData).length > 0) {
        await db.update(quizQuestions).set(updateData).where(eq(quizQuestions.id, questionId));
      }
      return { success: true };
    }),

  /** Delete a question and its choices */
  deleteQuestion: protectedProcedure
    .input(z.object({ questionId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerQuestionAccess(ctx, input.questionId);
      await db.delete(quizAnswerChoices).where(eq(quizAnswerChoices.questionId, input.questionId));
      await db.delete(quizQuestions).where(eq(quizQuestions.id, input.questionId));
      return { success: true };
    }),

  /** Reorder questions */
  reorderQuestions: protectedProcedure
    .input(
      z.object({
        quizId: z.number(),
        questionIds: z.array(z.number()),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerAccess(ctx, input.quizId);
      const ownedQuestions = await db.select({ id: quizQuestions.id }).from(quizQuestions)
        .where(eq(quizQuestions.quizId, input.quizId));
      if (ownedQuestions.length !== input.questionIds.length || ownedQuestions.some((question) => !input.questionIds.includes(question.id))) {
        throw new TRPCError({ code: "FORBIDDEN", message: "All reordered questions must belong to this quiz" });
      }
      for (let i = 0; i < input.questionIds.length; i++) {
        await db
          .update(quizQuestions)
          .set({ sortOrder: i })
          .where(eq(quizQuestions.id, input.questionIds[i]));
      }
      return { success: true };
    }),

  // ── Answer Choice CRUD ─────────────────────────────────────────────────────

  /** Add a choice to a question */
  addChoice: protectedProcedure
    .input(
      z.object({
        questionId: z.number(),
        choiceText: z.string().default("New Option"),
        isCorrect: z.boolean().default(false),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerQuestionAccess(ctx, input.questionId);
      const existing = await db
        .select()
        .from(quizAnswerChoices)
        .where(eq(quizAnswerChoices.questionId, input.questionId));
      const nextOrder = existing.length;
      const [result] = await db.insert(quizAnswerChoices).values({
        questionId: input.questionId,
        sortOrder: nextOrder,
        choiceText: input.choiceText,
        isCorrect: input.isCorrect,
      });
      return { id: result.insertId };
    }),

  /** Update a choice */
  updateChoice: protectedProcedure
    .input(
      z.object({
        choiceId: z.number(),
        choiceText: z.string().optional(),
        isCorrect: z.boolean().optional(),
        matchTarget: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerChoiceAccess(ctx, input.choiceId);
      const { choiceId, ...data } = input;
      const updateData: any = {};
      for (const [key, val] of Object.entries(data)) {
        if (val !== undefined) updateData[key] = val;
      }
      if (Object.keys(updateData).length > 0) {
        await db.update(quizAnswerChoices).set(updateData).where(eq(quizAnswerChoices.id, choiceId));
      }
      return { success: true };
    }),

  /** Delete a choice */
  deleteChoice: protectedProcedure
    .input(z.object({ choiceId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerChoiceAccess(ctx, input.choiceId);
      await db.delete(quizAnswerChoices).where(eq(quizAnswerChoices.id, input.choiceId));
      return { success: true };
    }),

  // ── Bulk Save (for web editor local-to-cloud sync) ─────────────────────────

  /** Save entire quiz from local editor to cloud (create or update) */
  saveQuiz: protectedProcedure
    .input(
      z.object({
        quizId: z.number().optional(), // if provided, update existing
        title: z.string().min(1).max(500),
        description: z.string().optional(),
        questionsJson: z.string(), // JSON string of the full questions array
        settingsJson: z.string().optional(), // JSON string of quiz meta/settings
        expectedRevision: z.number().int().nonnegative().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const imageLabelingValidation = validateImageLabelingQuestions(input.questionsJson);
      if (imageLabelingValidation) throw new TRPCError({ code: "BAD_REQUEST", message: imageLabelingValidation });
      const imageComparisonValidation = validateImageComparisonQuestions(input.questionsJson);
      if (imageComparisonValidation) throw new TRPCError({ code: "BAD_REQUEST", message: imageComparisonValidation });
      const dependencyValidation = validateQuizQuestionDependencies(input.questionsJson);
      if (dependencyValidation) throw new TRPCError({ code: "BAD_REQUEST", message: dependencyValidation });
      const previous = input.quizId ? await requireQuizMakerAccess(ctx, input.quizId) : null;
      const orgId = previous?.orgId ?? await resolveQuizMakerOrg(ctx);
      const fields = nativeQuizSaveFields(input, previous);
      if (fields.mockExamEnabled) await requireMockExamPlan(ctx, orgId);
      if (previous) {
        if (input.expectedRevision !== undefined && input.expectedRevision !== nativeQuizRevision(previous)) throw new TRPCError({ code: "CONFLICT", message: "A newer quiz revision exists. Recover your local draft or reopen before saving." });
        const result = await db.update(quizzes).set(fields).where(and(eq(quizzes.id, previous.id), eq(quizzes.orgId, orgId), sql`COALESCE(JSON_EXTRACT(${quizzes.themeConfig}, '$.course360QuizNativeV1.revision'), 0) = ${nativeQuizRevision(previous)}`));
        const header = Array.isArray(result) ? result[0] : result;
        if ((header as any)?.affectedRows === 0) throw new TRPCError({ code: "CONFLICT", message: "The quiz changed while saving. Your local draft is retained." });
        return { id: previous.id, revision: nativeQuizRevision(previous) + 1 };
      }
      const [result] = await db.insert(quizzes).values({ ...fields, orgId, legacyCreatedBy: ctx.user.id, userId: ctx.user.id, isPublished: false });
      return { id: result.insertId, revision: 1 };

    }),

  /** Replace exact text in a saved quiz that the active organization may administer. */
  findAndReplaceText: protectedProcedure
    .input(z.object({
      quizId: z.number().int().positive(),
      find: z.string().min(1).max(500),
      replace: z.string().max(5_000),
      expectedRevision: z.number().int().nonnegative(),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      const revision = nativeQuizRevision(quiz);
      if (input.expectedRevision !== revision) throw new TRPCError({ code: "CONFLICT", message: "A newer quiz revision exists. Your local draft is retained; reopen before replacing text." });
      if (revision === 0) {
        try {
          if (!Array.isArray(JSON.parse(quiz.instructions || "[]"))) throw new Error("Invalid legacy question array");
        } catch {
          throw new TRPCError({ code: "BAD_REQUEST", message: "This quiz has invalid saved question data." });
        }
      }
      const config = readNativeQuizConfig(quiz);
      const result = replaceCourse360QuizText(config.questions, input.find, input.replace);
      const questionsJson = JSON.stringify(result.questions);
      const validation = course360QuizStructureError(result.questions)
        ?? validateImageLabelingQuestions(questionsJson)
        ?? validateImageComparisonQuestions(questionsJson);
      if (validation) throw new TRPCError({ code: "BAD_REQUEST", message: validation });
      // nativeQuizSaveFields also validates forward-only branch targets and preserves the complete native envelope.
      const fields = nativeQuizSaveFields({ title: quiz.title, description: quiz.description ?? "", questionsJson }, quiz);
      if (result.count > 0) {
        const update = await db.update(quizzes).set(fields).where(and(
          eq(quizzes.id, quiz.id), eq(quizzes.orgId, quiz.orgId),
          sql`COALESCE(JSON_EXTRACT(${quizzes.themeConfig}, '$.course360QuizNativeV1.revision'), 0) = ${input.expectedRevision}`,
        ));
        const header = Array.isArray(update) ? update[0] : update;
        if ((header as any)?.affectedRows === 0) throw new TRPCError({ code: "CONFLICT", message: "The quiz changed while replacing text. Your local draft is retained." });
      }
      const builderConfig = result.count > 0 ? readNativeQuizConfig({ ...quiz, ...fields }) : config;
      return {
        replacementCount: result.count,
        questions: builderConfig.questions,
        builderConfig,
        revision: builderConfig.meta.nativeRevision as number,
      };
    }),

  /** Generate reviewable Quiz Creator questions from a safe public reference URL. */
  generateQuestionsFromSource: protectedProcedure
    .input(z.object({
      quizId: z.number().int().positive(),
      topic: z.string().min(1).max(500),
      sourceUrl: z.string().url().max(2048),
      count: z.number().int().min(1).max(20).default(5),
      difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("intermediate"),
    }))
    .mutation(async ({ ctx, input }) => {
      await requireQuizMakerAccess(ctx, input.quizId);
      let sourceText: string;
      try {
        sourceText = await fetchPublicSourceText(input.sourceUrl);
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "The source URL could not be used." });
      }

      const response = await invokeLLM({
        model: "gpt-5-mini",
        messages: [
          {
            role: "system",
            content: `Create accurate ${input.difficulty} educational assessment questions for an author. Return only the requested JSON. Use the supplied reference text only as private authoring context. Do not mention, cite, link to, or identify the source URL, publisher, organization, platform, or any branding in generated questions, explanations, or feedback. Generate only multiple-choice and true/false questions.`,
          },
          { role: "user", content: `Topic: ${input.topic}\n\nReference text:\n${sourceText}` },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "teachific_source_questions",
            strict: true,
            schema: {
              type: "object",
              properties: {
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      question: { type: "string" },
                      type: { type: "string", enum: ["mcq", "truefalse"] },
                      options: { type: "array", items: { type: "string" } },
                      correctAnswer: { type: "string" },
                      explanation: { type: "string" },
                      correctFeedback: { type: "string" },
                      incorrectFeedback: { type: "string" },
                    },
                    required: ["question", "type", "options", "correctAnswer", "explanation", "correctFeedback", "incorrectFeedback"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["questions"],
              additionalProperties: false,
            },
          },
        } as any,
      });
      const raw = response.choices?.[0]?.message?.content ?? "{}";
      let parsed: { questions?: unknown };
      try {
        parsed = typeof raw === "string" ? JSON.parse(raw) : raw as { questions?: unknown };
      } catch {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Question generation returned invalid data. Please try again." });
      }
      const questions = Array.isArray(parsed.questions) ? parsed.questions.slice(0, input.count) : [];
      if (questions.length === 0) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Question generation did not return any usable questions. Please try again." });
      }
      return { questions };
    }),

  // ── Publish / Export ───────────────────────────────────────────────────────

  /** Publish a quiz (mark as published) */
  publishQuiz: protectedProcedure
    .input(z.object({ quizId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      if (quiz.mockExamEnabled) await requireMockExamPlan(ctx, quiz.orgId);
      await db.update(quizzes).set({ isPublished: true }).where(eq(quizzes.id, input.quizId));
      return { success: true };
    }),

  /** Duplicate a quiz */
  duplicateQuiz: protectedProcedure
    .input(z.object({ quizId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);

      const config = readNativeQuizConfig(quiz);
      const copyMeta = { ...config.meta, id: randomBytes(16).toString("hex"), cloudId: undefined, nativeRevision: undefined };
      const [newQuiz] = await db.insert(quizzes).values({
        ...nativeQuizSaveFields({ title: `${quiz.title} (Copy)`, description: quiz.description ?? "", questionsJson: JSON.stringify(config.questions), settingsJson: JSON.stringify(copyMeta) }, quiz),
        orgId: quiz.orgId, legacyCreatedBy: ctx.user.id, userId: ctx.user.id, isPublished: false, visibility: "private",
      });
      const newQuizId = newQuiz.insertId;

      const questions = await db
        .select()
        .from(quizQuestions)
        .where(eq(quizQuestions.quizId, input.quizId))
        .orderBy(asc(quizQuestions.sortOrder));

      for (const q of questions) {
        const [newQ] = await db.insert(quizQuestions).values({
          quizId: newQuizId,
          sortOrder: q.sortOrder,
          questionType: q.questionType,
          questionText: q.questionText,
          questionHtml: q.questionHtml,
          imageUrl: q.imageUrl,
          points: q.points,
          explanation: q.explanation,
          orderingItemsJson: q.orderingItemsJson,
          fillBlankAnswersJson: q.fillBlankAnswersJson,
          numericAnswer: q.numericAnswer,
          numericTolerance: q.numericTolerance,
          ratingMin: q.ratingMin,
          ratingMax: q.ratingMax,
          ratingLabelsJson: q.ratingLabelsJson,
        });
        const newQId = newQ.insertId;

        const choices = await db
          .select()
          .from(quizAnswerChoices)
          .where(eq(quizAnswerChoices.questionId, q.id));
        if (choices.length > 0) {
          await db.insert(quizAnswerChoices).values(
            choices.map((c: any) => ({
              questionId: newQId,
              sortOrder: c.sortOrder,
              choiceText: c.choiceText,
              isCorrect: c.isCorrect,
              matchTarget: c.matchTarget,
            }))
          );
        }
      }

      return { id: newQuizId };
    }),

  // ── Publish / Share ───────────────────────────────────────────────────────

  /** Publish a quiz and generate a share token */
  publish: protectedProcedure
    .input(z.object({ quizId: z.number(), visibility: z.enum(["published", "hidden"]).optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      if (!input.visibility && !isPublicQuizDeliveryVisible(quiz)) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose public or unlisted visibility explicitly before sharing this private quiz." });
      const imageLabelingValidation = validateImageLabelingQuestions(quiz.instructions ?? "[]", true);
      if (imageLabelingValidation) throw new TRPCError({ code: "BAD_REQUEST", message: imageLabelingValidation });
      const imageComparisonValidation = validateImageComparisonQuestions(quiz.instructions ?? "[]", true);
      if (imageComparisonValidation) throw new TRPCError({ code: "BAD_REQUEST", message: imageComparisonValidation });

      // Generate a unique share token if one doesn't exist
      let token = quiz.shareToken;
      if (!token) {
        token = generateShareToken();
      }

      // Generated learner URLs must always use the active organization that owns
      // the quiz. Publishing cannot fall back to a platform-wide share link.
      const organization = await getPublicQuizOrganization(db, quiz.orgId);
      await db.update(quizzes).set({
        isPublished: true,
        shareToken: token,
        publishedAt: new Date(),
        ...(input.visibility ? { visibility: input.visibility } : {}),
        orgId: quiz.orgId,
      }).where(eq(quizzes.id, input.quizId));

      return {
        shareToken: token,
        orgSlug: organization.slug,
        shareUrl: getOrgQuizUrl(
          organization.slug,
          token,
          organization.customDomain,
          organization.domainVerificationStatus,
        ),
      };
    }),

  /** Revoke new course attempts and public/unlisted sharing; retain the token/history for explicit re-publication. */
  unpublish: protectedProcedure
    .input(z.object({ quizId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);

      await db.update(quizzes).set({
        isPublished: false,
        visibility: "private",
      }).where(and(eq(quizzes.id, input.quizId), eq(quizzes.orgId, quiz.orgId)));

      return { success: true };
    }),

  /** Create a credentialed HTML widget for an active-organization published quiz. */
  createWidgetLaunch: protectedProcedure
    .input(z.object({
      quizId: z.number().int().positive(),
      label: z.string().trim().min(1).max(120).optional(),
      expiresInDays: z.number().int().min(1).max(MAX_QUIZ_WIDGET_EXPIRY_DAYS).default(DEFAULT_QUIZ_WIDGET_EXPIRY_DAYS),
    }))
    .mutation(async ({ ctx, input }) => {
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      if (!quiz.isPublished) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Publish this quiz before generating an HTML widget." });
      }
      if (!quiz.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Secure widgets require an organization-owned quiz." });
      }
      const db = (await getDb())!;
      const [organization] = await db.select({
        slug: organizations.slug,
        customDomain: organizations.customDomain,
        domainVerificationStatus: organizations.domainVerificationStatus,
      }).from(organizations).where(eq(organizations.id, quiz.orgId)).limit(1);
      if (!organization) {
        throw new TRPCError({ code: "NOT_FOUND", message: "The quiz organization could not be resolved." });
      }
      const baseUrl = getOrgBaseUrl(organization.slug, organization.customDomain, organization.domainVerificationStatus);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000);
      const token = createQuizWidgetToken();
      await db.transaction(async (tx) => {
        await tx.update(quizWidgetLaunches)
          .set({ isActive: false, revokedAt: now })
          .where(and(
            eq(quizWidgetLaunches.orgId, quiz.orgId),
            eq(quizWidgetLaunches.quizId, quiz.id),
            eq(quizWidgetLaunches.isActive, true),
            isNull(quizWidgetLaunches.revokedAt),
          ));
        await tx.insert(quizWidgetLaunches).values({
          orgId: quiz.orgId,
          quizId: quiz.id,
          tokenHash: hashQuizWidgetToken(token),
          label: input.label ?? null,
          createdByUserId: ctx.user.id,
          expiresAt,
        });
      });
      return { ...buildQuizWidgetEmbed({ baseUrl, token, quizTitle: quiz.title }), expiresAt };
    }),

  /** Return non-sensitive active widget status for authorized organization staff. */
  getWidgetLaunchStatus: protectedProcedure
    .input(z.object({ quizId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      const db = (await getDb())!;
      const [launch] = await db.select({
        id: quizWidgetLaunches.id,
        label: quizWidgetLaunches.label,
        expiresAt: quizWidgetLaunches.expiresAt,
        createdAt: quizWidgetLaunches.createdAt,
      }).from(quizWidgetLaunches).where(and(
        eq(quizWidgetLaunches.orgId, quiz.orgId),
        eq(quizWidgetLaunches.quizId, quiz.id),
        eq(quizWidgetLaunches.isActive, true),
        isNull(quizWidgetLaunches.revokedAt),
        gt(quizWidgetLaunches.expiresAt, new Date()),
      )).orderBy(desc(quizWidgetLaunches.createdAt)).limit(1);
      return launch ?? null;
    }),

  /** Immediately revoke every active widget credential for one authorized organization quiz. */
  revokeWidgetLaunch: protectedProcedure
    .input(z.object({ quizId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      const db = (await getDb())!;
      await db.update(quizWidgetLaunches).set({ isActive: false, revokedAt: new Date() }).where(and(
        eq(quizWidgetLaunches.orgId, quiz.orgId),
        eq(quizWidgetLaunches.quizId, quiz.id),
        eq(quizWidgetLaunches.isActive, true),
        isNull(quizWidgetLaunches.revokedAt),
      ));
      return { success: true };
    }),

  /**
   * Load an unpublished or published quiz for an authorized staff preview.
   * This procedure is deliberately protected and resolves access through the
   * active organization; it must never be used by the public learner player.
   */
  getStaffPreviewQuiz: protectedProcedure
    .input(z.object({ quizId: z.number() }))
    .query(async ({ ctx, input }) => {
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      const db = (await getDb())!;
      const mockExamAvailability = await getMockExamAvailability(db, quiz.orgId);
      const questions = readNativeQuizConfig(quiz).questions;

      return {
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        ...nativeQuizPlayerSettings(quiz),
        mockExamEnabled: Boolean(quiz.mockExamEnabled && mockExamAvailability.canUseMockExams),
        questions,
        previewMode: "staff" as const,
        branding: {
          brandPrimaryColor: quiz.brandPrimaryColor,
          brandBgColor: quiz.brandBgColor,
          brandLogoUrl: quiz.brandLogoUrl,
          brandFontFamily: quiz.brandFontFamily,
          completionMessage: quiz.completionMessage,
        },
      };
    }),

  /** Get a published quiz by share token (public, no auth required) */
  getPublishedQuiz: publicProcedure
    .input(z.object({ shareToken: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const [quiz] = await db
        .select()
        .from(quizzes)
        .where(and(eq(quizzes.shareToken, input.shareToken), eq(quizzes.isPublished, true)));
       if (!quiz) throw new Error("Quiz not found or not published");
      // A share credential does not override private, draft, or archived visibility.
      if (!isPublicQuizDeliveryVisible(quiz)) throw new Error("Quiz not found or not published");
      const organization = await getPublicQuizOrganization(db, quiz.orgId);
      assertPublicQuizDeliveryHost(ctx.req, organization);
      // Parse questions from the instructions JSON field
      const questions = readNativeQuizConfig(quiz).questions;
      const mockExamAvailability = await getMockExamAvailability(db, quiz.orgId);

      return {
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        ...nativeQuizPlayerSettings(quiz),
        mockExamEnabled: Boolean(quiz.mockExamEnabled && mockExamAvailability.canUseMockExams),
        questions: redactNativeQuizQuestions(questions),
      };
    }),

  /** Load a published quiz through an opaque widget credential after learner sign-in. */
  getWidgetQuiz: publicProcedure
    .input(z.object({ widgetToken: z.string().min(32).max(256) }))
    .query(async ({ ctx, input }) => {
      const { db, quiz } = await resolveWidgetQuiz(ctx, input.widgetToken);
      const questions = readNativeQuizConfig(quiz).questions;
      const mockExamAvailability = await getMockExamAvailability(db, quiz.orgId);
      return {
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        ...nativeQuizPlayerSettings(quiz),
        mockExamEnabled: Boolean(quiz.mockExamEnabled && mockExamAvailability.canUseMockExams),
        questions: redactNativeQuizQuestions(questions),
      };
    }),

  // ── Attempt Tracking ──────────────────────────────────────────────────────

  /** Submit a quiz attempt from the public player (no auth required) */
  submitAttempt: publicProcedure
    .input(
      z.object({
        shareToken: z.string().min(1).optional(),
        widgetToken: z.string().min(32).max(256).optional(),
        takerName: z.string().max(255).optional(),
        takerEmail: z.string().email().max(320).optional(),
        timeTakenSeconds: z.number().int().min(0).max(60 * 60 * 24).optional(),
        answersJson: z.string(), // JSON snapshot of all answers
      }).refine((input) => Boolean(input.shareToken) !== Boolean(input.widgetToken), {
        message: "Provide exactly one quiz access credential.",
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = input.widgetToken
        ? (await resolveWidgetQuiz(ctx, input.widgetToken)).quiz
        : (await db.select().from(quizzes).where(and(eq(quizzes.shareToken, input.shareToken!), eq(quizzes.isPublished, true))))[0];
      if (!quiz) throw new Error("Quiz not found or not published");
      // A share credential does not override private, draft, or archived visibility.
      if (!isPublicQuizDeliveryVisible(quiz)) throw new Error("Quiz not found or not published");
      if (!input.widgetToken) {
        const organization = await getPublicQuizOrganization(db, quiz.orgId);
        assertPublicQuizDeliveryHost(ctx.req, organization);
      }
      const maxAttempts = Number(quiz.maxAttempts ?? 0);
      const normalizedTakerEmail = input.takerEmail?.trim().toLowerCase();
      if (maxAttempts > 0) {
        if (!input.widgetToken && !normalizedTakerEmail) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "An email address is required when this quiz has a limited number of attempts.",
          });
        }
        const attemptIdentity = input.widgetToken
          ? eq(quizAttempts.userId, ctx.user!.id)
          : eq(quizAttempts.guestEmail, normalizedTakerEmail!);
        const [{ count: completedAttempts }] = await db.select({ count: sql<number>`count(*)` })
          .from(quizAttempts)
          .where(and(
            eq(quizAttempts.quizId, quiz.id),
            eq(quizAttempts.status, "completed"),
            attemptIdentity,
          ));
        if (Number(completedAttempts ?? 0) >= maxAttempts) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Maximum attempts reached." });
        }
      }
      let submittedAnswers: Record<string, unknown>;
      try {
        const parsed = JSON.parse(input.answersJson);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("Answers must be an object");
        }
        submittedAnswers = parsed as Record<string, unknown>;
      } catch {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Quiz answers are invalid." });
      }
      let savedQuestions: any[];
      try {
        savedQuestions = readNativeQuizConfig(quiz).questions;
      } catch {
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This quiz needs to be resaved before attempts can be scored." });
      }
      for (const q of savedQuestions) if (q.type === "matching" && submittedAnswers[q.id] && typeof submittedAnswers[q.id] === "object") {
        const mapped = { ...(submittedAnswers[q.id] as Record<string, unknown>) };
        for (const pair of q.data?.pairs ?? []) { if (String(mapped[pair.id]).startsWith("response-text:")) mapped[pair.id] = mapped[pair.id] === `response-text:${pair.response ?? ""}|${pair.responseImageUrl ?? ""}` ? pair.id : "invalid"; }
        submittedAnswers[q.id] = mapped;
      }
      const scoring = scoreNativeQuizAttempt(savedQuestions, submittedAnswers);
      const passed = !scoring.pendingManual && scoring.totalPoints > 0 && scoring.earnedPoints / scoring.totalPoints * 100 >= Number(nativeQuizPlayerSettings(quiz).passingScore);

      const [result] = await db.insert(quizAttempts).values({
        quizId: quiz.id,
        userId: input.widgetToken ? ctx.user!.id : undefined,
        // Existing canonical columns are INT: never truncate fractional authored scores into them.
        ...(Number.isInteger(scoring.totalPoints) ? { totalPoints: scoring.totalPoints } : {}),
        ...(Number.isInteger(scoring.earnedPoints) ? { earnedPoints: scoring.earnedPoints } : {}),
        questionSnapshot: { version: 1, nativeConfig: readNativeQuizConfig(quiz), scoring, gradingStatus: scoring.pendingManual ? "pending_manual" : "graded" },
        scorePercent: String(scoring.scorePercent),
        passed,
        status: scoring.pendingManual ? "in_progress" : "completed",
        completedAt: scoring.pendingManual ? null : new Date(),
        timeSpentSeconds: input.timeTakenSeconds || undefined,
        guestEmail: normalizedTakerEmail || undefined,
        sourceType: "standalone",
        // Retain the proven legacy fields during the gradual compatibility window.
        legacyQuizId: quiz.id,
        legacyOrgId: quiz.orgId || undefined,
        legacyScoreRaw: scoring.earnedPoints,
        legacyScorePct: scoring.scorePercent,
        legacyTotalPoints: scoring.totalPoints,
        legacyIsPassed: passed,
        legacyIsCompleted: !scoring.pendingManual,
        legacyTimeTakenSeconds: input.timeTakenSeconds || undefined,
        legacyTakerName: input.takerName || undefined,
        legacyTakerEmail: normalizedTakerEmail || undefined,
        legacyAnswersJson: input.answersJson,
        legacyShareToken: input.shareToken ?? quiz.shareToken ?? undefined,
        legacySubmittedAt: new Date(),
      });

      return {
        attemptId: result.insertId,
        earnedPoints: scoring.earnedPoints,
        totalPoints: scoring.totalPoints,
        scorePercent: scoring.scorePercent,
        passed,
        gradingStatus: scoring.pendingManual ? "pending_manual" as const : "graded" as const,
        feedback: nativeQuizPlayerSettings(quiz).showFeedback === "never" ? {} : scoring.grades,
      };
    }),

  /** Get attempts for an authorized organization quiz */
  getAttempts: protectedProcedure
    .input(
      z.object({
        quizId: z.number(),
        limit: z.number().min(1).max(100).default(50),
        offset: z.number().min(0).default(0),
      })
    )
    .query(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerAccess(ctx, input.quizId);

      const attempts = await db
        .select()
        .from(quizAttempts)
        .where(eq(quizAttempts.quizId, input.quizId))
        .orderBy(desc(quizAttempts.startedAt));

      // Manual pagination since we need total count
      const total = attempts.length;
      const paginated = attempts.slice(input.offset, input.offset + input.limit).map(attempt => { const snapshot = attempt.questionSnapshot as any; return { ...attempt, ...(snapshot?.scoring ? { earnedPoints: snapshot.scoring.earnedPoints, totalPoints: snapshot.scoring.totalPoints, gradingStatus: snapshot.gradingStatus } : {}) }; });

      return { attempts: paginated, total };
    }),

  /** List standalone Quiz Creator results within one authorized organization. */
  listOrgAttemptResults: protectedProcedure
    .input(z.object({
      orgId: z.number().int().positive(),
      quizId: z.number().int().positive().optional(),
      quizType: z.enum(["assessment", "practice", "survey", "exam"]).optional(),
      learnerEmail: z.string().trim().email().optional(),
      limit: z.number().int().min(1).max(100).default(50),
      offset: z.number().int().min(0).default(0),
    }))
    .query(async ({ ctx, input }) => {
      const db = (await getDb())!;
      if (await resolveQuizMakerOrg(ctx) !== input.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Switch to the selected school before reading results." });
      const quizConditions = [eq(quizzes.orgId, input.orgId)];
      if (input.quizType) quizConditions.push(eq(quizzes.quizType, input.quizType));
      const quizRows = await db
        .select({ id: quizzes.id, title: quizzes.title, quizType: quizzes.quizType })
        .from(quizzes)
        .where(and(...quizConditions));
      const allowedQuizIds = quizRows.map((quiz) => quiz.id);
      if (allowedQuizIds.length === 0) return { total: 0, results: [] };
      const conditions = [eq(quizAttempts.legacyOrgId, input.orgId), eq(quizAttempts.status, "completed")];
      if (input.quizId) conditions.push(eq(quizAttempts.quizId, input.quizId));
      if (input.learnerEmail) conditions.push(eq(quizAttempts.guestEmail, input.learnerEmail));
      conditions.push(inArray(quizAttempts.quizId, allowedQuizIds));

      const attempts = await db.select().from(quizAttempts)
        .where(and(...conditions))
        .orderBy(desc(quizAttempts.completedAt), desc(quizAttempts.startedAt));
      const titles = new Map(quizRows.map((quiz) => [quiz.id, quiz.title]));
      const types = new Map(quizRows.map((quiz) => [quiz.id, quiz.quizType]));

      const total = attempts.length;
      return {
        total,
        results: attempts.slice(input.offset, input.offset + input.limit).map((attempt) => ({
          id: attempt.id,
          quizId: attempt.quizId,
          quizTitle: titles.get(attempt.quizId) ?? "Quiz",
          quizType: types.get(attempt.quizId) ?? "assessment",
          learnerEmail: attempt.guestEmail,
          scorePercent: Number(attempt.scorePercent ?? 0),
          passed: Boolean(attempt.passed),
          status: attempt.status,
          completedAt: attempt.completedAt,
          startedAt: attempt.startedAt,
        })),
      };
    }),

  /** Get analytics summary for an authorized organization quiz */
  getQuizAnalytics: protectedProcedure
    .input(z.object({ quizId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = (await getDb())!;
      await requireQuizMakerAccess(ctx, input.quizId);

      const attempts = await db
        .select()
        .from(quizAttempts)
        .where(and(eq(quizAttempts.quizId, input.quizId), eq(quizAttempts.status, "completed")));

      const totalAttempts = attempts.length;
      if (totalAttempts === 0) {
        return {
          totalAttempts: 0,
          averageScore: 0,
          passRate: 0,
          averageTime: 0,
          scoreDistribution: [],
        };
      }

      const scores = attempts.map((a: any) => Number(a.scorePercent ?? a.legacyScorePct ?? a.scorePct ?? 0));
      const averageScore = scores.reduce((sum, s) => sum + s, 0) / totalAttempts;
      const passCount = attempts.filter((a: any) => a.passed ?? a.legacyIsPassed ?? a.isPassed).length;
      const passRate = (passCount / totalAttempts) * 100;
      const times = attempts.map((a: any) => a.timeSpentSeconds ?? a.legacyTimeTakenSeconds ?? a.timeTakenSeconds).filter(Boolean);
      const averageTime = times.length > 0 ? times.reduce((sum, t) => sum + t, 0) / times.length : 0;

      // Score distribution in 10% buckets
      const buckets = Array.from({ length: 10 }, (_, i) => ({
        range: `${i * 10}-${(i + 1) * 10}%`,
        count: 0,
      }));
      for (const score of scores) {
        const idx = Math.max(0, Math.min(Math.floor(score / 10), 9));
        buckets[idx].count++;
      }

      return {
        totalAttempts,
        averageScore: Math.round(averageScore * 10) / 10,
        passRate: Math.round(passRate * 10) / 10,
        averageTime: Math.round(averageTime),
        scoreDistribution: buckets,
      };
    }),

  // ── Branding ──────────────────────────────────────────────────────────────

  /** Update quiz branding settings */
  updateBranding: protectedProcedure
    .input(
      z.object({
        quizId: z.number(),
        brandPrimaryColor: z.string().max(32).nullable().optional(),
        brandBgColor: z.string().max(32).nullable().optional(),
        brandLogoUrl: z.string().nullable().optional(),
        brandFontFamily: z.string().max(128).nullable().optional(),
        completionMessage: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const { quizId, ...data } = input;
      await requireQuizMakerAccess(ctx, quizId);

      const updateData: any = {};
      for (const [key, val] of Object.entries(data)) {
        if (val !== undefined) updateData[key] = val;
      }
      if (Object.keys(updateData).length > 0) {
        const quiz = await requireQuizMakerAccess(ctx, quizId), config = readNativeQuizConfig(quiz);
        const branding = { ...config.meta.branding, ...(data.brandPrimaryColor !== undefined ? { primaryColor: data.brandPrimaryColor } : {}), ...(data.brandBgColor !== undefined ? { backgroundColor: data.brandBgColor } : {}), ...(data.brandLogoUrl !== undefined ? { logoUrl: data.brandLogoUrl } : {}), ...(data.brandFontFamily !== undefined ? { fontFamily: data.brandFontFamily } : {}) };
        await db.update(quizzes).set({ ...nativeQuizSaveFields({ title: quiz.title, description: quiz.description ?? "", questionsJson: JSON.stringify(config.questions), settingsJson: JSON.stringify({ ...config.meta, branding }) }, quiz), ...updateData }).where(eq(quizzes.id, quizId));
      }
      return { success: true };
    }),

  /** Get quiz branding (for the public player) */
  getQuizBranding: publicProcedure
    .input(z.object({
      shareToken: z.string().min(1).optional(),
      widgetToken: z.string().min(32).max(256).optional(),
    }).refine((input) => Boolean(input.shareToken) !== Boolean(input.widgetToken), {
      message: "Provide exactly one quiz access credential.",
    }))
    .query(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const widgetQuiz = input.widgetToken ? (await resolveWidgetQuiz(ctx, input.widgetToken)).quiz : null;
      const [shareQuiz] = widgetQuiz ? [null] : await db
        .select({
          brandPrimaryColor: quizzes.brandPrimaryColor,
          brandBgColor: quizzes.brandBgColor,
          brandLogoUrl: quizzes.brandLogoUrl,
          brandFontFamily: quizzes.brandFontFamily,
          completionMessage: quizzes.completionMessage,
          visibility: quizzes.visibility,
          orgId: quizzes.orgId,
        })
        .from(quizzes)
        .where(and(eq(quizzes.shareToken, input.shareToken!), eq(quizzes.isPublished, true)));
      const quiz = widgetQuiz ?? shareQuiz;
      if (!quiz) return null;
      if (!widgetQuiz && !isPublicQuizDeliveryVisible(quiz)) return null;
      if (!widgetQuiz) {
        try {
          const organization = await getPublicQuizOrganization(db, shareQuiz?.orgId);
          assertPublicQuizDeliveryHost(ctx.req, organization);
        } catch (error) {
          if (error instanceof TRPCError && error.code === "NOT_FOUND") return null;
          throw error;
        }
      }
      return {
        brandPrimaryColor: quiz.brandPrimaryColor,
        brandBgColor: quiz.brandBgColor,
        brandLogoUrl: quiz.brandLogoUrl,
        brandFontFamily: quiz.brandFontFamily,
        completionMessage: quiz.completionMessage,
      };
    }),

  // ── SCORM Export ──────────────────────────────────────────────────────────

  /** Export an authorized organization quiz as SCORM 1.2 or 2004 package */
  exportScorm: protectedProcedure
    .input(
      z.object({
        quizId: z.number(),
        format: z.enum(["scorm12", "scorm2004"]),
        saveToMediaLibrary: z.boolean().optional().default(false),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      let mediaOrgId: number | undefined;
      let quiz: Awaited<ReturnType<typeof requireQuizMakerAccess>>;
      const exportCapability = await requireCourse360AppCapability(ctx.user.id, "quiz_creator", "web");
      if (input.saveToMediaLibrary) {
        // Never invoke legacy adoption for a library save. The source must
        // already belong to the main account's independently resolved school.
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
        const { requireActiveMediaOrganization } = await import("./formsRouter");
        const activeOrgId = await requireActiveMediaOrganization(ctx.user.id);
        if (activeOrgId !== exportCapability.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Quiz Creator and Media Library school selection must agree." });
        const [sourceQuiz] = await db.select().from(quizzes).where(and(
          eq(quizzes.id, input.quizId),
          eq(quizzes.orgId, activeOrgId),
        )).limit(1);
        if (!sourceQuiz || !sourceQuiz.orgId || sourceQuiz.orgId !== activeOrgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only quizzes already owned by the active organization can be saved to its Media Library." });
        }
        quiz = sourceQuiz;
        mediaOrgId = activeOrgId;
      } else {
        quiz = await requireQuizMakerAccess(ctx, input.quizId);
      }
      if (quiz.orgId !== exportCapability.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Quiz Creator and export source school selection must agree." });

      let serializedQuestions: SerializedQuizQuestion[];
      try {
        serializedQuestions = quiz.instructions ? JSON.parse(quiz.instructions) : [];
      } catch {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Quiz questions could not be read. Save the quiz and try again." });
      }
      if (!Array.isArray(serializedQuestions) || serializedQuestions.length === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Quiz has no questions. Save the quiz and try again." });
      }

      const { generateScormPackage } = await import("./scormGenerator");
      const zipBuffer = await generateScormPackage({
        title: quiz.title,
        description: quiz.description || "",
        questions: serializedQuestions,
        passingScore: nativeQuizPlayerSettings(quiz).passingScore,
        timeLimit: nativeQuizPlayerSettings(quiz).timeLimit,
        shuffleQuestions: nativeQuizPlayerSettings(quiz).shuffleQuestions,
        nativeConfig: readNativeQuizConfig(quiz),
        watermark: exportCapability.access.isInTrial ? "Course360™ trial" : undefined,
        format: input.format,
      });

      // Upload to S3
      const { storagePut } = await import("./storage");
      if (mediaOrgId !== undefined) {
        const { getOrgStorageUsage } = await import("./db");
        const { usedBytes, maxBytes } = await getOrgStorageUsage(mediaOrgId);
        if (!Number.isSafeInteger(usedBytes) || usedBytes < 0 || !Number.isSafeInteger(maxBytes) || maxBytes < -1) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Media Library storage availability could not be verified." });
        }
        if (maxBytes !== -1 && usedBytes + zipBuffer.length > maxBytes) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This export exceeds the main account's Media Library storage allowance." });
        }
      }
      const fileName = mediaOrgId !== undefined
        ? `org-${mediaOrgId}/media/quiz-exports/${quiz.id}-${input.format}-${(await import("nanoid")).nanoid(16)}.zip`
        : `scorm-exports/${ctx.user.id}/${quiz.id}-${input.format}-${Date.now()}.zip`;
      const { url } = await storagePut(fileName, zipBuffer, "application/zip");

      let mediaItemId: number | undefined;
      if (mediaOrgId !== undefined) {
        if (!url || typeof url !== "string") throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Export upload did not return a Media Library URL." });
        const { orgMediaLibrary } = await import("../drizzle/schema");
        const [result] = await db.insert(orgMediaLibrary).values({
          orgId: mediaOrgId,
          uploadedBy: ctx.user.id,
          filename: `${quiz.title.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200) || "quiz"}-${input.format}.zip`,
          mimeType: "application/zip",
          fileSize: zipBuffer.length,
          fileKey: fileName,
          url,
          source: "other",
          sourceId: quiz.id,
          tags: JSON.stringify(["quiz_creator", input.format]),
        });
        mediaItemId = Number((result as any)?.insertId);
        if (!Number.isSafeInteger(mediaItemId) || mediaItemId < 1) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Export could not be saved to the Media Library." });
        }
      }

      return { downloadUrl: url, ...(mediaItemId !== undefined ? { mediaItemId } : {}) };
    }),

  /** Copy supported authored questions into a Question Bank owned by the same organization. */
  exportToQuestionBank: protectedProcedure
    .input(z.object({
      quizId: z.number(),
      targetBankId: z.number(),
      previewMerge: z.boolean().optional(),
      mergeApprovals: z.array(z.object({ questionId: z.string(), reviewHash: z.string().regex(/^[a-f0-9]{64}$/) })).optional(),
      folderId: z.number().nullable().optional(),
      questionIds: z.array(z.string()).optional(),
      tagIds: z.array(z.number()).default([]),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      let serializedQuestions: SerializedQuizQuestion[];
      try {
        serializedQuestions = quiz.instructions ? JSON.parse(quiz.instructions) : [];
      } catch {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Quiz questions could not be read. Save the quiz and try again." });
      }
      if (!Array.isArray(serializedQuestions) || serializedQuestions.length === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Quiz has no questions. Save the quiz and try again." });
      }
      const [bank] = await db.select().from(quizBanks).where(eq(quizBanks.id, input.targetBankId)).limit(1);
      if (!bank) throw new TRPCError({ code: "NOT_FOUND", message: "Question Bank not found." });
      if (bank.orgId !== quiz.orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "The selected Question Bank belongs to another organisation." });
      }
      await requireCourse360AppOrganization(ctx.user.id, bank.orgId);

      if (input.folderId) {
        const [folder] = await db.select({ orgId: quizBankFolders.orgId, bankId: quizBankFolders.bankId })
          .from(quizBankFolders).where(eq(quizBankFolders.id, input.folderId)).limit(1);
        if (!folder || folder.orgId !== quiz.orgId || folder.bankId !== bank.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "The selected Question Bank folder belongs to another organisation or bank." });
        }
      }

      if (input.tagIds.length > 0) {
        const tags = await db.select({ id: quizBankTags.id, orgId: quizBankTags.orgId })
          .from(quizBankTags)
          .where(inArray(quizBankTags.id, input.tagIds));
        if (tags.length !== input.tagIds.length || tags.some((tag) => tag.orgId !== quiz.orgId)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Question Bank tags must belong to the quiz organization." });
        }
      }

      const selectedQuestions = input.questionIds?.length
        ? serializedQuestions.filter((question) => question.id && input.questionIds!.includes(question.id))
        : serializedQuestions;
      if (selectedQuestions.length === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Select at least one quiz question to export." });
      }
      if (selectedQuestions.some((question) => !question.id)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Every quiz question must be saved before it can synchronize to the Question Bank." });
      }
      if (selectedQuestions.some((question) => question.type === "image_labeling" || question.type === "image_comparison")) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Image-labeling and image-comparison questions are delivered in Quiz Creator and cannot be exported to the Question Bank." });
      }

      return db.transaction(async tx => {
      // Serialize canonical source writers and pin review to the saved current quiz and bank.
      const [lockedBank] = await tx.select().from(quizBanks).where(and(eq(quizBanks.id, bank.id), eq(quizBanks.orgId, quiz.orgId))).limit(1).for("update");
      const [lockedQuiz] = await tx.select().from(quizzes).where(and(eq(quizzes.id, quiz.id), eq(quizzes.orgId, quiz.orgId))).limit(1).for("update");
      if (!lockedBank || !lockedQuiz || lockedQuiz.instructions !== quiz.instructions) throw new TRPCError({ code: "CONFLICT", message: "Saved quiz or bank changed; reopen the merge preview." });
      const reviews = [];
      for (const question of selectedQuestions) {
        const [existing] = await tx.select().from(quizBankQuestions).where(and(eq(quizBankQuestions.orgId, quiz.orgId), eq(quizBankQuestions.bankId, bank.id), eq(quizBankQuestions.sourceQuizId, quiz.id), eq(quizBankQuestions.sourceQuestionId, String(question.id)))).limit(1).for("update");
        if (!existing) continue;
        const choices = await tx.select().from(quizAnswerChoices).where(eq(quizAnswerChoices.questionId, existing.id)).orderBy(asc(quizAnswerChoices.id)).for("update");
        const tags = await tx.select().from(quizQuestionTags).where(eq(quizQuestionTags.questionId, existing.id)).orderBy(asc(quizQuestionTags.tagId)).for("update");
        const reviewHash = course360LaunchCorrectiveQuestionBankReview({ quizId: quiz.id, bankId: bank.id, question, existing, choices, tags, folderId: input.folderId ?? null, tagIds: input.tagIds });
        reviews.push({ questionId: String(question.id), reviewHash, existing, choices, tags, proposed: question,
          proposedChoices: quizMakerChoicesForBank(question), proposedTarget: { folderId: input.folderId ?? null, tagIds: input.tagIds } });
        if (!input.previewMerge && !input.mergeApprovals?.some(approval => approval.questionId === String(question.id) && approval.reviewHash === reviewHash)) throw new TRPCError({ code: "CONFLICT", message: "Existing Question Bank content is retained; previewMerge and explicitly approve its exact reviewHash before resynchronizing." });
      }
      if (input.previewMerge) return { exportedCount: 0, updatedCount: 0, bankId: bank.id, mergeReview: reviews };

      let exportedCount = 0;
      let updatedCount = 0;
      for (const question of selectedQuestions) {
        const data = question.data ?? {};
        const values: typeof quizBankQuestions.$inferInsert = {
          orgId: quiz.orgId,
          bankId: bank.id,
          folderId: input.folderId ?? null,
          sourceQuizId: quiz.id,
          sourceQuestionId: question.id,
          sourceQuizPayload: question,
          questionType: mapQuestionBankType(question),
          questionText: question.stem?.trim() || "Untitled question",
          questionHtml: question.stemHtml || undefined,
          mediaType: question.image?.url ? "image" : question.video?.url ? "video" : "none",
          mediaUrl: question.image?.url || question.video?.url || undefined,
          mediaAlt: question.image?.alt || undefined,
          hotspotZones: question.type === "hotspot" ? data.regions ?? [] : undefined,
          // Retain the native QuizMaker configuration for supported and future compatible question-bank players.
          puzzleConfig: ["drag_drop", "fill_blank", "drag_words", "dropdown", "short_answer", "essay", "numeric"].includes(question.type ?? "") ? data : undefined,
          numericMin: question.type === "numeric" && typeof data.rangeMin === "number" ? String(data.rangeMin) : undefined,
          numericMax: question.type === "numeric" && typeof data.rangeMax === "number" ? String(data.rangeMax) : undefined,
          points: Math.max(1, Math.round(question.points ?? 1)),
          lockAnswerOrder: Boolean(question.lockAnswerOrder),
          explanationText: question.explanation || undefined,
          explanationHtml: question.explanationHtml || undefined,
          importSource: "quiz_creator",
        };

        const existingQuestion = reviews.find(review => review.questionId === String(question.id))?.existing;
        let questionId: number;
        if (existingQuestion) {
          questionId = existingQuestion.id;
          await tx.update(quizBankQuestions).set(values).where(and(eq(quizBankQuestions.id, questionId), eq(quizBankQuestions.orgId, quiz.orgId), eq(quizBankQuestions.bankId, bank.id)));
          await tx.delete(quizAnswerChoices).where(eq(quizAnswerChoices.questionId, questionId));
          await tx.delete(quizQuestionTags).where(eq(quizQuestionTags.questionId, questionId));
          updatedCount++;
        } else {
          const [header] = await tx.insert(quizBankQuestions).values(values);
          questionId = Number(header.insertId);
          if (!Number.isSafeInteger(questionId) || questionId < 1) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Question Bank insert did not return its canonical identity." });
          exportedCount++;
        }
        const choices = quizMakerChoicesForBank(question);
        if (choices.length > 0) {
          await tx.insert(quizAnswerChoices).values(choices.map((choice) => ({ ...choice, questionId })));
        }
        if (input.tagIds.length > 0) {
          await tx.insert(quizQuestionTags).values(input.tagIds.map((tagId) => ({ questionId, tagId })));
        }
      }

      if (exportedCount > 0) {
        await tx.update(quizBanks)
          .set({ questionCount: sql`${quizBanks.questionCount} + ${exportedCount}` })
          .where(eq(quizBanks.id, bank.id));
      }

      return { exportedCount, updatedCount, bankId: bank.id };
      });
    }),

  /** Get question-level analytics for an authorized organization quiz */
  getQuestionAnalytics: protectedProcedure
    .input(z.object({ quizId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);

      // Get questions from the quiz instructions JSON
      const questions = readNativeQuizConfig(quiz).questions;
      if (questions.length === 0) return { questions: [] };

      // Get all attempts for this quiz
      const attempts = await db
        .select()
        .from(quizAttempts)
        .where(and(eq(quizAttempts.quizId, input.quizId), eq(quizAttempts.status, "completed")));

      if (attempts.length === 0) {
        return {
          questions: questions.map((q: any) => ({
            id: q.id,
            stem: q.stem || "Untitled",
            type: q.type,
            totalResponses: 0,
            correctCount: 0,
            incorrectCount: 0,
            correctRate: 0,
            optionBreakdown: [] as { optionId: string; optionText: string; count: number; percentage: number; isCorrect: boolean }[],
          })),
        };
      }

      // Parse all attempts' answers
      const parsedAttempts = attempts
        .map((a) => {
          try {
            const answers = (a as any).legacyAnswersJson ?? (a as any).answersJson;
            const snapshot = a.questionSnapshot as any;
            const parsed = answers ? JSON.parse(answers) : null;
            return parsed ? { answers: parsed, snapshot } : null;
          }
          catch { return null; }
        })
        .filter(Boolean) as { answers: Record<string, any>; snapshot: any }[];

      // Compute per-question stats
      const questionStats = questions.map((q: any) => {
        const qId = q.id;
        let correctCount = 0;
        let incorrectCount = 0;
        const optionCounts: Record<string, number> = {};

        for (const attemptAnswers of parsedAttempts) {
          const ans = attemptAnswers.answers[qId];
          if (ans === undefined || ans === null) continue;

          const grade = attemptAnswers.snapshot?.scoring?.grades?.[qId] ?? gradeQuizQuestion(attemptAnswers.snapshot?.nativeConfig?.questions?.find((question: any) => question.id === qId) ?? q, ans);
          if (grade.status !== "graded") continue;
          const isCorrect = grade.correct;
          if (q.type === "mcq" || q.type === "image_choice") for (const id of Array.isArray(ans) ? ans : []) optionCounts[id] = (optionCounts[id] || 0) + 1;
          if (q.type === "tf") optionCounts[String(ans)] = (optionCounts[String(ans)] || 0) + 1;

          if (isCorrect) correctCount++;
          else incorrectCount++;
        }

        const totalResponses = correctCount + incorrectCount;
        const correctRate = totalResponses > 0 ? Math.round((correctCount / totalResponses) * 1000) / 10 : 0;

        // Build option breakdown for MCQ/TF questions
        let optionBreakdown: { optionId: string; optionText: string; count: number; percentage: number; isCorrect: boolean }[] = [];
        if (q.type === "mcq" || q.type === "image_choice") {
          const choices = q.data?.choices || [];
          optionBreakdown = choices.map((c: any) => ({
            optionId: c.id,
            optionText: c.text || c.label || "Option",
            count: optionCounts[c.id] || 0,
            percentage: totalResponses > 0 ? Math.round(((optionCounts[c.id] || 0) / totalResponses) * 1000) / 10 : 0,
            isCorrect: !!c.correct,
          }));
        } else if (q.type === "tf") {
          optionBreakdown = [
            { optionId: "true", optionText: "True", count: optionCounts["true"] || 0, percentage: totalResponses > 0 ? Math.round(((optionCounts["true"] || 0) / totalResponses) * 1000) / 10 : 0, isCorrect: q.data?.correct === true },
            { optionId: "false", optionText: "False", count: optionCounts["false"] || 0, percentage: totalResponses > 0 ? Math.round(((optionCounts["false"] || 0) / totalResponses) * 1000) / 10 : 0, isCorrect: q.data?.correct === false },
          ];
        }

        return {
          id: qId,
          stem: q.stem || "Untitled",
          type: q.type,
          totalResponses,
          correctCount,
          incorrectCount,
          correctRate,
          optionBreakdown,
        };
      });

      return { questions: questionStats };
    }),

  /** Get publish status for an authorized organization quiz */
  getPublishStatus: protectedProcedure
    .input(z.object({ quizId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = (await getDb())!;
      const quiz = await requireQuizMakerAccess(ctx, input.quizId);
      const organization = await getPublicQuizOrganization(db, quiz.orgId);

      return {
        isPublished: quiz.isPublished,
        visibility: quiz.visibility,
        shareToken: quiz.shareToken,
        publishedAt: quiz.publishedAt,
        orgSlug: organization.slug,
        shareUrl: quiz.shareToken
          ? getOrgQuizUrl(
            organization.slug,
            quiz.shareToken,
            organization.customDomain,
            organization.domainVerificationStatus,
          )
          : null,
      };
    }),
});

// ─── Helpers ────────────────────────────────────────────────────────────────

function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}
