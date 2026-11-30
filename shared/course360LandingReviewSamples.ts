import { applyLandingAiTextPatches, LANDING_AI_MAX_TEXT_LENGTH, type LandingAiBlock } from "./course360LandingBlockAi";

/** AI examples are kept separate from genuine feedback and never replace it. */
export type LandingAiReviewSampleSuggestion = { text: string; rating: number };
export type LandingAiReviewSample = { name: string; text: string; rating: number; showSampleLabel: boolean };
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const keysAre = (value: Record<string, unknown>, keys: string) => Object.keys(value).sort().join(",") === keys;

/** Missing metadata is an empty collection; malformed metadata must not be lost.
 * Saved rows intentionally allow empty user-edited copy and a zero-star value. */
export function getLandingAiReviewSamples(data: Record<string, unknown>): LandingAiReviewSample[] | null {
  if (!record(data)) return null;
  const rows = data.aiReviewSamples;
  if (rows === undefined) return [];
  if (!Array.isArray(rows) || rows.length > 30) return null;
  for (const row of rows) {
    if (!record(row) || !keysAre(row, "name,rating,showSampleLabel,text")
      || typeof row.name !== "string" || row.name.length > 200
      || typeof row.text !== "string" || row.text.length > LANDING_AI_MAX_TEXT_LENGTH
      || !Number.isInteger(row.rating) || (row.rating as number) < 0 || (row.rating as number) > 5
      || typeof row.showSampleLabel !== "boolean") return null;
  }
  return rows as LandingAiReviewSample[];
}

export function canAddLandingAiReviewSamples(block: LandingAiBlock): boolean {
  if (block?.type !== "reviews" || !record(block.data) || !Array.isArray(block.data.reviews)) return false;
  const rows = getLandingAiReviewSamples(block.data);
  return rows !== null && rows.length <= 27;
}

/** Validate the entire batch before immutable append. Reuse the original plain
 * copy guard, including canonical URL/token/currency protection, without adding
 * reviews to the existing copy-slot whitelist. */
export function applyLandingAiReviewSamples(block: LandingAiBlock, suggestions: unknown): LandingAiBlock {
  if (!canAddLandingAiReviewSamples(block) || !Array.isArray(suggestions) || suggestions.length !== 3) {
    throw new Error("Invalid review sample batch or capacity");
  }
  const rows = getLandingAiReviewSamples(block.data)!;
  const additions: LandingAiReviewSample[] = [];
  for (const suggestion of suggestions) {
    if (!record(suggestion) || !keysAre(suggestion, "rating,text") || typeof suggestion.text !== "string"
      || !Number.isInteger(suggestion.rating) || (suggestion.rating as number) < 1 || (suggestion.rating as number) > 5) {
      throw new Error("Invalid review sample");
    }
    applyLandingAiTextPatches({ id: "review-sample-copy-guard", type: "text", data: { body: "" } }, [
      { path: ["data", "body"], value: suggestion.text },
    ]);
    additions.push({ name: `Sample learner ${rows.length + additions.length + 1}`, text: suggestion.text,
      rating: suggestion.rating as number, showSampleLabel: true });
  }
  return { ...block, data: { ...block.data, aiReviewSamples: [...rows, ...additions] } };
}

/** The same review-before-apply discriminator is shared by editor and server. */
export function applyLandingAiSuggestion(block: LandingAiBlock, response: { patches: unknown; reviewSamples?: unknown }): LandingAiBlock {
  if (!record(response)) throw new Error("Invalid AI suggestion");
  if (block.type === "reviews") {
    if (!Array.isArray(response.patches) || response.patches.length !== 0) throw new Error("Review samples cannot rewrite copy");
    return applyLandingAiReviewSamples(block, response.reviewSamples);
  }
  if (Object.prototype.hasOwnProperty.call(response, "reviewSamples")) throw new Error("Review samples require a reviews block");
  return applyLandingAiTextPatches(block, response.patches as Parameters<typeof applyLandingAiTextPatches>[1]);
}
