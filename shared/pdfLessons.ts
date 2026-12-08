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
