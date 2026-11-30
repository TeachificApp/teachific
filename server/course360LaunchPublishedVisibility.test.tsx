// @vitest-environment jsdom
import React, { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import * as icons from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Course360PublishedBlockBoundary } from "../client/src/components/Course360BlockVisibility";
import {
  Course360PublishedBlockContent,
  Course360PublishedBlockInstance,
  Course360PublishedBlockInstanceContext,
  course360PublishedRenderer,
} from "../client/src/components/Course360PublishedVisibilityAdapters";

/** Execute complete actual production function declarations, including the
 * original page maps, switch cases and handlers. Only external services and
 * unrelated UI shells are neutral mocks. No browser, API, DB or provider runs. */
function load(path: string, names: string[], context: Record<string, any>) {
  const source = readFileSync(resolve(process.cwd(), path), "utf8");
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const parseDiagnostics: unknown = Reflect.get(ast, "parseDiagnostics");
  expect(Array.isArray(parseDiagnostics)).toBe(true);
  expect(parseDiagnostics).toHaveLength(0);
  const declarations = names.map(name => {
    const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
    if (!node) throw new Error(`Missing actual production declaration ${path}:${name}`);
    return node.getText(ast).replace(/^export\s+default\s+/, "").replace(/^export\s+/, "");
  });
  const js = ts.transpileModule(declarations.join("\n"), {
    fileName: "actual-public-renderer.tsx",
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React },
  }).outputText;
  return new Function(...Object.keys(context), `${js}\nreturn ${names[0]};`)(...Object.values(context));
}
const pagePaths = [
  "client/src/pages/lms/CourseLanding.tsx",
  "client/src/pages/lms/CourseSalesPage.tsx",
  "client/src/pages/lms/PublicPhysicalProductSalesPage.tsx",
  "client/src/pages/DigitalProductSalesPage.tsx",
  "client/src/pages/WebinarRegisterPage.tsx",
  "client/src/pages/PublicPagePage.tsx",
  "client/src/pages/PublicFunnelPage.tsx",
  "client/src/pages/lms/OrgLandingPage.tsx",
];
let queries: Record<string, any>;
const mutate = vi.fn();
const navigate = vi.fn();
function endpoint(path: string[] = []): any {
  return new Proxy({}, { get(_target, key: string) {
    if (key === "useQuery") return function useMockQuery() {
      React.useRef(null);
      return { data: queries[path.join(".")] ?? [], isLoading: false, error: null, isError: false };
    };
    if (key === "useMutation") return function useMockMutation() {
      React.useRef(null);
      return { isPending: false, mutate, mutateAsync: mutate };
    };
    if (key === "useUtils") return function useMockUtils() {
      React.useRef(null);
      return endpoint();
    };
    return endpoint([...path, key]);
  } });
}
const pass = ({ children }: any) => children;
const context: Record<string, any> = {
  React, ...Object.fromEntries(Object.entries(icons).filter(([name]) => name !== "default")),
  useState: React.useState, useEffect: React.useEffect, useRef: React.useRef,
  useMemo: React.useMemo, useCallback: React.useCallback, useContext: React.useContext,
  Course360PublishedBlockBoundary, Course360PublishedBlockContent,
  Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext, course360PublishedRenderer,
  trpc: endpoint(), toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
  useParams: () => { React.useRef(null); return { slug: "synthetic", courseId: "42", funnelSlug: "synthetic", pageSlug: "page" }; },
  useRoute: () => { React.useRef(null); return [true, { slug: "synthetic", orgSlug: "synthetic" }]; },
  useLocation: () => { React.useRef(null); return ["/courses/synthetic", navigate]; },
  useSearch: () => { React.useRef(null); return ""; },
  useAuth: () => { React.useRef(null); return { user: { id: 11, name: "Synthetic Learner" } }; },
  useOrgBranding: () => { React.useRef(null); },
  getSubdomain: () => "synthetic", getOrgBaseUrl: () => "/school", getLoginUrl: () => "/login",
  getStoredAffiliateCode: () => null,
  sanitize: (value: any) => value ?? "", sanitizeCss: (value: any) => value ?? "",
  Input: (props: any) => createElement("input", props),
  Button: ({ children, size, variant, ...props }: any) => createElement("button", props, children),
  Checkbox: ({ checked, onCheckedChange, ...props }: any) => createElement("input", { ...props, type: "checkbox", checked, onChange: (event: any) => onCheckedChange(event.target.checked) }),
  Link: ({ children, href }: any) => createElement("a", { href }, children),
  Dialog: ({ open, children }: any) => open ? children : null,
  DialogContent: pass, DialogHeader: pass, DialogTitle: pass, DialogDescription: pass,
  ScrollArea: pass, Label: pass, Badge: pass, Skeleton: () => null,
  Accordion: pass, AccordionContent: pass, AccordionItem: pass, AccordionTrigger: pass,
  OrderBumpOffer: () => null, OrderBumpInterstitial: () => null, PromoCodeInput: () => null,
  ButtonSubtext: () => null, TYPE_ICONS: {}, FEATURE_ICONS: {},
  DEFAULT_PRIMARY: "#189aa1", DEFAULT_ACCENT: "#4ad9e0",
};
const genericRenderer = load("client/src/components/PageBuilder.tsx", ["renderBlockPreview", "TextMediaPreview", "ColumnsPreview"], context);
const CourseLanding = load(pagePaths[0], ["CourseLanding", "RenderBlock", "resolveBtnAction", "handleCtaBtnClick", "formatPrice", "formatPricingOption", "accessLabel"], context);
const CourseLandingBlock = load(pagePaths[0], ["RenderBlock", "resolveBtnAction", "handleCtaBtnClick", "formatPrice", "formatPricingOption", "accessLabel"], context);
const CourseSalesPage = load(pagePaths[1], ["CourseSalesPage", "RenderBlock"], context);
const CourseSalesBlock = load(pagePaths[1], ["RenderBlock"], context);
const PhysicalPage = load(pagePaths[2], ["PublicPhysicalProductSalesPage", "validColor", "formatPrice", "parseFeatures", "htmlToPlainText", "parseLandingBlocks"], context);
const DownloadPage = load(pagePaths[3], ["DigitalProductSalesPage", "renderBlock", "CheckoutDialog", "SuccessScreen"], context);
const WebinarPage = load(pagePaths[4], ["WebinarRegisterPage", "renderPublicBlock", "useCountdown", "CountdownBlock", "extractYouTubeId", "extractVimeoId"], context);
const PublicPage = load(pagePaths[5], ["PublicPagePage"], { ...context, course360PublishedOriginalPageRenderer: genericRenderer });
const FunnelPage = load(pagePaths[6], ["PublicFunnelPage"], { ...context, course360PublishedOriginalFunnelRenderer: genericRenderer });
const OrgPage = load(pagePaths[7], ["OrgLandingPage", "CourseCard"], { ...context, course360PublishedOriginalOrgRenderer: genericRenderer });

