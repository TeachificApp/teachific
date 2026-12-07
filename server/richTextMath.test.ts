// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { normalizeLatex, pastedMathTextToHtml, textHasPastedMath } from "../shared/richTextMath";
import { normalizePastedRichTextHtml, shouldUsePlainTextMathPaste } from "../shared/richTextPasteTransform";

const chatGptPlainText = `1. The Strain Equation
Conventional strain, also referred to as Lagrangian strain, is calculated using the following equation:
[ \\varepsilon=\\frac{L-L_0}{L_0} ]
When expressed as a percentage:
[ \\boxed{\\text{Strain (%)}=\\frac{L-L_0}{L_0}\\times100} ]
Where:

* (\\varepsilon) = Strain
* (L_0) = Original myocardial length
* (L) = Myocardial length following deformation
* (L-L_0) = Change in myocardial length

2. Calculating Myocardial Shortening
If a myocardial segment measures 10 cm at end-diastole and shortens to 8 cm during systole:
[ \\text{Strain}=\\frac{8-10}{10}\\times100 ]
[ \\text{Strain}=-20% ]
The negative strain value indicates that the myocardial segment has shortened by 20% relative to its original length.`;

describe("ChatGPT math paste", () => {
  it("rebuilds bracket-only ChatGPT equations from plain text", () => {
    expect(textHasPastedMath(chatGptPlainText)).toBe(true);
    const html = pastedMathTextToHtml(chatGptPlainText);
    expect(html).toContain('<h3>1. The Strain Equation</h3>');
    expect(html).toContain('</ul><h3>2. Calculating Myocardial Shortening</h3>');
    expect(html).toContain('<div data-type="block-math" data-latex="\\varepsilon=\\frac{L-L_0}{L_0}"></div>');
    expect(html).toContain('data-latex="\\boxed{\\text{Strain (\\%)}=\\frac{L-L_0}{L_0}\\times100}"');
    expect(html).toContain('data-latex="\\text{Strain}=-20\\%"');
    expect(html).toContain('<li><p><span data-type="inline-math" data-latex="\\varepsilon"></span> = Strain</p></li>');
    expect(html).toContain('<li><p><span data-type="inline-math" data-latex="L"></span> = Myocardial length following deformation</p></li>');
    expect(html).toContain('<li><p><span data-type="inline-math" data-latex="L-L_0"></span> = Change in myocardial length</p></li>');
    expect(html).toContain("<p>The negative strain value indicates that the myocardial segment has shortened by 20% relative to its original length.</p>");
  });

  it("handles explicit \\[ \\] and \\( \\) delimiters and markdown", () => {
    const html = pastedMathTextToHtml("### Ohm\nVoltage is **key**: \\(V = IR\\)\n\\[\nP = \\frac{V^2}{R}\n\\]\nSee (the notes) for $5 prices.");
    expect(html).toContain("<h3>Ohm</h3>");
    expect(html).toContain('<strong>key</strong>: <span data-type="inline-math" data-latex="V = IR"></span>');
    expect(html).toContain('<div data-type="block-math" data-latex="P = \\frac{V^2}{R}"></div>');
    expect(html).toContain("<p>See (the notes) for $5 prices.</p>");
  });

  it("leaves ordinary text alone", () => {
    expect(textHasPastedMath("Welcome (all students) to the course [draft]")).toBe(false);
    expect(shouldUsePlainTextMathPaste({ pastedHtml: "<p>x</p>", pastedText: "Plain words", hasImage: false })).toBe(false);
  });

  it("prefers KaTeX HTML when the clipboard has LaTeX annotations", () => {
    const pastedHtml = '<p>Strain <span class="katex"><span class="katex-mathml"><math><semantics><mrow><mi>ε</mi></mrow><annotation encoding="application/x-tex">\\varepsilon</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="mord">ε</span></span></span> is:</p><span class="katex-display"><span class="katex"><span class="katex-mathml"><math display="block"><semantics><mrow></mrow><annotation encoding="application/x-tex">\\text{Strain}=-20%</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">Strain=−20%</span></span></span>';
    expect(shouldUsePlainTextMathPaste({ pastedHtml, pastedText: chatGptPlainText, hasImage: false })).toBe(false);
    const out = normalizePastedRichTextHtml(pastedHtml);
    expect(out).toContain('<span data-type="inline-math" data-latex="\\varepsilon"></span> is:');
    expect(out).toContain('<div data-type="block-math" data-latex="\\text{Strain}=-20\\%"></div>');
    expect(out).not.toContain("katex-html");
    expect(out).not.toContain("−20%");
  });

  it("escapes bare percent signs only once", () => {
    expect(normalizeLatex("50\\% and 20%")).toBe("50\\% and 20\\%");
  });
});

