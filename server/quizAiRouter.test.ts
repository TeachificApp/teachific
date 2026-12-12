import { describe, expect, it } from "vitest";
import { toBuilderQuestions, quizAiRouter } from "./routers/quizAiRouter";

describe("quizAiRouter", () => {
  it("maps AI answers to builder questions and drops unusable ones", () => {
    const out = toBuilderQuestions({ questions: [
      { question: "2+2?", type: "mcq", options: ["3", "4", "5", "6"], correctAnswer: "4", explanation: "math" },
      { question: "Sky is blue", type: "truefalse", options: ["True", "False"], correctAnswer: "True", explanation: "" },
      { question: "Bad", type: "mcq", options: ["a", "b"], correctAnswer: "c", explanation: "" },
      { question: "", type: "mcq", options: ["a", "b"], correctAnswer: "a", explanation: "" },
    ] });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ type: "multiple_choice", text: "2+2?" });
    expect(out[0].choices.filter(c => c.isCorrect).map(c => c.text)).toEqual(["4"]);
    expect(out[1].type).toBe("true_false");
  });

  it("requires sign-in", async () => {
    const caller = quizAiRouter.createCaller({ user: null, req: {} as any, res: {} as any } as any);
    await expect(caller.generateQuestions({ topic: "x", numQuestions: 1 } as any)).rejects.toThrow();
  });
});