let host: HTMLDivElement;
let root: Root;
let errors: unknown[];
beforeEach(() => {
  queries = {}; errors = []; mutate.mockReset(); navigate.mockReset();
  vi.useFakeTimers(); vi.setSystemTime(1_000_000);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const forbidden = () => { throw new Error("Network forbidden in public visibility tests"); };
  vi.stubGlobal("fetch", forbidden); vi.stubGlobal("XMLHttpRequest", forbidden); vi.stubGlobal("WebSocket", forbidden);
  window.history.replaceState({}, "", "/courses/synthetic");
  host = document.createElement("div"); document.body.append(host);
  root = createRoot(host, { onUncaughtError: error => errors.push(error), onCaughtError: error => errors.push(error) });
});
afterEach(() => {
  act(() => root.unmount()); host.remove();
  expect(errors.map(String)).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers(); vi.unstubAllGlobals();
});
function render(component: React.ComponentType<any>, props: any = {}) {
  act(() => root.render(createElement(component, props)));
  expect(errors.map(String)).toEqual([]);
}
function tick(ms: number) { act(() => vi.advanceTimersByTime(ms)); }
const range = (startsAt = 1_000_100, endsAt = 1_000_200) => ({ mode: "range", startsAt, endsAt });
function block(type: string, label: string, visibilitySchedule?: any, id = label): any {
  const copy = { heading: label, headline: label, html: `<p>${label}</p>`, body: label, text: label, content: label, subtext: label };
  return { id, type, visible: true, ...copy, data: { ...copy, ...(visibilitySchedule === undefined ? {} : { visibilitySchedule }) } };
}
function course(blocks: any[]) {
  return { id: 42, orgId: 9, title: "Synthetic Course", slug: "synthetic", status: "public", type: "course", price: "49", pricingType: "one_time", sections: [], pricingOptions: [], instructors: [], landingPage: { blocks } };
}
function setup(kind: string, blocks: any[]) {
  queries["orgs.publicSchoolBySlug"] = { id: 9, name: "Synthetic School" };
  queries["lms.publicSchool.themeBySlug"] = { primaryColor: "#189aa1" };
  queries["contentAvailability.getAvailability"] = { status: "open" };
  if (kind === "course") queries["lmsPublic.getCourse"] = course(blocks);
  if (kind === "sales") {
    queries["lms.courses.get"] = course(blocks);
    queries["lms.pages.getByCourse"] = { blocksJson: JSON.stringify(blocks) };
    queries["lms.themes.get"] = {};
  }
  if (kind === "physical") queries["productsPublic.getBySlug"] = {
    product: { id: 4, title: "Synthetic Physical", landingBlocks: JSON.stringify(blocks), checkoutMode: "native", price: "20", currency: "usd" },
    pricingOptions: [], organization: { name: "Synthetic School" },
  };
  if (kind === "download") queries["lms.downloads.getProductBySlug"] = {
    id: 4, orgId: 9, title: "Synthetic Download", salesPageBlocksJson: JSON.stringify(blocks), prices: [{ id: 1, amount: "20", isActive: true }],
  };
  if (kind === "webinar") queries["lms.webinars.getBySlug"] = {
    id: 4, title: "Synthetic Webinar", salesPageBlocksJson: blocks, type: "recorded", requireRegistration: true,
  };
  if (kind === "page") queries["lms.pages.getBySlug"] = { blocksJson: JSON.stringify(blocks) };
  if (kind === "funnel") queries["funnel360Public.getPage"] = {
    page: { title: "Synthetic Funnel", blocksJson: JSON.stringify(blocks), showHeader: true, showFooter: true },
    schoolName: "Synthetic School", canonical: "https://example.test/funnel/synthetic/page",
  };
  if (kind === "org") {
    queries["orgs.getLandingPage"] = { org: { id: 9, name: "Synthetic School" }, isPublished: true };
    queries["lms.publicSchool.homePageBySlug"] = { blocks };
  }
}
const surfaces = [
  { kind: "course", component: CourseLanding, type: "text" },
  { kind: "sales", component: CourseSalesPage, type: "text" },
  { kind: "physical", component: PhysicalPage, type: "text" },
  { kind: "download", component: DownloadPage, type: "text_media" },
  { kind: "webinar", component: WebinarPage, type: "text" },
  { kind: "page", component: PublicPage, type: "text_media" },
  { kind: "funnel", component: FunnelPage, type: "text_media" },
  { kind: "org", component: OrgPage, type: "text_media" },
];