describe("stored and styled math", () => {
  it("upgrades raw \\[ \\] text saved by older pastes, keeping its color and bold", async () => {
    const { upgradeMathTextInHtml } = await import("../shared/richTextPasteTransform");
    const html = upgradeMathTextInHtml('<p><strong><span style="color: rgb(20, 144, 150)">\\[ \\varepsilon=\\frac{L-L_0}{L_0} \\]</span></strong></p><ul><li><p>\\(\\varepsilon\\) = Strain</p></li></ul><p>Price (USD) [draft]</p>');
    expect(html).toContain('data-type="block-math"');
    expect(html).toContain('style="color: rgb(20, 144, 150);"');
    expect(html).toContain('data-bold="true"');
    expect(html).toContain('<span data-type="inline-math" data-latex="\\varepsilon"></span> = Strain');
    expect(html).toContain("<p>Price (USD) [draft]</p>");
  });

  it("converts backslash-less ChatGPT math inside pasted HTML", () => {
    const out = normalizePastedRichTextHtml("<p>[ \\varepsilon=\\frac{L-L_0}{L_0} ]</p><p>(\\varepsilon) = Strain, see (Figure 2)</p>");
    expect(out).toContain('<div data-type="block-math" data-latex="\\varepsilon=\\frac{L-L_0}{L_0}"></div>');
    expect(out).toContain('<span data-type="inline-math" data-latex="\\varepsilon"></span> = Strain, see (Figure 2)');
  });
});

describe("equation pictures vs real pictures", () => {
  it("turns equation images into editable math but keeps real pictures", async () => {
    const { pastedHtmlHasRealImages, pastedHtmlHasContent } = await import("../shared/richTextPasteTransform");
    const out = normalizePastedRichTextHtml(
      '<p>Strain <img class="mwe-math-fallback-image-inline" alt="{\\displaystyle \\varepsilon }" src="https://wikimedia.org/api/rest_v1/media/math/render/svg/abc"> is</p>' +
      '<p><img src="https://latex.codecogs.com/png.latex?\\frac{L-L_0}{L_0}"></p>' +
      '<p><img src="https://files.oaiusercontent.com/heart.png" alt="Echo view of the heart"></p>',
    );
    expect(out).toContain('Strain <span data-type="inline-math" data-latex="\\varepsilon"></span> is');
    expect(out).toContain('<div data-type="block-math" data-latex="\\frac{L-L_0}{L_0}"></div>');
    expect(out).toContain('<img src="https://files.oaiusercontent.com/heart.png" alt="Echo view of the heart">');
    expect(pastedHtmlHasRealImages(out)).toBe(true);
    expect(pastedHtmlHasRealImages(normalizePastedRichTextHtml('<p><img alt="x^2" class="math" src="https://x.test/m.png"></p>'))).toBe(false);
    expect(pastedHtmlHasContent('<div data-type="block-math" data-latex="x"></div>')).toBe(true);
    expect(pastedHtmlHasContent('<img src="https://x.test/photo.png">')).toBe(false);
  });
});
