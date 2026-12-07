/**
 * Image generation via the OpenAI Images API.
 *
 * Example usage:
 *   const { url: imageUrl } = await generateImage({
 *     prompt: "A serene landscape with mountains"
 *   });
 *
 * Required: OPENAI_API_KEY. Optional: OPENAI_IMAGE_MODEL, OPENAI_IMAGE_SIZE.
 * `originalImages` (image editing) is accepted for compatibility but ignored.
 */
import { storagePut } from "server/storage";
import { resolveCourse360ChatConfiguration } from "../lib/course360AiProviderConfig";
import { openAiImageRequestBody, openAiImagesEndpoint, readOpenAiImageResult } from "./openaiImages";

export type GenerateImageOptions = {
  prompt: string;
  originalImages?: Array<{
    url?: string;
    b64Json?: string;
    mimeType?: string;
  }>;
};

export type GenerateImageResponse = {
  url?: string;
};

export async function generateImage(
  options: GenerateImageOptions
): Promise<GenerateImageResponse> {
  const configuration = resolveCourse360ChatConfiguration();
  if (!configuration) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  const response = await fetch(openAiImagesEndpoint(), {
    method: "POST",
    signal: AbortSignal.timeout(120_000),
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      authorization: `Bearer ${configuration.key}`,
    },
    body: JSON.stringify(openAiImageRequestBody(options.prompt)),
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => null) as { error?: { code?: unknown; message?: unknown } } | null;
    throw new Error(
      `Image generation request failed (${response.status} ${response.statusText})${detail?.error?.code ? `: ${String(detail.error.code)}` : ""}`
    );
  }

  const image = readOpenAiImageResult(await response.json());
  const buffer = Buffer.from(image.b64Json, "base64");

  const { url } = await storagePut(
    `generated/${Date.now()}.png`,
    buffer,
    image.mimeType
  );
  return {
    url,
  };
}
