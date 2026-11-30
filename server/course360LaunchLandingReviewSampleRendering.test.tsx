// @vitest-environment jsdom
import React, { useState } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  Course360LandingReviewSamples,
  Course360LandingReviewSampleSettings,
} from "../client/src/components/Course360LandingReviewSamples";
import { getLandingAiReviewSamples, type LandingAiReviewSample } from "../shared/course360LandingReviewSamples";
import type { LandingAiBlock } from "../shared/course360LandingBlockAi";
import {
  Course360BlockVisibilityRender,
  Course360BlockVisibilityRenderContext,
} from "../client/src/components/Course360BlockVisibilityIntegration";
import {
  Course360PublishedBlockInstance,
  Course360PublishedBlockInstanceContext,
} from "../client/src/components/Course360PublishedVisibilityAdapters";

const label = "AI-generated sample — illustrative, not actual learner feedback.";
const guidance = "Turn off the sample label only after replacing the example text, name, and star value with genuine feedback.";
const onChange = vi.fn();
const denyNetwork = vi.fn(() => { throw new Error("Network denied in review sample rendering tests"); });

function samples(): LandingAiReviewSample[] {
  return [
    { name: "Sample learner 1", text: "An illustrative example, not learner feedback.", rating: 0, showSampleLabel: true },
    { name: "Sample learner 2", text: "Another illustrative example.", rating: 5, showSampleLabel: true },
  ];
}
function block(): LandingAiBlock {
  return { id: "selected-native-reviews", type: "reviews", data: {
    headline: "Native reviews", cardBgColor: "#e8fafc", bgColor: "#ffffff", columns: 2,
    reviews: [
      { name: "Retained native identity", text: "Retained original feedback.", rating: 5, avatarUrl: "/retained-native-avatar.png", custom: { retained: true } },
      { name: "Retained zero-star identity", text: "Retained zero-star feedback.", rating: 0, avatarUrl: "/retained-zero-avatar.png" },
    ],
    aiReviewSamples: samples(), retained: { school: 7, style: ["unchanged"] },
    ctaUrl: "/unchanged-checkout", textColor: "#0b1d35",
  } };
}

/** Execute whole actual current production functions, not a copied reviews case.
 * Explicit dependency context: real React hooks, real visibility wrappers and real
 * new sample renderer; only useAuth is neutralized (no auth/API client import).
 * Other switch branches are not executed. Missing dependencies are not proxied or
 * silently stubbed, so an unexpected review-path dependency fails this suite.
 */
