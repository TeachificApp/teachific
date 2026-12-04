// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render as rtlRender, screen, waitFor, act, fireEvent } from "@testing-library/react";
import { MutationObserver as TanStackMutationObserver, QueryClient, QueryClientProvider } from "@tanstack/react-query";
const m = vi.hoisted(() => ({ user: { id: 77, role: "member", orgId: 9 } as any, loading: false, selected: 6 as number | undefined, selectionError: null as any, selectionFetching: false, access: { orgId: 6, canManage: true, plan: "enterprise", automationAvailable: true } as any, accessError: null as any, accessFetching: false, availabilityError: null as any, calls: [] as any[], utils: {} as any, forbidden: vi.fn(() => { throw new Error("Network/mutations forbidden"); }) }));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user, loading: m.loading, isAuthenticated: !!m.user }) }));
vi.mock("@/components/DashboardLayout", () => ({ default: ({ children }: any) => <main>{children}</main> }));
vi.mock("@/pages/EmailCampaignEditor", () => ({ default: ({ initialAudienceFilter }: any) => <div>Existing campaign editor {initialAudienceFilter ? JSON.stringify(initialAudienceFilter) : ""}</div> }));
vi.mock("@/pages/marketing/EmailListsTab", () => ({ default: () => <div>Existing email lists</div> }));
vi.mock("@/lib/trpc", () => {
  const query = (path: string) => ({ useQuery: (input: any, options: any = {}) => {
    m.calls.push({ path, input, options });
    let data: any = [];
    let error: any = null;
    let isFetching = false;
    if (path === "orgs.getActiveOrg") { data = m.selected ? { orgId: m.selected } : undefined; error = m.selectionError; isFetching = m.selectionFetching; }
    if (path === "emailCampaign.getAccess") { data = m.access; error = m.accessError; isFetching = m.accessFetching; }
    if (path === "emailWorkflow.getAvailability") { data = { orgId: m.selected, available: m.access?.automationAvailable === true }; error = m.availabilityError; }
    return { data, error, isError: !!error, isFetching, isLoading: false, refetch: vi.fn() };
  } });
  const namespace = (name: string) => new Proxy({}, { get: (_target, endpoint: string) => endpoint.startsWith("use") ? undefined : { ...query(`${name}.${endpoint}`), useMutation: () => ({ mutate: m.forbidden, mutateAsync: m.forbidden, isPending: false }) } });
  return { trpc: { useUtils: () => m.utils, orgs: namespace("orgs"), emailCampaign: namespace("emailCampaign"), newsletter: namespace("newsletter"), emailWorkflow: namespace("emailWorkflow"), platformEmailWorkflow: namespace("platformEmailWorkflow") } };
});
import NewsletterSubscribersPage from "../client/src/pages/marketing/NewsletterSubscribersPage";
import EmailCampaignDashboard from "../client/src/pages/marketing/EmailCampaignDashboard";
import { OrganizationWorkflowWorkspace } from "../client/src/pages/marketing/EmailWorkflowPage";
import { useMarketingAccess } from "../client/src/hooks/useMarketingAccess";
const pages = [
  ["newsletter", NewsletterSubscribersPage, "Newsletter Subscribers"],
  ["campaign", EmailCampaignDashboard, "Email Campaigns"],
  ["automation", OrganizationWorkflowWorkspace, "Email Automations"],
] as const;
let clients: QueryClient[] = [];
function render(element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  const cancel = vi.spyOn(client, "cancelQueries");
  const ui = rtlRender(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  return { ...ui, client, cancel, rerender: (next: React.ReactElement) => ui.rerender(<QueryClientProvider client={client}>{next}</QueryClientProvider>) };
}
beforeEach(() => {
  vi.clearAllMocks(); m.calls = []; m.user = { id: 77, role: "member", orgId: 9 }; m.loading = false; m.selected = 6;
  m.selectionError = null; m.selectionFetching = false; m.accessFetching = false; m.accessError = null; m.availabilityError = null;
  m.access = { orgId: 6, actorId: 77, canManage: true, plan: "enterprise", automationAvailable: true };
  m.utils = Object.fromEntries(["emailCampaign", "newsletter", "emailWorkflow"].map(name => [name, new Proxy({ cancel: vi.fn(async () => {}), invalidate: vi.fn(async () => {}) }, { get: (target: any, key: string) => target[key] ?? { invalidate: vi.fn() } })]));
  m.utils.orgs = { getActiveOrg: { invalidate: vi.fn(async () => {}) } };
  window.history.replaceState({}, "", "/marketing/email-campaigns"); vi.stubGlobal("fetch", m.forbidden);
});
afterEach(() => { cleanup(); clients.forEach(client => client.clear()); clients = []; expect(m.forbidden).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });
describe("actual marketing page guards and hook", () => {
  it.each(pages)("%s opens for current Enterprise school administrator despite stale actor member/primary school", (_label, Component, heading) => {
    render(<Component />); expect(screen.queryByText("Admin access required.")).toBeNull();
    expect(screen.getAllByText(heading).length).toBeGreaterThan(0); expect(screen.queryByText("Email Automations requires Pro or Enterprise")).toBeNull();
    const accessQuery = m.calls.find(c => c.path === "emailCampaign.getAccess"); expect(accessQuery.input).toEqual({ orgId: 6 });
    expect(accessQuery.options.enabled).toBe(true);
  });
  it.each(pages)("%s admits server-resolved first-login school without saved row or client primary fallback", (_label, Component, heading) => {
    m.selected = undefined; render(<Component />);
    expect(screen.getAllByText(heading).length).toBeGreaterThan(0);
    expect(m.calls.find(c => c.path === "emailCampaign.getAccess").input).toBeUndefined();
    const lists = m.calls.filter(c => /listCampaigns|listSubscribers|listWorkflows|getAvailability/.test(c.path));
    expect(lists.some(c => c.input?.orgId === 6 && c.options.enabled)).toBe(true);
    expect(lists.some(c => c.input?.orgId === m.user.orgId && c.options.enabled)).toBe(false);
  });
  it.each(pages)("%s denies first-login member when authoritative resolver rejects", (_label, Component) => {
    m.selected = undefined; m.access = undefined; m.accessError = new Error("Exact default-school membership required"); render(<Component />);
    expect(screen.getByText(/Unable to verify current school marketing access/)).toBeTruthy();
    expect(m.calls.find(c => c.path === "emailCampaign.getAccess").input).toBeUndefined();
  });
  it.each(pages)("%s denies ordinary member/admin of another school even with privileged stale actor role", (_label, Component) => {
    m.user.role = "site_owner"; m.access = undefined; m.accessError = new Error("Current-school membership denied");
    render(<Component />); expect(screen.getByText(/Unable to verify current school marketing access/)).toBeTruthy();
    for (const call of m.calls.filter(c => /listCampaigns|listSubscribers|listWorkflows|getAvailability/.test(c.path))) expect(call.options.enabled).toBe(false);
    expect(screen.queryByText("Email Automations requires Pro or Enterprise")).toBeNull();
  });
  it.each(pages)("%s does not trust another school's cached authorization", (_label, Component) => {
    m.access.orgId = 9; render(<Component />); expect(screen.getByText("Admin access required.")).toBeTruthy();
  });
  it.each(pages)("%s rejects cached authorization from another signed-in actor", (_label, Component) => {
    m.user.id = 88; render(<Component />); expect(screen.getByText("Admin access required.")).toBeTruthy();
  });
  it.each(pages)("%s denies stale authorization after sign-out", (_label, Component) => {
    m.user = null; render(<Component />);
    expect(screen.queryByText("New automation")).toBeNull();
    for (const call of m.calls.filter(c => /listCampaigns|listSubscribers|listWorkflows|getAvailability/.test(c.path))) expect(call.options.enabled).toBe(false);
  });
  it.each(pages)("%s does not expose content while selection is refreshing", (_label, Component) => {
    m.selectionFetching = true; const ui = render(<Component />); expect(ui.container.textContent).not.toContain("Admin access required.");
    for (const call of m.calls.filter(c => /listCampaigns|listSubscribers|listWorkflows|getAvailability/.test(c.path))) expect(call.options.enabled).toBe(false);
  });
  it.each(pages)("%s shows service errors separately from plan denial", (_label, Component) => {
    m.selectionError = new Error("Saved selection unavailable"); render(<Component />);
    expect(screen.getByText(/Unable to verify current school marketing access/)).toBeTruthy(); expect(screen.queryByText("Email Automations requires Pro or Enterprise")).toBeNull();
  });
  it("automation availability RPC error does not show upgrade banner or active controls", () => {
    m.availabilityError = new Error("Synthetic DB failure"); render(<OrganizationWorkflowWorkspace />);
    expect(screen.getByText(/Unable to verify current school marketing access/)).toBeTruthy(); expect(screen.queryByText("New automation")).toBeNull();
    expect(screen.queryByText("Email Automations requires Pro or Enterprise")).toBeNull();
  });
  it("only actual lower-tier/expired entitlement shows retained upgrade banner", () => {
    m.access.automationAvailable = false; render(<OrganizationWorkflowWorkspace />);
    expect(screen.getByText("Email Automations requires Pro or Enterprise")).toBeTruthy(); expect(screen.queryByText("New automation")).toBeNull();
  });
  it.each(pages)("%s prevents old-school content and keys fresh queries after switch", async (_label, Component) => {
    const ui = render(<Component />); m.selected = 9; ui.rerender(<Component />);
    expect(screen.getByText("Admin access required.")).toBeTruthy();
    await waitFor(() => { expect(ui.cancel).toHaveBeenCalled(); expect(m.utils.newsletter.invalidate).toHaveBeenCalled(); expect(m.utils.emailWorkflow.invalidate).toHaveBeenCalled(); });
    m.access = { orgId: 9, actorId: 77, canManage: true, plan: "pro", automationAvailable: true }; ui.rerender(<Component />);
    const listCalls = m.calls.filter(c => /listCampaigns|listSubscribers|listWorkflows|getAvailability/.test(c.path) && c.options.enabled);
    expect(listCalls.some(c => c.input?.orgId === 9)).toBe(true);
  });
  it("fresh authorization is requested after role-revocation errors and not replaced with actor badge", () => {
    function Probe() { const access = useMarketingAccess(); return <output>{String(access.allowed)}</output>; }
    const ui = render(<Probe />); expect(screen.getByText("true")).toBeTruthy();
    m.accessError = new Error("Membership removed"); ui.rerender(<Probe />); expect(screen.getByText("false")).toBeTruthy();
    expect(m.calls.filter(c => c.path === "emailCampaign.getAccess").every(c => c.options.staleTime === 0 && c.options.refetchOnMount === "always")).toBe(true);
  });
  it("pending saved-school switch hides current content before selection resolves and refreshes even if switch fails", async () => {
    const ui = render(<OrganizationWorkflowWorkspace />);
    let reject!: (reason: Error) => void;
    const promise = new Promise((_resolve, rejectPromise) => { reject = rejectPromise; });
    const mutation = ui.client.getMutationCache().build(ui.client, { mutationKey: [["orgs", "setActiveOrg"]], mutationFn: () => promise });
    let result!: Promise<unknown>;
    act(() => { result = mutation.execute({ orgId: 9 }).catch(() => undefined); });
    await waitFor(() => expect(screen.queryByText("New automation")).toBeNull());
    await act(async () => { reject(new Error("Synthetic switch failure")); await result; });
    await waitFor(() => expect(screen.getByText("New automation")).toBeTruthy());
    expect(ui.cancel).toHaveBeenCalled();
  });
  it("ignores real completed-switch observer option updates after failure", async () => {
    function Probe() { const access = useMarketingAccess(); return <output data-testid="scope">{access.scope}</output>; }
    const ui = render(<Probe />);
    const reset = vi.spyOn(ui.client, "resetQueries");
    const invalidate = m.utils.orgs.getActiveOrg.invalidate as ReturnType<typeof vi.fn>;
    const observer = new TanStackMutationObserver<unknown, Error, { orgId: number }>(ui.client, {
      mutationKey: [["orgs", "setActiveOrg"]],
      mutationFn: async () => { throw new Error("Synthetic switch failure"); },
      onError: () => undefined,
    });
    await act(async () => {
      await observer.mutate({ orgId: 9 }).catch(() => undefined);
    });
    await waitFor(() => expect(screen.getByTestId("scope").textContent).toMatch(/:2$/));
    const settledScope = screen.getByTestId("scope").textContent;
    const cancelCalls = (ui.cancel as any).mock.calls.length;
    const resetCalls = reset.mock.calls.length;
    const invalidateCalls = invalidate.mock.calls.length;
    for (let i = 0; i < 25; i += 1) {
      observer.setOptions({
        mutationKey: [["orgs", "setActiveOrg"]],
        mutationFn: async () => { throw new Error(`fresh options ${i}`); },
      });
    }
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId("scope").textContent).toBe(settledScope);
    expect((ui.cancel as any).mock.calls.length).toBe(cancelCalls);
    expect(reset.mock.calls.length).toBe(resetCalls);
    expect(invalidate.mock.calls.length).toBe(invalidateCalls);
    observer.reset();
  });
  it("opens a cold-cache participant handoff after saved selection resolves and never replays it after a school or actor switch", async () => {
    window.history.replaceState({}, "", "/marketing/email?courseId=42");
    m.selected = undefined;
    m.selectionFetching = true;
    const ui = render(<EmailCampaignDashboard />);
    expect(screen.queryByText(/Existing campaign editor/)).toBeNull();
    m.selected = 6;
    m.selectionFetching = false;
    ui.rerender(<EmailCampaignDashboard />);
    await waitFor(() => expect(screen.getByText(/Existing campaign editor/)).toBeTruthy());
    expect(screen.getByText(/activeAccessCourseIds/).textContent).toContain("42");

    m.selected = 9;
    m.access = { orgId: 9, actorId: 77, canManage: true, plan: "pro", automationAvailable: true };
    ui.rerender(<EmailCampaignDashboard />);
    await waitFor(() => expect(screen.queryByText(/Existing campaign editor/)).toBeNull());

    m.user = { id: 88, role: "member", orgId: 9 };
    m.access = { orgId: 9, actorId: 88, canManage: true, plan: "pro", automationAvailable: true };
    ui.rerender(<EmailCampaignDashboard />);
    await waitFor(() => expect(screen.queryByText(/Existing campaign editor/)).toBeNull());
  });
  it.each(["denied-school", "errored-school", "denied-actor", "errored-actor"])("clears a consumed participant composer across %s and does not restore or replay it on return", async mode => {
    window.history.replaceState({}, "", "/marketing/email?courseId=42");
    const ui = render(<EmailCampaignDashboard />);
    await waitFor(() => expect(screen.getByText(/Existing campaign editor/)).toBeTruthy());
    expect(screen.getByText(/activeAccessCourseIds/).textContent).toContain("42");
    const actorChange = mode.endsWith("actor");
    if (actorChange) m.user = { id: 88, role: "member", orgId: 9 };
    else m.selected = 9;
    m.access = { orgId: m.selected, actorId: m.user.id, canManage: false, plan: "pro", automationAvailable: false };
    m.accessError = mode.startsWith("errored") ? new Error("Synthetic new-scope verification error") : null;
    ui.rerender(<EmailCampaignDashboard />);
    await waitFor(() => expect(screen.queryByText(/Existing campaign editor/)).toBeNull());
    m.user = { id: 77, role: "member", orgId: 9 };
    m.selected = 6;
    m.accessError = null;
    m.access = { orgId: 6, actorId: 77, canManage: true, plan: "enterprise", automationAvailable: true };
    ui.rerender(<EmailCampaignDashboard />);
    await waitFor(() => expect(screen.getByRole("button", { name: "New Campaign" })).toBeTruthy());
    expect(screen.queryByText(/Existing campaign editor/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "New Campaign" }));
    expect(screen.getByText(/Existing campaign editor/)).toBeTruthy();
    expect(screen.queryByText(/activeAccessCourseIds/)).toBeNull();
  });
});