describe("actual public pages: live published date ranges", () => {
  it.each(surfaces)("$kind retains defaults, hides invalid ranges, starts inclusively and removes exclusively without re-rendering its page", ({ kind, component, type }) => {
    const blocks = [
      block(type, "DEFAULT-CONTENT"),
      block(type, "ALWAYS-CONTENT", { mode: "always", startsAt: "bad", endsAt: -1 }),
      block(type, "TIMED-CONTENT", range()),
      block(type, "INVALID-CONTENT", { mode: "range", startsAt: 1_000_100, endsAt: 1_000_100 }),
    ];
    const original = JSON.stringify(blocks);
    setup(kind, blocks); render(component, kind === "org" ? { subdomainOrg: "synthetic" } : {});
    expect(host.textContent).toContain("DEFAULT-CONTENT"); expect(host.textContent).toContain("ALWAYS-CONTENT");
    expect(host.textContent).not.toContain("TIMED-CONTENT"); expect(host.textContent).not.toContain("INVALID-CONTENT");
    tick(99); expect(host.textContent).not.toContain("TIMED-CONTENT");
    tick(1); expect(host.textContent).toContain("TIMED-CONTENT");
    tick(99); expect(host.textContent).toContain("TIMED-CONTENT");
    tick(1); expect(host.textContent).not.toContain("TIMED-CONTENT");
    expect(host.textContent).toContain("DEFAULT-CONTENT"); expect(host.textContent).toContain("ALWAYS-CONTENT");
    expect(host.textContent).not.toContain("INVALID-CONTENT");
    expect(JSON.stringify(blocks)).toBe(original); expect(mutate).not.toHaveBeenCalled();
  });

  it.each(["page", "funnel", "org"])("%s keeps legacy visible=false and whole HTML column rendering semantics", kind => {
    const component = surfaces.find(surface => surface.kind === kind)!.component;
    const invisible = { ...block("text_media", "MANUAL-HIDDEN"), visible: false };
    const columns = block("columns", "COLUMNS", range());
    columns.data.leftContent = "<p>LEFT-HTML-CONTENT</p>";
    columns.data.rightContent = "<p>RIGHT-HTML-CONTENT</p>";
    setup(kind, [invisible, columns]); render(component, kind === "org" ? { subdomainOrg: "synthetic" } : {});
    expect(host.textContent).not.toContain("MANUAL-HIDDEN"); expect(host.textContent).not.toContain("LEFT-HTML-CONTENT");
    tick(100); expect(host.textContent).toContain("LEFT-HTML-CONTENT"); expect(host.textContent).toContain("RIGHT-HTML-CONTENT");
    tick(100); expect(host.textContent).not.toContain("LEFT-HTML-CONTENT"); expect(host.textContent).not.toContain("RIGHT-HTML-CONTENT");
  });
});

