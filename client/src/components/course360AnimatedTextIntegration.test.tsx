import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import ts from "typescript";

const fixture = vi.hoisted(() => ({ mutate: vi.fn(() => { throw new Error("Business mutations forbidden in Animated Text tests"); }) }));
vi.mock("@/lib/trpc", () => {
  const endpoint = (): any => new Proxy({}, { get(_target, key) {
    if (key === "useQuery") return () => ({ data: undefined, isLoading: false });
    if (key === "useMutation") return () => ({ mutate: fixture.mutate, mutateAsync: fixture.mutate, isPending: false });
    if (key === "useUtils") return () => endpoint();
    return endpoint();
  } });
  return { trpc: endpoint() };
});
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: null, loading: false, isAuthenticated: false }) }));
vi.mock("@/hooks/useOrgScope", () => ({ useOrgScope: () => ({ orgId: 7, orgs: [{ id: 7, slug: "fixture-school" }] }) }));
vi.mock("@emoji-mart/react", () => ({ default: () => null }));
vi.mock("@/components/PromoCodeInput", () => ({ default: () => null }));
vi.mock("@/components/OrderBumpOffer", () => ({ default: () => null, OrderBumpOffer: () => null, OrderBumpInterstitial: () => null }));
vi.mock("@/components/InlineCheckoutBlock", () => ({ default: () => null }));
vi.mock("@/components/MediaEmbedIframe", () => ({ MediaEmbedIframe: () => null }));
vi.mock("@/pages/AffiliateRedirect", () => ({ getStoredAffiliateCode: () => null }));

import { createAnimatedTextDefaults } from "@shared/course360AnimatedText";
import { AnimatedTextBlock } from "./AnimatedTextBlock";
import { BlockPreview, type Block } from "./BlockPreview";
import { RenderBlock } from "@/pages/lms/CourseLanding";
import { BLOCK_CATALOG as adminCatalog, BlockSettings as AdminSettings } from "@/pages/admin/LandingPageBuilder";
import { BLOCK_CATALOG as lmsCatalog, BlockSettings as LmsSettings } from "@/pages/lms/LandingPageBuilder";
import LessonBlockEditor, { type LessonBlockEditorHandle } from "./LessonBlockEditor";
import { Course360PublishedBlockBoundary } from "./Course360BlockVisibility";
import { Course360PublishedBlockContent } from "./Course360PublishedVisibilityAdapters";
import { normalizeLandingBlocks, parseLandingBlocks } from "../../../server/lib/extractJson";

afterEach(() => { cleanup(); vi.restoreAllMocks(); expect(fixture.mutate).not.toHaveBeenCalled(); });
const block = (): Block => ({ id: "animated-fixture", type: "animated_text", data: { ...createAnimatedTextDefaults(), animation: "none", lines: ["Your knowledge", "Your next chapter"] } });
const landing = (b: Block) => <RenderBlock block={b} course={{ id: 4, orgId: 7, sections: [] }} onEnroll={vi.fn()} enrolling={false} ctaText="Enroll" price="$5.00" />;

