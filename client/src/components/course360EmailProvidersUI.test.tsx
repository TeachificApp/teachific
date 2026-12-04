import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, MutationObserver } from "@tanstack/react-query";
const m = vi.hoisted(() => ({
  actorId: 77, orgId: 6, allowed: true, loading: false, scope: "77:6:0", data: {} as any,
  isLoading: false, isFetching: false, isError: false, isFetchedAfterMount: true,
  queryError: null as any,
  queries: [] as any[], mutations: [] as any[], callbacks: {} as any, pending: false,
  refetch: vi.fn(), invalidate: vi.fn(async () => {}), success: vi.fn(), error: vi.fn(),
  orgContext: { org: { id: 6, name: "Selected school", slug: "selected-school" }, subscription: { effectivePlan: "pro" } },
}));
vi.mock("@/hooks/useMarketingAccess", () => ({ useMarketingAccess: () => ({ user: { id: m.actorId }, isAuthenticated: true, loading: m.loading, allowed: m.allowed, orgId: m.orgId, scope: m.scope }) }));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: m.actorId } }) }));
vi.mock("sonner", () => ({ toast: { success: m.success, error: m.error } }));
vi.mock("@/components/DashboardLayout", () => ({ default: ({ children }: any) => <main>{children}</main> }));
vi.mock("@/pages/EmailCampaignEditor", () => ({ default: ({ initialAudienceFilter }: any) => {
  const [draft, setDraft] = useState("Existing draft");
  return <section><input aria-label="Existing campaign draft" value={draft} onChange={event => setDraft(event.target.value)} /><pre data-testid="audience">{JSON.stringify(initialAudienceFilter)}</pre></section>;
} }));
vi.mock("@/pages/marketing/EmailListsTab", () => ({ default: () => <div>Email lists unchanged</div> }));
vi.mock("@/components/RichTextEditor", () => ({ default: () => null }));
vi.mock("@/components/WysiwygPageBuilder", () => ({ WysiwygPageBuilder: () => null }));
vi.mock("@/components/UserDetailPanel", () => ({ UserDetailPanel: () => null }));
vi.mock("@/components/EmbedSnippetPanel", () => ({ EmbedSnippetPanel: () => null }));
vi.mock("@/pages/lms/CertificateSettingsTab", () => ({ CertificateSettingsTab: () => null }));
vi.mock("@/lib/trpc", () => {
  const utils = { emailCampaign: { sending: { get: { invalidate: m.invalidate } } }, orgs: { myContext: { invalidate: m.invalidate } } };
  const mutation = (path: string) => ({ useMutation: (callbacks: any = {}) => {
    m.callbacks[path] = callbacks;
    return { isPending: m.pending, mutate: (input: any) => m.mutations.push({ path, input }), mutateAsync: async (input: any) => { m.mutations.push({ path, input }); return {}; } };
  } });
  const query = (path: string) => ({ useQuery: (input: any, options: any = {}) => {
    m.queries.push({ path, input, options });
    if (path === "emailCampaign.sending.get") return { data: m.data, error: m.queryError, isLoading: m.isLoading, isFetching: m.isFetching, isError: m.isError, isFetchedAfterMount: m.isFetchedAfterMount, refetch: m.refetch };
    if (path === "orgs.myContext") return { data: m.orgContext, isLoading: false, refetch: m.refetch };
    return { data: [], isLoading: false, refetch: m.refetch };
  } });
  const tree = (path: string): any => new Proxy({}, { get: (_target, key: string) => key === "useQuery" ? query(path).useQuery : key === "useMutation" ? mutation(path).useMutation : tree(`${path}.${key}`) });
  return { trpc: {
    useUtils: () => utils,
    emailCampaign: tree("emailCampaign"), emailCampaigns: tree("emailCampaigns"),
    orgs: tree("orgs"), billing: tree("billing"), lms: tree("lms"), teachificPay: tree("teachificPay"),
  } };
});
import EmailCampaignDashboard from "@/pages/marketing/EmailCampaignDashboard";
import OrgSettingsPage, { OrgEmailSettingsTab } from "@/pages/OrgSettingsPage";
import { Course360EmailSendingSetupGate } from "@/components/Course360EmailSendingSetupGate";
import { Tabs } from "@/components/ui/tabs";
import { EMAIL_SENDING_SETUP_PATH, EMAIL_SENDING_SETUP_NEW_TAB_PATH, getEmailSetupNavigation } from "@/lib/course360EmailSendingSetup";

