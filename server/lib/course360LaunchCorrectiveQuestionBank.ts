import { createHash } from "node:crypto";
/** Exact data snapshot, not a source normalizer. Approval binds current bank edits and proposed authored content. */
function snapshot(value: unknown): string {
  if (value === undefined) return '"<undefined>"';
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(snapshot).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${snapshot((value as Record<string, unknown>)[key])}`).join(",")}}`;
  return JSON.stringify(value);
}
export function course360LaunchCorrectiveQuestionBankReview(input: {
  quizId: number; bankId: number; question: unknown; existing: unknown;
  choices: unknown[]; tags: unknown[]; folderId: number | null; tagIds: number[];
}) {
  return createHash("sha256").update(snapshot(input)).digest("hex");
}