describe("actual course custom renderer: independently scheduled nested block objects", () => {
  const props = { course: course([]), onEnroll: vi.fn(), enrolling: false, ctaText: "Enroll", price: "$49" };
  it("handles duplicate serialized IDs, independent children and parent suppression without mutating JSON", () => {
    const parent = block("column_layout", "PARENT", range(1_000_050, 1_000_250), "same-id");
    parent.data.leftBlocks = [block("text", "LEFT-TIMED", range(1_000_100, 1_000_200), "same-id")];
    parent.data.rightBlocks = [block("text", "RIGHT-DEFAULT", undefined, "same-id")];
    const original = JSON.stringify(parent);
    render(CourseLandingBlock, { ...props, block: parent });
    expect(host.textContent).not.toContain("RIGHT-DEFAULT");
    tick(50); expect(host.textContent).toContain("RIGHT-DEFAULT"); expect(host.textContent).not.toContain("LEFT-TIMED");
    tick(50); expect(host.textContent).toContain("LEFT-TIMED");
    tick(100); expect(host.textContent).not.toContain("LEFT-TIMED"); expect(host.textContent).toContain("RIGHT-DEFAULT");
    tick(50); expect(host.textContent).not.toContain("RIGHT-DEFAULT");
    expect(JSON.stringify(parent)).toBe(original);
  });
  it("handles multi-level existing column recursion and invalid child isolation", () => {
    const parent = block("column_layout", "PARENT");
    const nested = block("column_layout", "NESTED");
    nested.data.leftBlocks = [block("text", "DEEP-TIMED", range())];
    nested.data.rightBlocks = [block("text", "BAD-CHILD", { mode: "range", startsAt: "100", endsAt: 1_000_200 })];
    parent.data.leftBlocks = [nested]; parent.data.rightBlocks = [block("text", "SIBLING-DEFAULT")];
    render(CourseLandingBlock, { ...props, block: parent });
    expect(host.textContent).toContain("SIBLING-DEFAULT"); expect(host.textContent).not.toContain("BAD-CHILD");
    tick(100); expect(host.textContent).toContain("DEEP-TIMED"); expect(host.textContent).not.toContain("BAD-CHILD");
    tick(100); expect(host.textContent).not.toContain("DEEP-TIMED"); expect(host.textContent).toContain("SIBLING-DEFAULT");
  });
  it("retains original CTA handler through repeated boundary mounts", () => {
    const onEnroll = vi.fn();
    const cta = block("pricing_cta", "CTA", range());
    cta.data.ctaText = "Scheduled enrollment"; cta.data.ctaBehavior = "direct_checkout";
    render(CourseLandingBlock, { ...props, block: cta, onEnroll });
    expect(host.querySelector("button")).toBeNull();
    tick(100); act(() => host.querySelector("button")!.click()); expect(onEnroll).toHaveBeenCalledOnce();
    tick(100); expect(host.querySelector("button")).toBeNull();
    vi.setSystemTime(1_000_150); act(() => window.dispatchEvent(new Event("focus")));
    expect(host.querySelector("button")).not.toBeNull();
  });
});

