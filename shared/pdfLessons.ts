/**
 * pdfLessons — shared helpers for building a course from uploaded PDFs.
 * Each PDF becomes one text lesson whose content blocks are a title banner
 * followed by an inline PDF viewer (file_download block, displayMode "inline").
 */

export const PDF_LESSON_MAX_FILES = 50;
export const PDF_LESSON_MAX_BYTES = 200 * 1024 * 1024;
export const PDF_LESSON_DEFAULT_SECTION_TITLE = "Course Content";

export function isPdfFile(file: { name: string; type?: string | null }): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

/** "01_intro-to-strain.pdf" → "Intro to strain" */
export function pdfLessonTitleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.pdf$/i, "");
  const cleaned = base
    .replace(/_+/g, " ")
    .replace(/^\s*\d{1,3}(?:\s*[.)\-]\s*|\s+)(?=\S)/, "")
    .replace(/\s+/g, " ")
    .trim();
  const title = cleaned || base.trim() || "Untitled lesson";
  return (title.charAt(0).toUpperCase() + title.slice(1)).slice(0, 255);
}

export function formatPdfFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  return bytes > 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export interface PdfLessonInput {
  title: string;
  fileUrl: string;
  fileName: string;
  fileSize?: number;
}

type BlockLike = { id?: unknown; type?: unknown; data?: unknown };

/**
 * Finds the first lesson banner (hero block) among existing lessons' content blocks,
 * so PDF lessons added to a copied/template course keep its look.
 * Returns the banner's data without its text.
 */
export function findLessonBannerStyle(contentBlocksJson: Array<string | null | undefined>): Record<string, unknown> | null {
  for (const raw of contentBlocksJson) {
    if (!raw) continue;
    let blocks: unknown;
    try { blocks = JSON.parse(raw); } catch { continue; }
    if (!Array.isArray(blocks)) continue;
    const hero = (blocks as BlockLike[]).find(b => b && b.type === "hero" && b.data && typeof b.data === "object");
    if (hero) {
      const { headline: _h, headline2: _h2, subheadline: _s, ...style } = hero.data as Record<string, unknown>;
      return style;
    }
  }
  return null;
}

export function buildPdfLessonBlocks(lesson: PdfLessonInput, idSuffix: string, bannerStyle?: Record<string, unknown> | null) {
  return [
    {
      id: `hero-auto-${idSuffix}`,
      type: "hero",
      data: {
        ...defaultBannerStyle(),
        ...(bannerStyle ?? {}),
        hideButtons: true,
        buttons: [],
        headline: lesson.title,
        headline2: "",
        subheadline: "",
      },
    },
    {
      id: `pdf-lesson-${idSuffix}`,
      type: "file_download",
      data: {
        source: "upload",
        fileUrl: lesson.fileUrl,
        fileName: lesson.fileName,
        fileSize: formatPdfFileSize(lesson.fileSize ?? 0),
        label: "",
        displayMode: "inline",
        inlineHeight: 800,
        buttonText: "Download PDF",
        showFileSize: true,
        bgColor: "#ffffff",
      },
    },
  ];
}

function defaultBannerStyle(): Record<string, unknown> {
  return { bgType: "color", bgColor: "#149096", textColor: "#ffffff", align: "left", heroMinHeight: 150 };
}

// ─── Editable import (PDF → native lesson blocks) ────────────────────────────

/** One section of a PDF, as described by the import model, before it becomes a lesson block. */
export type PdfImportSection =
  | { kind: "banner"; eyebrow?: string; title: string; subtitle?: string; bgColor?: string; textColor?: string }
  | { kind: "text"; html: string }
  | { kind: "cards"; columns?: number; cards: { title?: string; text?: string }[]; cardBgColor?: string; titleColor?: string; textColor?: string }
  | { kind: "callout"; title?: string; html: string; accentColor?: string; bgColor?: string; titleColor?: string }
  | { kind: "image"; imageId: string; caption?: string; alt?: string };

const HEX = /^#[0-9a-f]{6}$/i;
export function safePdfColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const v = value.trim();
  if (HEX.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`.toLowerCase();
  return fallback;
}

/**
 * Map import sections to lesson content blocks the course builder can edit natively:
 * banners → hero, rich text → text, cards → info_cards, callouts → callout, images → image.
 * Unknown image ids are dropped. Consecutive text sections are merged into one block.
 */
export function pdfImportSectionsToBlocks(
  sections: PdfImportSection[],
  images: Record<string, { url: string; width?: number }>,
  makeId: (prefix: string) => string,
) {
  const blocks: { id: string; type: string; data: Record<string, unknown> }[] = [];
  for (const section of sections) {
    switch (section.kind) {
      case "banner":
        blocks.push({ id: makeId("pdf-banner"), type: "hero", data: {
          eyebrow: section.eyebrow ?? "",
          headline: section.title,
          headline2: "",
          subheadline: section.subtitle ?? "",
          bgType: "color",
          bgColor: safePdfColor(section.bgColor, "#0f6b73"),
          textColor: safePdfColor(section.textColor, "#ffffff"),
          align: "left",
          heroMinHeight: 120,
          hideButtons: true,
          buttons: [],
        } });
        break;
      case "text": {
        const last = blocks[blocks.length - 1];
        if (last && last.type === "text" && last.id.startsWith("pdf-text")) last.data.html = `${last.data.html}${section.html}`;
        else blocks.push({ id: makeId("pdf-text"), type: "text", data: { html: section.html, align: "left", bgColor: "#ffffff", textColor: "#1f2937" } });
        break;
      }
      case "cards":
        if (!section.cards.length) break;
        blocks.push({ id: makeId("pdf-cards"), type: "info_cards", data: {
          columns: Math.min(4, Math.max(1, Math.round(section.columns ?? 2))),
          cards: section.cards.map(c => ({ title: c.title ?? "", text: c.text ?? "" })),
          cardBgColor: safePdfColor(section.cardBgColor, "#e6f4f4"),
          titleColor: safePdfColor(section.titleColor, "#0f6b73"),
          textColor: safePdfColor(section.textColor, "#1f2937"),
          bgColor: "#ffffff",
        } });
        break;
      case "callout":
        blocks.push({ id: makeId("pdf-callout"), type: "callout", data: {
          title: section.title ?? "",
          html: section.html,
          accentColor: safePdfColor(section.accentColor, "#0f6b73"),
          calloutBgColor: safePdfColor(section.bgColor, "#e6f4f4"),
          titleColor: safePdfColor(section.titleColor, safePdfColor(section.accentColor, "#0f6b73")),
          bgColor: "#ffffff",
        } });
        break;
      case "image": {
        const image = images[section.imageId];
        if (!image) break;
        blocks.push({ id: makeId("pdf-image"), type: "image", data: {
          url: image.url,
          alt: section.alt ?? section.caption ?? "",
          caption: section.caption ?? "",
          align: "center",
          maxWidth: image.width && image.width < 720 ? `${image.width}px` : "100%",
          showShadow: false,
        } });
        break;
      }
    }
  }
  return blocks;
}

/** Card shown after an imported lesson so learners can still get the original file. */
export function buildPdfOriginalDownloadBlock(lesson: PdfLessonInput, idSuffix: string) {
  return {
    id: `pdf-original-${idSuffix}`,
    type: "file_download",
    data: {
      source: "upload",
      fileUrl: lesson.fileUrl,
      fileName: lesson.fileName,
      fileSize: formatPdfFileSize(lesson.fileSize ?? 0),
      label: "Original PDF",
      displayMode: "card",
      buttonText: "Download PDF",
      showFileSize: true,
      bgColor: "#ffffff",
    },
  };
}