function loadRenderer(path: string, name: string, context: Record<string, unknown>, variables: string[] = []) {
  const source = readFileSync(resolve(process.cwd(), path), "utf8");
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  expect(Reflect.get(ast, "parseDiagnostics")).toHaveLength(0);
  const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  if (!declaration) throw new Error(`Missing current renderer ${name} in ${path}`);
  const declarations = [declaration.getText(ast).replace(/^export\s+/, "")];
  for (const variable of variables) {
    const statement = ast.statements.find(node => ts.isVariableStatement(node) && node.declarationList.declarations.some(item => ts.isIdentifier(item.name) && item.name.text === variable));
    if (!statement) throw new Error(`Missing actual renderer dependency ${variable}`);
    declarations.unshift(statement.getText(ast).replace(/^export\s+/, ""));
  }
  const javascript = ts.transpileModule(declarations.join("\n"), {
    fileName: "actual-current-reviews-renderer.tsx",
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function(...Object.keys(context), `${javascript}\nreturn ${name};`)(...Object.values(context)) as React.ComponentType<any>;
}
const Preview = loadRenderer("client/src/components/BlockPreview.tsx", "BlockPreview", {
  React, useMemo: React.useMemo, useAuth: () => ({ user: null }),
  Course360BlockVisibilityRender, Course360BlockVisibilityRenderContext, Course360LandingReviewSamples,
}, ["CC"]);
const PublicReviews = loadRenderer("client/src/pages/lms/CourseLanding.tsx", "RenderBlock", {
  React, useContext: React.useContext,
  Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext, Course360LandingReviewSamples,
});

beforeEach(() => {
  onChange.mockReset(); denyNetwork.mockClear();
  vi.stubGlobal("fetch", denyNetwork);
  vi.stubGlobal("XMLHttpRequest", denyNetwork);
  vi.stubGlobal("WebSocket", denyNetwork);
});
afterEach(() => {
  cleanup();
  expect(denyNetwork).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

function Harness({ initial = block() }: { initial?: LandingAiBlock }) {
  const [current, setCurrent] = useState(initial);
  return <>
    <Course360LandingReviewSampleSettings block={current} onChange={data => {
      onChange(data); setCurrent(previous => ({ ...previous, data }));
    }} />
    <div data-testid="sample-grid" className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <Course360LandingReviewSamples data={current.data} />
    </div>
  </>;
}

describe("separate safe review sample cards", () => {
  it("uses the actual shared validator and preserves separate native review data", () => {
    const input = block();
    expect(getLandingAiReviewSamples({})).toEqual([]);
    expect(getLandingAiReviewSamples(input.data)).toEqual(samples());
    expect(getLandingAiReviewSamples({ aiReviewSamples: [{ ...samples()[0], extra: "unsupported" }] })).toBeNull();
    expect(getLandingAiReviewSamples({ aiReviewSamples: "unsupported" })).toBeNull();
    const original = JSON.stringify(input);
    const view = render(<Course360LandingReviewSamples data={input.data} />);
    expect(view.container.querySelectorAll("article")).toHaveLength(2);
    expect(screen.getAllByText(label)).toHaveLength(2);
    expect(screen.getByText("0 out of 5 stars")).toBeTruthy();
    expect(screen.getByText("5 out of 5 stars")).toBeTruthy();
    expect(view.container.querySelectorAll("article")[0].style.backgroundColor).toBe("rgb(232, 250, 252)");
    expect(view.container.querySelector("img, [itemscope], [itemprop], script")).toBeNull();
    expect(view.container.textContent).not.toMatch(/verified|aggregate/i);
    expect(JSON.stringify(input)).toBe(original);
  });

  it("honors each label toggle separately and only React-escapes names and text", () => {
    const rows = samples();
    rows[0] = { ...rows[0], name: '<img src=x onerror="alert(1)">', text: '<script>alert("sample")</script> & <strong>example</strong>' };
    rows[1] = { ...rows[1], showSampleLabel: false };
    const view = render(<Course360LandingReviewSamples data={{ aiReviewSamples: rows }} />);
    const cards = view.container.querySelectorAll("article");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText(label)).toBeTruthy();
    expect(within(cards[1]).queryByText(label)).toBeNull();
    expect(cards[0].textContent).toContain(rows[0].name);
    expect(cards[0].textContent).toContain(rows[0].text);
    expect(view.container.querySelector("img, script, strong")).toBeNull();
    expect(cards[0].innerHTML).toContain("&lt;script&gt;");
    expect(cards[0].style.backgroundColor).toBe("rgb(249, 250, 251)");
  });

  it("ignores nonstring card colors and tolerates legitimate empty names and text", () => {
    const row = { ...samples()[0], name: "", text: "" };
    const view = render(<Course360LandingReviewSamples data={{ aiReviewSamples: [row], cardBgColor: { invalid: true } }} />);
    expect(view.container.querySelector("article")?.style.backgroundColor).toBe("rgb(249, 250, 251)");
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText("0 out of 5 stars")).toBeTruthy();
  });

  it.each([{}, { aiReviewSamples: [] }, { aiReviewSamples: null }, { aiReviewSamples: [{ bad: true }] }])("renders no cards for absent or unsupported metadata %j", data => {
    const view = render(<Course360LandingReviewSamples data={data} />);
    expect(view.container.innerHTML).toBe("");
  });
});

describe("draft-only per-sample settings", () => {
  it("edits only the chosen field and array copy while retaining all other rows and native metadata", () => {
    const input = block(); const original = JSON.stringify(input);
    render(<Harness initial={input} />);
    expect(screen.getByText(guidance)).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    let previous = input.data;
    function assertOnly(index: number, field: keyof LandingAiReviewSample, value: unknown) {
      const next = onChange.mock.calls.at(-1)![0] as Record<string, unknown>;
      const before = previous.aiReviewSamples as LandingAiReviewSample[];
      const after = next.aiReviewSamples as LandingAiReviewSample[];
      expect(next).toEqual({ ...previous, aiReviewSamples: before.map((row, i) => i === index ? { ...row, [field]: value } : row) });
      expect(next).not.toBe(previous); expect(after).not.toBe(before);
      expect(after[index]).not.toBe(before[index]); expect(after[1 - index]).toBe(before[1 - index]);
      for (const key of Object.keys(previous).filter(key => key !== "aiReviewSamples")) expect(next[key]).toBe(previous[key]);
      previous = next;
    }
    fireEvent.change(screen.getByRole("textbox", { name: "Sample 1 name" }), { target: { value: "Genuine replacement name" } });
    assertOnly(0, "name", "Genuine replacement name");
    fireEvent.change(screen.getByRole("textbox", { name: "Sample 1 text" }), { target: { value: "" } });
    assertOnly(0, "text", "");
    fireEvent.change(screen.getByRole("combobox", { name: "Sample 1 star value" }), { target: { value: "5" } });
    assertOnly(0, "rating", 5);
    fireEvent.change(screen.getByRole("combobox", { name: "Sample 2 star value" }), { target: { value: "0" } });
    assertOnly(1, "rating", 0);
    fireEvent.click(screen.getByRole("checkbox", { name: "Sample 2 Show sample label" }));
    assertOnly(1, "showSampleLabel", false);
    expect(screen.getAllByText(label)).toHaveLength(1);
    fireEvent.click(screen.getByRole("checkbox", { name: "Sample 2 Show sample label" }));
    assertOnly(1, "showSampleLabel", true);
    expect(screen.getAllByText(label)).toHaveLength(2);
    expect(onChange).toHaveBeenCalledTimes(6);
    expect(JSON.stringify(input)).toBe(original);
  });

  it("exposes uniquely named controls, every 0–5 option and mobile-safe 44px targets", () => {
    render(<Harness />);
    for (const index of [1, 2]) {
      const name = screen.getByRole("textbox", { name: `Sample ${index} name` }) as HTMLInputElement;
      const text = screen.getByRole("textbox", { name: `Sample ${index} text` }) as HTMLTextAreaElement;
      const rating = screen.getByRole("combobox", { name: `Sample ${index} star value` }) as HTMLSelectElement;
      const checkbox = screen.getByRole("checkbox", { name: `Sample ${index} Show sample label` }) as HTMLInputElement;
      expect(name.maxLength).toBe(200); expect(text.maxLength).toBe(12000);
      expect(Array.from(rating.options, option => option.value)).toEqual(["0", "1", "2", "3", "4", "5"]);
      for (const control of [name, text, rating]) {
        expect(control.classList.contains("min-h-[44px]")).toBe(true);
        expect(control.classList.contains("w-full")).toBe(true);
        expect(control.classList.contains("min-w-0")).toBe(true);
      }
      expect(checkbox.classList.contains("h-[44px]")).toBe(true);
      expect(checkbox.classList.contains("w-[44px]")).toBe(true);
      expect(checkbox.checked).toBe(true);
    }
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(["testimonial", "text", "hero", "pricing_cta"])("has no settings for unrelated %s blocks even if metadata is present", type => {
    const view = render(<Course360LandingReviewSampleSettings block={{ ...block(), type }} onChange={onChange} />);
    expect(view.container.innerHTML).toBe(""); expect(onChange).not.toHaveBeenCalled();
  });

  it.each([{}, { aiReviewSamples: [] }])("has no settings when there are no samples %j", data => {
    const view = render(<Course360LandingReviewSampleSettings block={{ ...block(), data }} onChange={onChange} />);
    expect(view.container.innerHTML).toBe(""); expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    null,
    "legacy-content",
    [{ ...samples()[0], unknown: "retained" }],
    [{ ...samples()[0], rating: 2.5 }],
    [{ ...samples()[0], showSampleLabel: "true" }],
    [samples()[0], null],
  ])("retains unsupported metadata without normalizing or writing %j", malformed => {
    const input = block(); input.data.aiReviewSamples = malformed;
    const original = JSON.stringify(input);
    const view = render(<Course360LandingReviewSampleSettings block={input} onChange={onChange} />);
    expect(getLandingAiReviewSamples(input.data)).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("content is retained");
    expect(screen.getByRole("status").textContent).toContain("format is unsupported");
    expect(screen.getByRole("status").textContent).toContain("Native review settings remain editable");
    expect(view.container.querySelector("input, textarea, select")).toBeNull();
    expect(onChange).not.toHaveBeenCalled(); expect(JSON.stringify(input)).toBe(original);
  });
});

describe.each([
  ["BlockPreview", Preview],
  ["CourseLanding.RenderBlock", PublicReviews],
] as const)("actual current %s native and sample renderer together", (_name, Renderer) => {
  it("appends sample cards inside the existing grid and preserves original native nodes, stars, avatar attributes and callbacks", () => {
    const input = block(); const original = JSON.stringify(input);
    const onEnroll = vi.fn(); const onCheckoutPage = vi.fn();
    const onEnrollWithOption = vi.fn(); const onSelectPricingOption = vi.fn();
    const props = { block: input, course: {}, onEnroll, onCheckoutPage, onEnrollWithOption, onSelectPricingOption, enrolling: false, ctaText: "Enroll", price: "$10" };
    const view = render(<Renderer {...props} />);
    const grid = view.container.querySelector(".grid.grid-cols-1.md\\:grid-cols-2.gap-6")!;
    expect(grid).toBeTruthy(); expect(grid.children).toHaveLength(4);
    const native = [grid.children[0], grid.children[1]];
    const nativeMarkup = native.map(node => node.outerHTML);
    expect(native[0].classList.contains("rounded-xl")).toBe(true);
    expect(native[0].classList.contains("p-5")).toBe(true);
    expect(native[0].querySelectorAll("span.text-yellow-400")).toHaveLength(5);
    expect(native[1].querySelectorAll("span.text-yellow-400")).toHaveLength(0);
    const avatars = native.map(node => node.querySelector("img")!);
    expect(avatars.map(img => img.getAttribute("src"))).toEqual(["/retained-native-avatar.png", "/retained-zero-avatar.png"]);
    expect(avatars.map(img => img.getAttribute("alt"))).toEqual(["Retained native identity", "Retained zero-star identity"]);
    for (const img of avatars) { expect(img.getAttribute("loading")).toBe("lazy"); expect(img.getAttribute("decoding")).toBe("async"); expect(img.className).toBe("w-10 h-10 rounded-full object-cover"); }
    const sampleCards = view.container.querySelectorAll("[data-ai-review-sample]");
    expect(sampleCards).toHaveLength(2);
    for (const card of sampleCards) expect(card.parentElement).toBe(grid);
    expect(screen.getAllByText(label)).toHaveLength(2);
    const edited = { ...input, data: { ...input.data, aiReviewSamples: samples().map((row, i) => i === 0 ? { ...row, text: "Manually replaced feedback", showSampleLabel: false, rating: 5 } : row) } };
    view.rerender(<Renderer {...props} block={edited} />);
    expect(grid.children[0]).toBe(native[0]); expect(grid.children[1]).toBe(native[1]);
    expect(native.map(node => node.outerHTML)).toEqual(nativeMarkup);
    expect(screen.getAllByText(label)).toHaveLength(1);
    expect(screen.getByText("“Manually replaced feedback”")).toBeTruthy();
    expect(JSON.stringify(input)).toBe(original);
    for (const callback of [onEnroll, onCheckoutPage, onEnrollWithOption, onSelectPricingOption]) expect(callback).not.toHaveBeenCalled();
  });

  it.each([undefined, [] as unknown[], [{ unsupported: true }]])("retains native layout when samples are missing, empty, or malformed %j", rows => {
    const input = block();
    if (rows === undefined) delete input.data.aiReviewSamples;
    else input.data.aiReviewSamples = rows;
    const view = render(<Renderer block={input} course={{}} onEnroll={vi.fn()} enrolling={false} ctaText="Enroll" price="$10" />);
    const grid = view.container.querySelector(".grid.grid-cols-1.md\\:grid-cols-2.gap-6")!;
    expect(grid.children).toHaveLength(2);
    expect(view.container.querySelectorAll("img")).toHaveLength(2);
    expect(view.container.querySelector("[data-ai-review-sample]")).toBeNull();
    expect(view.container.textContent).toContain("Retained original feedback.");
    expect(screen.queryByText(label)).toBeNull();
  });
});