// The retained adapter module imports a missing legacy @shared/remainingSeats file.
// Execute its actual fallback function with the real BlockPreview; no remaining-seat
// branch is invoked and no legacy module is rewritten or represented as repaired.
const adapterFile = "client/src/components/PublicLandingBlock.tsx";
const adapterTree = ts.createSourceFile(adapterFile, readFileSync(adapterFile, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const adapterFunction = adapterTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "PublicLandingBlock")!;
const adapterCode = ts.transpileModule(adapterFunction.getText(adapterTree).replace(/^export\s+/, ""), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
const PublicLandingBlock = new Function("React", "BlockPreview", `${adapterCode};return PublicLandingBlock;`)(React, BlockPreview);

describe("existing landing parser retains the new authored type", () => {
  it("retains Animated Text and its exact data through JSON parsing", () => {
    const b = block();
    expect(parseLandingBlocks(JSON.stringify({ blocks: [b] }))).toEqual([b]);
  });
  it("retains top-level line fields in the parser's existing promotion branch", () => {
    const b = block();
    expect(normalizeLandingBlocks([{ id: b.id, type: b.type, ...b.data }])).toEqual([b]);
  });
  it("keeps old alias and unknown-type fallback behavior", () => {
    expect(normalizeLandingBlocks([{ id: "alias", type: "rich_text", data: { html: "Keep" } }])[0].type).toBe("text");
    expect(normalizeLandingBlocks([{ id: "unknown", type: "unknown_new_type", data: { note: "Keep" } }])[0]).toEqual({ id: "unknown", type: "text", data: { note: "Keep" } });
  });
});

describe("shared Animated Text catalog integration", () => {
  it.each([["admin and lesson", adminCatalog], ["native LMS landing", lmsCatalog]] as const)("%s catalog has one new block and independent default arrays", (_name, catalog) => {
    const entries = catalog.filter(item => item.type === "animated_text");
    expect(entries).toHaveLength(1);
    expect(entries[0].label).toBe("Animated Text");
    expect(entries[0].category).toBe("Content");
    const first = entries[0].defaultData; const second = entries[0].defaultData;
    expect(first.lines).toEqual(second.lines);
    expect(first.lines).not.toBe(second.lines);
    first.lines.push("Local edited line");
    expect(second.lines).not.toContain("Local edited line");
    expect(catalog.some(item => item.type === "text")).toBe(true);
    expect(catalog.some(item => item.type === "image")).toBe(true);
    expect(catalog.some(item => item.type === "catalog_comparison")).toBe(true);
  });
});

describe("actual shared and published Animated Text rendering", () => {
  it.each(["shared preview", "public course", "public adapter"])("%s renders the new module without changing saved input", kind => {
    const b = block(); const original = JSON.stringify(b);
    const view = render(kind === "shared preview" ? <BlockPreview block={b} /> : kind === "public course" ? landing(b) : <PublicLandingBlock block={b} />);
    expect(view.container.querySelector("[data-animated-text]")).toBeTruthy();
    expect(view.container.textContent).toContain("Your knowledge");
    expect(JSON.stringify(b)).toBe(original);
  });
  it.each(["shared preview", "public course"])("%s supports nested column modules", kind => {
    const b: Block = { id: "columns", type: "column_layout", data: { leftBlocks: [block()], rightBlocks: [], leftRatio: 50 } };
    const view = render(kind === "shared preview" ? <BlockPreview block={b} /> : landing(b));
    expect(view.container.querySelectorAll("[data-animated-text]")).toHaveLength(1);
  });
  it("keeps expired published visibility and does not delete the stored module", () => {
    const b = block(); b.data.visibilitySchedule = { mode: "range", startsAt: 1, endsAt: 2 };
    const original = JSON.stringify(b); const view = render(landing(b));
    expect(view.container.querySelector("[data-animated-text]")).toBeNull();
    expect(JSON.stringify(b)).toBe(original);
  });
  it("does not change the pre-existing rich-text branch", () => {
    const b: Block = { id: "original-text", type: "text", data: { html: '<strong>Original text</strong><a href="example.com/keep">Link</a>' } };
    const view = render(<BlockPreview block={b} />);
    expect(screen.getByText("Original text").tagName).toBe("STRONG");
    expect(screen.getByRole("link").getAttribute("href")).toBe("https://example.com/keep");
    expect(view.container.querySelector("[data-animated-text]")).toBeNull();
    expect(b.data.html).toContain('href="example.com/keep"');
  });
});

describe("actual landing and inherited lesson settings", () => {
  it.each([["admin and lesson", AdminSettings], ["LMS landing", LmsSettings]] as const)("%s exposes line editing and retains unknown/scheduling metadata", (_name, Settings) => {
    const b = block(); b.data.ownerMetadata = { retained: true }; b.data.visibilitySchedule = { mode: "always" };
    const onChange = vi.fn(); const original = JSON.stringify(b);
    render(<Settings block={b} onChange={onChange} courseId={4} />);
    fireEvent.change(screen.getByRole("textbox", { name: /^Text line 1$/i }), { target: { value: "Edited locally" } });
    const data = onChange.mock.calls.at(-1)?.[0];
    expect(data.lines[0]).toBe("Edited locally");
    expect(data.ownerMetadata).toEqual({ retained: true });
    expect(data.visibilitySchedule).toEqual({ mode: "always" });
    expect(JSON.stringify(b)).toBe(original);
  });
});

describe("actual lesson insertion and local controlled save", () => {
  it("adds Animated Text beside original content and serializes it through the existing lesson save contract", async () => {
    const original: Block = { id: "keep-me", type: "text", data: { html: "<p>Keep original lesson content</p>", custom: "preserve" } };
    const before = JSON.stringify(original); const save = vi.fn(); const ref = React.createRef<LessonBlockEditorHandle>();
    render(<LessonBlockEditor ref={ref} embedded initialBlocks={[original]} onBlocksChange={save} />);
    fireEvent.click(screen.getAllByRole("button", { name: /^Add Block$/ })[0]);
    fireEvent.click(screen.getByRole("button", { name: /^Content$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Animated Text/ }));
    const snapshot = ref.current!.getBlocks();
    expect(snapshot).toHaveLength(2);
    expect(snapshot[0]).toEqual(original);
    expect(snapshot[1].type).toBe("animated_text");
    expect(snapshot[1].data.lines.length).toBeGreaterThan(0);
    await act(async () => { await ref.current!.save(false); });
    expect(save).toHaveBeenCalledWith(snapshot);
    expect(JSON.stringify(original)).toBe(before);
    expect(fixture.mutate).not.toHaveBeenCalled();
  });
});

describe("separate webinar published render path", () => {
  it.each(["nested data", "top-level native fields"])("renders Animated Text from %s without registration mutations", kind => {
    const file = "client/src/pages/WebinarRegisterPage.tsx";
    const source = readFileSync(file, "utf8");
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const fn = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "renderPublicBlock");
    expect(fn).toBeTruthy();
    const compiled = ts.transpileModule(fn!.getText(tree), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
    const Renderer = new Function("React", "AnimatedTextBlock", "Course360PublishedBlockBoundary", "Course360PublishedBlockContent", `${compiled};return renderPublicBlock;`)(React, AnimatedTextBlock, Course360PublishedBlockBoundary, Course360PublishedBlockContent);
    const b = block(); const input = kind === "nested data" ? b : { id: b.id, type: b.type, ...b.data };
    const before = JSON.stringify(input); const view = render(Renderer(input, { id: 5, orgId: 7, title: "Fixture webinar" }));
    expect(view.container.querySelector("[data-animated-text]")).toBeTruthy();
    expect(view.container.textContent).toContain("Your knowledge");
    expect(JSON.stringify(input)).toBe(before);
  });
});
