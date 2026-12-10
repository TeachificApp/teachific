/**
 * lmsCourseBuilderRouter.ts
 * Teachific™ LMS — Course/Section/Lesson CRUD (admin)
 * Auto-extracted from lmsRouter.ts to reduce file size and fix TypeScript OOM.
 */

/**
 * lmsRouter.ts
 * Teachific™ LMS — LMS Management
 *
 * Sub-routers:
 *   lmsPublic   — public course catalog, landing pages, instructor profiles
 *   lmsLearner  — enrollment, progress, quiz submission (protected)
 *   lmsAdmin    — full course/quiz/section/lesson CRUD, enrollment mgmt (admin only)
 *   lmsGroup    — group manager seat assignment (group_manager role)
 *   lmsAffiliate — affiliate tracking
 */

import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { and, desc, eq, isNull, sql, asc, isNotNull, max, inArray, or } from "drizzle-orm";
import { randomBytes } from "crypto";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { storagePut } from "../storage";
import { getDb, getOrCreateAccessToken } from "../db";
import { invokeLLM } from "../_core/llm";
import { generateImage } from "../_core/imageGeneration";
import { generateCertificatePdf } from "../lib/certificateGenerator";
import { sendCertificateEmail } from "../lib/certificateEmail";
import { sendEnrollmentEmail } from "../lib/enrollmentEmail";
import { buildOrderBumpCheckoutLine } from "../lib/orderBumpCheckout";
import { extractJson, parseLandingBlocks } from "../lib/extractJson";
import { canUseAiCourseGenerator } from "../lib/aiCourseGeneratorEntitlement";
import { course360AiSourceInput } from "../lib/course360AiCoursePreview";
import { buildCourseSourceContext } from "../lib/course360AiCourseSource";
import { course360AiNewLessonTarget, requireCourse360AiNewLessonTarget, assertCourse360AiNewLessonUnchanged } from "../lib/course360AiNewLesson";
import { buildCourse360SourceMessage } from "../lib/course360AiCourseSourceMessage";
import { invokeCourse360SourceLLM } from "../lib/course360AiSourceProvider";
import { resolveCourse360ChatConfiguration } from "../lib/course360AiProviderConfig";
import { canUseCourse360AdvancedAi } from "../lib/course360AiSourceMetadata";
import { assertCourse360GeneratedStructure, getCourse360AiStructureInstructions } from "../lib/course360AiCourseStructure";
import { selectCuratedUnsplashCourseVisual } from "../lib/aiCourseVisuals";
import { canUseHiddenPrivateCourseVisibility } from "../lib/courseVisibilityEntitlement";
import {
  buildFullLessonExpansionPrompt,
  cleanGeneratedLessonContent,
  countGeneratedContentWords,
  fullLessonLengthRequirement,
  requiresFullLessonMinimum,
} from "../lib/aiLessonContent";
import { buildPdfLessonBlocks, buildPdfOriginalDownloadBlock, findLessonBannerStyle, PDF_LESSON_DEFAULT_SECTION_TITLE, PDF_LESSON_MAX_FILES } from "@shared/pdfLessons";
import { convertPdfToLessonBlocks, downloadImportPdf, pdfImportStorageKey } from "../lib/pdfLessonImport";
import { hasCmeOnlyInlineSurveyConfiguration, hasUnsupportedNonScoringSurveyQuestionType } from "../lib/inlineLessonCmeSurvey";
import {
  lmsCourses,
  lmsSections,
  lmsLessons,
  lmsQuizzes,
  lmsQuizQuestions,
  lmsEnrollments,
  lmsLessonProgress,
  lmsGroups,
  lmsGroupSeats,
  lmsInstructors,
  lmsCourseInstructors,
  lmsAffiliates,
  lmsAffiliateConversions,
  lmsLandingPages,
  lmsPageTemplates,
  lmsOrders,
  lmsCertificates,
  lmsLessonNotes,
  lmsLessonBookmarks,
  lmsCollections,
  lmsCollectionCourses,
  users,
  mediaAssets,
  mediaVersions,
  lmsPricingOptions,
  platformSettings,
  digitalProducts,
  lmsThinkificImports,
  lmsArchive,
  sonoQuizzes,
  physicalProducts,
  lmsCertificateTemplates,
  orderBumps,
  freePreviewEnrollments,
  lmsSectionTemplates,
  lessonTemplates,
  lmsCohortSessions,
  lmsCohortAssignments,
  lmsCohortRecordings,
  lmsCohortSubmissions,
  mediaUploadFolders,
  mediaUploadResponses,
  lmsCheckoutTemplates,
  curriculumEmbedVisibility,
  organizations,
  orgSubscriptions,
  quizzes,
} from "../../drizzle/schema";
import { sendEmail, buildFreePreviewConfirmationEmail } from "../_core/email";
import { syncLessonQuizBlocksToQuestionBank } from "../lib/lessonQuizQuestionBankSync";

// ─── Helpers ──────────────────────────────────────────────────────────────────
import { generateSlug, uniqueSlug, recalcProgress, issueCertificateIfEnabled } from "./lmsHelpers";
import {
  requireCourse360BuilderSchool,
  course360BuilderRequestSchool,
  assertCourse360BuilderCourse as assertCourseOwnership,
  assertCourse360BuilderSection as assertSectionOwnership,
  assertCourse360BuilderLesson as assertLessonOwnership,
} from "../lib/course360BuilderSchoolScope";
import { course360BuilderTemplateOwnership, assertCourse360BuilderTemplate } from "../lib/course360BuilderTemplateOwnership";
import { readNativeQuizConfig } from "../lib/quizNativeConfigRuntime";
import { course360QuizStructureError } from "../lib/course360QuizTextReplacement";
async function assertAdmin(ctx: { user: { id: number; role: string } }) {
  await requireCourse360BuilderSchool(ctx);
}

// Freeze a verified server-owned school identity for all source/target checks in one request.
const builderSchoolProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const school = await requireCourse360BuilderSchool(ctx);
  return next({ ctx: { ...ctx, [course360BuilderRequestSchool]: school } });
});

async function assertStandaloneQuizForCourse(db: any, courseId: number, standaloneQuizId?: number | null) {
  if (!standaloneQuizId) return;
  const [course] = await db.select({ orgId: lmsCourses.orgId }).from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);
  const [quiz] = course?.orgId
    ? await db.select().from(quizzes).where(and(eq(quizzes.id, standaloneQuizId), eq(quizzes.orgId, course.orgId))).limit(1)
    : [];
  if (!quiz || quiz.orgId !== course.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "The selected quiz belongs to another organisation." });
  if (quiz.isPublished !== true) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Publish the selected Quiz Creator quiz before attaching it to a course. Share visibility alone does not enable course attempts." });
  const config = readNativeQuizConfig(quiz);
  const native = config.meta.nativeRevision > 0 || config.questions.some(q => typeof q?.id === "string" && typeof q?.type === "string");
  if (native) {
    if (config.meta.branchingEnabled || config.meta.drawConfig?.enabled) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Native course branching and question draws are not supported yet. Disable them before attaching this quiz." });
    const ids = config.questions.map(q => q?.id);
    if (!ids.length || ids.length > 500 || ids.some(id => typeof id !== "string" || !id || id.length > 255 || ["__proto__", "constructor", "prototype"].includes(id)) || new Set(ids).size !== ids.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Native quiz question identifiers are invalid." });
    const validation = course360QuizStructureError(config.questions);
    if (validation) throw new TRPCError({ code: "BAD_REQUEST", message: validation });
  }
}

function isPlatformAdministrator(role: string) {
  return role === "site_owner" || role === "site_admin";
}

function aiCourseBlockId(prefix: string) {
  return `${prefix}-${Date.now()}-${randomBytes(4).toString("hex")}`;
}

function escapeGeneratedInlineText(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function assertAiCourseGeneratorAccess(ctx: { user: { id: number; role: string } }, orgId: number) {
  if (isPlatformAdministrator(ctx.user.role)) return;
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [subscription] = await db
    .select()
    .from(orgSubscriptions)
    .where(eq(orgSubscriptions.orgId, orgId))
    .limit(1);
  if (!canUseAiCourseGenerator(subscription?.plan, subscription?.status, subscription ?? null)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "AI Course Generator is available on active Starter, Builder, Pro, and Enterprise organization plans.",
    });
  }
}

export function cloneLessonTemplateBlocks(blocksJson: string | null | undefined): Record<string, unknown>[] {
  if (!blocksJson) return [];
  let sourceBlocks: unknown;
  try {
    sourceBlocks = JSON.parse(blocksJson);
  } catch {
    throw new TRPCError({ code: "BAD_REQUEST", message: "The saved lesson template has invalid block data" });
  }
  if (!Array.isArray(sourceBlocks)) throw new TRPCError({ code: "BAD_REQUEST", message: "The saved lesson template has invalid block data" });
  const copyBlock = (value: unknown): Record<string, unknown> | null => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const copy = JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
    copy.id = `block_${randomBytes(10).toString("hex")}`;
    if (Array.isArray(copy.children)) copy.children = copy.children.map(copyBlock).filter(Boolean);
    if (copy.data && typeof copy.data === "object" && !Array.isArray(copy.data)) {
      const data = copy.data as Record<string, unknown>;
      if (Array.isArray(data.blocks)) data.blocks = data.blocks.map(copyBlock).filter(Boolean);
      if (Array.isArray(data.columns)) data.columns = data.columns.map((column) => {
        if (Array.isArray(column)) return column.map(copyBlock).filter(Boolean);
        if (!column || typeof column !== "object") return column;
        const columnCopy = JSON.parse(JSON.stringify(column)) as Record<string, unknown>;
        if (Array.isArray(columnCopy.blocks)) columnCopy.blocks = columnCopy.blocks.map(copyBlock).filter(Boolean);
        return columnCopy;
      });
    }
    if (Array.isArray(copy.columns)) copy.columns = copy.columns.map((column) => {
      if (!column || typeof column !== "object" || Array.isArray(column)) return column;
      const columnCopy = JSON.parse(JSON.stringify(column)) as Record<string, unknown>;
      if (Array.isArray(columnCopy.blocks)) columnCopy.blocks = columnCopy.blocks.map(copyBlock).filter(Boolean);
      return columnCopy;
    });
    return copy;
  };
  return sourceBlocks.map(copyBlock).filter((block): block is Record<string, unknown> => !!block);
}

/** Copy one lesson (and its legacy quiz) into a course/section at the given position. Callers verify ownership first. */
async function copyLessonRow(db: any, lessonId: number, targetCourseId: number, targetSectionId: number | null, position: number, titleSuffix = "") {
  const [src] = await db.select().from(lmsLessons).where(eq(lmsLessons.id, lessonId)).limit(1);
  if (!src) throw new TRPCError({ code: "NOT_FOUND" });
  const { id: _id, courseId: _c, sectionId: _s, position: _p, ...rest } = src;
  const [result] = await db.insert(lmsLessons).values({
    ...rest,
    title: titleSuffix ? `${src.title}${titleSuffix}`.slice(0, 255) : src.title,
    courseId: targetCourseId,
    sectionId: targetSectionId,
    position,
  }).$returningId();
  const [quiz] = await db.select().from(lmsQuizzes).where(eq(lmsQuizzes.lessonId, lessonId)).limit(1);
  if (quiz) {
    const { id: _qid, lessonId: _ql, ...quizRest } = quiz;
    const [newQuiz] = await db.insert(lmsQuizzes).values({ ...quizRest, lessonId: result.id }).$returningId();
    const questions = await db.select().from(lmsQuizQuestions).where(eq(lmsQuizQuestions.quizId, quiz.id));
    if (questions.length > 0) {
      await db.insert(lmsQuizQuestions).values(questions.map((q: any) => { const { id: _qi, quizId: _qqi, ...qr } = q; return { ...qr, quizId: newQuiz.id }; }));
    }
  }
  return result.id as number;
}

async function nextLessonPosition(db: any, courseId: number, sectionId: number | null) {
  const posResult = await db
    .select({ maxPos: max(lmsLessons.position) })
    .from(lmsLessons)
    .where(sectionId ? eq(lmsLessons.sectionId, sectionId) : and(eq(lmsLessons.courseId, courseId), isNull(lmsLessons.sectionId)));
  return (posResult[0]?.maxPos ?? -1) + 1;
}

const bulkLessonIds = z.array(z.number().int().positive()).min(1).max(500);

