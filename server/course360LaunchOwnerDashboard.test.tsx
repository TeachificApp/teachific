// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
const m = vi.hoisted(() => ({
  user: { id: 7, role: "user", name: "Separate Owner", email: "owner@example.test" } as any,
  context: null as any, loading: false, queries: vi.fn(), route: vi.fn(), mobile: false,
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user, loading: false, logout: vi.fn() }) }));
vi.mock("wouter", () => ({ useLocation: () => ["/lms", m.route] }));
vi.mock("@/hooks/useMobile", () => ({ useIsMobile: () => m.mobile }));
vi.mock("@/hooks/useOrgScope", () => ({ useOrgScope: () => ({ orgId: m.context?.org?.id, orgs: m.context?.org ? [m.context.org] : [], adminOrgs: [], isOrgAdmin: false, setSelectedOrgId: vi.fn() }) }));
vi.mock("@/lib/trpc", () => {
  const query = (name: string, data: any) => ({ useQuery: (input: any, options: any) => { m.queries(name, input, options); return { data, isLoading: false }; } });
  return { trpc: {
    orgs: { myContext: { useQuery: () => ({ data: m.context, isLoading: m.loading }) } },
    billing: { getAllSubscriptions: query("subscriptions", null), getSubscription: query("plan", { plan: "builder" }) },
    lms: { dashboard: {
      metrics: query("metrics", { revenue: 129.97, registrations: 2, activeMembers: 3, sales: 1 }),
      chartData: query("chart", []), recentActivity: query("activity", []), recentCourses: query("courses", []),
    } },
  } };
});
import DashboardLayout from "../client/src/components/DashboardLayout";
import LmsDashboardPage from "../client/src/pages/lms/LmsDashboardPage";
const school = { id: 42, slug: "new-school", name: "New Separate School", adminLogoUrl: "https://static.example.test/new.png", primaryColor: "#185a69" };
beforeEach(() => {
  vi.clearAllMocks(); m.user = { id: 7, role: "user", name: "Separate Owner", email: "owner@example.test" };
  m.context = { org: school, role: "org_super_admin" }; m.loading = false; m.mobile = false;
  localStorage.clear();
  Object.defineProperty(window, "matchMedia", { configurable: true, value: vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) });
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network forbidden"); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("actual dashboard layout: exact membership, not global school-role promotion", () => {
  it.each(["org_super_admin", "org_admin"])("renders school administration for a globally ordinary %s member without platform controls", role => {
    m.context.role = role; render(<DashboardLayout><p>Retained school workspace</p></DashboardLayout>);
    expect(screen.getByRole("button", { name: "LMS Management" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Settings" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit Home Page" })).toBeTruthy();
    expect(screen.getByText("Org Admin")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Platform Admin" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Merge Organizations" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sharing Monitor" })).toBeNull();
    expect(screen.getByAltText("New Separate School").getAttribute("src")).toBe(school.adminLogoUrl);
    expect(screen.getByText("Retained school workspace")).toBeTruthy();
    expect(m.user.role).toBe("user"); expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["user", "member", "org_admin", "org_super_admin"])("keeps a global %s with only current-school learner membership in StudentLayout", role => {
    m.user.role = role; m.context.role = "member"; render(<DashboardLayout><p>Retained learner content</p></DashboardLayout>);
    expect(screen.getByRole("button", { name: "My Courses" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "LMS Management" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
    expect(screen.getByText("Retained learner content")).toBeTruthy();
  });
  it.each(["site_owner", "site_admin"])("retains explicit platform control for %s", role => {
    m.user.role = role; render(<DashboardLayout><p>Retained platform workspace</p></DashboardLayout>);
    expect(screen.getByRole("button", { name: "Platform Admin" })).toBeTruthy(); expect(screen.getByRole("button", { name: "Merge Organizations" })).toBeTruthy();
  });
  it("keeps actionable school settings and landing-editor routes", () => {
    render(<DashboardLayout><p>Retained workspace</p></DashboardLayout>);
    fireEvent.click(screen.getByRole("button", { name: "Settings" })); expect(m.route).toHaveBeenLastCalledWith("/lms/settings");
    fireEvent.click(screen.getByRole("button", { name: "Edit Home Page" })); expect(m.route).toHaveBeenLastCalledWith("/lms/school/landing-builder");
  });
});
describe("actual LMS overview: admin data queries and learner redirects", () => {
  it.each(["org_super_admin", "org_admin"])("accepts exact %s membership, preserves metrics/layout/actions, and never promotes identity", role => {
    m.context.role = role; render(<LmsDashboardPage />);
    expect(screen.getByRole("heading", { name: school.name })).toBeTruthy(); expect(screen.getByText("$129.97")).toBeTruthy();
    expect(screen.getByText("Quick Actions")).toBeTruthy(); expect(screen.getAllByRole("button", { name: "New Course" })).toHaveLength(2);
    for (const name of ["metrics", "chart", "activity", "courses"]) expect(m.queries).toHaveBeenCalledWith(name, expect.objectContaining({ orgId: 42 }), { enabled: true });
    expect(m.route).not.toHaveBeenCalled(); expect(m.user.role).toBe("user");
  });
  it.each(["user", "member", "org_admin", "org_super_admin"])("global %s plus learner membership never enables admin data queries or cached metric rendering", role => {
    m.user.role = role; m.context.role = "member"; render(<LmsDashboardPage />);
    expect(m.route).toHaveBeenCalledWith("/lms/my-courses");
    for (const name of ["metrics", "chart", "activity", "courses"]) expect(m.queries).toHaveBeenCalledWith(name, expect.anything(), { enabled: false });
    expect(screen.queryByText("$129.97")).toBeNull(); expect(screen.queryByText("Quick Actions")).toBeNull();
  });
  it("does not request admin metrics while membership is loading", () => {
    m.loading = true; render(<LmsDashboardPage />);
    expect(m.route).not.toHaveBeenCalled();
    for (const name of ["metrics", "chart", "activity", "courses"]) expect(m.queries).toHaveBeenCalledWith(name, expect.anything(), { enabled: false });
  });
});
