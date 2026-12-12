/**
 * AI question drafts for the standalone quiz builder (/quizzes/new, /quizzes/:id/edit).
 *
 * The builder adds the drafts to the quiz on screen; nothing is saved until the
 * author saves the quiz. Gated like the AI Course Generator (school admin on a
 * plan that includes AI generation).
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc";
import { invokeLLM } from "../_core/llm";
import { extractJson } from "../lib/extractJson";
import { requireAiCourseGeneratorPlan } from "./lmsEnrollmentAdminRouter";

export type DraftQuestion = {
  type: "multiple_choice" | "true_false";
  text: string;
  choices: Array<{ text: string; isCorrect: boolean }>;
  explanation?: string;
};

/** Turn the model's answer into builder questions, dropping anything unusable. */
export function toBuilderQuestions(raw: unknown): DraftQuestion[] {
  const list = Array.isArray(raw) ? raw : Array.isArray((raw as any)?.questions) ? (raw as any).questions : [];
  const out: DraftQuestion[] = [];
  for (const q of list) {
    const text = typeof q?.question === "string" ? q.question.trim() : "";
    const options: string[] = Array.isArray(q?.options) ? q.options.filter((o: unknown) => typeof o === "string" && o.trim()) : [];
    const correct = typeof q?.correctAnswer === "string" ? q.correctAnswer.trim() : "";
    if (!text || options.length < 2 || !options.includes(correct)) continue;
    const isTrueFalse = q?.type === "truefalse" || (options.length === 2 && options.every(o => o === "True" || o === "False"));
    out.push({
      type: isTrueFalse ? "true_false" : "multiple_choice",
      text,
      choices: options.map(o => ({ text: o, isCorrect: o === correct })),
      explanation: typeof q?.explanation === "string" ? q.explanation : undefined,
    });
  }
  return out;
}

export const quizAiRouter = router({
  generateQuestions: protectedProcedure
    .input(z.object({
      topic: z.string().trim().min(1).max(500),
      numQuestions: z.number().int().min(1).max(50).default(10),
      difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("intermediate"),
      questionType: z.enum(["mcq", "truefalse", "mixed"]).default("mcq"),
    }))
    .mutation(async ({ ctx, input }) => {
      await requireAiCourseGeneratorPlan(ctx);
      const typeRule = input.questionType === "mcq"
        ? "All questions must be multiple-choice with exactly 4 options."
        : input.questionType === "truefalse"
        ? 'All questions must be true/false with options exactly ["True", "False"].'
        : 'Mix multiple-choice (4 options) and true/false (["True", "False"]) questions.';
      const response = await invokeLLM({
        messages: [
          { role: "system", content: "You write clear, accurate quiz questions for online courses. Each question tests one distinct idea. The correct answer must exactly match one of the options." },
          { role: "user", content: `Write exactly ${input.numQuestions} quiz questions about: "${input.topic}". Difficulty: ${input.difficulty}. ${typeRule}` },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "quiz_questions",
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
                    },
                    required: ["question", "type", "options", "correctAnswer", "explanation"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["questions"],
              additionalProperties: false,
            },
          },
        },
      });
      let questions: DraftQuestion[];
      try {
        questions = toBuilderQuestions(extractJson(response.choices[0].message.content as string));
      } catch {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The AI answer couldn't be read. Please try again." });
      }
      if (questions.length === 0) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The AI didn't return usable questions. Please try again." });
      return { questions };
    }),
});