export const lmsCourseBuilderRouter = router({
  // ── Lesson fetch for editor ──
  getLessonAdmin: builderSchoolProcedure
    .input(z.object({ lessonId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertLessonOwnership(ctx, input.lessonId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [lesson] = await db.select().from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson) throw new TRPCError({ code: "NOT_FOUND" });
      return lesson;
    }),

  /** A lightweight, protected curriculum tree for LMS block editors. */
  getCurriculumById: builderSchoolProcedure
    .input(z.object({ courseId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db
        .select({ id: lmsCourses.id, title: lmsCourses.title })
        .from(lmsCourses)
        .where(eq(lmsCourses.id, input.courseId))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      const [sections, lessons] = await Promise.all([
        db.select({ id: lmsSections.id, title: lmsSections.title, position: lmsSections.position })
          .from(lmsSections)
          .where(eq(lmsSections.courseId, course.id))
          .orderBy(asc(lmsSections.position)),
        db.select({
          id: lmsLessons.id,
          sectionId: lmsLessons.sectionId,
          title: lmsLessons.title,
          position: lmsLessons.position,
        })
          .from(lmsLessons)
          .where(eq(lmsLessons.courseId, course.id))
          .orderBy(asc(lmsLessons.position)),
      ]);
      return {
        id: course.id,
        orgId: (await requireCourse360BuilderSchool(ctx)).orgId,
        title: course.title,
        sections: sections.map(section => ({
          ...section,
          lessons: lessons.filter(lesson => lesson.sectionId === section.id),
        })),
        topLevelLessons: lessons.filter(lesson => !lesson.sectionId),
      };
    }),

  /** Generate editable flashcards from active-organization lesson content or a topic. */
  generateFlashcardsFromLesson: builderSchoolProcedure
    .input(z.object({
      lessonId: z.number().int().positive().optional(),
      courseId: z.number().int().positive().optional(),
      lessonIds: z.array(z.number().int().positive()).min(1).max(20).optional(),
      topic: z.string().trim().min(3).max(2_000).optional(),
      count: z.number().int().min(1).max(30).default(10),
      cardStyle: z.enum(["understanding", "thinking", "compliance", "thought_provoking", "reflection", "custom"]).default("understanding"),
      customPrompt: z.string().trim().max(500).optional(),
    }).refine(
      value => Boolean(value.lessonId || value.courseId || value.lessonIds?.length || value.topic),
      "Choose a lesson, course, lesson selection, or topic."
    ))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      if (!orgId) throw new TRPCError({ code: "FORBIDDEN", message: "No active organization found" });
      await assertAiCourseGeneratorAccess(ctx, orgId);

      const selectedLessonIds = new Set<number>();
      if (input.lessonId) selectedLessonIds.add(input.lessonId);
      for (const lessonId of input.lessonIds ?? []) selectedLessonIds.add(lessonId);

      if (input.courseId) {
        await assertCourseOwnership(ctx, input.courseId);
        const courseLessons = await db
          .select({ id: lmsLessons.id })
          .from(lmsLessons)
          .where(eq(lmsLessons.courseId, input.courseId));
        for (const lesson of courseLessons) selectedLessonIds.add(lesson.id);
      }

      for (const lessonId of selectedLessonIds) await assertLessonOwnership(ctx, lessonId);
      const lessonSources: Array<{ title: string; content: string | null; contentBlocks: string | null }> = [];
      for (const lessonId of selectedLessonIds) {
        await assertLessonOwnership(ctx, lessonId);
        const [lesson] = await db
          .select({
            title: lmsLessons.title,
            content: lmsLessons.content,
            contentBlocks: lmsLessons.contentBlocks,
          })
          .from(lmsLessons)
          .where(eq(lmsLessons.id, lessonId))
          .limit(1);
        if (lesson) lessonSources.push(lesson);
      }

      const sourceText = lessonSources.map((lesson) => {
        const parts = [lesson.title, lesson.content ?? ""];
        if (lesson.contentBlocks) {
          try {
            const blocks = JSON.parse(lesson.contentBlocks) as Array<{ data?: Record<string, unknown> }>;
            for (const block of Array.isArray(blocks) ? blocks : []) {
              const data = block?.data ?? {};
              for (const key of ["text", "content", "title", "body", "caption"]) {
                if (typeof data[key] === "string") parts.push(data[key] as string);
              }
            }
          } catch {
            // Older malformed block data is ignored rather than sent to the model.
          }
        }
        return parts.join("\n");
      }).join("\n\n").trim();

      const userContext = input.topic?.trim() || sourceText;
      if (userContext.length < 3) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Add a topic or lesson content before generating flashcards." });
      }

      const styleInstructions: Record<typeof input.cardStyle, string> = {
        understanding: "Use clear knowledge-recall prompts and concise explanations.",
        thinking: "Use application-focused questions that encourage reasoning.",
        compliance: "Focus on safe, accurate procedures, requirements, or checklists when relevant.",
        thought_provoking: "Use nuanced scenarios or questions that encourage careful analysis.",
        reflection: "Use reflective prompts with useful self-assessment guidance.",
        custom: input.customPrompt || "Create useful study flashcards for the supplied material.",
      };
      const response = await invokeLLM({
        messages: [
          {
            role: "system",
            content: `You are a Course360 instructional designer. Create accurate, inclusive study flashcards using only supplied context. ${styleInstructions[input.cardStyle]} Do not invent claims, sources, credentials, statistics, or personal data.`,
          },
          { role: "user", content: `Create ${input.count} flashcards from this context:\n\n${userContext.slice(0, 18_000)}` },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "course360_flashcards",
            strict: true,
            schema: {
              type: "object",
              properties: {
                cards: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      front: { type: "string" },
                      back: { type: "string" },
                      hint: { type: "string" },
                    },
                    required: ["front", "back", "hint"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["cards"],
              additionalProperties: false,
            },
          },
        },
      });
      const raw = response.choices?.[0]?.message?.content;
      let parsed: { cards?: unknown } = {};
      try {
        parsed = JSON.parse(typeof raw === "string" ? raw : "{}") as { cards?: unknown };
      } catch {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "AI returned an invalid flashcard response. Please try again." });
      }
      const cards = Array.isArray(parsed.cards)
        ? parsed.cards
          .filter((card): card is { front: unknown; back: unknown; hint: unknown } => Boolean(card) && typeof card === "object")
          .map(card => ({
            front: String(card.front ?? "").trim().slice(0, 2_000),
            back: String(card.back ?? "").trim().slice(0, 4_000),
            hint: String(card.hint ?? "").trim().slice(0, 1_000),
          }))
          .filter(card => card.front.length > 0 && card.back.length > 0)
          .slice(0, input.count)
        : [];
      if (cards.length === 0) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "AI did not return usable flashcards. Please try again." });
      return { cards };
    }),
  // ── Courses ──
  listCourses: builderSchoolProcedure
    .input(z.object({
      status: z.enum(["draft", "public", "hidden", "private", "archived", "all"]).default("all"),
      type: z.enum(["course", "quiz", "download", "cohort", "all"]).default("all"),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(500).default(20),
    }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // Scope to the explicit active school, including platform administrators
      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      // Safety: if no org found, return empty to prevent data leak
      if (orgId === null) return { courses: [], total: 0 };
      const conditions: any[] = [];
      // Always filter by orgId
      conditions.push(eq(lmsCourses.orgId, orgId));
      if (input.status !== "all") conditions.push(eq(lmsCourses.status, input.status as "draft" | "public" | "hidden" | "private"));
      if (input.type !== "all") conditions.push(eq(lmsCourses.type, input.type as "course" | "quiz" | "download" | "cohort"));
      const offset = (input.page - 1) * input.pageSize;
      const courses = await db.select().from(lmsCourses).where(conditions.length ? and(...conditions) : undefined).orderBy(desc(lmsCourses.updatedAt)).limit(input.pageSize).offset(offset);
      const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(lmsCourses).where(conditions.length ? and(...conditions) : undefined);
      return { courses, total: Number(count) };
    }),

  createCourse: builderSchoolProcedure
    .input(z.object({
      title: z.string().min(1).max(255),
      subtitle: z.string().max(500).optional(),
      type: z.enum(["course", "quiz", "download", "cohort"]).default("course"),
      brand: z.enum(["teachific"]).default("teachific"),
      pricingType: z.enum(["free", "one_time", "subscription", "payment_plan", "trial_then_subscription"]).default("one_time"),
      price: z.number().min(0).default(0),
      isFree: z.boolean().default(false),
      subscriptionInterval: z.enum(["monthly", "quarterly", "annual"]).optional(),
      trialDays: z.number().int().min(0).nullable().optional(),
      accessDurationDays: z.number().int().min(1).nullable().optional(),
      downPayment: z.number().min(0).optional(),
      installmentCount: z.number().int().min(0).optional(),
      installmentAmount: z.number().min(0).optional(),
      installmentIntervalDays: z.number().int().min(1).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // Resolve the explicitly selected active school
      const courseOrgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      if (!courseOrgId) throw new TRPCError({ code: "BAD_REQUEST", message: "No organisation found for user" });
      const base = generateSlug(input.title);
      const slug = await uniqueSlug(db, base);
      const isFree = input.pricingType === "free" || input.isFree;
      const [result] = await db.insert(lmsCourses).values({
        orgId: courseOrgId,
        slug, title: input.title, subtitle: input.subtitle ?? null,
        type: input.type, brand: input.brand, price: input.price,
        isFree, pricingType: input.pricingType,
        subscriptionInterval: input.subscriptionInterval ?? null,
        trialDays: input.trialDays ?? null,
        accessDurationDays: input.accessDurationDays ?? null,
        downPayment: input.downPayment ?? null,
        installmentCount: input.installmentCount ?? null,
        installmentAmount: input.installmentAmount ?? null,
        installmentIntervalDays: input.installmentIntervalDays ?? null,
        createdByUserId: ctx.user.id,
      }).$returningId();
      // Auto-create landing page stub
      await db.insert(lmsLandingPages).values({ courseId: result.id, heroTitle: input.title, ctaText: "Enroll Now" });
      return { id: result.id, slug };
    }),

  updateCourse: builderSchoolProcedure
    .input(z.object({
      id: z.number(),
      title: z.string().min(1).max(255).optional(),
      subtitle: z.string().max(500).optional(),
      description: z.string().optional(),
      coverImageUrl: z.string().optional(),
      status: z.enum(["draft", "public", "hidden", "private", "archived"]).optional(),
      type: z.enum(["course", "quiz", "download", "cohort"]).optional(),
      enrollmentCloseDate: z.string().nullable().optional(), // ISO date string or null
      brand: z.enum(["teachific"]).optional(),
      price: z.number().min(0).optional(),
      isFree: z.boolean().optional(),
      pricingType: z.enum(["free", "one_time", "subscription", "payment_plan", "trial_then_subscription"]).optional(),
      subscriptionInterval: z.enum(["monthly", "quarterly", "annual"]).nullable().optional(),
      trialDays: z.number().int().min(0).nullable().optional(),
      accessDurationDays: z.number().int().min(1).nullable().optional(),
      downPayment: z.number().min(0).nullable().optional(),
      installmentCount: z.number().int().min(0).nullable().optional(),
      installmentAmount: z.number().min(0).nullable().optional(),
      installmentIntervalDays: z.number().int().min(1).nullable().optional(),
      hasCertificate: z.boolean().optional(),
      certificateTemplateId: z.number().int().positive().nullable().optional(),
      // CME/CE credit hours shown on certificate (e.g. "1.5")
      creditHours: z.string().max(16).nullable().optional(),
      // Optional override for the course title printed on the certificate
      certificateTitleOverride: z.string().max(512).nullable().optional(),
      isFeatured: z.boolean().optional(),
      isDrip: z.boolean().optional(),
      showInstructor: z.boolean().optional(),
      hideProgress: z.boolean().optional(),
      showProgressPercent: z.boolean().optional(),
      showLessonIcons: z.boolean().optional(),
      courseOverviewBlocks: z.string().nullable().optional(), // JSON array of Block objects
      courseOverviewTopBlocks: z.string().nullable().optional(), // JSON array — above progress bar
      courseOverviewBottomBlocks: z.string().nullable().optional(), // JSON array — below curriculum
      metaTitle: z.string().optional(),
      metaDescription: z.string().optional(),
      // Allows learner-facing screens to use the owning organization's palette
      // while retaining all stored per-course colors as a reversible override.
      inheritOrganizationTheme: z.boolean().optional(),
      // Course color scheme
      primaryColor: z.string().max(20).nullable().optional(),
      accentColor: z.string().max(20).nullable().optional(),
      gradientFrom: z.string().max(20).nullable().optional(),
      gradientTo: z.string().max(20).nullable().optional(),
      gradientDirection: z.string().max(30).nullable().optional(),
      playerColor: z.string().max(20).nullable().optional(),
      thumbnailUrl: z.string().nullable().optional(),
      showInLibrary: z.boolean().optional(),
      sendEnrollmentEmail: z.boolean().optional(),
      // Custom text labels — JSON string of { lesson, section, markComplete, nextLesson, prevLesson, submitQuiz, courseModules, completed }
      customLabels: z.string().nullable().optional(),
      // Course-level default for Mark Complete button: true = show (default), false = hide
      defaultMarkComplete: z.boolean().optional(),
      // Course player theme: 'light' or 'dark'
      playerTheme: z.enum(["light", "dark"]).optional(),
      // Multi-cohort mode: when true, sessions/assignments/recordings are scoped per cohort group
      multiCohortMode: z.boolean().optional(),
      // Purchase Terms Override
      purchaseTermsAgreement: z.string().max(1024).nullable().optional(),
      purchaseTermsLink1Label: z.string().max(255).nullable().optional(),
      purchaseTermsLink1Url: z.string().max(1024).nullable().optional(),
      purchaseTermsLink2Label: z.string().max(255).nullable().optional(),
      purchaseTermsLink2Url: z.string().max(1024).nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (input.status === "hidden" || input.status === "private") {
        const [existingCourse] = await db.select({
          orgId: lmsCourses.orgId,
          status: lmsCourses.status,
        }).from(lmsCourses).where(eq(lmsCourses.id, input.id)).limit(1);
        if (!existingCourse) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });

        // Retain pre-existing restricted courses after a downgrade, while
        // preventing a lower-tier organization from newly enabling or
        // changing hidden/private visibility through direct API calls.
        const changingRestrictedVisibility = existingCourse.status !== input.status;
        if (changingRestrictedVisibility && !isPlatformAdministrator(ctx.user.role)) {
          const [subscription] = await db.select({
            plan: orgSubscriptions.plan,
            status: orgSubscriptions.status,
          }).from(orgSubscriptions).where(eq(orgSubscriptions.orgId, existingCourse.orgId)).limit(1);
          if (!canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status, subscription ?? null)) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "Hidden and private course visibility requires an active Pro or Enterprise organization plan.",
            });
          }
        }
      }
      const { id, pricingType, defaultMarkComplete: dmc, enrollmentCloseDate, ...updates } = input;
      // Handle enrollmentCloseDate: convert ISO string to Date or null
      if (enrollmentCloseDate !== undefined) {
        (updates as any).enrollmentCloseDate = enrollmentCloseDate ? new Date(enrollmentCloseDate) : null;
      }
      if (dmc !== undefined) (updates as any).defaultMarkComplete = dmc ? 1 : 0;
      // Sync isFree with pricingType
      const extra: Record<string, any> = {};
      if (pricingType !== undefined) {
        extra.pricingType = pricingType;
        extra.isFree = pricingType === "free";
      }
            const filtered = { ...Object.fromEntries(Object.entries(updates).filter(([, v]) => v !== undefined)), ...extra };
      // Keep coverImageUrl and thumbnailUrl in sync
      if (filtered.coverImageUrl && !filtered.thumbnailUrl) filtered.thumbnailUrl = filtered.coverImageUrl;
      if (filtered.thumbnailUrl && !filtered.coverImageUrl) filtered.coverImageUrl = filtered.thumbnailUrl;
      if (Object.keys(filtered).length > 0) {
        await db.update(lmsCourses).set(filtered).where(eq(lmsCourses.id, id));
      }
      // Auto-reissue certificates when cert-related fields change
      const certFieldsChanged = ['certificateTitleOverride', 'creditHours', 'certificateTemplateId'].some(f => filtered[f] !== undefined);
      if (certFieldsChanged) {
        const enrollmentsWithCerts = await db
          .select({ enrollmentId: lmsCertificates.enrollmentId, userId: lmsCertificates.userId })
          .from(lmsCertificates)
          .where(eq(lmsCertificates.courseId, id));
        // Re-issue each certificate with forceReissue=true (fire-and-forget)
        void Promise.allSettled(enrollmentsWithCerts.map(e =>
          issueCertificateIfEnabled(db, e.enrollmentId, e.userId, id, undefined, true)
        )).catch(err => console.error('[updateCourse] cert reissue failed:', err));
      }
      return { success: true };
    }),
  deleteCourse: builderSchoolProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.id, input.id)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      const purgeAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await db.insert(lmsArchive).values({
        itemType: "course",
        originalId: course.id,
        title: course.title,
        snapshot: JSON.stringify(course),
        deletedByUserId: ctx.user.id,
        purgeAt,
      });
      await db.delete(lmsCourses).where(eq(lmsCourses.id, input.id));
      return { success: true };
    }),

  reorderCourses: builderSchoolProcedure
    .input(z.object({ courses: z.array(z.object({ id: z.number(), libraryOrder: z.number() })) }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      for (const course of input.courses) await assertCourseOwnership(ctx, course.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await Promise.all(input.courses.map(c =>
        db.update(lmsCourses).set({ libraryOrder: c.libraryOrder }).where(eq(lmsCourses.id, c.id))
      ));
      return { success: true };
    }),

  uploadCourseCoverImage: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      dataUri: z.string().min(1).max(10_000_000), // ~7.5 MB image
      mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      // Fetch the course title for the media asset name
      const [course] = await db.select({ title: lmsCourses.title }).from(lmsCourses).where(eq(lmsCourses.id, input.courseId)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });

      const b64Marker = ";base64,";
      const b64Idx = input.dataUri.indexOf(b64Marker);
      const base64Data = b64Idx >= 0 ? input.dataUri.slice(b64Idx + b64Marker.length) : input.dataUri;
      const buffer = Buffer.from(base64Data, "base64");
      const ext = input.mimeType.split("/")[1];
      const suffix = randomBytes(4).toString("hex");
      const slug = `lms-cover-${input.courseId}-${suffix}`;
      const fileName = `cover-${suffix}.${ext}`;
      const fileKey = `media-repo/${slug}/${fileName}`;

      // Upload to S3
      const { url } = await storagePut(fileKey, buffer, input.mimeType);

      // Create Media Repository asset record
      const [assetResult] = await db.insert(mediaAssets).values({
        slug,
        title: `${course.title} — Cover Image`,
        description: `Course card cover image for "${course.title}"`,
        mediaType: "image",
        mimeType: input.mimeType,
        access: "public",
        tags: "lms,cover,course",
        folder: "Course Covers",
        thumbnailUrl: url,
        createdByUserId: ctx.user.id,
      });
      const assetId = (assetResult as any).insertId as number;

      // Create version record
      await db.insert(mediaVersions).values({
        assetId,
        versionNumber: 1,
        s3Key: fileKey,
        s3Url: url,
        fileName,
        fileSize: buffer.byteLength,
        mimeType: input.mimeType,
        notes: "Auto-uploaded from LMS course settings",
        uploadedByUserId: ctx.user.id,
      });

            // Update the course coverImageUrl and thumbnailUrl (keep both in sync)
      await db.update(lmsCourses).set({ coverImageUrl: url, thumbnailUrl: url }).where(eq(lmsCourses.id, input.courseId));
      return { url, assetId };
    }),
  uploadLandingPageHeroImage: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      dataUri: z.string().min(1).max(10_000_000),
      mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      const [course] = await db.select({ title: lmsCourses.title }).from(lmsCourses).where(eq(lmsCourses.id, input.courseId)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });

      const b64Marker2 = ";base64,";
      const b64Idx2 = input.dataUri.indexOf(b64Marker2);
      const base64Data = b64Idx2 >= 0 ? input.dataUri.slice(b64Idx2 + b64Marker2.length) : input.dataUri;
      const buffer = Buffer.from(base64Data, "base64");
      const ext = input.mimeType.split("/")[1];
      const suffix = randomBytes(4).toString("hex");
      const slug = `lms-hero-${input.courseId}-${suffix}`;
      const fileName = `hero-${suffix}.${ext}`;
      const fileKey = `media-repo/${slug}/${fileName}`;

      const { url } = await storagePut(fileKey, buffer, input.mimeType);

      // Create Media Repository asset record
      const [assetResult] = await db.insert(mediaAssets).values({
        slug,
        title: `${course.title} — Hero Banner`,
        description: `Landing page hero banner for "${course.title}"`,
        mediaType: "image",
        mimeType: input.mimeType,
        access: "public",
        tags: "lms,hero,landing-page",
        folder: "Course Covers",
        thumbnailUrl: url,
        createdByUserId: ctx.user.id,
      });
      const assetId = (assetResult as any).insertId as number;

      await db.insert(mediaVersions).values({
        assetId,
        versionNumber: 1,
        s3Key: fileKey,
        s3Url: url,
        fileName,
        fileSize: buffer.byteLength,
        mimeType: input.mimeType,
        notes: "Auto-uploaded from LMS landing page editor",
        uploadedByUserId: ctx.user.id,
      });

      // Upsert the landing page heroImageUrl
      const [existing] = await db.select({ id: lmsLandingPages.id }).from(lmsLandingPages).where(eq(lmsLandingPages.courseId, input.courseId)).limit(1);
      if (existing) {
        await db.update(lmsLandingPages).set({ heroImageUrl: url }).where(eq(lmsLandingPages.courseId, input.courseId));
      } else {
        await db.insert(lmsLandingPages).values({ courseId: input.courseId, heroImageUrl: url, isCustom: true });
      }
      return { url, assetId };
    }),

  getCourse: builderSchoolProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.id, input.id)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      // Fetch org slug/domain for building org-scoped URLs (preview links, etc.)
      const [org] = await db.select({
        slug: organizations.slug,
        customDomain: organizations.customDomain,
        domainVerificationStatus: organizations.domainVerificationStatus,
      }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);
      // Batch fetch sections + all lessons in 2 parallel queries (avoids N+1)
      // Strip heavy content columns (contentBlocks, content, videoContent) from the list —
      // they are fetched on-demand by getLessonsWithBlocks when the editor opens a lesson.
      const [sections, allLessons, landingPage, cis] = await Promise.all([
        db.select().from(lmsSections).where(eq(lmsSections.courseId, course.id)).orderBy(asc(lmsSections.position)),
        db.select({
          id: lmsLessons.id,
          courseId: lmsLessons.courseId,
          sectionId: lmsLessons.sectionId,
          title: lmsLessons.title,
          type: lmsLessons.type,
          position: lmsLessons.position,
          isPreview: lmsLessons.isPreview,
          previewMode: lmsLessons.previewMode,
          dripDays: lmsLessons.dripDays,
          durationMinutes: lmsLessons.durationMinutes,
          requireVideoCompletion: lmsLessons.requireVideoCompletion,
          requireManualComplete: lmsLessons.requireManualComplete,
          prerequisiteLessonId: lmsLessons.prerequisiteLessonId,
          isPrerequisite: lmsLessons.isPrerequisite,
          showInstructor: lmsLessons.showInstructor,
          effectEnabled: lmsLessons.effectEnabled,
          effectTrigger: lmsLessons.effectTrigger,
          effectBannerText: lmsLessons.effectBannerText,
          effectBannerBgColor: lmsLessons.effectBannerBgColor,
          effectBannerTextColor: lmsLessons.effectBannerTextColor,
          effectBannerDuration: lmsLessons.effectBannerDuration,
          effectSound: lmsLessons.effectSound,
          effectSoundUrl: lmsLessons.effectSoundUrl,
          effectConfetti: lmsLessons.effectConfetti,
          effectConfettiColors: lmsLessons.effectConfettiColors,
          effectConfettiMode: lmsLessons.effectConfettiMode,
          createdAt: lmsLessons.createdAt,
          updatedAt: lmsLessons.updatedAt,
        }).from(lmsLessons).where(eq(lmsLessons.courseId, course.id)).orderBy(asc(lmsLessons.position)),
        db.select().from(lmsLandingPages).where(eq(lmsLandingPages.courseId, course.id)).limit(1),
        db.select().from(lmsCourseInstructors).where(eq(lmsCourseInstructors.courseId, course.id)),
      ]);
      // Group lessons by sectionId in JS
      const lessonsBySectionId = new Map<number, typeof allLessons>();
      const topLevelLessons: typeof allLessons = [];
      for (const lesson of allLessons) {
        if (lesson.sectionId) {
          if (!lessonsBySectionId.has(lesson.sectionId)) lessonsBySectionId.set(lesson.sectionId, []);
          lessonsBySectionId.get(lesson.sectionId)!.push(lesson);
        } else {
          topLevelLessons.push(lesson);
        }
      }
      const sectionsWithLessons = sections.map(s => ({ ...s, lessons: lessonsBySectionId.get(s.id) ?? [] }));
      return { ...course, sections: sectionsWithLessons, topLevelLessons, landingPage: landingPage[0] ?? null, courseInstructors: cis, orgSlug: org?.slug ?? null, orgCustomDomain: org?.customDomain ?? null, orgDomainVerificationStatus: org?.domainVerificationStatus ?? null };
    }),

  // ── Sections ──
  createSection: builderSchoolProcedure
    .input(z.object({ courseId: z.number(), title: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // Auto-append at end
      const posResult = await db
        .select({ maxPos: max(lmsSections.position) })
        .from(lmsSections)
        .where(eq(lmsSections.courseId, input.courseId));
      const nextPosition = (posResult[0]?.maxPos ?? -1) + 1;
      const [result] = await db.insert(lmsSections).values({ courseId: input.courseId, title: input.title, position: nextPosition }).$returningId();
      return { id: result.id };
    }),

  updateSection: builderSchoolProcedure
    .input(z.object({ id: z.number(), title: z.string().min(1).optional(), position: z.number().int().optional(), isPreview: z.boolean().optional(), dripDays: z.number().int().min(0).nullable().optional() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertSectionOwnership(ctx, input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { id, ...updates } = input;
      // Build a typed update object — dripDays is notNull() in the schema so null must be coerced to 0
      const sectionUpdate: {
        title?: string;
        position?: number;
        isPreview?: boolean;
        dripDays?: number;
      } = {};
      if (updates.title !== undefined) sectionUpdate.title = updates.title;
      if (updates.position !== undefined) sectionUpdate.position = updates.position;
      if (updates.isPreview !== undefined) sectionUpdate.isPreview = updates.isPreview;
      if (updates.dripDays !== undefined) sectionUpdate.dripDays = updates.dripDays ?? 0;
      await db.update(lmsSections).set(sectionUpdate).where(eq(lmsSections.id, id));
      return { success: true };
    }),

  deleteSection: builderSchoolProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const { courseId } = await assertSectionOwnership(ctx, input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.delete(lmsLessons).where(and(eq(lmsLessons.sectionId, input.id), or(eq(lmsLessons.courseId, courseId), isNull(lmsLessons.courseId))));
      await db.delete(lmsSections).where(eq(lmsSections.id, input.id));
      return { success: true };
    }),

  reorderSections: builderSchoolProcedure
    .input(z.object({ sections: z.array(z.object({ id: z.number(), position: z.number() })) }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      for (const section of input.sections) await assertSectionOwnership(ctx, section.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await Promise.all(input.sections.map(s => db.update(lmsSections).set({ position: s.position }).where(eq(lmsSections.id, s.id))));
      return { success: true };
    }),

  // ── Section Templates ──

  /** Save a section (with all its lessons) as a reusable template */
  saveSectionTemplate: builderSchoolProcedure
    .input(z.object({
      sectionId: z.number(),
      name: z.string().min(1).max(255),
      description: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const { orgId, courseId: sourceCourseId } = await assertSectionOwnership(ctx, input.sectionId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [section] = await db.select().from(lmsSections).where(eq(lmsSections.id, input.sectionId)).limit(1);
      if (!section) throw new TRPCError({ code: "NOT_FOUND", message: "Section not found" });
      const lessons = await db.select({
        title: lmsLessons.title,
        type: lmsLessons.type,
        content: lmsLessons.content,
        videoContent: lmsLessons.videoContent,
        embedUrl: lmsLessons.embedUrl,
        dripDays: lmsLessons.dripDays,
        durationMinutes: lmsLessons.durationMinutes,
        requireVideoCompletion: lmsLessons.requireVideoCompletion,
        requireManualComplete: lmsLessons.requireManualComplete,
        contentBlocks: lmsLessons.contentBlocks,
        learningObjectives: lmsLessons.learningObjectives,
        position: lmsLessons.position,
      }).from(lmsLessons)
        .where(and(eq(lmsLessons.sectionId, input.sectionId), or(eq(lmsLessons.courseId, sourceCourseId), isNull(lmsLessons.courseId))))
        .orderBy(asc(lmsLessons.position));
      await db.select({ templateId: course360BuilderTemplateOwnership.templateId }).from(course360BuilderTemplateOwnership).where(eq(course360BuilderTemplateOwnership.orgId, orgId)).limit(1);
      return db.transaction(async tx => {
        const [result] = await tx.insert(lmsSectionTemplates).values({
          name: input.name,
          description: input.description ?? null,
          sectionTitle: section.title,
          lessonsJson: JSON.stringify(lessons),
          lessonCount: lessons.length,
          createdByUserId: ctx.user.id,
        }).$returningId();
        await tx.insert(course360BuilderTemplateOwnership).values({
          templateKind: "section", templateId: result.id, orgId, savedByUserId: ctx.user.id,
          sourceCourseId: section.courseId, sourceSectionId: section.id, evidence: "authorized_source_section_save_v1",
        });
        return { id: result.id, orgId };
      });
    }),

  /** List all saved section templates */
  listSectionTemplates: builderSchoolProcedure
    .query(async ({ ctx }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { orgId } = await requireCourse360BuilderSchool(ctx);
      const templates = await db.select({
        orgId: course360BuilderTemplateOwnership.orgId,
        id: lmsSectionTemplates.id,
        name: lmsSectionTemplates.name,
        description: lmsSectionTemplates.description,
        sectionTitle: lmsSectionTemplates.sectionTitle,
        lessonCount: lmsSectionTemplates.lessonCount,
        createdAt: lmsSectionTemplates.createdAt,
      }).from(lmsSectionTemplates).innerJoin(course360BuilderTemplateOwnership, and(
        eq(course360BuilderTemplateOwnership.templateKind, "section"),
        eq(course360BuilderTemplateOwnership.templateId, lmsSectionTemplates.id),
        eq(course360BuilderTemplateOwnership.orgId, orgId),
      )).where(eq(course360BuilderTemplateOwnership.orgId, orgId)).orderBy(desc(lmsSectionTemplates.createdAt));
      return templates;
    }),

  /** Delete a section template */
  deleteSectionTemplate: builderSchoolProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const { db: ownershipDb, orgId } = await requireCourse360BuilderSchool(ctx);
      await assertCourse360BuilderTemplate(ownershipDb, orgId, "section", input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.delete(lmsSectionTemplates).where(eq(lmsSectionTemplates.id, input.id));
      return { success: true };
    }),

  /** Import a section template into a course (creates section + lessons) */
  importSectionTemplate: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      templateId: z.number(),
      sectionTitle: z.string().optional(), // override the template's default section title
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const { db: ownershipDb, orgId } = await assertCourseOwnership(ctx, input.courseId);
      await assertCourse360BuilderTemplate(ownershipDb, orgId, "section", input.templateId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [template] = await db.select().from(lmsSectionTemplates).where(eq(lmsSectionTemplates.id, input.templateId)).limit(1);
      if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "Template not found" });
      // Get next section position
      const posResult = await db.select({ maxPos: max(lmsSections.position) }).from(lmsSections).where(eq(lmsSections.courseId, input.courseId));
      const nextPosition = (posResult[0]?.maxPos ?? -1) + 1;
      const title = input.sectionTitle?.trim() || template.sectionTitle;
      const [sectionResult] = await db.insert(lmsSections).values({ courseId: input.courseId, title, position: nextPosition }).$returningId();
      const sectionId = sectionResult.id;
      // Insert lessons from template snapshot
      let lessons: any[] = [];
      try { lessons = JSON.parse(template.lessonsJson); } catch { lessons = []; }
      for (let i = 0; i < lessons.length; i++) {
        const l = lessons[i];
        await db.insert(lmsLessons).values({
          courseId: input.courseId,
          sectionId,
          title: l.title,
          type: l.type ?? "text",
          position: i,
          content: l.content ?? null,
          videoContent: l.videoContent ?? null,
          embedUrl: l.embedUrl ?? null,
          dripDays: l.dripDays ?? 0,
          durationMinutes: l.durationMinutes ?? null,
          requireVideoCompletion: l.requireVideoCompletion ?? 0,
          requireManualComplete: l.requireManualComplete ?? null,
          contentBlocks: l.contentBlocks ?? null,
          learningObjectives: l.learningObjectives ?? null,
        });
      }
      return { sectionId, title, lessonCount: lessons.length };
    }),

  // ── Lesson Templates ──
  /** Save a single lesson (with all its content blocks) as a reusable template */
  saveLessonTemplate: builderSchoolProcedure
    .input(z.object({
      lessonId: z.number(),
      title: z.string().min(1).max(255),
      tags: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const { courseId: ownedCourseId } = await assertLessonOwnership(ctx, input.lessonId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [lesson] = await db.select().from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
      const [course] = await db.select({ orgId: lmsCourses.orgId }).from(lmsCourses).where(eq(lmsCourses.id, ownedCourseId)).limit(1);
      if (!course?.orgId) throw new TRPCError({ code: "NOT_FOUND", message: "Owning organization not found" });
      const [result] = await db.insert(lessonTemplates).values({
        orgId: course.orgId,
        title: input.title,
        lessonType: lesson.type ?? "video",
        blocks: lesson.contentBlocks ?? "[]",
        coverImage: lesson.coverImageUrl ?? null,
        tags: input.tags ?? null,
        createdByAdminId: ctx.user.id,
      }).$returningId();
      return { id: result.id, orgId: course.orgId, success: true };
    }),
  listLessonTemplates: builderSchoolProcedure
    .query(async ({ ctx }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) return [];
      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      if (!orgId) throw new TRPCError({ code: "BAD_REQUEST", message: "No active organization context." });
      return db.select().from(lessonTemplates).where(eq(lessonTemplates.orgId, orgId)).orderBy(desc(lessonTemplates.createdAt));
    }),
  deleteLessonTemplate: builderSchoolProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      if (!orgId) throw new TRPCError({ code: "BAD_REQUEST", message: "No active organization context." });
      await db.delete(lessonTemplates).where(and(eq(lessonTemplates.id, input.id), eq(lessonTemplates.orgId, orgId)));
      return { success: true };
    }),
  /** Add independent copies of template blocks to an existing lesson. */
  applyLessonTemplate: builderSchoolProcedure
    .input(z.object({ lessonId: z.number(), templateId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const { courseId: ownedCourseId } = await assertLessonOwnership(ctx, input.lessonId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [lesson] = await db.select({ courseId: lmsLessons.courseId, contentBlocks: lmsLessons.contentBlocks }).from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      const [course] = lesson ? await db.select({ orgId: lmsCourses.orgId }).from(lmsCourses).where(eq(lmsCourses.id, ownedCourseId)).limit(1) : [];
      if (!course?.orgId) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
      const [template] = await db.select().from(lessonTemplates).where(and(eq(lessonTemplates.id, input.templateId), eq(lessonTemplates.orgId, course.orgId))).limit(1);
      if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "Template not found" });
      const templateBlocks = cloneLessonTemplateBlocks(template.blocks);
      return { success: true, addedBlockCount: templateBlocks.length, blocks: templateBlocks };
    }),

  /** Copy a section from another course into this course */
  copySectionFromCourse: builderSchoolProcedure
    .input(z.object({
      targetCourseId: z.number(),
      sourceSectionId: z.number(),
      sectionTitle: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.targetCourseId);
      const { courseId: sourceCourseId } = await assertSectionOwnership(ctx, input.sourceSectionId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [sourceSection] = await db.select().from(lmsSections).where(eq(lmsSections.id, input.sourceSectionId)).limit(1);
      if (!sourceSection) throw new TRPCError({ code: "NOT_FOUND", message: "Source section not found" });
      const sourceLessons = await db.select().from(lmsLessons)
        .where(and(eq(lmsLessons.sectionId, input.sourceSectionId), or(eq(lmsLessons.courseId, sourceCourseId), isNull(lmsLessons.courseId))))
        .orderBy(asc(lmsLessons.position));
      // Get next section position in target course
      const posResult = await db.select({ maxPos: max(lmsSections.position) }).from(lmsSections).where(eq(lmsSections.courseId, input.targetCourseId));
      const nextPosition = (posResult[0]?.maxPos ?? -1) + 1;
      const title = input.sectionTitle?.trim() || sourceSection.title;
      const [sectionResult] = await db.insert(lmsSections).values({ courseId: input.targetCourseId, title, position: nextPosition }).$returningId();
      const sectionId = sectionResult.id;
      for (let i = 0; i < sourceLessons.length; i++) {
        const l = sourceLessons[i];
        await db.insert(lmsLessons).values({
          courseId: input.targetCourseId,
          sectionId,
          title: l.title,
          type: l.type,
          position: i,
          content: l.content ?? null,
          videoContent: l.videoContent ?? null,
          embedUrl: l.embedUrl ?? null,
          dripDays: l.dripDays ?? 0,
          durationMinutes: l.durationMinutes ?? null,
          requireVideoCompletion: l.requireVideoCompletion ?? 0,
          requireManualComplete: l.requireManualComplete ?? null,
          contentBlocks: l.contentBlocks ?? null,
          learningObjectives: l.learningObjectives ?? null,
        });
      }
      return { sectionId, title, lessonCount: sourceLessons.length };
    }),

  /** List all courses with their sections (for copy-from-course picker) */
  listCoursesWithSections: builderSchoolProcedure
    .query(async ({ ctx }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      const courses = await db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId, title: lmsCourses.title, slug: lmsCourses.slug })
        .from(lmsCourses)
        .where(eq(lmsCourses.orgId, orgId))
        .orderBy(asc(lmsCourses.title));
      if (courses.length === 0) return [];
      const sections = await db.select({ id: lmsSections.id, courseId: lmsSections.courseId, title: lmsSections.title, position: lmsSections.position })
        .from(lmsSections).where(inArray(lmsSections.courseId, courses.map(course => course.id))).orderBy(asc(lmsSections.courseId), asc(lmsSections.position));
      const sectionsByCourse = new Map<number, typeof sections>();
      for (const s of sections) {
        if (!sectionsByCourse.has(s.courseId)) sectionsByCourse.set(s.courseId, []);
        sectionsByCourse.get(s.courseId)!.push(s);
      }
      return courses.map(c => ({ ...c, sections: (sectionsByCourse.get(c.id) ?? []).map(section => ({ ...section, orgId })) }));
    }),

  // ── Lessons ──
  createLesson: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      sectionId: z.number().optional(), // optional — top-level lessons have no section
      title: z.string().min(1),
      type: z.enum(["video", "text", "quiz", "download", "embed", "video_text"]).default("text"),
      position: z.number().int().default(0),
      aiDraft: z.object({ orgId: z.number().int().positive().safe(), html: z.string().min(1).max(200000) }).strict().optional(),
      content: z.string().optional(),
      videoContent: z.string().optional(),
      embedUrl: z.string().max(500).optional(),
      standaloneQuizId: z.number().int().positive().optional(),
      mediaAssetId: z.number().optional(),
      isPreview: z.boolean().default(false),
      dripDays: z.number().int().default(0),
      durationMinutes: z.number().int().optional(),
      requireVideoCompletion: z.boolean().default(false),
      requireManualComplete: z.boolean().default(false),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      if (input.sectionId) await assertSectionOwnership(ctx, input.sectionId, input.courseId);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await assertStandaloneQuizForCourse(db, input.courseId, input.standaloneQuizId);
      // Auto-calculate position: append at end of section (or course top-level)
      const posResult = await db
        .select({ maxPos: max(lmsLessons.position) })
        .from(lmsLessons)
        .where(
          input.sectionId
            ? eq(lmsLessons.sectionId, input.sectionId)
            : and(eq(lmsLessons.courseId, input.courseId), isNull(lmsLessons.sectionId))
        );
      const nextPosition = (posResult[0]?.maxPos ?? -1) + 1;
      // Build default Hero banner block pre-filled with the lesson title
      // hideButtons: true ensures the CTA button is always hidden on auto-generated lesson banners
      // Must use { id, type, data } wrapper format as expected by BlockPreview
      const defaultHeroBlock = JSON.stringify([{
        id: `hero-auto-${Date.now()}`,
        type: "hero",
        data: {
          headline: input.title,
          headline2: "",
          subheadline: "",
          hideButtons: true,
          buttons: [],
          bgType: "color",
          bgColor: "#149096",
          textColor: "#ffffff",
          align: "left",
          heroMinHeight: 150,
        },
      }]);
      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      return db.transaction(async tx => {
      let aiDraftBlocks: string | undefined;
      if (input.aiDraft !== undefined) {
        if (input.type !== "text" || countGeneratedContentWords(input.aiDraft.html) === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "An AI-created lesson must contain reviewed text content." });
        await requireCourse360AiNewLessonTarget(tx, ctx.user.id, { orgId: input.aiDraft.orgId, courseId: input.courseId, sectionId: input.sectionId }, true);
        if (orgId !== input.aiDraft.orgId) throw new TRPCError({ code: "CONFLICT", message: "The selected organization changed. Reopen Add Lesson." });
        aiDraftBlocks = JSON.stringify([...JSON.parse(defaultHeroBlock), { id: aiCourseBlockId("ai-lesson-text"), type: "text", data: { html: input.aiDraft.html } }]);
      }
      const [result] = await tx.insert(lmsLessons).values({
        orgId,
        courseId: input.courseId,
        sectionId: input.sectionId ?? null,
        title: input.title,
        type: input.type,
        position: nextPosition,
        content: input.content ?? null,
        videoContent: input.videoContent ?? null,
        embedUrl: input.embedUrl ?? null,
        standaloneQuizId: input.standaloneQuizId ?? null,
        mediaAssetId: input.mediaAssetId ?? null,
        isPreview: input.isPreview,
        dripDays: input.dripDays,
        durationMinutes: input.durationMinutes ?? null,
        requireVideoCompletion: input.requireVideoCompletion ? 1 : 0,
        requireManualComplete: input.requireManualComplete ? 1 : 0,
        contentBlocks: defaultHeroBlock,
        ...(aiDraftBlocks !== undefined ? { content: input.aiDraft!.html, contentBlocks: aiDraftBlocks, lessonStatus: "draft" } : {}),
      }).$returningId();
      // Auto-create a legacy lesson quiz only when no standalone QuizMaker quiz was selected.
      if (input.type === "quiz" && !input.standaloneQuizId) {
        await tx.insert(lmsQuizzes).values({ orgId, courseId: input.courseId, lessonId: result.id, title: input.title });
      }
      if (aiDraftBlocks !== undefined) return { id: result.id, content: input.aiDraft!.html, contentBlocks: aiDraftBlocks, lessonStatus: "draft" as const };
      return { id: result.id };
      });
    }),

  /**
   * Convert one uploaded PDF into editable lesson blocks (banners, text, cards, callouts, images)
   * that keep the PDF's look. Returns blocks: null with a reason when it can't, so the caller
   * can fall back to showing the PDF itself.
   */
  convertPdfLesson: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      fileUrl: z.string().min(1).max(2000),
      fileName: z.string().min(1).max(255),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      const key = pdfImportStorageKey(input.fileUrl, orgId);
      if (!key) throw new TRPCError({ code: "BAD_REQUEST", message: "Upload the PDF with the lesson uploader before converting it." });
      try {
        await assertAiCourseGeneratorAccess(ctx, orgId);
      } catch (e) {
        return { blocks: null, reason: e instanceof TRPCError ? `Editable PDF import uses AI. ${e.message}` : "Editable PDF import is unavailable." };
      }
      try {
        const pdfBytes = await downloadImportPdf(key);
        const result = await convertPdfToLessonBlocks({ pdfBytes, fileName: input.fileName, orgId, makeId: prefix => aiCourseBlockId(prefix) });
        return { blocks: result.blocks, reason: null, imageCount: result.imageCount, pageCount: result.pageCount };
      } catch (e) {
        console.warn("[PDF import] conversion failed:", e instanceof Error ? e.message : e);
        return { blocks: null, reason: e instanceof Error ? e.message : "The PDF could not be converted." };
      }
    }),

  /** Turn uploaded PDFs into lessons: one lesson per PDF, in the order given. */
  createPdfLessons: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      sectionId: z.number().optional(), // omitted → a new section is added to the course
      sectionTitle: z.string().max(255).optional(),
      topLevel: z.boolean().optional(), // true → course-level lessons with no section
      lessons: z.array(z.object({
        title: z.string().trim().min(1).max(255),
        fileUrl: z.string().min(1).max(2000).refine(u => u.startsWith("/") || /^https:\/\//i.test(u), "File URL must be an uploaded file"),
        fileName: z.string().min(1).max(255),
        fileSize: z.number().int().min(0).optional(),
        // Editable blocks from convertPdfLesson; omitted → the PDF is shown in an inline viewer.
        blocks: z.array(z.object({
          id: z.string().min(1).max(120),
          type: z.enum(["hero", "text", "info_cards", "callout", "image"]),
          data: z.record(z.string(), z.unknown()),
        })).max(500).optional(),
      })).min(1).max(PDF_LESSON_MAX_FILES),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      if (input.sectionId) await assertSectionOwnership(ctx, input.sectionId, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      return db.transaction(async tx => {
        let sectionId: number | null = input.sectionId ?? null;
        if (!sectionId && !input.topLevel) {
          const [secPos] = await tx.select({ maxPos: max(lmsSections.position) }).from(lmsSections).where(eq(lmsSections.courseId, input.courseId));
          const [sec] = await tx.insert(lmsSections).values({
            courseId: input.courseId,
            title: input.sectionTitle?.trim() || PDF_LESSON_DEFAULT_SECTION_TITLE,
            position: (secPos?.maxPos ?? -1) + 1,
          }).$returningId();
          sectionId = sec.id;
        }
        // Copied/template courses: match the banner styling of the course's existing lessons.
        const existing = await tx.select({ contentBlocks: lmsLessons.contentBlocks }).from(lmsLessons)
          .leftJoin(lmsSections, eq(lmsLessons.sectionId, lmsSections.id))
          .where(and(eq(lmsLessons.courseId, input.courseId), isNotNull(lmsLessons.contentBlocks)))
          .orderBy(asc(lmsSections.position), asc(lmsLessons.position)).limit(50);
        const bannerStyle = findLessonBannerStyle(existing.map(row => row.contentBlocks));
        const [lessonPos] = await tx.select({ maxPos: max(lmsLessons.position) }).from(lmsLessons).where(
          sectionId ? eq(lmsLessons.sectionId, sectionId) : and(eq(lmsLessons.courseId, input.courseId), isNull(lmsLessons.sectionId)),
        );
        let position = (lessonPos?.maxPos ?? -1) + 1;
        const lessonIds: number[] = [];
        for (const lesson of input.lessons) {
          const suffix = `${Date.now()}-${randomBytes(4).toString("hex")}`;
          let blocks: unknown[];
          if (lesson.blocks?.length) {
            // Converted lesson: keep the PDF's own banner if it has one, else add the course-styled title banner.
            const titleBanner = lesson.blocks[0].type === "hero" ? [] : [buildPdfLessonBlocks(lesson, suffix, bannerStyle)[0]];
            blocks = [...titleBanner, ...lesson.blocks, buildPdfOriginalDownloadBlock(lesson, suffix)];
          } else {
            blocks = buildPdfLessonBlocks(lesson, suffix, bannerStyle);
          }
          const contentBlocks = JSON.stringify(blocks);
          if (contentBlocks.length > 4_000_000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: `"${lesson.title}" is too large to save as one lesson. Split the PDF and try again.` });
          const [result] = await tx.insert(lmsLessons).values({
            orgId,
            courseId: input.courseId,
            sectionId,
            title: lesson.title,
            type: "text",
            position: position++,
            contentBlocks,
          }).$returningId();
          lessonIds.push(result.id);
        }
        return { sectionId, lessonIds };
      });
    }),

  updateLesson: builderSchoolProcedure
    .input(z.object({
      id: z.number(),
      title: z.string().min(1).optional(),
      type: z.enum(["video", "text", "quiz", "download", "embed", "video_text"]).optional(),
      content: z.string().nullable().optional(),
      videoContent: z.string().nullable().optional(),
      embedUrl: z.string().max(500).nullable().optional(),
      standaloneQuizId: z.number().int().positive().nullable().optional(),
      mediaAssetId: z.number().nullable().optional(),
      position: z.number().int().optional(),
      isPreview: z.boolean().optional(),
      previewMode: z.enum(["none", "preview", "preview_hide_after_purchase"]).optional(),
      dripDays: z.number().int().nullable().optional(),
      durationMinutes: z.number().int().nullable().optional(),
      requireVideoCompletion: z.boolean().optional(),
      // null = inherit from course default, true = always show, false = always hide
      requireManualComplete: z.boolean().nullable().optional(),
      contentBlocks: z.string().nullable().optional(), // JSON array of Block objects
      learningObjectives: z.string().nullable().optional(), // JSON array of strings
      showInstructor: z.enum(["inherit", "show", "hide"]).optional(),
      prerequisiteLessonId: z.number().int().nullable().optional(),
      isPrerequisite: z.boolean().optional(),
      commentsEnabled: z.boolean().optional(),
      // Whether this lesson counts toward the course completion percentage (default: true)
      countTowardCompletion: z.boolean().optional(),
      meetingLink: z.string().max(1024).nullable().optional(),
      liveStartAt: z.number().int().nullable().optional(),
      liveEndAt: z.number().int().nullable().optional(),
      lessonStatus: z.enum(["published", "draft"]).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertLessonOwnership(ctx, input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (input.contentBlocks !== undefined && hasUnsupportedNonScoringSurveyQuestionType(input.contentBlocks)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Non-scoring surveys can use only response types supported by the lesson player" });
      }
      if (input.contentBlocks !== undefined && hasCmeOnlyInlineSurveyConfiguration(input.contentBlocks)) {
        const [lessonForCme] = await db.select({ courseId: lmsLessons.courseId }).from(lmsLessons)
          .where(eq(lmsLessons.id, input.id)).limit(1);
        if (!lessonForCme?.courseId) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
        const [courseForCme] = await db.select({ orgId: lmsCourses.orgId }).from(lmsCourses)
          .where(eq(lmsCourses.id, lessonForCme.courseId)).limit(1);
        const [organizationForCme] = courseForCme ? await db.select({ cmeEnabled: organizations.cmeEnabled }).from(organizations)
          .where(eq(organizations.id, courseForCme.orgId)).limit(1) : [];
        if (!organizationForCme?.cmeEnabled) {
          throw new TRPCError({ code: "FORBIDDEN", message: "CME survey settings are available only for CME-enabled organizations" });
        }
      }
      if (input.standaloneQuizId !== undefined && input.standaloneQuizId !== null) {
        const [lesson] = await db.select({ courseId: lmsLessons.courseId }).from(lmsLessons).where(eq(lmsLessons.id, input.id)).limit(1);
        if (!lesson?.courseId) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson not found" });
        await assertStandaloneQuizForCourse(db, lesson.courseId, input.standaloneQuizId);
      }
      const { id, requireVideoCompletion, requireManualComplete, isPrerequisite, commentsEnabled, countTowardCompletion, ...rest } = input;
      const updates: Record<string, unknown> = Object.fromEntries(
        Object.entries(rest).filter(([, v]) => v !== undefined)
      );
      if (requireVideoCompletion !== undefined) updates.requireVideoCompletion = requireVideoCompletion ? 1 : 0;
      // null = inherit from course default, true = show (1), false = hide (0)
      if (requireManualComplete !== undefined) updates.requireManualComplete = requireManualComplete === null ? null : (requireManualComplete ? 1 : 0);
      if (isPrerequisite !== undefined) updates.isPrerequisite = isPrerequisite;
      if (commentsEnabled !== undefined) updates.commentsEnabled = commentsEnabled ? 1 : 0;
      if (countTowardCompletion !== undefined) updates.countTowardCompletion = countTowardCompletion;
      // Convert null dripDays to 0 (no drip)
      if (updates.dripDays === null) updates.dripDays = 0;
      // Keep isPreview in sync with previewMode for backward compat
      if (updates.previewMode !== undefined) {
        updates.isPreview = updates.previewMode !== "none";
      } else if (updates.isPreview !== undefined) {
        updates.previewMode = updates.isPreview ? "preview" : "none";
      }
      if (Object.keys(updates).length > 0) await db.update(lmsLessons).set(updates as any).where(eq(lmsLessons.id, id));
      if (input.contentBlocks !== undefined) {
        await syncLessonQuizBlocksToQuestionBank(db, id, input.contentBlocks, ctx.user.id);
      }
      // When countTowardCompletion changes, recalculate progress for all enrollments in this course
      if (countTowardCompletion !== undefined) {
        const [lesson] = await db.select({ courseId: lmsLessons.courseId }).from(lmsLessons).where(eq(lmsLessons.id, id)).limit(1);
        if (lesson?.courseId) {
          const enrollments = await db.select({ id: lmsEnrollments.id }).from(lmsEnrollments).where(eq(lmsEnrollments.courseId, lesson.courseId));
          void Promise.all(enrollments.map(e => recalcProgress(db, e.id))).catch(err =>
            console.error('[updateLesson] recalcProgress after countTowardCompletion change failed:', err)
          );
        }
      }
      return { success: true };
    }),

  /** Backfill page-builder lesson quiz and flashcard blocks into this course's org-scoped Question Bank folders. */
  backfillLessonQuizBlocksToQuestionBank: builderSchoolProcedure
    .input(z.object({ courseId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const lessons = await db.select({ id: lmsLessons.id, contentBlocks: lmsLessons.contentBlocks })
        .from(lmsLessons)
        .where(eq(lmsLessons.courseId, input.courseId));
      let created = 0;
      let updated = 0;
      for (const lesson of lessons) {
        const result = await syncLessonQuizBlocksToQuestionBank(db, lesson.id, lesson.contentBlocks, ctx.user.id);
        created += result.created;
        updated += result.updated;
      }
      return { success: true, created, updated, lessonsScanned: lessons.length };
    }),

  deleteLesson: builderSchoolProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertLessonOwnership(ctx, input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.delete(lmsLessonProgress).where(eq(lmsLessonProgress.lessonId, input.id));
      await db.delete(lmsLessons).where(eq(lmsLessons.id, input.id));
      return { success: true };
    }),

  reorderLessons: builderSchoolProcedure
    .input(z.object({ lessons: z.array(z.object({ id: z.number(), position: z.number() })) }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      for (const lesson of input.lessons) await assertLessonOwnership(ctx, lesson.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await Promise.all(input.lessons.map(l => db.update(lmsLessons).set({ position: l.position }).where(eq(lmsLessons.id, l.id))));
      return { success: true };
    }),

  /** Bulk-set lessonStatus for all lessons in a course (used by publish-course dialog) */
  bulkSetLessonStatus: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      lessonStatus: z.enum(["published", "draft"]),
      /** When true, only update lessons that are currently 'draft' → 'published'. When false, set ALL lessons. */
      onlyDrafts: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const condition = input.onlyDrafts
        ? and(eq(lmsLessons.courseId, input.courseId), eq(lmsLessons.lessonStatus, "draft"))
        : eq(lmsLessons.courseId, input.courseId);
      await db.update(lmsLessons).set({ lessonStatus: input.lessonStatus }).where(condition);
      return { success: true };
    }),

  // ── Bulk lesson actions (multi-select in the curriculum) ──
  bulkUpdateLessons: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      lessonIds: bulkLessonIds,
      lessonStatus: z.enum(["published", "draft"]).optional(),
      isPreview: z.boolean().optional(),
      countTowardCompletion: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      for (const id of input.lessonIds) await assertLessonOwnership(ctx, id, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const updates: Record<string, unknown> = {};
      if (input.lessonStatus !== undefined) updates.lessonStatus = input.lessonStatus;
      if (input.isPreview !== undefined) {
        updates.isPreview = input.isPreview;
        updates.previewMode = input.isPreview ? "preview" : "none";
      }
      if (input.countTowardCompletion !== undefined) updates.countTowardCompletion = input.countTowardCompletion;
      if (Object.keys(updates).length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Nothing to update" });
      await db.update(lmsLessons).set(updates as any).where(inArray(lmsLessons.id, input.lessonIds));
      if (input.countTowardCompletion !== undefined) {
        const enrollments = await db.select({ id: lmsEnrollments.id }).from(lmsEnrollments).where(eq(lmsEnrollments.courseId, input.courseId));
        void Promise.all(enrollments.map(e => recalcProgress(db, e.id))).catch(err =>
          console.error("[bulkUpdateLessons] recalcProgress failed:", err)
        );
      }
      return { success: true, updated: input.lessonIds.length };
    }),

  bulkDeleteLessons: builderSchoolProcedure
    .input(z.object({ courseId: z.number(), lessonIds: bulkLessonIds }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      for (const id of input.lessonIds) await assertLessonOwnership(ctx, id, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.delete(lmsLessonProgress).where(inArray(lmsLessonProgress.lessonId, input.lessonIds));
      await db.delete(lmsLessons).where(inArray(lmsLessons.id, input.lessonIds));
      return { success: true, deleted: input.lessonIds.length };
    }),

  /** Move selected lessons (in the given order) to the end of a section of the same course, or to course level. */
  bulkMoveLessons: builderSchoolProcedure
    .input(z.object({ courseId: z.number(), lessonIds: bulkLessonIds, targetSectionId: z.number().nullable() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      for (const id of input.lessonIds) await assertLessonOwnership(ctx, id, input.courseId);
      if (input.targetSectionId) await assertSectionOwnership(ctx, input.targetSectionId, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      let position = await nextLessonPosition(db, input.courseId, input.targetSectionId);
      for (const id of input.lessonIds) {
        await db.update(lmsLessons).set({ sectionId: input.targetSectionId, position: position++ }).where(eq(lmsLessons.id, id));
      }
      return { success: true, moved: input.lessonIds.length };
    }),

  /** Copy selected lessons (in the given order) into a section of this or another course in the same school. */
  bulkCopyLessons: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      lessonIds: bulkLessonIds,
      targetCourseId: z.number(),
      targetSectionId: z.number().nullable(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      await assertCourseOwnership(ctx, input.targetCourseId);
      for (const id of input.lessonIds) await assertLessonOwnership(ctx, id, input.courseId);
      if (input.targetSectionId) await assertSectionOwnership(ctx, input.targetSectionId, input.targetCourseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // Copies within the same course get a "(Copy)" suffix so they are easy to tell apart.
      const suffix = input.targetCourseId === input.courseId ? " (Copy)" : "";
      let position = await nextLessonPosition(db, input.targetCourseId, input.targetSectionId);
      const ids: number[] = [];
      for (const id of input.lessonIds) ids.push(await copyLessonRow(db, id, input.targetCourseId, input.targetSectionId, position++, suffix));
      return { success: true, ids };
    }),

  // ── Move / Copy ──
  moveLesson: builderSchoolProcedure
    .input(z.object({
      lessonId: z.number(),
      targetSectionId: z.number().nullable(), // null = top-level
      courseId: z.number(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      await assertLessonOwnership(ctx, input.lessonId, input.courseId);
      if (input.targetSectionId) await assertSectionOwnership(ctx, input.targetSectionId, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // Get next position in target section
      const posResult = await db
        .select({ maxPos: max(lmsLessons.position) })
        .from(lmsLessons)
        .where(
          input.targetSectionId
            ? eq(lmsLessons.sectionId, input.targetSectionId)
            : and(eq(lmsLessons.courseId, input.courseId), isNull(lmsLessons.sectionId))
        );
      const nextPosition = (posResult[0]?.maxPos ?? -1) + 1;
      await db.update(lmsLessons)
        .set({ sectionId: input.targetSectionId, position: nextPosition })
        .where(eq(lmsLessons.id, input.lessonId));
      return { success: true };
    }),

  copyLesson: builderSchoolProcedure
    .input(z.object({
      lessonId: z.number(),
      targetCourseId: z.number(),
      targetSectionId: z.number().nullable(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.targetCourseId);
      await assertLessonOwnership(ctx, input.lessonId);
      if (input.targetSectionId) await assertSectionOwnership(ctx, input.targetSectionId, input.targetCourseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [src] = await db.select().from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);
      if (!src) throw new TRPCError({ code: "NOT_FOUND" });
      const posResult = await db
        .select({ maxPos: max(lmsLessons.position) })
        .from(lmsLessons)
        .where(
          input.targetSectionId
            ? eq(lmsLessons.sectionId, input.targetSectionId)
            : and(eq(lmsLessons.courseId, input.targetCourseId), isNull(lmsLessons.sectionId))
        );
      const nextPosition = (posResult[0]?.maxPos ?? -1) + 1;
      const { id: _id, courseId: _c, sectionId: _s, position: _p, ...rest } = src;
      const [result] = await db.insert(lmsLessons).values({
        ...rest,
        courseId: input.targetCourseId,
        sectionId: input.targetSectionId,
        position: nextPosition,
      }).$returningId();
      // Copy quiz if present
      const [quiz] = await db.select().from(lmsQuizzes).where(eq(lmsQuizzes.lessonId, input.lessonId)).limit(1);
      if (quiz) {
        const { id: _qid, lessonId: _ql, ...quizRest } = quiz;
        const [newQuiz] = await db.insert(lmsQuizzes).values({ ...quizRest, lessonId: result.id }).$returningId();
        const questions = await db.select().from(lmsQuizQuestions).where(eq(lmsQuizQuestions.quizId, quiz.id));
        if (questions.length > 0) {
          await db.insert(lmsQuizQuestions).values(questions.map(q => { const { id: _qi, quizId: _qqi, ...qr } = q; return { ...qr, quizId: newQuiz.id }; }));
        }
      }
      return { id: result.id };
    }),

  copyModule: builderSchoolProcedure
    .input(z.object({
      sectionId: z.number(),
      targetCourseId: z.number(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.targetCourseId);
      const { courseId: sourceCourseId } = await assertSectionOwnership(ctx, input.sectionId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [srcSection] = await db.select().from(lmsSections).where(eq(lmsSections.id, input.sectionId)).limit(1);
      if (!srcSection) throw new TRPCError({ code: "NOT_FOUND" });
      // Get next section position in target course
      const secPosResult = await db.select({ maxPos: max(lmsSections.position) }).from(lmsSections).where(eq(lmsSections.courseId, input.targetCourseId));
      const nextSecPos = (secPosResult[0]?.maxPos ?? -1) + 1;
      const [newSection] = await db.insert(lmsSections).values({
        courseId: input.targetCourseId,
        title: srcSection.title,
        position: nextSecPos,
        dripDays: srcSection.dripDays,
      }).$returningId();
      // Copy all lessons in the section
      const lessons = await db.select().from(lmsLessons).where(and(eq(lmsLessons.sectionId, input.sectionId), or(eq(lmsLessons.courseId, sourceCourseId), isNull(lmsLessons.courseId)))).orderBy(asc(lmsLessons.position));
      for (const lesson of lessons) {
        const { id: _id, courseId: _c, sectionId: _s, ...rest } = lesson;
        const [newLesson] = await db.insert(lmsLessons).values({
          ...rest,
          courseId: input.targetCourseId,
          sectionId: newSection.id,
        }).$returningId();
        // Copy quiz if present
        const [quiz] = await db.select().from(lmsQuizzes).where(eq(lmsQuizzes.lessonId, lesson.id)).limit(1);
        if (quiz) {
          const { id: _qid, lessonId: _ql, ...quizRest } = quiz;
          const [newQuiz] = await db.insert(lmsQuizzes).values({ ...quizRest, lessonId: newLesson.id }).$returningId();
          const questions = await db.select().from(lmsQuizQuestions).where(eq(lmsQuizQuestions.quizId, quiz.id));
          if (questions.length > 0) {
            await db.insert(lmsQuizQuestions).values(questions.map(q => { const { id: _qi, quizId: _qqi, ...qr } = q; return { ...qr, quizId: newQuiz.id }; }));
          }
        }
      }
      return { id: newSection.id };
    }),

  // ── Lesson Effects ──
  updateLessonEffect: builderSchoolProcedure
    .input(z.object({
      id: z.number(),
      effectEnabled: z.boolean(),
      effectTrigger: z.enum(["lesson_start", "lesson_complete"]),
      effectBannerText: z.string().max(500).optional(),
      effectBannerBgColor: z.string().max(20).optional(),
      effectBannerTextColor: z.string().max(20).optional(),
      effectBannerDuration: z.number().int().min(1).max(60).optional(),
      effectSound: z.string().max(50).optional(),
      effectSoundUrl: z.string().max(500).optional(),
      effectConfetti: z.boolean(),
      effectConfettiColors: z.string().max(500).optional(),
      effectConfettiMode: z.enum(["fall", "cannon"]).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertLessonOwnership(ctx, input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.update(lmsLessons).set({
        effectEnabled: input.effectEnabled,
        effectTrigger: input.effectTrigger,
        effectBannerText: input.effectBannerText ?? null,
        effectBannerBgColor: input.effectBannerBgColor ?? null,
        effectBannerTextColor: input.effectBannerTextColor ?? null,
        effectBannerDuration: input.effectBannerDuration ?? 5,
        effectSound: input.effectSound ?? null,
        effectSoundUrl: input.effectSoundUrl ?? null,
        effectConfetti: input.effectConfetti,
        effectConfettiColors: input.effectConfettiColors ?? null,
        effectConfettiMode: input.effectConfettiMode ?? "fall",
      }).where(eq(lmsLessons.id, input.id));
      return { success: true };
    }),

  // ===== getAfterPurchase =====
  getAfterPurchase: builderSchoolProcedure
    .input(z.object({ courseId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db
        .select({
          id: lmsCourses.id,
          title: lmsCourses.title,
          customThankYouEnabled: lmsCourses.customThankYouEnabled,
          customThankYouBlocks: lmsCourses.customThankYouBlocks,
          postPurchaseRedirectUrl: lmsCourses.postPurchaseRedirectUrl,
          welcomeEmailEnabled: lmsCourses.welcomeEmailEnabled,
          welcomeEmailSubject: lmsCourses.welcomeEmailSubject,
          welcomeEmailBody: lmsCourses.welcomeEmailBody,
          upsellEnabled: lmsCourses.upsellEnabled,
          upsellCourseId: lmsCourses.upsellCourseId,
          upsellProductType: lmsCourses.upsellProductType,
          upsellProductId: lmsCourses.upsellProductId,
          upsellHeadline: lmsCourses.upsellHeadline,
          upsellDescription: lmsCourses.upsellDescription,
          hidePricingOptions: lmsCourses.hidePricingOptions,
          completionRedirectUrl: lmsCourses.completionRedirectUrl,
          completionEmailEnabled: lmsCourses.completionEmailEnabled,
          completionEmailSubject: lmsCourses.completionEmailSubject,
          completionEmailBody: lmsCourses.completionEmailBody,
        })
        .from(lmsCourses)
        .where(eq(lmsCourses.id, input.courseId))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      return course;
    }),

  // ===== updateAfterPurchase =====
  updateAfterPurchase: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      customThankYouEnabled: z.boolean().optional(),
      customThankYouBlocks: z.string().nullable().optional(),
      postPurchaseRedirectUrl: z.string().max(1024).nullable().optional(),
      welcomeEmailEnabled: z.boolean().optional(),
      welcomeEmailSubject: z.string().max(500).nullable().optional(),
      welcomeEmailBody: z.string().nullable().optional(),
      upsellEnabled: z.boolean().optional(),
      upsellCourseId: z.number().nullable().optional(),
      upsellProductType: z.enum(["course", "quiz", "webinar", "download", "membership"]).nullable().optional(),
      upsellProductId: z.number().nullable().optional(),
      upsellHeadline: z.string().max(500).nullable().optional(),
      upsellDescription: z.string().nullable().optional(),
      hidePricingOptions: z.boolean().optional(),
      completionRedirectUrl: z.string().max(1024).nullable().optional(),
      completionEmailEnabled: z.boolean().optional(),
      completionEmailSubject: z.string().max(500).nullable().optional(),
      completionEmailBody: z.string().nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { courseId, ...updates } = input;
      await assertCourseOwnership(ctx, courseId);
      const filtered = Object.fromEntries(Object.entries(updates).filter(([, v]) => v !== undefined));
      if (Object.keys(filtered).length > 0) {
        await db.update(lmsCourses).set(filtered).where(eq(lmsCourses.id, courseId));
      }
      return { success: true };
    }),

  // ===== Course waitlist settings =====
  getCourseWaitlistSettings: builderSchoolProcedure
    .input(z.object({ courseId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db
        .select({
          waitlistEnabled: lmsCourses.waitlistEnabled,
          waitlistHeading: lmsCourses.waitlistHeading,
          waitlistBody: lmsCourses.waitlistBody,
          waitlistCtaLabel: lmsCourses.waitlistCtaLabel,
          waitlistCtaUrl: lmsCourses.waitlistCtaUrl,
          waitlistRedirectUrl: lmsCourses.waitlistRedirectUrl,
          waitlistSuccessMessage: lmsCourses.waitlistSuccessMessage,
        })
        .from(lmsCourses)
        .where(eq(lmsCourses.id, input.courseId))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      return course;
    }),

  updateCourseWaitlistSettings: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      waitlistEnabled: z.boolean(),
      waitlistHeading: z.string().max(512).nullable().optional(),
      waitlistBody: z.string().nullable().optional(),
      waitlistCtaLabel: z.string().max(255).nullable().optional(),
      waitlistCtaUrl: z.string().max(1024).nullable().optional(),
      waitlistRedirectUrl: z.string().max(1024).nullable().optional(),
      waitlistSuccessMessage: z.string().nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { courseId, ...updates } = input;
      await db.update(lmsCourses).set(updates).where(eq(lmsCourses.id, courseId));
      return { success: true };
    }),

  // ===== getCheckoutPageConfig =====
  getCheckoutPageConfig: builderSchoolProcedure
    .input(z.object({ courseId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db
        .select({ checkoutPageConfig: lmsCourses.checkoutPageConfig })
        .from(lmsCourses)
        .where(eq(lmsCourses.id, input.courseId))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      return { config: course.checkoutPageConfig ?? null };
    }),

  // ===== saveCheckoutPageConfig =====
  saveCheckoutPageConfig: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      config: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      try { JSON.parse(input.config); } catch {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid JSON config" });
      }
      await db.update(lmsCourses).set({ checkoutPageConfig: input.config }).where(eq(lmsCourses.id, input.courseId));
      return { success: true };
    }),

  // ===== getPublicCheckoutPageConfig =====
  getPublicCheckoutPageConfig: publicProcedure
    .input(z.object({ courseId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db
        .select({ checkoutPageConfig: lmsCourses.checkoutPageConfig })
        .from(lmsCourses)
        .where(eq(lmsCourses.id, input.courseId))
        .limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND" });
      return { config: course.checkoutPageConfig ?? null };
    }),

  // ===== listCheckoutTemplates =====
  listCheckoutTemplates: builderSchoolProcedure
    .query(async ({ ctx }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { orgId } = await requireCourse360BuilderSchool(ctx);
      const templates = await db.select({
          orgId: course360BuilderTemplateOwnership.orgId,
          id: lmsCheckoutTemplates.id,
          name: lmsCheckoutTemplates.name,
          description: lmsCheckoutTemplates.description,
          config: lmsCheckoutTemplates.config,
          createdAt: lmsCheckoutTemplates.createdAt,
        })
        .from(lmsCheckoutTemplates).innerJoin(course360BuilderTemplateOwnership, and(
          eq(course360BuilderTemplateOwnership.templateKind, "checkout"),
          eq(course360BuilderTemplateOwnership.templateId, lmsCheckoutTemplates.id),
          eq(course360BuilderTemplateOwnership.orgId, orgId),
        ))
        .where(eq(course360BuilderTemplateOwnership.orgId, orgId))
        .orderBy(desc(lmsCheckoutTemplates.createdAt));
      return templates;
    }),

  // ===== saveCheckoutTemplate =====
  saveCheckoutTemplate: builderSchoolProcedure
    .input(z.object({
      name: z.string().min(1).max(255),
      description: z.string().max(1000).optional(),
      config: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      try { JSON.parse(input.config); } catch {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid JSON config" });
      }
      const { orgId } = await requireCourse360BuilderSchool(ctx);
      await db.select({ templateId: course360BuilderTemplateOwnership.templateId }).from(course360BuilderTemplateOwnership).where(eq(course360BuilderTemplateOwnership.orgId, orgId)).limit(1);
      return db.transaction(async tx => {
        const [result] = await tx.insert(lmsCheckoutTemplates).values({
          name: input.name,
          description: input.description ?? null,
          config: input.config,
          createdByUserId: ctx.user.id,
        });
        const id = (result as any).insertId as number;
        await tx.insert(course360BuilderTemplateOwnership).values({
          templateKind: "checkout", templateId: id, orgId, savedByUserId: ctx.user.id,
          evidence: "authorized_active_school_checkout_save_v1",
        });
        return { id, orgId, success: true };
      });
    }),

  // ===== deleteCheckoutTemplate =====
  deleteCheckoutTemplate: builderSchoolProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const { db: ownershipDb, orgId } = await requireCourse360BuilderSchool(ctx);
      await assertCourse360BuilderTemplate(ownershipDb, orgId, "checkout", input.id);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.delete(lmsCheckoutTemplates).where(eq(lmsCheckoutTemplates.id, input.id));
      return { success: true };
    }),

  // ===== listCoursesWithLessons =====
  listCoursesWithLessons: builderSchoolProcedure
    .query(async ({ ctx }) => {
      await assertAdmin(ctx);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;
      const courses = await db.select({ id: lmsCourses.id, orgId: lmsCourses.orgId, title: lmsCourses.title, slug: lmsCourses.slug, type: lmsCourses.type })
        .from(lmsCourses)
        .where(eq(lmsCourses.orgId, orgId))
        .orderBy(asc(lmsCourses.title));
      if (courses.length === 0) return [];
      const sections = await db.select({ id: lmsSections.id, courseId: lmsSections.courseId, title: lmsSections.title, position: lmsSections.position })
        .from(lmsSections).where(inArray(lmsSections.courseId, courses.map(course => course.id))).orderBy(asc(lmsSections.courseId), asc(lmsSections.position));
      const lessons = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, title: lmsLessons.title, type: lmsLessons.type, position: lmsLessons.position })
        .from(lmsLessons).where(inArray(lmsLessons.courseId, courses.map(course => course.id))).orderBy(asc(lmsLessons.courseId), asc(lmsLessons.position));
      // Build tree
      const result = courses.map(c => ({
        ...c,
        sections: sections
          .filter(s => s.courseId === c.id)
          .map(s => ({
            ...s,
            orgId,
            lessons: lessons.filter(l => l.sectionId === s.id && l.courseId === c.id).map(lesson => ({ ...lesson, orgId })),
          })),
        topLevelLessons: lessons.filter(l => l.courseId === c.id && !l.sectionId).map(lesson => ({ ...lesson, orgId })),
      }));
      return result;
    }),

  // ─── Curriculum Embed Visibility ───────────────────────────────────────────────────
  getCurriculumEmbedVisibility: builderSchoolProcedure
    .input(z.object({ courseId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const rows = await db
        .select()
        .from(curriculumEmbedVisibility)
        .where(eq(curriculumEmbedVisibility.courseId, input.courseId));
      const hiddenMap: Record<string, boolean> = {};
      for (const row of rows) {
        if (row.hidden) hiddenMap[`${row.itemType}_${row.itemId}`] = true;
      }
      return { hiddenMap, rows };
    }),

  setCurriculumEmbedVisibility: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      items: z.array(z.object({
        itemType: z.enum(["section", "lesson"]),
        itemId: z.number(),
        hidden: z.boolean(),
      })),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      for (const item of input.items) {
        if (item.itemType === "section") await assertSectionOwnership(ctx, item.itemId, input.courseId);
        else await assertLessonOwnership(ctx, item.itemId, input.courseId);
      }
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      for (const item of input.items) {
        await db
          .insert(curriculumEmbedVisibility)
          .values({
            courseId: input.courseId,
            itemType: item.itemType,
            itemId: item.itemId,
            hidden: item.hidden,
          })
          .onDuplicateKeyUpdate({ set: { hidden: item.hidden } });
      }
      return { success: true, updated: input.items.length };
    }),

  // ─── AI: Generate Course Outline ─────────────────────────────────────────────
  generateCourseOutline: builderSchoolProcedure
    .input(z.object({
      courseId: z.number(),
      prompt: z.string().min(5).max(2000),
      courseDescription: z.string().max(4000).optional(),
      numSections: z.number().int().min(1).max(6).default(4),
      numLessonsPerSection: z.number().int().min(1).max(5).default(3),
      structureMode: z.enum(["manual", "ai"]).default("manual"),
      previewOnly: z.boolean().default(false),
      includeUnsplashImages: z.boolean().default(true),
      includeAiImages: z.boolean().default(true),
      sourceFiles: z.array(course360AiSourceInput).min(1).max(3).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      await assertCourseOwnership(ctx, input.courseId);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [course] = await db.select({
        orgId: lmsCourses.orgId,
        title: lmsCourses.title,
        description: lmsCourses.description,
        subtitle: lmsCourses.subtitle,
        primaryColor: lmsCourses.primaryColor,
      }).from(lmsCourses).where(eq(lmsCourses.id, input.courseId)).limit(1);
      if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found." });
      await assertAiCourseGeneratorAccess(ctx, course.orgId);
      const sourceFiles = input.sourceFiles ?? [];
      const owner = { orgId: course.orgId, userId: ctx.user.id };
      if (sourceFiles.length || input.structureMode === "ai") {
        const [subscription] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, course.orgId)).limit(1);
        if (!canUseCourse360AdvancedAi(subscription?.plan, subscription?.status)) throw new TRPCError({ code: "FORBIDDEN", message: "Source-aware and AI-planned course generation requires an active Pro or Enterprise organization plan." });
      }
      let sourceContext: string;
      try { sourceContext = await buildCourseSourceContext(sourceFiles, owner); }
      catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Re-upload the source file." }); }
      const structure = { structureMode: input.structureMode, moduleCount: input.numSections, lessonsPerModule: input.numLessonsPerSection };

      const systemPrompt = `You are an expert instructional designer for Course360. Produce accurate, original, inclusive learner-facing course material in United States English. Follow the organization's course context and author-supplied details. Do not invent endorsements, outcomes, credentials, legal claims, citations, patient details, statistics, or product features. Return only valid JSON matching the requested schema exactly.`;

      const courseDescription = input.courseDescription?.trim() || course.description || course.subtitle || "No saved course description yet.";
      const userPrompt = `Build the curriculum for this existing Course360 course:

Course title: "${course.title}"
Course description: "${courseDescription}"
Author's notes and required details: "${input.prompt}"

Requirements:
- ${getCourse360AiStructureInstructions(structure)}
- Each lesson must have a clear title and 3-5 substantial paragraphs of original instructional HTML content using <h2>, <h3>, <p>, <ul>, <ol>, <li>, <strong>, and <em> tags
- Each lesson's body should be approximately 350-550 words, with a clear introduction, practical explanation, at least one application or example, and a concise conclusion
- Provide exactly 3 concise key takeaways, one learner reflection question, and one safe practice activity for every lesson
- Content must be ready to edit and publish as learner-facing lesson material
- Use United States English spelling throughout

${sourceContext}

Return JSON with this exact shape:
{
  "courseTitle": "string",
  "sections": [
    {
      "title": "string",
      "lessons": [
        {
          "title": "string",
          "content": "string (HTML)",
          "takeaways": ["string", "string", "string"],
          "reflectionQuestion": "string",
          "practiceActivity": "string"
        }
      ]
    }
  ]
}`;

      let outline: {
        courseTitle: string;
        sections: Array<{
          title: string;
          lessons: Array<{
            title: string;
            content: string;
            takeaways: string[];
            reflectionQuestion: string;
            practiceActivity: string;
          }>;
        }>;
      };
      try {
        const sourceMessage = await buildCourse360SourceMessage(userPrompt, sourceFiles, owner, { openAiNativePdf: resolveCourse360ChatConfiguration()?.backend === "openai" });
        const response = await invokeCourse360SourceLLM({
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: sourceMessage },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "course_outline",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  courseTitle: { type: "string" },
                  sections: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        title: { type: "string" },
                        lessons: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              title: { type: "string" },
                              content: { type: "string" },
                              takeaways: { type: "array", items: { type: "string" } },
                              reflectionQuestion: { type: "string" },
                              practiceActivity: { type: "string" },
                            },
                            required: ["title", "content", "takeaways", "reflectionQuestion", "practiceActivity"],
                            additionalProperties: false,
                          },
                        },
                      },
                      required: ["title", "lessons"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["courseTitle", "sections"],
                additionalProperties: false,
              },
            },
          },
        });
        if (response.choices?.[0]?.finish_reason === "length") throw new Error("AI could not finish the full curriculum. Try a focused subject or smaller counts. No course content has been saved.");
        const raw = response.choices?.[0]?.message?.content ?? "{}";
        outline = typeof raw === "string" ? JSON.parse(raw) : raw;
      } catch (e: any) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `AI generation failed: ${e?.message ?? "unknown error"}` });
      }

      if (!outline?.sections?.length) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "AI returned an empty outline. Please try again with a more detailed prompt." });
      }
      try { assertCourse360GeneratedStructure(outline, structure); }
      catch (error) { throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: error instanceof Error ? error.message : "AI returned an incomplete curriculum." }); }
      // Optional review-only mode must never generate paid images or write curriculum.
      if (input.previewOnly) return { success: true, preview: outline, courseTitle: outline.courseTitle, sections: [], visuals: { curatedUnsplashImages: 0, generatedAiImages: 0 } };

      // Image creation is deliberately non-blocking for the curriculum itself. A
      // failed image request falls back to the reviewed Unsplash visual below,
      // so a transient provider failure never loses the generated lesson work.
      const aiModuleVisuals = new Map<number, string>();
      if (input.includeAiImages) {
        for (const [sectionIndex, section] of outline.sections.entries()) {
          const firstLesson = section.lessons[0];
          const imagePrompt = [
            "Create an original, polished editorial course illustration.",
            `Course: ${course.title}.`,
            `Module: ${section.title}.`,
            `Lesson focus: ${firstLesson?.title ?? section.title}.`,
            "Use a respectful, inclusive educational scene. Do not include text, lettering, logos, watermarks, trademarks, patient-identifying details, or inaccurate clinical claims.",
            "Use a clean 16:9 horizontal composition with room for surrounding lesson content.",
          ].join(" ").slice(0, 1000);
          try {
            const generated = await generateImage({ prompt: imagePrompt });
            if (generated.url) aiModuleVisuals.set(sectionIndex, generated.url);
          } catch {
            // The curated Unsplash visual remains available for this lesson.
          }
        }
      }

      const posResult = await db
        .select({ maxPos: max(lmsSections.position) })
        .from(lmsSections)
        .where(eq(lmsSections.courseId, input.courseId));
      let sectionPosition = (posResult[0]?.maxPos ?? -1) + 1;

      const createdSections: Array<{ id: number; title: string; lessons: Array<{ id: number; title: string }> }> = [];

      let curatedVisualCount = 0;
      for (const [sectionIndex, sectionData] of outline.sections.entries()) {
        const [sectionResult] = await db
          .insert(lmsSections)
          .values({ orgId: course.orgId, courseId: input.courseId, title: sectionData.title, position: sectionPosition++ })
          .$returningId();
        const sectionId = sectionResult.id;
        const createdLessons: Array<{ id: number; title: string }> = [];
        let lessonPosition = 0;

        for (const [lessonIndex, lessonData] of sectionData.lessons.entries()) {
          const content = cleanGeneratedLessonContent(lessonData.content);
          const takeaways = Array.isArray(lessonData.takeaways)
            ? lessonData.takeaways.filter(item => typeof item === "string" && item.trim()).slice(0, 3)
            : [];
          const blocks: Array<{ id: string; type: string; data: Record<string, unknown> }> = [{
            id: aiCourseBlockId("hero-auto"),
            type: "hero",
            data: { headline: lessonData.title, headline2: "", subheadline: sectionData.title, hideButtons: true, buttons: [], bgType: "color", bgColor: course.primaryColor || "#179ca3", textColor: "#ffffff", align: "left", heroMinHeight: 150 },
          }];

          const aiVisualUrl = lessonIndex === 0 ? aiModuleVisuals.get(sectionIndex) : undefined;
          if (aiVisualUrl) {
            blocks.push({
              id: aiCourseBlockId("ai-image-auto"),
              type: "ai_image",
              data: { url: aiVisualUrl, alt: `AI-generated course visual for ${lessonData.title}`, caption: "", align: "center", maxWidth: "100%", showShadow: true, source: "ai" },
            });
          }

          blocks.push({
            id: aiCourseBlockId("text-auto"),
            type: "text",
            data: { html: content, align: "left", bgColor: "#ffffff", textColor: "#1a1a1a" },
          });

          if (input.includeUnsplashImages) {
            const visual = selectCuratedUnsplashCourseVisual(`${course.title} ${sectionData.title} ${lessonData.title} ${input.prompt}`);
            blocks.push({
              id: aiCourseBlockId("unsplash-image-auto"),
              type: "image",
              data: { url: visual.url, alt: `${lessonData.title} — ${visual.alt}`, caption: "", align: "center", maxWidth: "100%", showShadow: true, source: "unsplash" },
            });
            curatedVisualCount += 1;
          }

          if (takeaways.length > 0) {
            blocks.push({
              id: aiCourseBlockId("takeaways-auto"),
              type: "checklist",
              data: { headline: "Key Takeaways", items: takeaways, accentColor: course.primaryColor || "#179ca3", bgColor: "#ffffff" },
            });
          }

          blocks.push({
            id: aiCourseBlockId("apply-auto"),
            type: "faq",
            data: {
              headline: "Reflect & Apply",
              accentColor: course.primaryColor || "#179ca3",
              items: [
                { q: "Reflection question", a: `<p>${escapeGeneratedInlineText(lessonData.reflectionQuestion)}</p>` },
                { q: "Practice activity", a: `<p>${escapeGeneratedInlineText(lessonData.practiceActivity)}</p>` },
              ],
            },
          });

          const contentBlocks = JSON.stringify(blocks);

          const [lessonResult] = await db
            .insert(lmsLessons)
            .values({ orgId: course.orgId, courseId: input.courseId, sectionId, title: lessonData.title, type: "text", position: lessonPosition++, content, contentBlocks })
            .$returningId();
          createdLessons.push({ id: lessonResult.id, title: lessonData.title });
        }
        createdSections.push({ id: sectionId, title: sectionData.title, lessons: createdLessons });
      }

      return {
        success: true,
        courseTitle: outline.courseTitle,
        sections: createdSections,
        visuals: {
          curatedUnsplashImages: curatedVisualCount,
          generatedAiImages: aiModuleVisuals.size,
        },
      };
    }),

  // ─── AI: Generate Lesson Content ─────────────────────────────────────────────
  generateLessonContent: builderSchoolProcedure
    .input(z.object({
      prompt: z.string().min(5).max(2000),
      existingContent: z.string().optional(),
      contentType: z.enum(["lesson", "section", "outline", "summary", "explanation", "exercise"]).default("lesson"),
      newLessonTarget: course360AiNewLessonTarget.optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const targetDb = input.newLessonTarget ? await getDb() : null;
      if (input.newLessonTarget && !targetDb) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
      const targetBefore = input.newLessonTarget && targetDb ? await requireCourse360AiNewLessonTarget(targetDb, ctx.user.id, input.newLessonTarget) : null;

      const systemPrompt = `You are an expert instructional designer and content writer. You write clear, engaging educational content in United States English. Always return well-formatted HTML content using tags like <h2>, <h3>, <p>, <ul>, <ol>, <li>, <strong>, <em>, <blockquote>. Do not include <html>, <head>, or <body> tags — return only the inner content HTML.`;

      const existingNote = input.existingContent
        ? `\n\nExisting content to expand or improve upon:\n${input.existingContent.replace(/<[^>]+>/g, "").slice(0, 500)}`
        : "";

      const typeInstructions: Record<string, string> = {
        lesson: `Write a complete lesson with an introduction, main content sections, key takeaways, and a summary. ${fullLessonLengthRequirement()}`,
        section: "Write a module overview that introduces the topic and outlines what learners will cover.",
        outline: "Write a structured outline with headings and brief descriptions for each point.",
        summary: "Write a concise summary of the key concepts.",
        explanation: "Write a clear, detailed explanation suitable for learners new to the topic.",
        exercise: "Write a practical exercise or activity with clear instructions and expected outcomes.",
      };

      const userPrompt = `${typeInstructions[input.contentType] ?? typeInstructions.lesson}\n\nTopic / instructions: ${input.prompt}${existingNote}\n\nReturn only the HTML content (no markdown code fences, no outer HTML tags).`;

      try {
        const response = await invokeLLM({
          messages: [
            { role: "system", content: systemPrompt },
            ...(targetBefore ? [{ role: "user" as const, content: targetBefore.context }] : []),
            { role: "user", content: userPrompt },
          ],
        });
        const initialContent = response.choices?.[0]?.message?.content;
        let cleaned = cleanGeneratedLessonContent(typeof initialContent === "string" ? initialContent : "");
        let wordCount = countGeneratedContentWords(cleaned);
        const isFullLesson = requiresFullLessonMinimum(input.contentType);

        if (isFullLesson && wordCount < 1500) {
          const expanded = await invokeLLM({
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: buildFullLessonExpansionPrompt({ content: cleaned, wordCount }) },
            ],
          });
          const expandedContent = expanded.choices?.[0]?.message?.content;
          cleaned = cleanGeneratedLessonContent(typeof expandedContent === "string" ? expandedContent : "");
          wordCount = countGeneratedContentWords(cleaned);
        }

        if (isFullLesson && wordCount < 1500) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: `AI could not complete the required 1,500-word full lesson. It returned ${wordCount} words; please try again.`,
          });
        }

        if (input.newLessonTarget && targetDb && targetBefore) assertCourse360AiNewLessonUnchanged(targetBefore, await requireCourse360AiNewLessonTarget(targetDb, ctx.user.id, input.newLessonTarget));
        return { success: true, content: cleaned, wordCount, minimumWordCount: isFullLesson ? 1500 : null };
      } catch (e: any) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `AI generation failed: ${e?.message ?? "unknown error"}` });
      }
    }),

  /**
   * generateImage — generate an image from a text prompt using the built-in image service.
   * Returns a public S3 URL for the generated image.
   */
  generateImage: builderSchoolProcedure
    .input(z.object({
      prompt: z.string().min(1).max(1000),
      orgId: z.number().int().positive(),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAdmin(ctx);
      const { orgId } = await requireCourse360BuilderSchool(ctx);
      if (orgId !== input.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select the active organization before generating an image" });
      try {
        const { url } = await generateImage({ prompt: input.prompt });
        return { success: true, url: url ?? "" };
      } catch (e: any) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `Image generation failed: ${e?.message ?? "unknown error"}` });
      }
    }),
});