describe("existing public controls and renderer limitations are retained", () => {
  it("physical checkout remains present and its specialized landing CTA still scrolls rather than checking out", () => {
    const cta = block("hero", "PHYSICAL-CTA", range()); setup("physical", [cta]);
    const scroll = vi.fn(); Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scroll });
    render(PhysicalPage); expect(host.textContent).toContain("Buy securely");
    tick(100); const buttons = [...host.querySelectorAll("button")];
    act(() => buttons.at(-1)!.click()); expect(scroll).toHaveBeenCalledOnce(); expect(mutate).not.toHaveBeenCalled();
    tick(100); expect(host.textContent).not.toContain("PHYSICAL-CTA"); expect(host.textContent).toContain("Buy securely");
    act(() => host.querySelector("button")!.click()); expect(mutate).toHaveBeenCalledWith({ productId: 4 });
    delete (HTMLElement.prototype as any).scrollIntoView;
  });
  it("download pricing and buy controls remain visible while every saved content block is scheduled off", () => {
    setup("download", [block("text_media", "HIDDEN-DOWNLOAD", range())]); render(DownloadPage);
    expect(host.textContent).not.toContain("HIDDEN-DOWNLOAD"); expect(host.textContent).toContain("Buy Now — Get Instant Access");
    const buy = [...host.querySelectorAll("button")].find(button => button.textContent?.includes("Buy Now"))!;
    expect(buy.disabled).toBe(false); act(() => buy.click()); expect(host.textContent).toContain("Complete Your Purchase");
  });
  it("webinar registration remains independent of content schedules", () => {
    setup("webinar", [block("text", "HIDDEN-WEBINAR", range())]); render(WebinarPage);
    expect(host.textContent).not.toContain("HIDDEN-WEBINAR"); expect(host.querySelector('input[type="email"]')).not.toBeNull();
    expect([...host.querySelectorAll("button")].some(button => button.textContent?.includes("Register Now"))).toBe(true);
  });
  it("course sales agreement and enrollment callback are retained inside a scheduled published boundary", () => {
    const onEnroll = vi.fn(); const pricing = block("pricing", "PRICING", range());
    function PublishedPricing() { return <Course360PublishedBlockBoundary data={pricing.data}><CourseSalesBlock block={pricing} primaryColor="#189aa1" curriculum={[]} pricing={[{ id: 7, name: "Original Pricing", price: 49 }]} legalDocs={{ requireTermsAgreement: true }} onEnroll={onEnroll} /></Course360PublishedBlockBoundary>; }
    render(PublishedPricing); expect(host.querySelector("button")).toBeNull(); tick(100);
    const enroll = host.querySelector("button")!; expect(enroll.disabled).toBe(true);
    act(() => (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click());
    expect(enroll.disabled).toBe(false); act(() => enroll.click()); expect(onEnroll).toHaveBeenCalledWith(7, 49);
    tick(100); expect(host.querySelector("button")).toBeNull();
  });
  it("does not add unsupported column_layout dispatch to physical/download/webinar custom renderers", () => {
    for (const kind of ["physical", "download", "webinar"]) {
      const parent = { id: "unsupported", type: "column_layout", visible: true, data: { leftBlocks: [block("text", "UNSUPPORTED-CHILD")] } };
      setup(kind, [parent]); const surface = surfaces.find(surface => surface.kind === kind)!; render(surface.component);
      expect(host.textContent).not.toContain("UNSUPPORTED-CHILD");
    }
  });
});

describe("additive-only ownership and source preservation", () => {
  it.each(pagePaths)("retains every exact original line in order: %s", path => {
    const original = readFileSync(resolve("/home/ubuntu/course360-single-block-ai-2026-11-30/baseline", path), "utf8").split("\n");
    const current = readFileSync(resolve(process.cwd(), path), "utf8").split("\n");
    let index = 0; for (const line of current) if (line === original[index]) index++;
    expect(index).toBe(original.length);
  });
});
