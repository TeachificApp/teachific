import { describe, expect, it } from "vitest";
import { buildPdfLessonBlocks, findLessonBannerStyle, isPdfFile, pdfLessonTitleFromFileName } from "@shared/pdfLessons";

describe("PDF lessons", () => {
  it("turns file names into lesson titles", () => {
    expect(pdfLessonTitleFromFileName("01_intro_to_strain.pdf")).toBe("Intro to strain");
    expect(pdfLessonTitleFromFileName("2. Stress and Strain.PDF")).toBe("Stress and Strain");
    expect(pdfLessonTitleFromFileName("3D printing basics.pdf")).toBe("3D printing basics");
    expect(pdfLessonTitleFromFileName("2024 report.pdf")).toBe("2024 report");
    expect(pdfLessonTitleFromFileName(".pdf")).toBe("Untitled lesson");
  });

  it("accepts PDFs only", () => {
    expect(isPdfFile({ name: "a.pdf", type: "" })).toBe(true);
    expect(isPdfFile({ name: "a", type: "application/pdf" })).toBe(true);
    expect(isPdfFile({ name: "a.docx", type: "application/msword" })).toBe(false);
  });

  it("builds a banner plus inline PDF viewer", () => {
    const blocks = buildPdfLessonBlocks({ title: "Week 1", fileUrl: "/storage/x.pdf", fileName: "week1.pdf", fileSize: 2 * 1024 * 1024 }, "abc");
    expect(blocks.map(b => b.type)).toEqual(["hero", "file_download"]);
    expect(blocks[0].data).toMatchObject({ headline: "Week 1", hideButtons: true, bgColor: "#149096" });
    expect(blocks[1].data).toMatchObject({ fileUrl: "/storage/x.pdf", fileName: "week1.pdf", displayMode: "inline", fileSize: "2.0 MB" });
  });

  it("reuses an existing lesson's banner style but not its text", () => {
    const existing = JSON.stringify([{ id: "h", type: "hero", data: { headline: "Old", subheadline: "Old sub", bgColor: "#000", textColor: "#ff0", bgImage: "x.png", hideButtons: false } }]);
    const style = findLessonBannerStyle([null, "not json", existing]);
    expect(style).toEqual({ bgColor: "#000", textColor: "#ff0", bgImage: "x.png", hideButtons: false });
    const [hero] = buildPdfLessonBlocks({ title: "New", fileUrl: "/f.pdf", fileName: "f.pdf" }, "z", style);
    expect(hero.data).toMatchObject({ headline: "New", subheadline: "", bgColor: "#000", textColor: "#ff0", bgImage: "x.png", hideButtons: true });
  });
});

import { buildPdfOriginalDownloadBlock, pdfImportSectionsToBlocks, safePdfColor } from "@shared/pdfLessons";

describe("PDF import block mapping", () => {
  it("merges consecutive text and normalises colours", () => {
    let n = 0;
    const blocks = pdfImportSectionsToBlocks([
      { kind: "text", html: "<p>a</p>" }, { kind: "text", html: "<p>b</p>" },
      { kind: "banner", title: "T", bgColor: "red" },
    ], {}, p => `${p}-${++n}`);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].data.html).toBe("<p>a</p><p>b</p>");
    expect(blocks[1].data.bgColor).toBe("#0f6b73");
    expect(safePdfColor("#ABC", "#000000")).toBe("#aabbcc");
  });
  it("keeps the original as a download card", () => {
    expect(buildPdfOriginalDownloadBlock({ title: "x", fileUrl: "/f.pdf", fileName: "f.pdf" }, "1").data).toMatchObject({ displayMode: "card", fileUrl: "/f.pdf" });
  });
});
