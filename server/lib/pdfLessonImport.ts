/**
 * pdfLessonImport — turn an uploaded PDF into editable lesson blocks that keep its look.
 *
 * 1. Embedded pictures are pulled out of the PDF (unpdf), saved as PNGs in storage.
 * 2. The PDF is sent to the configured OpenAI model, which reads text, colours and layout
 *    and describes the document as banners, rich text, cards, callouts and images.
 * 3. That description is validated, sanitised and mapped to native course-builder blocks.
 */
import { createHash } from "node:crypto";
import { load } from "cheerio";
import { nanoid } from "nanoid";
import { PNG } from "pngjs";
import { z } from "zod";
import { invokeLLM } from "../_core/llm";
import { storageGet, storageKeyFromAppPath, storagePut } from "../storage";
import { pdfImportSectionsToBlocks, type PdfImportSection } from "@shared/pdfLessons";

const MAX_PDF_BYTES = 32 * 1024 * 1024;
const MAX_IMAGE_PAGES = 60;
const MAX_IMAGES = 24;
const MIN_IMAGE_SIDE = 96;

/** Only files this organisation uploaded through the lesson uploader may be imported. */
export function pdfImportStorageKey(fileUrl: string, orgId: number): string | undefined {
  const key = storageKeyFromAppPath(fileUrl);
  if (!key) return undefined;
  return key.startsWith(`lms-media/${orgId}/`) ? key : undefined;
}

export async function downloadImportPdf(key: string): Promise<Buffer> {
  const { url } = await storageGet(key);
  const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error("The uploaded PDF could not be downloaded.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_PDF_BYTES) throw new Error("PDFs over 32 MB can't be converted; the PDF is shown as-is instead.");
  if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error("The file is not a readable PDF.");
  return bytes;
}

export interface ExtractedPdfImage { id: string; page: number; width: number; height: number; png: Buffer }

function toRgba(data: Uint8ClampedArray | Uint8Array, width: number, height: number): Buffer | undefined {
  const pixels = width * height;
  const channels = data.length / pixels;
  if (!Number.isInteger(channels) || channels < 1 || channels > 4) return undefined;
  if (channels === 4) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const out = Buffer.alloc(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    const s = i * channels;
    const [r, g, b] = channels >= 3 ? [data[s], data[s + 1], data[s + 2]] : [data[s], data[s], data[s]];
    out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b;
    out[i * 4 + 3] = channels === 2 ? data[s + 1] : 255;
  }
  return out;
}

/** Pull the pictures embedded in a PDF (photos, diagrams), skipping icons and repeats. */
export async function extractPdfImages(pdfBytes: Buffer): Promise<{ pageCount: number; images: ExtractedPdfImage[] }> {
  const { getDocumentProxy, extractImages } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(pdfBytes));
  const images: ExtractedPdfImage[] = [];
  const seen = new Set<string>();
  const pages = Math.min(pdf.numPages, MAX_IMAGE_PAGES);
  for (let page = 1; page <= pages && images.length < MAX_IMAGES; page++) {
    let found: Awaited<ReturnType<typeof extractImages>> = [];
    try { found = await extractImages(pdf, page); } catch { continue; }
    for (const image of found) {
      if (images.length >= MAX_IMAGES) break;
      if (image.width < MIN_IMAGE_SIDE || image.height < MIN_IMAGE_SIDE) continue;
      const rgba = toRgba(image.data, image.width, image.height);
      if (!rgba) continue;
      const hash = createHash("sha1").update(rgba).digest("hex");
      if (seen.has(hash)) continue;
      seen.add(hash);
      const png = new PNG({ width: image.width, height: image.height });
      rgba.copy(png.data);
      images.push({ id: `img${images.length + 1}`, page, width: image.width, height: image.height, png: PNG.sync.write(png) });
    }
  }
  return { pageCount: pdf.numPages, images };
}

// ─── Model output ────────────────────────────────────────────────────────────

