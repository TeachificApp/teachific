// @vitest-environment jsdom
import React, { act, createElement } from "react";
import { Course360LandingReviewSamples } from "../client/src/components/Course360LandingReviewSamples";
import { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360PublishedBlockBoundary } from "../client/src/components/Course360BlockVisibility";
import { Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext } from "../client/src/components/Course360PublishedVisibilityAdapters";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import * as icons from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Execute complete actual production declarations, not copies of their behavior.
 * Only unrelated UI wrappers/services are substituted; all remote hooks consume
 * real React hooks so conditional hook regressions remain observable. No API or
 * image resource is loaded by these local jsdom tests. */
function load(path: string, names: string[], context: Record<string, any>, inputs = false) {
  const source = readFileSync(resolve(process.cwd(), path), "utf8");
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = names.map(name => {
    const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
    if (!node) throw new Error(`Missing actual declaration ${name}`);
    return node.getText(ast).replace(/^export\s+default\s+/, "").replace(/^export\s+/, "");
  });
  if (inputs) {
    const inputAst = ts.createSourceFile("inputs.tsx", readFileSync(resolve(process.cwd(), "client/src/components/DebouncedInput.tsx"), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    for (const name of ["DebouncedInput", "DebouncedTextarea"]) {
      const node = inputAst.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
      if (!node) throw new Error(`Missing ${name}`);
      declarations.push(node.getText(inputAst).replace(/^export\s+/, ""));
    }
  }
  const js = ts.transpileModule(declarations.join("\n"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React } }).outputText;
  return new Function(...Object.keys(context), `${js}\nreturn ${names[0]};`)(...Object.values(context)) as React.ComponentType<any>;
}
let authUser: any = { id: 11, name: "Synthetic Admin" };
let availabilityQuery: any = { data: { status: "open" }, isLoading: false };
let courseQuery: any = { data: undefined, isLoading: true };
let pageQuery: any = { data: undefined, isLoading: true, error: null };
const mutation = vi.fn();
let mutationName = "";
let enrolledRows: any[] = [];
function endpoint(path: string[] = []): any {
  return new Proxy({}, { get(_target, key: string) {
    if (key === "useQuery") return function useMockQuery() {
      React.useState(null);
      const name = path.join(".");
      if (name === "lms.pages.getBySlug") return pageQuery;
      if (name === "lmsPublic.getCourse") return courseQuery;
      if (name === "lmsLearner.getMyCourses") return { data: enrolledRows, isLoading: false };
      if (name === "contentAvailability.getAvailability") return availabilityQuery;
      if (name === "orgs.publicSchoolBySlug") return { data: { id: 9, name: "Actual Organization" }, isLoading: false };
      if (name === "lms.publicSchool.themeBySlug") return { data: { primaryColor: "#123456" }, isLoading: false };
      return { data: [], isLoading: false };
    };
    if (key === "useUtils") return function useMockUtils() { React.useRef(null); return { auth: { me: { invalidate: vi.fn() } } }; };
    if (key === "useMutation") return function useMockMutation() {
      React.useState(false); React.useRef(null);
      return { isPending: false, mutate: mutation, mutateAsync: (...args: any[]) => { mutationName = path.join("."); return mutation(...args); } };
    };
    return endpoint([...path, key]);
  } });
}
const pass = ({ children }: any) => children;
const context: Record<string, any> = {
  Course360LandingReviewSamples,
  useContext: React.useContext, Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360PublishedBlockBoundary, Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext,
  React, ...Object.fromEntries(Object.entries(icons).filter(([name]) => name !== "default")), useState: React.useState, useEffect: React.useEffect, useRef: React.useRef,
  useCallback: React.useCallback, useMemo: React.useMemo,
  trpc: endpoint(), getSubdomain: () => "synthetic-school", toast: { error: vi.fn(), success: vi.fn() },
  Input: (props: any) => createElement("input", props), Textarea: (props: any) => createElement("textarea", props),
  ButtonSubtext: () => null, DndContext: pass, SortableContext: pass,
  PointerSensor: {}, closestCenter: () => undefined, restrictToVerticalAxis: () => undefined,
  restrictToFirstScrollableAncestor: () => undefined, verticalListSortingStrategy: {},
  useSensor: (...args: any[]) => React.useMemo(() => args, []),
  useSensors: (...args: any[]) => React.useMemo(() => args, []),
  useSortable: () => { React.useRef(null); return { attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, transition: undefined }; },
  CSS: { Transform: { toString: () => undefined } },
  arrayMove: (items: any[], from: number, to: number) => { const next = [...items]; next.splice(to, 0, next.splice(from, 1)[0]); return next; },
};
const BlockSettings = load("client/src/pages/lms/LandingPageBuilder.tsx", ["BlockSettings", "BSTextField", "BSColorField", "SortableReviewItem"], context, true);
const RenderBlock = load("client/src/pages/lms/CourseLanding.tsx", ["RenderBlock", "resolveBtnAction", "handleCtaBtnClick"], context);
const CourseLanding = load("client/src/pages/lms/CourseLanding.tsx", ["CourseLanding", "RenderBlock", "resolveBtnAction", "handleCtaBtnClick", "formatPrice", "formatPricingOption", "accessLabel"], {
  ...context, TYPE_ICONS: {},
  useParams: () => { React.useState(null); return { slug: "synthetic-course" }; },
  useLocation: () => { React.useState(null); return ["/courses/synthetic-course", vi.fn()]; },
  useAuth: () => { React.useState(null); return { user: authUser }; },
  getStoredAffiliateCode: () => null, getLoginUrl: () => "/login",
  OrderBumpOffer: () => null, PromoCodeInput: () => null,
  Button: ({ children, size, variant, ...props }: any) => createElement("button", props, children),
  Link: ({ children, href }: any) => createElement("a", { href }, children),
  Badge: pass, Skeleton: () => createElement("div", null, "Loading"),
  Dialog: ({ children, open }: any) => open ? children : null,
  DialogContent: pass, DialogHeader: pass, DialogTitle: pass, DialogDescription: pass, Label: pass,
  Accordion: pass, AccordionContent: pass, AccordionItem: pass, AccordionTrigger: pass,
});
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;
let errors: unknown[];
beforeEach(() => {
  errors = []; mutation.mockClear(); enrolledRows = []; mutationName = "";
  courseQuery = { data: undefined, isLoading: true };
  authUser = { id: 11, name: "Synthetic Admin" };
  availabilityQuery = { data: { status: "open" }, isLoading: false };
  window.history.replaceState({}, "", "/courses/synthetic-course");
  pageQuery = { data: undefined, isLoading: true, error: null };
  host = document.createElement("div"); document.body.append(host);
  root = createRoot(host, { onUncaughtError: error => errors.push(error) });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });
async function render(component: React.ComponentType<any>, props = {}) {
  await act(async () => root.render(createElement(component, props)));
  expect(errors.map(String)).toEqual([]);
}
const block = (type: string, data: any = {}, id = type) => ({ id, type, data });
async function edit(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
}


const syntheticCourse = () => ({ id: 42, orgId: 9, title: "Original course title", slug: "synthetic-course", status: "public", type: "course", price: "49.97", pricingType: "one_time", sections: [], pricingOptions: [], instructors: [], landingPage: { blocks: [{ id: "cta", type: "pricing_cta", visible: true, data: { ctaText: "Original owner CTA", ctaBehavior: "direct_checkout" } }] } });
describe("actual repaired school course landing CTA", () => {
  it("uses durable hosted producer from the actual saved CTA and keeps original copy", async () => {
    courseQuery = { data: syntheticCourse(), isLoading: false };
    await render(CourseLanding);
    expect(host.textContent).toContain("Original owner CTA");
    await act(async () => (host.querySelector("button") as HTMLButtonElement).click());
    expect(mutationName).toBe("lmsCheckoutLearner.createHostedCheckoutSession");
    expect(mutation).toHaveBeenCalledWith(expect.objectContaining({ contentType: "course", slug: "synthetic-course", seatCount: 1 }));
  });
  it.each([{ status: "expired", enrollmentType: "full" }, { status: "active", enrollmentType: "free_preview" }, { status: "active", enrollmentType: "full", expiresAt: new Date(1) }])("expired/preview enrollment does not prevent upgrade or repurchase %#", async enrollment => {
    enrolledRows = [{ courseId: 42, ...enrollment }];
    courseQuery = { data: syntheticCourse(), isLoading: false };
    await render(CourseLanding);
    await act(async () => (host.querySelector("button") as HTMLButtonElement).click());
    expect(mutationName).toBe("lmsCheckoutLearner.createHostedCheckoutSession");
  });
  it("guest form and checkout-first controls remain visible with identity-proof recovery, never legacy registration", async () => {
    authUser = null; courseQuery = { data: syntheticCourse(), isLoading: false };
    await render(CourseLanding); await act(async () => (host.querySelector("button") as HTMLButtonElement).click());
    expect(host.querySelector("#gc-name")).toBeTruthy(); expect(host.querySelector("#gc-email")).toBeTruthy();
    expect(host.textContent).toContain("Your email alone never signs you in"); expect(host.textContent).toContain("Continue to Checkout");
    await edit(host.querySelector("#gc-name")!, "Fixture Guest"); await edit(host.querySelector("#gc-email")!, "fixture@example.test");
    await act(async () => (host.querySelector("#gc-name")!.closest("form")!.querySelector("input[type=checkbox]") as HTMLInputElement).click());
    await act(async () => host.querySelector("#gc-name")!.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(mutationName).toBe("lmsCheckoutLearner.course360LaunchSchoolCommerceGuestCheckout");
  });
});
