// @vitest-environment jsdom
import { getByRole } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";
import { isCourse360QuizMarketingEntry } from "../client/src/lib/course360QuizMarketingEntry";
const boundary = vi.hoisted(() => ({ heavy: vi.fn(), provider: vi.fn(() => { throw new Error("Provider forbidden"); }), network: vi.fn(() => { throw new Error("Network forbidden"); }) }));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("@/lib/trpc", async importOriginal => {
  const actual = await importOriginal<typeof import("../client/src/lib/trpc")>();
  const billing = {
    getAppBillingRecovery: { useQuery: () => ({ data: { subscriptions: [] }, error: null }) },
    createAppPortalSession: { useMutation: () => ({ mutate: boundary.provider, isPending: false }) },
  };
  return { trpc: new Proxy(actual.trpc, { get(target, key) { return key === "billing" ? billing : Reflect.get(target, key); } }) };
});
const platformHosts = ["course360.app", "www.course360.app", "COURSE360.APP", "localhost", "127.0.0.1", "scormhost-fjxmsdmk.manus.space", "3000-ig54ylg35kkhegum4s5q7-c21f4b58.us5.manus.computer"];
const otherHosts = ["academy.course360.app", "academy.example.org", "course360.app.attacker.test", "localhost.attacker.test", "manus.space", "manus.computer", ""];
describe("exact public Quiz marketing entry selector", () => {
  it.each(platformHosts)("accepts the exact marketing path only on the retained platform host %s", hostname => expect(isCourse360QuizMarketingEntry({ hostname, pathname: "/quiz-creator-pro" })).toBe(true));
  it.each(otherHosts)("preserves tenant and unknown host routing for %s", hostname => expect(isCourse360QuizMarketingEntry({ hostname, pathname: "/quiz-creator-pro" })).toBe(false));
  it.each(["/", "/login", "/register", "/lms", "/account-setup", "/quiz-creator-app", "/quiz-creator-pro/", "/Quiz-creator-pro", "/quiz-creator-pro/edit", "/%71uiz-creator-pro"])("does not intercept another pathname %s", pathname => expect(isCourse360QuizMarketingEntry({ hostname: "course360.app", pathname })).toBe(false));
  it("never reads forged query/hash hints and never mutates the location", () => {
    const location = Object.freeze({ hostname: "course360.app", pathname: "/quiz-creator-pro", get search() { throw new Error("Not entry authority"); }, get hash() { throw new Error("Not entry authority"); } });
    expect(isCourse360QuizMarketingEntry(location)).toBe(true);
  });
});

let react: typeof import("react");
let root: Root;
let host: HTMLDivElement;
let errors: unknown[];
const initialUrl = window.location.href;
const setUrl = (url: string) => (globalThis as unknown as { jsdom: { reconfigure: (options: { url: string }) => void } }).jsdom.reconfigure({ url });
beforeEach(async () => {
  vi.clearAllMocks(); vi.resetModules();
  react = await import("react");
  const { createRoot } = await import("react-dom/client");
  vi.doMock("../client/src/App", () => { boundary.heavy(); throw new Error("Heavy App deliberately unavailable in public-entry regression"); });
  vi.stubGlobal("fetch", boundary.network);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  errors = []; host = document.createElement("div"); document.body.append(host);
  root = createRoot(host, { onUncaughtError: error => errors.push(error), onCaughtError: error => errors.push(error) });
});
afterEach(async () => {
  await react.act(async () => root.unmount());
  expect(errors).toEqual([]); expect(boundary.provider).not.toHaveBeenCalled(); expect(boundary.network).not.toHaveBeenCalled();
  host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.doUnmock("../client/src/App"); setUrl(initialUrl);
});
async function mount(url: string) {
  setUrl(url);
  const { AppBootstrap } = await import("../client/src/AppBootstrap");
  await react.act(async () => { root.render(react.createElement(AppBootstrap)); await vi.dynamicImportSettled(); });
  await react.act(async () => { await vi.dynamicImportSettled(); });
}
describe("real public Quiz bootstrap, page, providers and pricing selector", () => {
  it.each(["https://course360.app/quiz-creator-pro", "http://localhost:3000/quiz-creator-pro", "https://scormhost-fjxmsdmk.manus.space/quiz-creator-pro?tier=web&interval=annual&paid=true&orgId=99"])("loads the actual marketing page without the heavy App: %s", async url => {
    await mount(url);
    expect(getByRole(host, "heading", { level: 1 }).textContent).toBe("Build quizzes that go beyond recall.");
    expect(host.textContent).toContain("Quiz Creator has its own subscription");
    expect(host.querySelectorAll("select")).toHaveLength(4);
    expect(document.title).toBe("Course360™ Quiz Creator — Dedicated Quiz & Assessment Authoring");
    expect(boundary.heavy).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
    expect(window.location.href).toBe(url);
  });
  it.each(["https://academy.course360.app/quiz-creator-pro", "https://academy.example.org/quiz-creator-pro", "https://course360.app/quiz-creator-app", "https://course360.app/login"])("retains the original heavy-app path and catch behavior for %s", async url => {
    await mount(url);
    expect(boundary.heavy).toHaveBeenCalledOnce();
    expect(getByRole(host, "heading", { name: "We could not load this page." })).toBeTruthy();
    expect(console.error).toHaveBeenCalledWith("[Course360™ App Load Error]", expect.any(Error));
  });
});