function status(overrides: Record<string, unknown> = {}) {
  return { actorId: 77, orgId: 6, provider: "sendgrid", isConfigured: false, hasOwnSendGridKey: false, hasSmtpComKey: false, smtpComChannel: "", customSenderName: "School sender", customSenderEmail: "school@example.invalid", whiteLabelTransactional: false, whiteLabelEligible: true, whiteLabelActive: false, ...overrides };
}
function form(actorId = m.actorId, orgId = m.orgId, plan = "pro") { return <Tabs defaultValue="email"><OrgEmailSettingsTab actorId={actorId} orgId={orgId} plan={plan} /></Tabs>; }
function gate() { return <Course360EmailSendingSetupGate actorId={m.actorId} orgId={m.orgId} scope={m.scope} allowed={m.allowed} loading={m.loading} />; }
let settingsClients: QueryClient[] = [];
function settingsPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); settingsClients.push(client);
  return { client, ...render(<QueryClientProvider client={client}><OrgSettingsPage /></QueryClientProvider>) };
}
beforeEach(() => {
  vi.clearAllMocks(); m.actorId = 77; m.orgId = 6; m.scope = "77:6:0"; m.allowed = true; m.loading = false; m.pending = false;
  m.data = status(); m.isLoading = false; m.isFetching = false; m.isError = false; m.isFetchedAfterMount = true; m.queries = []; m.mutations = []; m.callbacks = {}; m.queryError = null;
  window.history.replaceState({}, "", "/marketing/email");
});
afterEach(() => { cleanup(); settingsClients.forEach(client => client.clear()); settingsClients = []; });

