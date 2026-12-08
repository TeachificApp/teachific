import { describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { PNG } from "pngjs";

const { invokeLLM, storagePut } = vi.hoisted(() => ({
  invokeLLM: vi.fn(),
  storagePut: vi.fn(async (key: string) => ({ key, url: `/storage/${key}` })),
}));
vi.mock("./_core/llm", () => ({ invokeLLM }));
vi.mock("./storage", async (orig) => ({ ...(await orig<any>()), storagePut }));

import { convertPdfToLessonBlocks, extractPdfImages, parsePdfImportSections, pdfImportStorageKey, sanitizePdfImportHtml } from "./lib/pdfLessonImport";

async function samplePdf() {
  const png = new PNG({ width: 200, height: 120 });
  for (let i = 0; i < png.data.length; i += 4) { png.data[i] = 200; png.data[i + 1] = (i / 4) % 200; png.data[i + 2] = 50; png.data[i + 3] = 255; }
  const icon = new PNG({ width: 16, height: 16 });
  icon.data.fill(255);
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let p = 0; p < 2; p++) {
    const page = doc.addPage([612, 792]);
    page.drawRectangle({ x: 0, y: 650, width: 612, height: 142, color: rgb(0, 0.4, 0.45) });
    page.drawText("Understanding BI-RADS", { x: 50, y: 690, size: 28, font, color: rgb(1, 1, 1) });
    // Same picture on both pages (deduplicated) plus a tiny icon (skipped).
    page.drawImage(await doc.embedPng(PNG.sync.write(png)), { x: 50, y: 300, width: 200, height: 120 });
    page.drawImage(await doc.embedPng(PNG.sync.write(icon)), { x: 20, y: 20, width: 16, height: 16 });
  }
  return Buffer.from(await doc.save());
}

describe("PDF lesson import", () => {
  it("only converts files this organisation uploaded", () => {
    expect(pdfImportStorageKey("/storage/lms-media/7/123-a.pdf", 7)).toBe("lms-media/7/123-a.pdf");
    expect(pdfImportStorageKey("/storage/lms-media/8/123-a.pdf", 7)).toBeUndefined();
    expect(pdfImportStorageKey("https://evil.test/a.pdf", 7)).toBeUndefined();
    expect(pdfImportStorageKey("/storage/lms-media/7/../8/a.pdf", 7)).toBeUndefined();
  });

  it("extracts embedded pictures once, skipping icons", async () => {
    const { pageCount, images } = await extractPdfImages(await samplePdf());
    expect(pageCount).toBe(2);
    expect(images).toHaveLength(1);
    expect(images[0]).toMatchObject({ id: "img1", page: 1, width: 200, height: 120 });
    expect(images[0].png.subarray(1, 4).toString()).toBe("PNG");
  });

  it("keeps rich-text structure and colours but strips anything unsafe", () => {
    const html = sanitizePdfImportHtml(`<h1>Title</h1><h2><span style="color:#0F6B73;font-size:40px">Objectives</span></h2><ul><li onclick="x()">One</li></ul><script>alert(1)</script><div class="x">Para <a href="javascript:alert(1)">bad</a> <a href="https://ok.test">ok</a></div><img src=x>`);
    expect(html).toBe(`<h2>Title</h2><h2><span style="color: #0F6B73">Objectives</span></h2><ul><li>One</li></ul><p>Para bad <a href="https://ok.test" target="_blank" rel="noopener noreferrer">ok</a></p>`);
  });

  it("drops malformed sections and unknown images instead of failing", () => {
    const sections = parsePdfImportSections({ sections: [
      { kind: "banner", title: "<b>Understanding</b> BI-RADS", eyebrow: "ALL ABOUT ULTRASOUND" },
      { kind: "mystery" },
      { kind: "cards", cards: [{ title: "01 / Foundations", text: "Purpose" }, {}] },
      { kind: "image", imageId: "img9" },
      { kind: "image", imageId: "img1", caption: "Probe" },
    ] }, new Set(["img1"]));
    expect(sections.map(s => s.kind)).toEqual(["banner", "cards", "image"]);
    expect(sections[0]).toMatchObject({ title: "Understanding BI-RADS" });
    expect((sections[1] as any).cards).toHaveLength(1);
  });

  it("turns the model's description into native lesson blocks with stored images", async () => {
    storagePut.mockClear();
    invokeLLM.mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify({ sections: [
      { kind: "banner", eyebrow: "ALL ABOUT ULTRASOUND · LEARNER GUIDE", title: "Understanding BI-RADS®", bgColor: "#006d75", textColor: "#ffffff" },
      { kind: "text", html: "<h2><span style=\"color:#0f6b73\">Module 1</span></h2><p>Breast ultrasound requires more.</p>" },
      { kind: "cards", columns: 2, cards: [{ title: "01 / Foundations", text: "Purpose, lexicon" }, { title: "02 / Evolution", text: "History" }], cardBgColor: "#e3f3f3", titleColor: "#0f6b73" },
      { kind: "text", html: "<h3>Learning objectives</h3><ul><li>Explain the purpose</li></ul>" },
      { kind: "callout", title: "Module format", html: "<p>Five lessons.</p>", accentColor: "#0f6b73", bgColor: "#e3f3f3" },
      { kind: "image", imageId: "img1", caption: "Figure 1" },
    ] }) } }] });
    let n = 0;
    const { blocks, imageCount } = await convertPdfToLessonBlocks({ pdfBytes: await samplePdf(), fileName: "module1.pdf", orgId: 7, makeId: p => `${p}-${++n}` });
    expect(blocks.map(b => b.type)).toEqual(["hero", "text", "info_cards", "text", "callout", "image"]);
    expect(blocks[0].data).toMatchObject({ eyebrow: "ALL ABOUT ULTRASOUND · LEARNER GUIDE", headline: "Understanding BI-RADS®", bgColor: "#006d75", hideButtons: true });
    expect(blocks[2].data).toMatchObject({ columns: 2, cardBgColor: "#e3f3f3" });
    expect(blocks[4].data).toMatchObject({ title: "Module format", accentColor: "#0f6b73", calloutBgColor: "#e3f3f3" });
    expect(imageCount).toBe(1);
    expect(storagePut).toHaveBeenCalledTimes(1);
    expect(String(storagePut.mock.calls[0][0])).toMatch(/^lms-media\/7\/pdf-import\/.+\.png$/);
    expect(blocks[5].data).toMatchObject({ url: `/storage/${storagePut.mock.calls[0][0]}`, caption: "Figure 1", maxWidth: "200px" });
    const message = invokeLLM.mock.calls[0][0].messages[1].content;
    expect(message[0].text).toContain("img1: page 1, 200×120px");
    expect(message[1].file.file_data.startsWith("data:application/pdf;base64,")).toBe(true);
  });
});
