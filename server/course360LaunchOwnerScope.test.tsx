// @vitest-environment jsdom
import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const m = vi.hoisted(() => ({
  user: { id: 7, role: "user", email: "owner@example.test" } as any,
  subdomain: null as string | null, subdomainOrg: null as any,
  adminOrgs: [] as any[], allOrgs: [] as any[], myOrgs: [] as any[], linked: [] as any[],
  context: null as any,
  active: { orgId: 11 } as any, activeLoading: false, adminLoading: false,
  persist: vi.fn(), invalidateActive: vi.fn(), invalidateLinks: vi.fn(), navigate: vi.fn(), route: vi.fn(),
  queries: vi.fn(),
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user, loading: false }) }));
vi.mock("@/hooks/useSubdomain", async importOriginal => ({ ...await importOriginal<any>(), getSubdomain: () => m.subdomain }));
vi.mock("@/lib/course360LaunchOwnerNavigation", async importOriginal => ({ ...await importOriginal<any>(), course360LaunchOwnerNavigate: m.navigate }));
vi.mock("wouter", () => ({ useLocation: () => ["/lms", m.route] }));
vi.mock("@/lib/trpc", () => {
  const query = (key: string, read: () => any, loading = () => false) => ({ useQuery: (input: unknown, options: any) => {
    m.queries(key, input, options);
    return { data: read(), isLoading: loading() };
  } });
  return { trpc: {
    useUtils: () => ({ orgs: { getActiveOrg: { invalidate: m.invalidateActive }, link: { list: { invalidate: m.invalidateLinks } } } }),
    platformAdmin: { listOrgs: query("all", () => m.allOrgs) },
    orgs: {
      getBySlug: query("slug", () => m.subdomainOrg), myAdminOrgs: query("admin", () => m.adminOrgs, () => m.adminLoading),
      myContext: query("context", () => m.context),
      myOrgs: query("mine", () => m.myOrgs), getActiveOrg: query("active", () => m.active, () => m.activeLoading),
      setActiveOrg: { useMutation: () => ({ mutateAsync: m.persist }) }, link: { list: query("linked", () => m.linked) },
    },
  } };
});
import { useOrgScope } from "../client/src/hooks/useOrgScope";
import { OrgSwitcher } from "../client/src/components/OrgSwitcher";
import DashboardLayout from "../client/src/components/DashboardLayout";
const oldSchool = { id: 11, name: "Old School", slug: "old-school", logoUrl: "https://static.example.test/old.png", memberRole: "org_admin" };
const newSchool = { id: 42, name: "New Separate School", slug: "new-school", logoUrl: null, memberRole: "org_super_admin" };
function deferred<T>() { let resolve!: (value: T) => void, reject!: (reason: unknown) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function ScopeHarness() {
  const scope = useOrgScope();
  const [result, setResult] = useState("");
  return <><output aria-label="selected">{scope.orgId ?? "none"}</output><output aria-label="admin-schools">{scope.adminOrgs.map((o: any) => o.id).join(",")}</output>{[11, 42, 99].map(id => <button key={id} onClick={() => { void scope.setSelectedOrgId(id).then(() => setResult("saved"), error => setResult(error.message)); }}>Select {id}</button>)}<output aria-label="result">{result}</output></>;
}
beforeEach(() => {
  vi.clearAllMocks(); m.user = { id: 7, role: "user", email: "owner@example.test" };
  m.subdomain = null; m.subdomainOrg = null; m.adminOrgs = [oldSchool, newSchool]; m.myOrgs = [oldSchool, newSchool]; m.allOrgs = [oldSchool, newSchool];
  m.context = { org: oldSchool, role: "member" };
  m.linked = []; m.active = { orgId: 11 }; m.activeLoading = false; m.adminLoading = false;
  m.persist.mockResolvedValue({ ok: true }); m.invalidateActive.mockResolvedValue(undefined); m.invalidateLinks.mockResolvedValue(undefined);
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network forbidden"); }));
  vi.stubGlobal("XMLHttpRequest", vi.fn(() => { throw new Error("Network forbidden"); }));
  vi.stubGlobal("WebSocket", vi.fn(() => { throw new Error("Network forbidden"); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("actual organization scope: explicit authorized selection", () => {
  it("waits for saved selection instead of racing to the first school, without persisting defaults", async () => {
    m.activeLoading = true; m.active = undefined;
    const view = render(<ScopeHarness />);
    expect(screen.getByLabelText("selected").textContent).toBe("none");
    m.activeLoading = false; m.active = { orgId: 42 }; view.rerender(<ScopeHarness />);
    await waitFor(() => expect(screen.getByLabelText("selected").textContent).toBe("42"));
    expect(m.persist).not.toHaveBeenCalled();
  });
  it("waits for admin membership before learner fallback; email never chooses a school", async () => {
    m.adminLoading = true; m.adminOrgs = undefined as any;
    const view = render(<ScopeHarness />);
    expect(screen.getByLabelText("selected").textContent).toBe("none");
    m.user.email = "new-school@example.test"; m.adminLoading = false; m.adminOrgs = [newSchool]; m.active = { orgId: 42 };
    view.rerender(<ScopeHarness />);
    await waitFor(() => expect(screen.getByLabelText("selected").textContent).toBe("42"));
    expect(m.persist).not.toHaveBeenCalled();
  });
  it("does not publish optimistic scope before server success; rejects duplicate concurrent requests", async () => {
    const request = deferred<any>(); m.persist.mockReturnValue(request.promise);
    render(<ScopeHarness />); await screen.findByText("11", { selector: "output" });
    fireEvent.click(screen.getByText("Select 42")); fireEvent.click(screen.getByText("Select 11"));
    expect(m.persist).toHaveBeenCalledTimes(1); expect(m.persist).toHaveBeenCalledWith({ orgId: 42 });
    expect(screen.getByLabelText("selected").textContent).toBe("11");
    await waitFor(() => expect(screen.getByLabelText("result").textContent).toContain("already in progress"));
    await act(async () => request.resolve({ ok: true }));
    expect(screen.getByLabelText("selected").textContent).toBe("42");
    expect(m.invalidateActive).toHaveBeenCalledTimes(1); expect(m.invalidateLinks).toHaveBeenCalledWith({ orgId: 42 });
    expect(m.user.role).toBe("user");
  });
  it("propagates authorization failures without changing local school; successful retry works", async () => {
    m.persist.mockRejectedValueOnce(new Error("Only org admins can switch organizations")); render(<ScopeHarness />);
    fireEvent.click(screen.getByText("Select 42"));
    await waitFor(() => expect(screen.getByLabelText("result").textContent).toContain("Only org admins"));
    expect(screen.getByLabelText("selected").textContent).toBe("11"); expect(m.invalidateActive).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Select 42")); await waitFor(() => expect(screen.getByLabelText("selected").textContent).toBe("42"));
  });
  it("persists an explicit click even on the locally displayed default", async () => {
    render(<ScopeHarness />); fireEvent.click(screen.getByText("Select 11"));
    await waitFor(() => expect(m.persist).toHaveBeenCalledWith({ orgId: 11 }));
  });
  it("keeps a successful persisted scope if cache refresh fails", async () => {
    m.invalidateActive.mockRejectedValue(new Error("Cache unavailable")); render(<ScopeHarness />);
    fireEvent.click(screen.getByText("Select 42")); await waitFor(() => expect(screen.getByLabelText("result").textContent).toBe("saved"));
    expect(screen.getByLabelText("selected").textContent).toBe("42");
  });
  it("denies a forged target before mutation; a host lookup never adds school authority", async () => {
    m.subdomain = "other"; m.subdomainOrg = { id: 99, slug: "other", name: "Other School" };
    render(<ScopeHarness />); expect(screen.getByLabelText("admin-schools").textContent).toBe("11,42");
    fireEvent.click(screen.getByText("Select 99")); await waitFor(() => expect(screen.getByLabelText("result").textContent).toContain("you administer"));
    expect(m.persist).not.toHaveBeenCalled();
  });
  it("student scope cannot invoke switching even with stale linked-school data", async () => {
    m.adminOrgs = []; m.linked = [{ linkedOrg: newSchool }]; m.myOrgs = [oldSchool];
    render(<ScopeHarness />); fireEvent.click(screen.getByText("Select 42"));
    await waitFor(() => expect(screen.getByLabelText("result").textContent).toContain("you administer"));
    expect(m.persist).not.toHaveBeenCalled();
  });
  it("does not publish a completed mutation after the signed-in identity changes", async () => {
    const request = deferred<any>(); m.persist.mockReturnValue(request.promise); const view = render(<ScopeHarness />);
    fireEvent.click(screen.getByText("Select 42")); m.user = { id: 8, role: "user" }; view.rerender(<ScopeHarness />);
    await act(async () => request.resolve({ ok: true }));
    expect(screen.getByLabelText("result").textContent).toContain("sign-in changed");
    expect(screen.getByLabelText("selected").textContent).not.toBe("42");
  });
});
async function openMenu() { const button = screen.getByRole("button", { name: /Old School/ }); await userEvent.click(button); return screen.findByRole("menuitem", { name: /New Separate School/ }); }
describe("actual rendered organization switcher", () => {
  it("keeps useful create/link controls and school artwork, then awaits saved scope before host navigation", async () => {
    const request = deferred<any>(); m.persist.mockReturnValue(request.promise); render(<OrgSwitcher />);
    expect(screen.getByAltText("Old School").getAttribute("src")).toBe(oldSchool.logoUrl);
    const option = await openMenu(); expect(screen.getByRole("menuitem", { name: /Create New Organization/ })).toBeTruthy(); expect(screen.getByRole("menuitem", { name: /Link Organization/ })).toBeTruthy();
    await userEvent.click(option); expect(m.persist).toHaveBeenCalledWith({ orgId: 42 });
    expect(screen.getByRole("status").textContent).toContain("Switching"); expect(m.navigate).not.toHaveBeenCalled();
    await act(async () => request.resolve({ ok: true }));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("https://new-school.course360.app/lms"));
    expect(m.user.role).toBe("user"); expect(fetch).not.toHaveBeenCalled();
  });
  it("displays an actionable denial without navigating, and keeps switching available for retry", async () => {
    m.persist.mockRejectedValueOnce(new Error("Forbidden")); render(<OrgSwitcher />); await userEvent.click(await openMenu());
    expect((await screen.findByRole("alert")).textContent).toContain("Retry, or ask the school owner"); expect(m.navigate).not.toHaveBeenCalled();
    await userEvent.click(await openMenu()); await waitFor(() => expect(m.navigate).toHaveBeenCalledTimes(1));
  });
  it("saves the slugless fallback before navigation", async () => {
    m.adminOrgs = [oldSchool, { ...newSchool, slug: null }]; const request = deferred<any>(); m.persist.mockReturnValue(request.promise);
    render(<OrgSwitcher />); await userEvent.click(await openMenu()); expect(m.navigate).not.toHaveBeenCalled();
    await act(async () => request.resolve({ ok: true })); await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/lms"));
  });
  it("never shows a student a switcher, including on a branded school host", () => {
    m.adminOrgs = []; m.subdomain = "old-school"; m.subdomainOrg = oldSchool;
    const { container } = render(<OrgSwitcher />); expect(container.textContent).toBe(""); expect(m.persist).not.toHaveBeenCalled(); expect(m.navigate).not.toHaveBeenCalled();
  });
});

describe("switch response confirmation and lifecycle", () => {
  it("does not publish or navigate after an unexpected unconfirmed server result", async () => {
    m.persist.mockResolvedValue({ ok: false }); render(<ScopeHarness />); fireEvent.click(screen.getByText("Select 42"));
    await waitFor(() => expect(screen.getByLabelText("result").textContent).toContain("not confirmed"));
    expect(screen.getByLabelText("selected").textContent).toBe("11"); expect(m.invalidateActive).not.toHaveBeenCalled();
  });
  it("does not navigate if identity changes while post-save cache invalidation is pending", async () => {
    const refresh = deferred<any>(); m.invalidateActive.mockReturnValue(refresh.promise);
    const view = render(<OrgSwitcher />); await userEvent.click(await openMenu());
    await waitFor(() => expect(m.invalidateActive).toHaveBeenCalled());
    m.user = { id: 8, role: "user" }; view.rerender(<OrgSwitcher />);
    await act(async () => refresh.resolve(undefined));
    expect(m.navigate).not.toHaveBeenCalled(); expect((await screen.findByRole("alert")).textContent).toContain("Unable to complete");
  });
  it("does not navigate after the switcher unmounts during a pending persistence call", async () => {
    const request = deferred<any>(); m.persist.mockReturnValue(request.promise); const view = render(<OrgSwitcher />);
    await userEvent.click(await openMenu()); view.unmount(); await act(async () => request.resolve({ ok: true }));
    expect(m.navigate).not.toHaveBeenCalled(); expect(m.invalidateActive).not.toHaveBeenCalled();
  });
  it("preserves linked-school selection controls but does not treat a link as server authority", async () => {
    m.adminOrgs = [oldSchool]; m.linked = [{ linkedOrg: newSchool }]; m.persist.mockRejectedValue(new Error("Only org admins can switch organizations"));
    render(<OrgSwitcher />); const option = await openMenu(); expect(option.textContent).toContain("Linked"); await userEvent.click(option);
    expect(m.persist).toHaveBeenCalledWith({ orgId: 42 }); expect((await screen.findByRole("alert")).textContent).toContain("confirm your administrator access");
    expect(m.navigate).not.toHaveBeenCalled();
  });
});

describe("claimed school owner starting in a different school's learner shell", () => {
  it("retains the learner layout and offers explicit authorized switching to the newly claimed separate school", async () => {
    m.adminOrgs = [newSchool]; m.myOrgs = [{ ...oldSchool, memberRole: "member" }, newSchool];
    const request = deferred<any>(); m.persist.mockReturnValue(request.promise);
    render(<DashboardLayout><p>Retained old-school learner content</p></DashboardLayout>);
    expect(screen.getByRole("button", { name: "My Courses" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "LMS Management" })).toBeNull();
    expect(screen.getByText("Retained old-school learner content")).toBeTruthy(); expect(m.persist).not.toHaveBeenCalled();
    const switcher = screen.getAllByRole("button", { name: /Old School/ }).find(button => button.getAttribute("aria-haspopup") === "menu")!;
    expect(switcher).toBeTruthy();
    await userEvent.click(switcher);
    await userEvent.click(await screen.findByRole("menuitem", { name: /New Separate School/ }));
    expect(m.persist).toHaveBeenCalledWith({ orgId: 42 }); expect(m.navigate).not.toHaveBeenCalled();
    await act(async () => request.resolve({ ok: true }));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("https://new-school.course360.app/lms"));
    expect(m.user.role).toBe("user");
  });
  it("adds no school switching control for a pure learner", () => {
    m.adminOrgs = []; m.myOrgs = [oldSchool]; render(<DashboardLayout><p>Retained learner content</p></DashboardLayout>);
    expect(screen.getByRole("button", { name: "My Courses" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Organizations/ })).toBeNull();
    expect(screen.queryByRole("menuitem")).toBeNull(); expect(m.persist).not.toHaveBeenCalled();
  });
});
