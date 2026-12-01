// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  queries: [] as string[], mutations: [] as string[], consent: vi.fn(), record: vi.fn(), review: vi.fn(),
  subscriptions: null as any, subscriptionLoading: false, subscriptionError: null as any,
  studio: null as any, role: null as any, location: "/lms/manage/courses", user: null as any,
  history: [] as any[], navigate: vi.fn(),
}));
vi.mock("@/lib/trpc", () => {
  const utils: any = new Proxy(() => undefined, { get: () => utils });
  const node = (path: string[] = []): any => new Proxy({}, { get: (_target, key: string) => {
    if (key === "useUtils") return () => utils;
    if (key === "useQuery") return () => {
      const name = path.join("."); m.queries.push(name);
      const data = name === "billing.getAllSubscriptions" ? m.subscriptions
        : name === "billing.getStudioSubscription" ? m.studio
        : name === "orgs.myContext" ? { role: "org_admin" }
        : name === "authoring.getMyCreatorRole" ? m.role
        : name === "authoring.listProjects" ? []
        : name === "billing.getAppBillingRecovery" ? { subscriptions: m.history } : null;
      return { data, isLoading: name === "billing.getAllSubscriptions" && m.subscriptionLoading,
        error: name === "billing.getAllSubscriptions" ? m.subscriptionError : null, refetch: vi.fn() };
    };
    if (key === "useMutation") return () => { m.mutations.push(path.join(".")); return { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }; };
    return node([...path, key]);
  } });
  return { trpc: node() };
});
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user, loading: false, logout: vi.fn() }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user, loading: false, logout: vi.fn() }) }));
vi.mock("@/hooks/useSubdomain", () => ({ getSubdomain: () => null }));
vi.mock("@/hooks/useOrgScope", () => ({ useOrgScope: () => ({ orgId: 11, ready: true, orgs: [], adminOrgs: [] }) }));
vi.mock("@/hooks/usePlanLimits", () => ({ usePlanLimits: () => ({ plan: "builder", isLoading: false }), PLAN_DISPLAY: { free: { label: "Free" }, builder: { label: "Builder" } } }));
vi.mock("@/components/OrgSwitcher", () => ({ OrgSwitcher: () => null }));
vi.mock("@/components/StudentLayout", () => ({ default: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/contexts/OrgThemeContext", () => ({ OrgThemeProvider: ({ children }: any) => <>{children}</> }));
vi.mock("@/components/Course360LaunchRepairInvitation", () => ({ Course360LaunchRepairInvitation: () => null }));
vi.mock("wouter", () => ({ useLocation: () => [m.location, m.navigate], Link: ({ href, children }: any) => <a href={href}>{children}</a> }));
vi.mock("@/pages/FilesPage", () => ({ default: () => <p>Existing files library</p> }));
vi.mock("@/pages/QuizzesPage", () => ({ default: () => <p>Existing quizzes</p> }));
vi.mock("@/pages/FlashcardsPage", () => ({ default: () => <p>Existing flashcards</p> }));
vi.mock("@/pages/RecordEditPage", () => ({ default: () => { m.record(); return <p>Private recording editor mounted</p>; } }));
vi.mock("@/components/creator/CreatorAiPptxControls", () => ({ CreatorAiPptxControls: () => null }));
vi.mock("@/components/creator/CreatorOwnedImageControls", () => ({ CreatorOwnedImageControls: () => null }));
vi.mock("@/hooks/useCourse360CheckoutConsent", () => ({ useCourse360CheckoutConsent: () => { m.consent(); return { accepted: false, loading: false }; } }));
vi.mock("@/components/Course360CheckoutConsent", () => ({ Course360CheckoutConsent: () => <p>Public checkout consent</p> }));
vi.mock("@/components/Course360AppCheckoutReviewDialog", () => ({ Course360AppCheckoutReviewDialog: () => { m.review(); return null; } }));
vi.mock("@/components/Course360CrossToolCheckout", () => ({ isCourse360StripeCheckoutUrl: () => false }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import DashboardLayout from "@/components/DashboardLayout";
import { ProductSwitcher } from "@/components/ProductSwitcher";
import { Course360AppSkuSelector } from "@/components/Course360AppSkuSelector";
import Course360AppBillingPage from "@/pages/Course360AppBillingPage";
import MediaLibraryPage from "@/pages/MediaLibraryPage";
import StudioDashboard from "@/pages/StudioDashboard";
import CreatorDashboardPage from "@/pages/CreatorDashboardPage";

const denied = () => ({ tier: "none", isActive: false, isPaid: false, isInTrial: false, hasManualGrant: false, orgId: 11 });
const enabled = () => ({ ...denied(), tier: "web", isActive: true, hasManualGrant: true });
const subscriptions = (studio = denied(), creator = denied()) => ({ lms: { plan: "builder", isActive: true }, studio, creator, quizCreator: enabled() });

beforeEach(() => {
  m.queries = []; m.mutations = []; m.consent.mockClear(); m.record.mockClear(); m.review.mockClear(); m.navigate.mockClear();
  m.subscriptions = subscriptions(); m.subscriptionLoading = false; m.subscriptionError = null;
  m.studio = enabled(); m.role = { isPaid: false, hasManualGrant: false, isInTrial: true, trialEndsAt: new Date(Date.now() + 86400000) };
  m.user = { id: 7, name: "School Admin", email: "admin@example.test", role: "org_admin" };
  m.history = []; m.location = "/lms/manage/courses";
  window.history.replaceState(null, "", "/media-library#library"); localStorage.clear(); sessionStorage.clear();
  Object.defineProperty(window, "matchMedia", { configurable: true, value: vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) });
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Live requests forbidden in navigation regression tests"); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("administrator-only creation member navigation", () => {
  it.each(["denied", "loading", "error"])("hides the LMS Studio submenu when server status is %s, without altering Forms360", state => {
    if (state === "loading") { m.subscriptions = subscriptions(enabled()); m.subscriptionLoading = true; }
    if (state === "error") { m.subscriptions = subscriptions(enabled()); m.subscriptionError = new Error("Status unavailable"); }
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<DashboardLayout><p>Existing school content</p></DashboardLayout>);
    expect(screen.queryByRole("button", { name: "Course360™ Studio™" })).toBeNull();
    expect(screen.getByText("Media Library")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Forms" }));
    expect(open).toHaveBeenCalledWith("https://forms360.app", "_blank", "noopener,noreferrer");
    expect(screen.getByText("Existing school content")).toBeTruthy();
  });

  it("shows the retained Studio submenu only for the confirmed effective Web grant", () => {
    m.subscriptions = subscriptions(enabled()); render(<DashboardLayout>Existing content</DashboardLayout>);
    fireEvent.click(screen.getByRole("button", { name: "Course360™ Studio™" })); expect(m.navigate).toHaveBeenCalledWith("/studio");
  });

  it("does not derive private navigation from school payment, old paid flags or another tool's grant", () => {
    m.subscriptions = subscriptions({ ...denied(), isPaid: true, tier: "bundle" }, enabled());
    render(<ProductSwitcher current="lms" />);
    expect(screen.queryByRole("link", { name: /Studio/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Creator/ }).getAttribute("href")).toBe("/creator");
    expect(screen.getByRole("link", { name: /Quiz/ })).toBeTruthy();
  });

  it("keeps approved-but-unpaid private profiles hidden until canonical access is active", () => {
    m.subscriptions = subscriptions();
    m.subscriptions.studio = { ...denied(), paymentRequired: true };
    m.subscriptions.creator = { ...denied(), paymentRequired: true };
    window.history.replaceState(null, "", "/media-library#record-edit");
    render(<><ProductSwitcher current="lms" /><MediaLibraryPage /></>);
    expect(screen.queryByRole("link", { name: /Studio|Creator/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Course360™ Studio™" })).toBeNull();
    expect(m.record).not.toHaveBeenCalled(); expect(window.location.hash).toBe("#library");
    expect(m.consent).not.toHaveBeenCalled();
  });

  it.each(["loading", "error"])("closes ProductSwitcher during %s even with cached grants", state => {
    m.subscriptions = subscriptions(enabled(), enabled()); m.subscriptionLoading = state === "loading";
    m.subscriptionError = state === "error" ? new Error("Unavailable") : null;
    const view = render(<ProductSwitcher current="lms" />); expect(view.container.textContent).toBe("");
  });

  it.each(["studio", "creator"] as const)("never mounts %s purchase, mutation or consent hooks for any restored private SKU", app => {
    for (const tier of ["web", "desktop", "bundle"]) {
      window.history.replaceState(null, "", `/billing?app=${app}&tier=${tier}&interval=annual`);
      const view = render(<Course360AppSkuSelector app={app} />);
      expect(view.container.textContent).toBe(""); expect(m.queries).toEqual([]); expect(m.mutations).toEqual([]);
      expect(m.consent).not.toHaveBeenCalled(); view.unmount();
    }
  });

  it("retains public Quiz purchase and consent selection", () => {
    render(<Course360AppSkuSelector app="quiz_creator" />);
    expect(screen.getByText("Choose Web, Desktop, or Web + Desktop")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue with selected app access" })).toBeTruthy(); expect(m.consent).toHaveBeenCalled();
  });

  it.each(["studio", "creator"] as const)("keeps %s billing history/recovery reachable while private purchase stays absent", app => {
    m.history = [{ subscriptionId: "sub_retained", tier: "desktop", status: "past_due" }];
    render(<Course360AppBillingPage app={app} />);
    expect(screen.getByRole("button", { name: "Manage this app’s billing" })).toBeTruthy();
    expect(screen.getByText(/enabled by a platform administrator/)).toBeTruthy();
    expect(screen.queryByText("Choose Web, Desktop, or Web + Desktop")).toBeNull(); expect(m.consent).not.toHaveBeenCalled();
  });

  it.each(["denied", "loading", "error"])("normalizes direct record-edit hashes without mounting private Studio when %s", state => {
    window.history.replaceState(null, "", "/media-library?keep=1#record-edit");
    if (state === "loading") { m.subscriptions = subscriptions(enabled()); m.subscriptionLoading = true; }
    if (state === "error") { m.subscriptions = subscriptions(enabled()); m.subscriptionError = new Error("Unavailable"); }
    render(<MediaLibraryPage />);
    expect(m.record).not.toHaveBeenCalled(); expect(screen.getByText("Existing files library")).toBeTruthy();
    expect(window.location.hash).toBe("#library"); expect(window.location.search).toBe("?keep=1");
    expect(screen.queryByRole("button", { name: "Course360™ Studio™" })).toBeNull();
    expect(screen.getByText(/LMS content and Quiz Creator media/)).toBeTruthy();
    expect(screen.queryByText(/Studio, Creator, and Quiz Creator can save here/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Quizzes" })); expect(screen.getByText("Existing quizzes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Flashcards" })); expect(screen.getByText("Existing flashcards")).toBeTruthy();
  });

  it("handles a later injected hash without mounting Studio and retains unrelated library routes", () => {
    render(<MediaLibraryPage />);
    act(() => { window.history.replaceState(null, "", "/media-library#record-edit"); window.dispatchEvent(new HashChangeEvent("hashchange")); });
    expect(m.record).not.toHaveBeenCalled(); expect(window.location.hash).toBe("#library");
  });

  it("mounts recording only for an enabled profile and immediately unmounts on loss of confirmed access", () => {
    m.subscriptions = subscriptions(enabled()); window.history.replaceState(null, "", "/media-library#record-edit");
    const view = render(<MediaLibraryPage />); expect(screen.getByText("Private recording editor mounted")).toBeTruthy();
    m.subscriptions = subscriptions(); view.rerender(<MediaLibraryPage />);
    expect(screen.queryByText("Private recording editor mounted")).toBeNull(); expect(screen.getByText("Existing files library")).toBeTruthy();
    expect(window.location.hash).toBe("#library");
  });

  it.each([false, true])("filters Studio's hardcoded Creator link by the separate grant (%s), not Studio access", creatorEnabled => {
    m.studio = { ...enabled(), isPaid: false, hasManualGrant: false, isInTrial: true };
    m.subscriptions = subscriptions(enabled(), creatorEnabled ? enabled() : denied()); render(<StudioDashboard />);
    expect(screen.queryAllByRole("link", { name: /^Creator$|Course360™ Creator™/ }).length > 0).toBe(creatorEnabled);
    expect(screen.queryByText(/Upgrade/)).toBeNull(); expect(screen.queryByText(/View Plans/)).toBeNull();
    expect(screen.queryByText(/trial left/)).toBeNull(); expect(screen.getByRole("link", { name: "App billing" })).toBeTruthy();
  });

  it("retains a non-purchasing Studio denial shell with billing recovery", () => {
    m.studio = denied(); render(<StudioDashboard />);
    expect(screen.getByText("Studio access is not enabled")).toBeTruthy(); expect(screen.queryByText("View Plans")).toBeNull();
    expect(screen.getByText(/platform administrator can enable Studio/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /main Course360™ Media Library/ })).toBeTruthy();
  });

  it("retains Creator project controls but not private signup/upgrade/checkout mounts", () => {
    m.subscriptions = subscriptions(enabled(), enabled()); render(<CreatorDashboardPage />);
    expect(screen.queryByText(/Upgrade/)).toBeNull(); expect(screen.queryByText(/Start Free Trial/)).toBeNull();
    expect(m.review).not.toHaveBeenCalled(); expect(m.consent).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "New Project" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Course360™Creator/ }).getAttribute("href")).toBe("/creator");
    expect(screen.getByRole("link", { name: /Studio/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "New Project" })); expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Create New Project")).toBeTruthy();
  });
});
