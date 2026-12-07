import { TRPCError } from "@trpc/server";
import { resolveCourse360ChatConfiguration } from "./lib/course360AiProviderConfig";
import { course360ImageModel, openAiImageRequestBody, openAiImagesEndpoint, readOpenAiImageResult } from "./_core/openaiImages";
import { CREATOR_IMAGE_MAX_RESPONSE, decodeCreatorImageBase64 } from "./course360CreatorImageBytes";

export const CREATOR_IMAGE_DEADLINE_MS = 120_000;
function endpoint() {
  const config = resolveCourse360ChatConfiguration();
  if (!config) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The OpenAI image provider is unavailable. Set OPENAI_API_KEY on the server." });
  const url = new URL(openAiImagesEndpoint());
  if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The configured image provider requires a credential-free HTTPS base URL without query/fragment." });
  return { url: url.toString(), key: config.key };
}
export function creatorImageProviderStatus() {
  try { endpoint(); return { available: true as const, configured: true as const, reason: `Configured OpenAI Images API (${course360ImageModel()}). Verified static 8-bit non-interlaced PNG inline responses only; live availability is not tested.` }; }
  catch (e) { return { available: false as const, configured: false as const, reason: e instanceof Error ? e.message : "Image provider configuration unavailable." }; }
}
/** Bounded OpenAI Images request; never calls the unscoped auto-upload helper. */
export async function generateCreatorConfiguredImageBytes(prompt: string, callerSignal: AbortSignal) {
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000 || Buffer.byteLength(prompt) > 16000) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a nonempty image prompt up to 4,000 characters." });
  const { url, key } = endpoint(), signal = AbortSignal.any([callerSignal, AbortSignal.timeout(CREATOR_IMAGE_DEADLINE_MS)]);
  signal.throwIfAborted();
  let response: Response;
  try { response = await fetch(url, { method: "POST", redirect: "error", signal, headers: { accept: "application/json", "content-type": "application/json", "Accept-Encoding": "identity", authorization: `Bearer ${key}` }, body: JSON.stringify(openAiImageRequestBody(prompt)) }); }
  catch { throw new TRPCError({ code: "TIMEOUT", message: "Configured image request failed or was cancelled; no fallback or fake image was saved." }); }
  if (!response.ok || response.redirected || response.url && response.url !== url) { await response.body?.cancel().catch(() => {}); throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Configured image provider failed or redirected. No substitute asset was saved." }); }
  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const declared = response.headers.get("content-length");
  const encoding = response.headers.get("content-encoding");
  if (type !== "application/json" || encoding && encoding !== "identity" || declared !== null && (!/^\d+$/.test(declared) || Number(declared) < 1 || Number(declared) > CREATOR_IMAGE_MAX_RESPONSE) || !response.body) {
    await response.body?.cancel().catch(() => {}); throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Image provider returned unsupported MIME, encoding or response bounds." });
  }
  const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  const cancelled = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancelled, { once: true });
  try {
    while (true) { signal.throwIfAborted(); const part = await reader.read(); signal.throwIfAborted(); if (part.done) break; size += part.value.byteLength; if (size > CREATOR_IMAGE_MAX_RESPONSE) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Image provider response exceeded the bounded byte allowance." }); chunks.push(part.value); }
    if (!size || declared !== null && Number(declared) !== size) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Image provider response byte count does not match its receipt." });
    let result: unknown;
    try { result = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))); }
    catch { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Image provider returned invalid JSON/UTF-8." }); }
    let image: { b64Json: string; mimeType: "image/png" };
    try { image = readOpenAiImageResult(result); }
    catch { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Unsupported image provider response. Inline base64 image data is required; URLs are never fetched." }); }
    signal.throwIfAborted(); return decodeCreatorImageBase64(image.b64Json, image.mimeType);
  } finally { signal.removeEventListener("abort", cancelled); await reader.cancel().catch(() => {}); }
}