describe("actual campaign dashboard setup prompt", () => {
  it("opens only for verified missing setup on the actual dashboard", () => {
    render(<EmailCampaignDashboard />); expect(screen.getByRole("dialog")).toBeTruthy(); expect(screen.getByText("Email Campaigns", { selector: "h1" })).toBeTruthy();
    expect(m.queries.find(q => q.path === "emailCampaign.sending.get").input).toEqual({ orgId: 6 });
    expect(m.queries.find(q => q.path === "emailCampaign.sending.get").options).toMatchObject({ staleTime: 0, refetchOnMount: "always", placeholderData: undefined });
  });
  it.each(["loading", "fetching", "cached-only", "configured", "denied", "access-loading", "wrong-actor", "wrong-school"])("never opens on %s", state => {
    if (state === "loading") m.isLoading = true;
    if (state === "fetching") m.isFetching = true;
    if (state === "cached-only") m.isFetchedAfterMount = false;
    if (state === "configured") m.data.isConfigured = true;
    if (state === "denied") m.allowed = false;
    if (state === "access-loading") m.loading = true;
    if (state === "wrong-actor") m.data.actorId = 88;
    if (state === "wrong-school") m.data.orgId = 9;
    render(<EmailCampaignDashboard />); expect(screen.queryByRole("dialog")).toBeNull();
    if (state === "denied" || state === "access-loading") expect(m.queries.some(q => q.path === "emailCampaign.sending.get")).toBe(false);
  });
  it("renders service errors and retry without pretending setup is missing", () => {
    m.isError = true; render(<EmailCampaignDashboard />); expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry email setup check" })); expect(m.refetch).toHaveBeenCalledOnce();
  });
  it("shows authorization failure distinctly without a missing-setup popup", () => {
    m.isError = true; m.queryError = { data: { code: "FORBIDDEN" } }; render(<EmailCampaignDashboard />);
    expect(screen.getByRole("alert").textContent).toContain("School administrator permission is required"); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("can dismiss with the existing accessible modal Close control", () => {
    render(<EmailCampaignDashboard />); fireEvent.click(screen.getByRole("button", { name: "Close" })); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("opens exact same-origin Email tab separately without navigating the campaign", () => {
    render(<EmailCampaignDashboard />); const setupLink = screen.getByRole("link", { name: /Configure email/ }); fireEvent.click(setupLink);
    expect(setupLink.getAttribute("href")).toBe(EMAIL_SENDING_SETUP_NEW_TAB_PATH);
    expect(setupLink.getAttribute("target")).toBe("_blank"); expect(setupLink.getAttribute("rel")).toBe("noopener noreferrer");
    expect(window.location.pathname + window.location.search).toBe("/marketing/email");
  });
  it("dismisses and keeps a participant handoff editor and edited draft unchanged", () => {
    window.history.replaceState({}, "", "/marketing/email?courseId=15"); render(<EmailCampaignDashboard />);
    const input = screen.getByLabelText("Existing campaign draft") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "My unsaved participant draft" } });
    const audience = screen.getByTestId("audience").textContent;
    expect(audience).toContain('"activeAccessCourseIds":[15]');
    fireEvent.click(screen.getByRole("button", { name: "Keep drafting" }));
    expect(screen.queryByRole("dialog")).toBeNull(); expect(input.value).toBe("My unsaved participant draft"); expect(screen.getByTestId("audience").textContent).toBe(audience);
  });
  it("dismissal persists when opening an ordinary new campaign", () => {
    render(<EmailCampaignDashboard />); fireEvent.click(screen.getByRole("button", { name: "Keep drafting" }));
    fireEvent.click(screen.getByRole("button", { name: "New Campaign" }));
    expect(screen.queryByRole("dialog")).toBeNull(); expect(screen.getByRole("textbox", { name: "Existing campaign draft" })).toBeTruthy();
  });
  it("resets dismissal on scope/school changes but rejects cached previous-school responses", () => {
    const ui = render(gate()); fireEvent.click(screen.getByRole("button", { name: "Keep drafting" }));
    m.orgId = 9; m.scope = "77:9:1"; ui.rerender(gate()); expect(screen.queryByRole("dialog")).toBeNull();
    m.data = status({ orgId: 9 }); ui.rerender(gate()); expect(screen.getByRole("dialog")).toBeTruthy();
    m.actorId = 88; m.scope = "88:9:1"; ui.rerender(gate()); expect(screen.queryByRole("dialog")).toBeNull();
    m.data = status({ actorId: 88, orgId: 9 }); ui.rerender(gate()); expect(screen.getByRole("dialog")).toBeTruthy();
  });
  it("suppresses a stale configure callback synchronously on a school switch", () => {
    const ui = render(gate()); const oldButton = screen.getByRole("link", { name: /Configure email/ });
    m.orgId = 9; m.scope = "77:9:1"; ui.rerender(gate()); fireEvent.click(oldButton);
    expect(window.location.pathname).toBe("/marketing/email");
  });
});

describe("original email settings plus additive provider setup", () => {
  it("retains identity and SendGrid controls when SMTP.com is selected, permits saving both keys", () => {
    render(form()); fireEvent.click(screen.getByLabelText("SMTP.com API"));
    expect(screen.getByText("Sender Identity")).toBeTruthy(); expect(screen.getByText("Custom SendGrid Account")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("SendGrid API Key"), { target: { value: " SG.test-key " } });
    fireEvent.change(screen.getByLabelText("SMTP.com API Key"), { target: { value: " smtp-test-key " } });
    fireEvent.change(screen.getByLabelText("SMTP.com Channel"), { target: { value: " school-channel " } });
    fireEvent.click(screen.getByRole("button", { name: "Save Email Settings" }));
    expect(m.mutations).toEqual([{ path: "emailCampaign.sending.update", input: { orgId: 6, provider: "smtp_com", customSenderName: "School sender", customSenderEmail: "school@example.invalid", smtpComChannel: "school-channel", ownSendGridKey: "SG.test-key", smtpComApiKey: "smtp-test-key", whiteLabelTransactional: false } }]);
    expect(screen.getByText(/no automatic fallback/)).toBeTruthy();
  });
  it("blank keys preserve both credentials, including when switching providers", () => {
    m.data = status({ hasOwnSendGridKey: true, hasSmtpComKey: true, smtpComChannel: "saved" }); render(form());
    fireEvent.click(screen.getByLabelText("SMTP.com API")); fireEvent.click(screen.getByRole("button", { name: "Save Email Settings" }));
    const input = m.mutations[0].input; expect(input.provider).toBe("smtp_com"); expect(input).not.toHaveProperty("ownSendGridKey"); expect(input).not.toHaveProperty("smtpComApiKey"); expect(input).not.toHaveProperty("clearOwnSendGridKey");
  });
  it("does not clear the existing SendGrid removal feature or claim early success", () => {
    m.data = status({ hasOwnSendGridKey: true }); render(form());
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(m.mutations).toEqual([{ path: "emailCampaigns.emailSettings.update", input: { orgId: 6, clearOwnSendGridKey: true } }]); expect(m.success).not.toHaveBeenCalled();
    act(() => m.callbacks["emailCampaigns.emailSettings.update"].onSuccess()); expect(m.success).toHaveBeenCalledWith("SendGrid key removed");
  });
  it("secrets have accessible show/hide controls and are cleared after saving", () => {
    render(form()); fireEvent.change(screen.getByLabelText("SendGrid API Key"), { target: { value: "secret-draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Show SendGrid API key" })); expect(screen.getByLabelText("SendGrid API Key").getAttribute("type")).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "Show SMTP.com API key" })); expect(screen.getByRole("button", { name: "Hide SMTP.com API key" })).toBeTruthy();
    act(() => m.callbacks["emailCampaign.sending.update"].onSuccess());
    expect((screen.getByLabelText("SendGrid API Key") as HTMLInputElement).value).toBe(""); expect(screen.getByLabelText("SendGrid API Key").getAttribute("type")).toBe("password");
  });
  it.each(["loading", "fetching", "cached-only", "wrong-actor", "wrong-school"])("does not expose/edit stale settings on %s", state => {
    if (state === "loading") m.isLoading = true; if (state === "fetching") m.isFetching = true; if (state === "cached-only") m.isFetchedAfterMount = false;
    if (state === "wrong-actor") m.data.actorId = 88; if (state === "wrong-school") m.data.orgId = 9;
    render(form()); expect(screen.queryByLabelText("SendGrid API Key")).toBeNull(); expect(screen.getByRole("status")).toBeTruthy(); expect(m.mutations).toEqual([]);
  });
  it("shows error retry separately from missing settings and never exposes provider error secrets", () => {
    m.isError = true; render(form()); expect(screen.getByRole("alert")).toBeTruthy(); expect(screen.queryByLabelText("From Email")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry email settings" })); expect(m.refetch).toHaveBeenCalledOnce();
  });
  it("shows denied settings authority separately without editable controls", () => {
    m.isError = true; m.queryError = { data: { code: "UNAUTHORIZED" } }; render(form());
    expect(screen.getByRole("alert").textContent).toContain("School administrator permission is required"); expect(screen.queryByLabelText("SendGrid API Key")).toBeNull();
  });
  it("mutation errors are helpful but do not echo raw provider messages or keys", () => {
    render(form()); act(() => m.callbacks["emailCampaign.sending.update"].onError(new Error("smtp-secret-should-not-leak")));
    expect(m.error).toHaveBeenCalledWith("Unable to save email settings. Check your provider details and try again.");
  });
  it("clears typed keys and visibility synchronously when actor/school changes", () => {
    const ui = render(form()); fireEvent.change(screen.getByLabelText("SendGrid API Key"), { target: { value: "actor-77-secret" } });
    fireEvent.change(screen.getByLabelText("SMTP.com API Key"), { target: { value: "school-6-secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Show SendGrid API key" }));
    m.actorId = 88; m.orgId = 9; ui.rerender(form()); expect(screen.queryByLabelText("SendGrid API Key")).toBeNull();
    m.data = status({ actorId: 88, orgId: 9 }); ui.rerender(form());
    expect((screen.getByLabelText("SendGrid API Key") as HTMLInputElement).value).toBe(""); expect((screen.getByLabelText("SMTP.com API Key") as HTMLInputElement).value).toBe(""); expect(screen.getByLabelText("SendGrid API Key").getAttribute("type")).toBe("password");
  });
  it("ignores old mutation callbacks after an actor or school switch", () => {
    const ui = render(form()); const old = m.callbacks["emailCampaign.sending.update"];
    m.actorId = 88; m.orgId = 9; m.data = status({ actorId: 88, orgId: 9 }); ui.rerender(form());
    act(() => old.onSuccess()); act(() => old.onError(new Error("sensitive"))); expect(m.success).not.toHaveBeenCalled(); expect(m.error).not.toHaveBeenCalled(); expect(m.invalidate).not.toHaveBeenCalled();
  });
  it("disables all provider edits and saves while mutation is pending", () => {
    m.pending = true; render(form()); expect((screen.getByLabelText("SendGrid API Key") as HTMLInputElement).disabled).toBe(true); expect((screen.getByLabelText("SMTP.com API Key") as HTMLInputElement).disabled).toBe(true); expect((screen.getByRole("button", { name: "Saving…" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("validates only saved settings with an orgId and never asks for a real test email", () => {
    render(form()); fireEvent.change(screen.getByLabelText("SendGrid API Key"), { target: { value: "unsaved" } }); fireEvent.click(screen.getByRole("button", { name: "Validate saved setup" }));
    expect(m.mutations).toEqual([{ path: "emailCampaign.sending.validate", input: { orgId: 6 } }]); expect(screen.getByText(/without sending a real email/)).toBeTruthy();
  });
  it("Pro retains SendGrid controls; Builder can prepare setup but is not promised campaign access", () => {
    m.data.whiteLabelEligible = false; render(form(77, 6, "builder"));
    expect(screen.getByLabelText("SendGrid API Key")).toBeTruthy(); expect(screen.getByText("Upgrade to Pro or Enterprise to send campaigns")).toBeTruthy(); expect(screen.queryByText("Upgrade to Builder or higher")).toBeNull();
  });
  it("defaults to Course360 transactional email and requires saved connection before opt-in", () => {
    render(form()); const checkbox = screen.getByRole("checkbox", { name: /Enable white-label/ }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false); expect(checkbox.disabled).toBe(true); expect(screen.getAllByText(/Transactional emails are sent by Course360™ unless/).length).toBeGreaterThan(0);
  });
  it("allows explicit white-label opt-in only with authoritative eligibility and configured sender", () => {
    m.data = status({ hasOwnSendGridKey: true, isConfigured: true }); render(form());
    const checkbox = screen.getByRole("checkbox", { name: /Enable white-label/ }) as HTMLInputElement; expect(checkbox.disabled).toBe(false); fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "Save Email Settings" })); expect(m.mutations[0].input.whiteLabelTransactional).toBe(true);
  });
  it("uses authoritative white-label eligibility even when the local plan says Pro", () => {
    m.data = status({ hasOwnSendGridKey: true, whiteLabelEligible: false }); render(form());
    expect((screen.getByRole("checkbox", { name: /Enable white-label/ }) as HTMLInputElement).disabled).toBe(true); expect(screen.getByText(/White-label transactional email is available on Pro and Enterprise/)).toBeTruthy();
  });
  it("cannot enable white-label when switching to an unconfigured selected provider", () => {
    m.data = status({ hasOwnSendGridKey: true, isConfigured: true }); render(form()); fireEvent.click(screen.getByLabelText("SMTP.com API"));
    expect((screen.getByRole("checkbox", { name: /Enable white-label/ }) as HTMLInputElement).disabled).toBe(true);
  });
  it("keeps disabling white-label available after eligibility is lost", () => {
    m.data = status({ whiteLabelTransactional: true, whiteLabelEligible: false }); render(form());
    const checkbox = screen.getByRole("checkbox", { name: /Enable white-label/ }) as HTMLInputElement; expect(checkbox.checked).toBe(true); expect(checkbox.disabled).toBe(false);
    fireEvent.click(checkbox); fireEvent.click(screen.getByRole("button", { name: "Save Email Settings" })); expect(m.mutations[0].input.whiteLabelTransactional).toBe(false);
  });
});

describe("strict setup navigation", () => {
  it("clears typed secrets at saved-school switch start, even before new org context arrives", async () => {
    window.history.replaceState({}, "", EMAIL_SENDING_SETUP_PATH); const ui = settingsPage();
    fireEvent.change(screen.getByLabelText("SendGrid API Key"), { target: { value: "pending-secret" } });
    const staleSave = m.callbacks["emailCampaign.sending.update"];
    let finish!: (value: { ok: boolean }) => void;
    const switchObserver = new MutationObserver(ui.client, { mutationKey: [["orgs", "setActiveOrg"]], mutationFn: () => new Promise<{ ok: boolean }>(resolve => { finish = resolve; }) });
    let switched!: Promise<{ ok: boolean }>;
    act(() => { switched = switchObserver.mutate(); staleSave.onSuccess(); });
    expect(m.success).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText("SendGrid API Key")).toBeNull());
    await act(async () => { finish({ ok: true }); await switched; });
    await waitFor(() => expect(screen.getByLabelText("SendGrid API Key")).toBeTruthy());
    expect((screen.getByLabelText("SendGrid API Key") as HTMLInputElement).value).toBe("");
  });
  it("opens the actual settings Email tab, preserves all tab triggers and shows the fixed return link", () => {
    window.history.replaceState({}, "", EMAIL_SENDING_SETUP_PATH); settingsPage();
    expect(screen.getByRole("tab", { name: "Email" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("link", { name: "Back to Email Campaigns" }).getAttribute("href")).toBe("/marketing/email");
    expect(screen.getAllByRole("tab")).toHaveLength(14);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "General" }), { button: 0, ctrlKey: false });
    expect(screen.getByRole("tab", { name: "General" }).getAttribute("aria-selected")).toBe("true");
  });
  it("defaults actual settings to General and reacts to a same-page Email query navigation", async () => {
    window.history.replaceState({}, "", "/lms/settings"); settingsPage();
    expect(screen.getByRole("tab", { name: "General" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("link", { name: "Back to Email Campaigns" })).toBeNull();
    act(() => { window.history.pushState({}, "", EMAIL_SENDING_SETUP_PATH); window.dispatchEvent(new PopStateEvent("popstate")); });
    await waitFor(() => expect(screen.getByRole("tab", { name: "Email" }).getAttribute("aria-selected")).toBe("true"));
  });
  it("does not render an external return link from actual settings", () => {
    window.history.replaceState({}, "", "/lms/settings?tab=email&returnTo=https%3A%2F%2Fevil.invalid"); settingsPage();
    expect(screen.getByRole("tab", { name: "Email" }).getAttribute("aria-selected")).toBe("true"); expect(screen.queryByRole("link", { name: "Back to Email Campaigns" })).toBeNull();
  });
  it("selects Email only for the exact requested tab", () => {
    expect(getEmailSetupNavigation("?tab=email").initialTab).toBe("email"); expect(getEmailSetupNavigation("?tab=Email").initialTab).toBe("general"); expect(getEmailSetupNavigation("?tab=payment").initialTab).toBe("general"); expect(getEmailSetupNavigation("").initialTab).toBe("general");
  });
  it("only permits the fixed email-campaign return link", () => {
    expect(getEmailSetupNavigation("?tab=email&returnTo=%2Fmarketing%2Femail").showCampaignReturn).toBe(true);
    for (const returnTo of ["https://evil.invalid", "//evil.invalid", "/marketing/email?next=external", "/lms/settings", "javascript:alert(1)"]) expect(getEmailSetupNavigation(`?tab=email&returnTo=${encodeURIComponent(returnTo)}`).showCampaignReturn).toBe(false);
  });
});
