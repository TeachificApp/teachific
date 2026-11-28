import { TRPCError } from "@trpc/server";
import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { lmsInlineQuizAttempts, lmsLessonProgress, lmsQuizzes } from "../../drizzle/schema";
import { getRequiredCmeSurveyBlockIds, getRequiredGradedInlineQuizBlockIds } from "./inlineLessonCmeSurvey";

/** Compatibility is explicit; independent legacy/current numeric identifiers are never equated. */
export function course360LaunchLmsQuestionType(type: string): "multiple_choice" | "true_false" | "short_answer" | "matching" | "hotspot" | "image_comparison" | "drag_sort" | "branching" | "fill_blank" | "annotation" | "flashcard" {
  if (["mcq", "multiselect", "multiple_choice"].includes(type)) return "multiple_choice" as const;
  if (["truefalse", "true_false"].includes(type)) return "true_false" as const;
  if (["short_answer", "matching", "hotspot", "image_comparison", "drag_sort", "branching", "fill_blank", "annotation", "flashcard"].includes(type)) return type as "short_answer" | "matching" | "hotspot" | "image_comparison" | "drag_sort" | "branching" | "fill_blank" | "annotation" | "flashcard";
  throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a supported lesson question type." });
}
export function course360LaunchLmsCertificateNumber(orgId: number, enrollmentId: number, priorNumber?: string) {
  return `C360-${createHash("sha256").update(`course360:lms:certificate:v1:${orgId}:${enrollmentId}${priorNumber ? `:reissue:${priorNumber}` : ""}`).digest("hex").slice(0, 48)}`;
}
export function course360LaunchLmsPercent(countableIds: number[], completedIds: number[]) {
  const ids = new Set(countableIds);
  const completed = new Set(completedIds.filter(id => ids.has(id)));
  return ids.size ? Math.min(100, Math.round(completed.size / ids.size * 100)) : 0;
}
export function course360LaunchLmsAssertFullEnrollment(enrollment: any) {
  if (!enrollment || enrollment.enrollmentType !== "full") throw new TRPCError({ code: "FORBIDDEN", message: "An active full course enrollment is required for completion." });
}
const answerFields = new Set(["correctAnswer", "correctAnswers", "explanation", "feedbackImageUrl", "feedbackVideoUrl", "fillBlankAnswers", "annotationTargetZones", "isCorrect", "correct", "answerKey"]);
/** Clone instead of mutating stored content; no learner receives an assessment answer map. */
export function course360LaunchLmsRedactQuestion(question: any): any {
  if (Array.isArray(question)) return question.map(course360LaunchLmsRedactQuestion);
  if (!question || typeof question !== "object") return question;
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(question)) {
    if (answerFields.has(key)) continue;
    if (key === "matchingPairs") {
      const pairs = typeof value === "string" ? JSON.parse(value || "[]") : value;
      result.matchingLeft = (pairs as any[] ?? []).map(pair => ({ id: pair.id, left: pair.left }));
      result.matchingRight = (pairs as any[] ?? []).map(pair => pair.right).sort();
      continue;
    }
    if (["options", "hotspotMarkers", "branchingConfig", "dragItems"].includes(key) && typeof value === "string") {
      try { result[key] = JSON.stringify(course360LaunchLmsRedactQuestion(JSON.parse(value))); } catch { result[key] = null; }
    } else result[key] = course360LaunchLmsRedactQuestion(value);
  }
  return result;
}
export function course360LaunchLmsRedactBlocks(raw: string | null) {
  if (!raw) return raw;
  try {
    const blocks = JSON.parse(raw);
    if (!Array.isArray(blocks)) return raw;
    return JSON.stringify(blocks.map(block => block?.type === "lesson_quiz" && block?.data?.isSurvey !== true && block?.data?.requireSurveyCompletion !== true
      ? { ...block, data: { ...block.data, questions: course360LaunchLmsRedactQuestion(block.data?.questions ?? []) } } : block));
  } catch { return null; }
}
function parsed(value: any) { if (typeof value !== "string") return value; try { return JSON.parse(value); } catch { return value; } }
function normalized(value: any) { return String(value ?? "").trim().toLowerCase(); }
/** Grade supported types from server-owned keys; unsupported manual/specialized assessment cannot silently pass. */
export function course360LaunchLmsGradeQuestion(question: any, given: string) {
  const type = course360LaunchLmsQuestionType(question.type);
  if (["multiple_choice", "true_false", "short_answer", "image_comparison"].includes(type)) {
    const multi = parsed(question.correctAnswers);
    if (Array.isArray(multi) && multi.length) {
      const answers = parsed(given);
      return Array.isArray(answers) && JSON.stringify([...new Set(answers.map(normalized))].sort()) === JSON.stringify([...new Set(multi.map(normalized))].sort());
    }
    const options = parsed(question.options);
    if (Array.isArray(options) && /^\d+$/.test(String(question.correctAnswer ?? "")) && options[Number(question.correctAnswer)] != null) return normalized(given) === normalized(options[Number(question.correctAnswer)]);
    return question.correctAnswer != null && normalized(given) === normalized(question.correctAnswer);
  }
  if (type === "matching") {
    const pairs = parsed(question.matchingPairs);
    const answers = parsed(given);
    return Array.isArray(pairs) && pairs.length > 0 && typeof answers === "object" && answers != null && pairs.every(pair => normalized(answers[String(pair.id ?? pair.left)]) === normalized(pair.right));
  }
  if (type === "hotspot") {
    const markers = parsed(question.hotspotMarkers);
    const point = parsed(given);
    return Array.isArray(markers) && markers.some(marker => marker.isCorrect === true && Number.isFinite(point?.x) && Number.isFinite(point?.y) && Math.hypot(point.x - marker.x, point.y - marker.y) <= (Number(marker.radius) || 5));
  }
  if (type === "fill_blank") {
    const keys = parsed(question.fillBlankAnswers), answers = parsed(given);
    return Array.isArray(keys) && keys.length > 0 && Array.isArray(answers) && keys.length === answers.length && keys.every((key, i) => Array.isArray(key) && key.some(option => normalized(option) === normalized(answers[i])));
  }
  throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This specialized assessment needs owner-reviewed grading before completion. Your course and questions have been preserved." });
}
export function course360LaunchLmsAssertAttempts(quiz: any, attempts: number) {
  const limit = quiz.allowRetakes === false ? 1 : Number(quiz.attemptsAllowed);
  if (attempts > 0 && (quiz.allowRetakes === false || (limit > 0 && attempts >= limit))) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "No quiz attempts remain. Ask the school owner to review your assessment access." });
}
/** Every completion/certificate entry point rechecks stored legacy and inline/CME policy. */
export async function course360LaunchLmsAssertLessonAssessments(db: any, scope: { orgId: number; userId: number; courseId: number; enrollmentId: number }, lesson: any, cmeEnabled: boolean) {
  const [quiz] = await db.select().from(lmsQuizzes).where(and(eq(lmsQuizzes.lessonId, lesson.id), eq(lmsQuizzes.courseId, scope.courseId), eq(lmsQuizzes.orgId, scope.orgId))).limit(1);
  if (quiz?.requirePassingToProgress) {
    const [progress] = await db.select({ quizPassed: lmsLessonProgress.quizPassed }).from(lmsLessonProgress).where(and(eq(lmsLessonProgress.enrollmentId, scope.enrollmentId), eq(lmsLessonProgress.lessonId, lesson.id), eq(lmsLessonProgress.orgId, scope.orgId))).limit(1);
    if (!progress?.quizPassed) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Pass this lesson quiz before marking the lesson complete." });
  }
  const required = [...getRequiredGradedInlineQuizBlockIds(lesson.contentBlocks), ...(cmeEnabled ? getRequiredCmeSurveyBlockIds(lesson.contentBlocks) : [])];
  if (!required.length) return;
  const attempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId }).from(lmsInlineQuizAttempts).where(and(eq(lmsInlineQuizAttempts.orgId, scope.orgId), eq(lmsInlineQuizAttempts.userId, scope.userId), eq(lmsInlineQuizAttempts.courseId, scope.courseId), eq(lmsInlineQuizAttempts.enrollmentId, scope.enrollmentId), eq(lmsInlineQuizAttempts.lessonId, lesson.id), eq(lmsInlineQuizAttempts.passed, true), inArray(lmsInlineQuizAttempts.quizBlockId, required)));
  const passed = new Set(attempts.map((attempt: any) => attempt.quizBlockId));
  if (required.some(id => !passed.has(id))) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Complete each required lesson assessment and CME survey before course completion or a new certificate." });
}

/** The stored block's explicit explanation setting is honored only after submission. */
export function course360LaunchLmsInlineFeedback(raw: string | null, blockId: string, questionKey: string, isSurvey: boolean) {
  if (isSurvey || !raw) return {};
  try {
    const blocks = JSON.parse(raw);
    const block = blocks.find((item: any) => item?.type === "lesson_quiz" && item.id === blockId);
    const questions: any[] = block?.data?.questions ?? [];
    const question = questions.find((item, i) => String(item.id ?? `question-${i}`) === questionKey || String(item.id ?? i) === questionKey);
    if (!question) return {};
    return { correctAnswer: question.correctAnswer, explanation: block.data.showExplanations === true ? question.explanation : undefined };
  } catch { return {}; }
}
