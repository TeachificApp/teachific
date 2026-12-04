import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Route, Router, Switch } from "wouter";
import { memoryLocation } from "wouter/memory-location";

const m = vi.hoisted(() => ({
  statusLoading: true,
  configured: false,
  statusError: false,
  campaigns: [] as any[],
  campaign: undefined as any,
  audiences: [] as any[],
  mutations: [] as { path: string; input: any }[],
  mutationHooks: new Map<string, any>(),
  callbacks: new Map<string, any>(),
  refetch: vi.fn(),
  invalidate: vi.fn(async () => {}),
  org: { org: { id: 6, name: "Selected school", slug: "selected-school" }, subscription: { effectivePlan: "pro" } },
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: 77, email: "admin@example.invalid" } }) }));
vi.mock("@/hooks/useMarketingAccess", () => ({ useMarketingAccess: () => ({ user: { id: 77 }, isAuthenticated: true, loading: false, allowed: true, orgId: 6, scope: "77:6:0" }) }));
vi.mock("@/hooks/useCourse360EmailSettingsScope", () => ({ useCourse360EmailSettingsScope: () => ({ epoch: 0, switching: false, isCurrent: () => true }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/DashboardLayout", () => ({ default: ({ children }: any) => <main>{children}</main> }));
vi.mock("@/pages/marketing/EmailListsTab", () => ({ default: () => null }));
vi.mock("@/components/RichTextEditor", () => ({ default: () => null }));
vi.mock("@/components/WysiwygPageBuilder", () => ({ WysiwygPageBuilder: () => null }));
vi.mock("@/components/UserDetailPanel", () => ({ UserDetailPanel: () => null }));
vi.mock("@/components/EmbedSnippetPanel", () => ({ EmbedSnippetPanel: () => null }));
vi.mock("@/pages/lms/CertificateSettingsTab", () => ({ CertificateSettingsTab: () => null }));
// The real EmailCampaignDashboard, EmailCampaignEditor, BlockEditor and
// AudienceFilterBuilder are deliberately NOT mocked. Only the RPC boundary and
// unrelated heavy settings children are replaced. All draft state is real.
vi.mock("@/lib/trpc", () => {
  const empty: any[] = [];
  const utils = { emailCampaign: { sending: { get: { invalidate: m.invalidate } } }, orgs: { myContext: { invalidate: m.invalidate } } };
  const query = (path: string, input: any) => {
    let data: any = empty;
    if (path === "emailCampaign.sending.get") return {
      data: { actorId: 77, orgId: 6, provider: "sendgrid", isConfigured: m.configured, hasOwnSendGridKey: false, hasSmtpComKey: false, smtpComChannel: "", customSenderName: "School sender", customSenderEmail: "school@example.invalid", whiteLabelTransactional: false, whiteLabelEligible: true },
      isLoading: m.statusLoading, isFetching: m.statusLoading, isFetchedAfterMount: !m.statusLoading, isError: m.statusError, refetch: m.refetch,
    };
    if (path === "emailCampaign.listCampaigns") data = m.campaigns;
    if (path === "emailCampaign.getCampaign") data = m.campaign;
    if (path === "emailCampaign.getAudienceOptions") data = undefined;
    if (path === "emailCampaign.getCampaignBranding") data = undefined;
    if (path === "emailCampaign.previewAudience") {
      m.audiences.push(JSON.parse(JSON.stringify(input)));
      data = { count: 2, sampleEmails: [] };
    }
    if (path === "orgs.myContext") data = m.org;
    return { data, isLoading: false, isFetching: false, isError: false, refetch: m.refetch };
  };
  const mutation = (path: string, callbacks: any = {}) => {
    m.callbacks.set(path, callbacks);
    if (!m.mutationHooks.has(path)) m.mutationHooks.set(path, {
      isPending: false,
      mutate: (input: any) => m.mutations.push({ path, input }),
      mutateAsync: async (input: any) => { m.mutations.push({ path, input }); return {}; },
    });
    return m.mutationHooks.get(path);
  };
  const tree = (path: string): any => new Proxy({}, { get: (_target, key: string) => key === "useQuery" ? (input: any) => query(path, input) : key === "useMutation" ? (callbacks: any) => mutation(path, callbacks) : tree(`${path}.${key}`) });
  return { trpc: { useUtils: () => utils, emailCampaign: tree("emailCampaign"), emailCampaigns: tree("emailCampaigns"), orgs: tree("orgs"), lms: tree("lms"), billing: tree("billing"), teachificPay: tree("teachificPay") } };
});

import EmailCampaignDashboard from "@/pages/marketing/EmailCampaignDashboard";
import OrgSettingsPage from "@/pages/OrgSettingsPage";
import { EMAIL_SENDING_SETUP_NEW_TAB_PATH, EMAIL_SENDING_SETUP_PATH, getEmailSetupNavigation } from "@/lib/course360EmailSendingSetup";

function OriginRoutes() {
  return <Switch>
    <Route path="/marketing/email"><EmailCampaignDashboard /></Route>
    <Route path="/lms/settings"><OrgSettingsPage /></Route>
  </Switch>;
}
function setupTab(path = EMAIL_SENDING_SETUP_NEW_TAB_PATH) {
  const location = memoryLocation({ path, record: true });
  const ui = render(<Router hook={location.hook} searchHook={location.searchHook}><Route path="/lms/settings"><OrgSettingsPage /></Route></Router>);
  return { ...ui, location };
}
function editRealDraft(bodyBefore = "Write your email content here. Keep it concise and engaging.") {
  const subject = screen.getByPlaceholderText("Enter email subject…") as HTMLInputElement;
  fireEvent.change(subject, { target: { value: "Exact unsaved subject — participant draft" } });
  const preview = screen.getByPlaceholderText("Short preview shown in email clients…") as HTMLInputElement;
  fireEvent.change(preview, { target: { value: "Unsaved preview, unchanged" } });
  fireEvent.click(screen.getByText(bodyBefore));
  const content = screen.getByDisplayValue(bodyBefore) as HTMLTextAreaElement;
  fireEvent.change(content, { target: { value: "Exact unsaved body\nSecond line <not a saved draft>" } });
  fireEvent.click(screen.getByRole("button", { name: "ANY" }));
  return { subject, preview, content, audience: JSON.parse(JSON.stringify(m.audiences.at(-1))) };
}
function expectUnchanged(draft: ReturnType<typeof editRealDraft>, origin: string) {
  expect(screen.getByPlaceholderText("Enter email subject…")).toBe(draft.subject);
  expect(draft.subject.value).toBe("Exact unsaved subject — participant draft");
  expect(screen.getByPlaceholderText("Short preview shown in email clients…")).toBe(draft.preview);
  expect(draft.preview.value).toBe("Unsaved preview, unchanged");
  expect(screen.getByDisplayValue("Exact unsaved body\nSecond line <not a saved draft>", { normalizer: value => value })).toBe(draft.content);
  expect(draft.content.isConnected).toBe(true);
  expect(m.audiences.at(-1)).toEqual(draft.audience);
  expect(window.location.pathname + window.location.search).toBe(origin);
}
function clickConfigure() {
  const link = screen.getByRole("link", { name: "Configure email — choose SendGrid or SMTP.com" });
  expect(link.tagName).toBe("A");
  expect(link.textContent).toBe("Configure email");
  expect(link.className).toContain("min-h-11");
  expect(link.getAttribute("href")).toBe(EMAIL_SENDING_SETUP_NEW_TAB_PATH);
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  // JSDOM does not create browser tabs. Assert the native default is allowed,
  // then render its exact href in a separate router to model the new tab.
  expect(fireEvent.click(link)).toBe(true);
  expect(within(screen.getByRole("dialog")).getByRole("status").textContent).toContain("If the setup tab did not open");
  return link;
}
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks();
  m.statusLoading = true; m.configured = false; m.statusError = false;
  m.campaigns = []; m.campaign = undefined; m.audiences = []; m.mutations = []; m.mutationHooks.clear(); m.callbacks.clear();
  window.history.replaceState({}, "", "/marketing/email");
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("Configure preserves the real originating campaign editor", () => {
  it.each<[string, string, number[]]>([
    ["courseId=15", "activeAccessCourseIds", [15]],
    ["cohortGroupId=19", "inCohortGroupIds", [19]],
    ["workshopInstanceId=23", "workshopInstanceIds", [23]],
  ])("keeps a new unsaved %s participant draft mounted across separate-tab setup and return", (query, key, ids) => {
    const origin = `/marketing/email?${query}`;
    window.history.replaceState({}, "", origin);
    const ui = render(<OriginRoutes />);
    const draft = editRealDraft();
    expect(draft.audience[key]).toEqual(ids);
    expect(draft.audience.logic).toBe("or");
    const storageWrite = vi.spyOn(Storage.prototype, "setItem");
    m.statusLoading = false; ui.rerender(<OriginRoutes />);
    expect(screen.getByText(/Configure email opens a separate tab/)).toBeTruthy();
    clickConfigure();
    expectUnchanged(draft, origin);
    expect(m.mutations).toEqual([]);
    expect(storageWrite).not.toHaveBeenCalled();

    const settings = setupTab();
    const tab = within(settings.container);
    expect(tab.getByRole("tab", { name: "Email" }).getAttribute("aria-selected")).toBe("true");
    expect(tab.queryByRole("link", { name: "Back to Email Campaigns" })).toBeNull();
    const close = vi.spyOn(window, "close").mockImplementation(() => {});
    fireEvent.click(tab.getByRole("button", { name: "Close setup tab and return to original campaign" }));
    expect(close).toHaveBeenCalledOnce();
    expect(tab.getByText(/switch to the original tab manually/)).toBeTruthy();
    expect(settings.location.history).toEqual([EMAIL_SENDING_SETUP_NEW_TAB_PATH]);
    settings.unmount();
    // Model a fresh focus status refresh after saving in the other tab. The
    // originating route, editor nodes and unsaved audience are still identical.
    m.configured = true; ui.rerender(<OriginRoutes />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expectUnchanged(draft, origin);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(m.mutations).toEqual([]);
    expect(storageWrite).not.toHaveBeenCalled();
  });

  it("does not cancel or force-save an existing real draft's pending autosave", () => {
    m.campaign = { id: 42, status: "draft", subject: "Saved campaign subject", previewText: "Saved preview", blocksJson: JSON.stringify([{ id: "existing-text", type: "text", content: "Saved body" }]), audienceFilter: JSON.stringify({ activeAccessCourseIds: [15], inCohortGroupIds: [19], logic: "and" }) };
    m.campaigns = [m.campaign];
    const ui = render(<OriginRoutes />);
    fireEvent.click(screen.getByTitle("Edit"));
    const draft = editRealDraft("Saved body");
    expect(screen.getByText("Changes pending")).toBeTruthy();
    act(() => { vi.advanceTimersByTime(400); });
    m.statusLoading = false; ui.rerender(<OriginRoutes />);
    clickConfigure();
    expectUnchanged(draft, "/marketing/email");
    expect(m.mutations).toEqual([]);
    act(() => { vi.advanceTimersByTime(499); });
    expect(m.mutations).toEqual([]);
    act(() => { vi.advanceTimersByTime(1); });
    expect(m.mutations).toHaveLength(1);
    expect(m.mutations[0]).toMatchObject({ path: "emailCampaign.saveDraft", input: { id: 42, subject: draft.subject.value, previewText: draft.preview.value, audienceFilter: draft.audience } });
    expect(JSON.parse(m.mutations[0].input.blocksJson)).toEqual([{ id: "existing-text", type: "text", content: draft.content.value }]);
    expectUnchanged(draft, "/marketing/email");
  });

  it("keeps Configure retryable and errors visible without discarding the real draft", () => {
    window.history.replaceState({}, "", "/marketing/email?courseId=15");
    const ui = render(<OriginRoutes />); const draft = editRealDraft();
    m.statusLoading = false; ui.rerender(<OriginRoutes />);
    clickConfigure(); clickConfigure();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expectUnchanged(draft, "/marketing/email?courseId=15");
    m.statusError = true; ui.rerender(<OriginRoutes />);
    expect(screen.getByRole("alert").textContent).toContain("Your draft is unchanged");
    fireEvent.click(screen.getByRole("button", { name: "Retry email setup check" }));
    expect(m.refetch).toHaveBeenCalledOnce();
    expectUnchanged(draft, "/marketing/email?courseId=15"); expect(m.mutations).toEqual([]);
  });
});

describe("strict settings return flow", () => {
  beforeEach(() => { m.statusLoading = false; });
  it("retains the fixed return link for direct setup visitors", () => {
    const settings = setupTab(EMAIL_SENDING_SETUP_PATH);
    const link = within(settings.container).getByRole("link", { name: "Back to Email Campaigns" });
    expect(link.getAttribute("href")).toBe("/marketing/email");
    expect(within(settings.container).queryByRole("button", { name: /Close setup tab/ })).toBeNull();
  });
  it("clearly instructs manual original-tab return if browser close is refused", () => {
    const settings = setupTab();
    vi.spyOn(window, "close").mockImplementation(() => { throw new Error("Browser refused tab close"); });
    fireEvent.click(within(settings.container).getByRole("button", { name: /Close setup tab/ }));
    expect(within(settings.container).getByText(/switch to the original tab manually/)).toBeTruthy();
    expect(settings.location.history).toEqual([EMAIL_SENDING_SETUP_NEW_TAB_PATH]);
  });
  it.each(["https://evil.invalid", "//evil.invalid", "/marketing/email?courseId=15", "javascript:alert(1)"])("does not let the presentation marker authorize %s", returnTo => {
    const nav = getEmailSetupNavigation(`?tab=email&returnTo=${encodeURIComponent(returnTo)}&campaignTab=original`);
    expect(nav.showCampaignReturn).toBe(false); expect(nav.returnToOriginalCampaignTab).toBe(false);
  });
  it("recognizes only the exact supported tab, fixed return path and flow marker", () => {
    expect(getEmailSetupNavigation(EMAIL_SENDING_SETUP_NEW_TAB_PATH.split("?")[1])).toEqual({ initialTab: "email", showCampaignReturn: true, returnToOriginalCampaignTab: true });
    expect(getEmailSetupNavigation("?tab=Email&returnTo=%2Fmarketing%2Femail&campaignTab=original").returnToOriginalCampaignTab).toBe(false);
    expect(getEmailSetupNavigation("?tab=email&returnTo=%2Fmarketing%2Femail&campaignTab=Original").returnToOriginalCampaignTab).toBe(false);
  });
});
