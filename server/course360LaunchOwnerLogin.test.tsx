// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getCourse360MainAppReturnUrl } from "../client/src/lib/course360AppLoginReturn";
import { course360LaunchOwnerCanManageSchool, course360LaunchOwnerSafeReturnPath } from "../client/src/lib/course360LaunchOwnerNavigation";
const m = vi.hoisted(() => ({ search: "", branding: null as any, loginOptions: null as any, magicOptions: null as any, login: vi.fn(), magic: vi.fn(), setAuth: vi.fn(), navigate: vi.fn() }));
vi.mock("wouter", () => ({ useLocation: () => ["/login", m.navigate], useSearch: () => m.search, Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a> }));
vi.mock("@/hooks/useOrgAuthBranding", () => ({ useOrgAuthBranding: () => m.branding ?? { branding: null, primary: "#24abbc", buttonText: "#ffffff", displayName: "Course360™" } }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  useUtils: () => ({ auth: { me: { setData: m.setAuth } } }),
  customAuth: {
    login: { useMutation: (options: any) => { m.loginOptions = options; return { mutate: m.login, isPending: false }; } },
    requestMagicLink: { useMutation: (options: any) => { m.magicOptions = options; return { mutate: m.magic, isPending: false }; } },
  },
} }));
import LoginPage from "../client/src/pages/auth/LoginPage";
beforeEach(() => {
  vi.clearAllMocks(); m.search = "returnTo=%2Faccount-setup"; m.branding = null;
  localStorage.clear(); window.history.replaceState({}, "", "/login");
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network forbidden"); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function submitPassword() {
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "existing@example.test" } });
  fireEvent.change(screen.getByLabelText("Password", { exact: true }), { target: { value: "fixture-only-password" } });
  fireEvent.submit(screen.getByRole("button", { name: "Sign in" }).closest("form")!);
  expect(m.login).toHaveBeenCalledWith({ email: "existing@example.test", password: "fixture-only-password" });
}
function completeLogin(role = "user", origin = "https://course360.app") {
  const assign = vi.fn(); const location = { origin, protocol: "https:", hostname: new URL(origin).hostname, port: "", href: origin + "/login" } as any;
  location.assign = assign;
  const originalWindow = window;
  vi.stubGlobal("window", new Proxy(originalWindow, { get: (target, property) => property === "location" ? location : Reflect.get(target, property) }));
  try { act(() => m.loginOptions.onSuccess({ user: { id: 7, role, email: "existing@example.test" }, orgSlug: "old-school" })); }
  finally { vi.stubGlobal("window", originalWindow); }
  return { assign, location };
}
describe("rendered existing-account sign-in and exact platform claim return", () => {
  it.each(["user", "member", "org_admin", "org_super_admin", "site_admin", "site_owner"])("keeps approved claim return at platform for existing %s without selecting or claiming a school", role => {
    render(<LoginPage />); submitPassword(); const { assign } = completeLogin(role);
    expect(assign).toHaveBeenCalledWith("https://course360.app/account-setup"); expect(m.navigate).not.toHaveBeenCalled();
    expect(m.setAuth).toHaveBeenCalledWith(undefined, expect.objectContaining({ id: 7, role }));
    expect(localStorage.getItem("teachific_org_slug")).toBeNull(); expect(fetch).not.toHaveBeenCalled();
  });
  it("supports legacy returnPath while retaining setup query and fragment on the platform", () => {
    m.search = "returnPath=" + encodeURIComponent("/account-setup?claim=1#pending"); render(<LoginPage />); submitPassword();
    expect(completeLogin().assign).toHaveBeenCalledWith("https://course360.app/account-setup?claim=1#pending");
  });
  it("preserves standard school login routing when there is no reviewed platform return", () => {
    m.search = "returnTo=" + encodeURIComponent("/lms/courses?view=mine"); render(<LoginPage />); submitPassword();
    const { location, assign } = completeLogin(); expect(assign).not.toHaveBeenCalled();
    expect(location.href).toBe("https://old-school.course360.app/lms/courses?view=mine");
    expect(localStorage.getItem("teachific_org_slug")).toBe("old-school");
  });
  it.each(["//evil.example.test", "https://evil.example.test", "/\\evil.example.test", "/%2Fevil.example.test", "/creator%5cevil"])("rejects hostile return %s before login navigation", path => {
    m.search = "returnTo=" + encodeURIComponent(path); render(<LoginPage />); submitPassword();
    const { location, assign } = completeLogin("site_admin"); expect(assign).not.toHaveBeenCalled();
    expect(location.href).toBe("https://course360.app/platform-admin");
  });
  it("preserves branded school artwork, school sign-in copy and approved recovery controls", () => {
    m.branding = { branding: { orgId: 42, logoUrl: "https://static.example.test/school.png" }, primary: "#185a69", buttonText: "#ffffff", displayName: "Example School" };
    render(<LoginPage />); expect(screen.getByAltText("Example School").getAttribute("src")).toBe("https://static.example.test/school.png");
    expect(screen.getByText("Sign in to Example School")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Forgot password?" }).getAttribute("href")).toBe("/forgot-password");
    expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe("/register");
  });
  it("passes the approved claim path to the existing magic-link request without email-based scope or automatic login", () => {
    render(<LoginPage />); fireEvent.click(screen.getByRole("button", { name: "Magic Link" }));
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "existing@example.test" } });
    fireEvent.submit(screen.getByRole("button", { name: "Send magic link" }).closest("form")!);
    expect(m.magic).toHaveBeenCalledWith({ email: "existing@example.test", redirectTo: "/account-setup", origin: "https://course360.app" });
    expect(m.setAuth).not.toHaveBeenCalled(); expect(m.navigate).not.toHaveBeenCalled(); expect(localStorage.getItem("teachific_org_slug")).toBeNull();
  });
});
describe("return and privilege contracts", () => {
  it.each(["https://course360.app", "https://www.course360.app", "https://3000-test.manus.computer", "http://localhost:3000"])("retains reviewed platform/preview origin %s for claim return", origin => {
    expect(getCourse360MainAppReturnUrl("/account-setup", origin)).toBe(origin + "/account-setup");
  });
  it.each(["https://school.course360.app", "https://school.example.test", "https://course360.app.attacker.test"])("centralizes account setup from %s", origin => {
    expect(getCourse360MainAppReturnUrl("/account-setup", origin)).toBe("https://course360.app/account-setup");
  });
  it.each(["/account-setup-evil", "/account-setup/extra", "//evil.example.test/account-setup", "/account-setup\\evil", "/account-setup%2fextra", "/lms"])("does not expand platform allowlist to %s", path => {
    expect(getCourse360MainAppReturnUrl(path, "https://course360.app")).toBeNull();
  });
  it.each(["/creator?purchaseApp=creator&accessTier=web&interval=annual", "/studio-pro", "/quiz-creator-app/billing", "/media-library"])("retains existing reviewed app return %s", path => {
    expect(getCourse360MainAppReturnUrl(path, "https://school.course360.app")).toBe("https://course360.app" + path);
  });
  it.each(["/\\evil.test", "/%5Cevil.test", "/%2fevil.test", "/\nevil.test", "/%0aevil.test", "//evil.test", "https://evil.test"])("rejects ambiguous internal return %s", path => {
    expect(course360LaunchOwnerSafeReturnPath(path)).toBe("");
  });
  it("school-role values on the global identity are not current-school or platform authority", () => {
    expect(course360LaunchOwnerCanManageSchool("org_super_admin", "member")).toBe(false);
    expect(course360LaunchOwnerCanManageSchool("org_admin", "member")).toBe(false);
    expect(course360LaunchOwnerCanManageSchool("user", "org_super_admin")).toBe(true);
  });
});

describe("legitimate internal return query compatibility", () => {
  it("retains course search query text and hash while normalizing harmless spaces", () => {
    expect(course360LaunchOwnerSafeReturnPath("/lms/courses?search=medical imaging#mine")).toBe("/lms/courses?search=medical%20imaging#mine");
    expect(course360LaunchOwnerSafeReturnPath("/lms/courses?view=mine#resume")).toBe("/lms/courses?view=mine#resume");
  });
});
