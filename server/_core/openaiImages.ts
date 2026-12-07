import { resolveCourse360ChatConfiguration, course360OpenAiApiRoot } from "../lib/course360AiProviderConfig";

/** Default OpenAI image model. Override with OPENAI_IMAGE_MODEL. */
export const COURSE360_DEFAULT_OPENAI_IMAGE_MODEL = "gpt-image-2.5-flare";

export function course360ImageModel(env: Record<string, string | undefined> = process.env) {
  return env.OPENAI_IMAGE_MODEL?.trim() || COURSE360_DEFAULT_OPENAI_IMAGE_MODEL;
}

export function openAiImagesConfigured() {
  return !!resolveCourse360ChatConfiguration();
}

export function openAiImagesEndpoint() {
  return new URL("images/generations", course360OpenAiApiRoot()).toString();
}

export function openAiImageRequestBody(prompt: string) {
  return {
    model: course360ImageModel(),
    prompt,
    n: 1,
    size: process.env.OPENAI_IMAGE_SIZE?.trim() || "1024x1024",
    output_format: "png",
  };
}

/** Pull the first base64 image out of an OpenAI Images API response. */
export function readOpenAiImageResult(result: unknown): { b64Json: string; mimeType: "image/png" } {
  const data = (result as { data?: Array<{ b64_json?: unknown }> } | null)?.data;
  const b64 = Array.isArray(data) ? data[0]?.b64_json : undefined;
  if (typeof b64 !== "string" || !b64) throw new Error("OpenAI image response did not include image data.");
  return { b64Json: b64, mimeType: "image/png" };
}