const text = (max: number) => z.string().max(max);
const sectionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("banner"), eyebrow: text(500).optional(), title: text(500), subtitle: text(1000).optional(), bgColor: text(20).optional(), textColor: text(20).optional() }),
  z.object({ kind: z.literal("text"), html: text(60_000) }),
  z.object({ kind: z.literal("cards"), columns: z.number().optional(), cards: z.array(z.object({ title: text(500).optional(), text: text(4000).optional() })).max(24), cardBgColor: text(20).optional(), titleColor: text(20).optional(), textColor: text(20).optional() }),
  z.object({ kind: z.literal("callout"), title: text(500).optional(), html: text(20_000), accentColor: text(20).optional(), bgColor: text(20).optional(), titleColor: text(20).optional() }),
  z.object({ kind: z.literal("image"), imageId: text(20), caption: text(1000).optional(), alt: text(500).optional() }),
]);
const outputSchema = z.object({ sections: z.array(z.unknown()).max(400) });

const ALLOWED_TAGS = new Set(["h2", "h3", "h4", "p", "ul", "ol", "li", "strong", "b", "em", "i", "u", "s", "br", "span", "a", "sup", "sub", "blockquote", "table", "thead", "tbody", "tr", "th", "td"]);

/** Keep simple rich-text structure the lesson editor understands; drop everything else. */
export function sanitizePdfImportHtml(html: string): string {
  const $ = load(`<body>${html}</body>`);
  $("script, style, iframe, object, embed, img, svg, form, input, button").remove();
  $("body *").each((_i, el) => {
    if (el.type !== "tag") return;
    let tag = el.tagName.toLowerCase();
    if (tag === "h1") { el.tagName = "h2"; tag = "h2"; }
    if (tag === "h5" || tag === "h6") { el.tagName = "h4"; tag = "h4"; }
    if (tag === "div" || tag === "section") { el.tagName = "p"; tag = "p"; }
    const attribs = el.attribs ?? {};
    const unsafeLink = tag === "a" && !/^https?:\/\//i.test(attribs.href ?? "");
    if (!ALLOWED_TAGS.has(tag) || unsafeLink) { $(el).replaceWith($(el).contents()); return; }
    const keep: Record<string, string> = {};
    if (tag === "a" && /^https?:\/\//i.test(attribs.href ?? "")) { keep.href = attribs.href; keep.target = "_blank"; keep.rel = "noopener noreferrer"; }
    const color = /(?:^|;)\s*color\s*:\s*(#[0-9a-f]{3,6})\b/i.exec(attribs.style ?? "")?.[1];
    if (color && (tag === "span" || tag === "strong" || tag === "b")) keep.style = `color: ${color}`;
    const align = /(?:^|;)\s*text-align\s*:\s*(left|center|right|justify)\b/i.exec(attribs.style ?? "")?.[1];
    if (align && /^(p|h2|h3|h4)$/.test(tag)) keep.style = `text-align: ${align}`;
    el.attribs = keep;
  });
  return ($("body").html() ?? "").trim();
}

function plain(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  return load(`<body>${value}</body>`)("body").text().replace(/\s+/g, " ").trim();
}

/** Validate each section on its own so one malformed item doesn't lose the whole lesson. */
export function parsePdfImportSections(raw: unknown, imageIds: Set<string>): PdfImportSection[] {
  const parsed = outputSchema.safeParse(raw);
  if (!parsed.success) throw new Error("The PDF conversion returned an unexpected format.");
  const out: PdfImportSection[] = [];
  for (const item of parsed.data.sections) {
    const result = sectionSchema.safeParse(item);
    if (!result.success) continue;
    const s = result.data;
    if (s.kind === "banner") {
      const title = plain(s.title);
      if (title) out.push({ ...s, title, eyebrow: plain(s.eyebrow), subtitle: plain(s.subtitle) });
    } else if (s.kind === "text") {
      const html = sanitizePdfImportHtml(s.html);
      if (html) out.push({ kind: "text", html });
    } else if (s.kind === "cards") {
      const cards = s.cards.map(c => ({ title: plain(c.title), text: plain(c.text) })).filter(c => c.title || c.text);
      if (cards.length) out.push({ ...s, cards });
    } else if (s.kind === "callout") {
      const html = sanitizePdfImportHtml(s.html);
      if (html || s.title) out.push({ ...s, title: plain(s.title), html });
    } else if (s.kind === "image") {
      if (imageIds.has(s.imageId)) out.push({ ...s, caption: plain(s.caption), alt: plain(s.alt) });
    }
  }
  return out;
}

const SYSTEM_PROMPT = `You convert a PDF into an editable online lesson that looks like the PDF.
Return JSON: {"sections":[...]} listing the PDF's content in reading order. Section kinds:
- {"kind":"banner","eyebrow"?,"title","subtitle"?,"bgColor","textColor"}: a coloured header band. "eyebrow" holds the small lines above the title, joined with " · ".
- {"kind":"text","html"}: headings, paragraphs and lists. Use only <h2>,<h3>,<h4>,<p>,<ul>,<ol>,<li>,<strong>,<em>,<u>,<br>,<a href>,<table>,<tr>,<th>,<td>. Coloured heading or word: <span style="color:#rrggbb">. Keep bullet lists as <ul><li>.
- {"kind":"cards","columns","cards":[{"title","text"}],"cardBgColor","titleColor","textColor"}: a grid of boxes/tiles.
- {"kind":"callout","title"?,"html","accentColor","bgColor","titleColor"}: a highlighted box, note or sidebar (e.g. with a coloured left bar).
- {"kind":"image","imageId","caption"?,"alt"}: one of the listed pictures, placed where it appears.
Rules: keep every word of the body text exactly as written (do not summarise, shorten or invent). Do not repeat the lesson title as plain text after a banner that shows it. Leave out running headers, footers, page numbers and repeated website/brand lines. Merge text that continues across pages. Colours are hex like #0f6b73 sampled from the PDF. Only use imageIds from the list; skip logos and decorative icons.`;

export async function convertPdfToLessonBlocks(args: {
  pdfBytes: Buffer;
  fileName: string;
  orgId: number;
  makeId: (prefix: string) => string;
}): Promise<{ blocks: ReturnType<typeof pdfImportSectionsToBlocks>; imageCount: number; pageCount: number }> {
  const { pageCount, images } = await extractPdfImages(args.pdfBytes);
  const stored: Record<string, { url: string; width: number }> = {};
  for (const image of images) {
    const { url } = await storagePut(`lms-media/${args.orgId}/pdf-import/${Date.now()}-${nanoid(8)}.png`, image.png, "image/png");
    stored[image.id] = { url, width: image.width };
  }
  const imageList = images.length
    ? images.map(i => `${i.id}: page ${i.page}, ${i.width}×${i.height}px`).join("\n")
    : "(none — the PDF has no embedded pictures)";
  const result = await invokeLLM({
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: [
        { type: "text", text: `PDF file: ${args.fileName} (${pageCount} page${pageCount === 1 ? "" : "s"}).\nEmbedded pictures:\n${imageList}` },
        { type: "file", file: { filename: args.fileName.toLowerCase().endsWith(".pdf") ? args.fileName : `${args.fileName}.pdf`, file_data: `data:application/pdf;base64,${args.pdfBytes.toString("base64")}` } } as any,
      ] },
    ],
    responseFormat: { type: "json_object" },
    maxTokens: 32_000,
  });
  const content = result.choices[0]?.message?.content;
  const raw = typeof content === "string" ? content : Array.isArray(content) ? content.map(p => (p as any).text ?? "").join("") : "";
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new Error("The PDF conversion returned unreadable output."); }
  const sections = parsePdfImportSections(json, new Set(Object.keys(stored)));
  const blocks = pdfImportSectionsToBlocks(sections, stored, args.makeId);
  if (!blocks.length) throw new Error("No readable content was found in the PDF.");
  return { blocks, imageCount: blocks.filter(b => b.type === "image").length, pageCount };
}
