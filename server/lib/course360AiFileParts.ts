import type { Message } from "../_core/llm";
import { storageGet, storageKeyFromAppPath } from "../storage";

const MAX_PDF_BYTES = 32 * 1024 * 1024;

/** Turn a stored file URL (app storage path or absolute https URL) into a fetchable URL. */
async function fetchableUrl(url: string): Promise<string | undefined> {
  const key = storageKeyFromAppPath(url);
  if (key) return (await storageGet(key)).url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

async function downloadPdf(url: string): Promise<Buffer | undefined> {
  const target = await fetchableUrl(url);
  if (!target) return undefined;
  const response = await fetch(target, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
  if (!response.ok || !response.body) return undefined;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PDF_BYTES) return undefined;
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks);
}

/**
 * OpenAI cannot fetch PDFs by URL in chat completions. Replace each PDF `file_url`
 * part with an inline `file` part (base64), which OpenAI reads natively.
 * Parts that cannot be downloaded are left as-is and become a text note later.
 */
export async function resolveCourse360FileUrlParts(messages: Message[]): Promise<Message[]> {
  const hasFileUrl = messages.some(m => Array.isArray(m.content) && m.content.some(p => typeof p === "object" && p.type === "file_url"));
  if (!hasFileUrl) return messages;
  return Promise.all(messages.map(async message => {
    if (!Array.isArray(message.content)) return message;
    const content = await Promise.all(message.content.map(async part => {
      if (typeof part !== "object" || part.type !== "file_url") return part;
      const mime = part.file_url.mime_type;
      if (mime && mime !== "application/pdf") return part;
      try {
        const bytes = await downloadPdf(part.file_url.url);
        if (!bytes) return part;
        const name = decodeURIComponent(part.file_url.url.split("?")[0].split("/").pop() || "source.pdf").replace(/[\x00-\x1f\x7f]/g, " ").slice(0, 255) || "source.pdf";
        return { type: "file", file: { filename: name.endsWith(".pdf") ? name : `${name}.pdf`, file_data: `data:application/pdf;base64,${bytes.toString("base64")}` } } as any;
      } catch {
        return part;
      }
    }));
    return { ...message, content };
  }));
}
