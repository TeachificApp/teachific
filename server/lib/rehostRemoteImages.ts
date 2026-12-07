/**
 * Copies remote images in pasted rich-text HTML (e.g. from ChatGPT, whose image links are signed
 * and expire) into the app's own storage and rewrites their src, so lessons don't break later.
 * Images that can't be fetched keep their original src and are reported back as failures.
 */
import { lookup } from "node:dns/promises";
import net from "node:net";
import { storagePut, resolveObjectStorageConfig, storageKeyFromAppPath } from "../storage";

const IMG_SRC_RE = /(<img\b[^>]*?\bsrc=)(["'])(https?:\/\/[^"']+)\2/gi;
const MAX_IMAGES = 30;
const MAX_BYTES = 25 * 1024 * 1024;
const TIMEOUT_MS = 20_000;
const MAX_REDIRECTS = 3;

function isPrivateAddress(address: string): boolean {
  if (net.isIPv4(address)) {
    const [a, b] = address.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const lower = address.toLowerCase();
  if (lower.startsWith("::ffff:")) return isPrivateAddress(lower.slice(7));
  return lower === "::1" || lower === "::" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80");
}

/** Only public https/http hosts: never internal services (SSRF guard). */
async function assertPublicUrl(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Unsupported image URL");
  if (url.username || url.password) throw new Error("Unsupported image URL");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) throw new Error("Image host is not allowed");
}

function isOwnStorageUrl(src: string): boolean {
  if (storageKeyFromAppPath(src)) return true;
  const publicUrl = resolveObjectStorageConfig()?.publicUrl;
  return Boolean(publicUrl && src.startsWith(publicUrl));
}

async function fetchImage(src: string): Promise<{ buffer: Buffer; mimeType: string }> {
  let url = new URL(src);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublicUrl(url);
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "image/*" } });
    if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
      url = new URL(response.headers.get("location") as string, url);
      continue;
    }
    if (!response.ok) throw new Error(`Image download failed (${response.status})`);
    const mimeType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!mimeType.startsWith("image/") || mimeType.includes("svg")) throw new Error("Not a supported image");
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > MAX_BYTES) throw new Error("Image is too large");
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.byteLength || buffer.byteLength > MAX_BYTES) throw new Error("Image is empty or too large");
    return { buffer, mimeType };
  }
  throw new Error("Too many redirects");
}

export async function rehostRemoteImages(html: string, context = "rich-text"): Promise<{ html: string; copied: number; failed: number }> {
  const sources = new Set<string>();
  for (const match of html.matchAll(IMG_SRC_RE)) {
    const src = match[3].replace(/&amp;/g, "&");
    if (!isOwnStorageUrl(src)) sources.add(src);
  }
  const replacements = new Map<string, string>();
  let failed = 0;
  const safeContext = context.replace(/[^a-z0-9-]/gi, "") || "rich-text";
  for (const src of Array.from(sources).slice(0, MAX_IMAGES)) {
    try {
      const { buffer, mimeType } = await fetchImage(src);
      const ext = mimeType.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
      const key = `rich-text/${safeContext}/pasted-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      replacements.set(src, (await storagePut(key, buffer, mimeType)).url);
    } catch (err) {
      failed += 1;
      console.warn("[rehost-pasted-images]", (err as Error)?.message);
    }
  }
  failed += Math.max(0, sources.size - MAX_IMAGES);
  const out = html.replace(IMG_SRC_RE, (full, prefix: string, quote: string, src: string) => {
    const hosted = replacements.get(src.replace(/&amp;/g, "&"));
    return hosted ? `${prefix}${quote}${hosted}${quote}` : full;
  });
  return { html: out, copied: replacements.size, failed };
}

export function htmlHasRemoteImages(html: string): boolean {
  return Array.from(html.matchAll(IMG_SRC_RE)).some((match) => !isOwnStorageUrl(match[3]));
}
