import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
const boundary = vi.hoisted(() => ({ getDb: vi.fn(), getUserById: vi.fn(), getOrgMember: vi.fn(), getOrgIdForUserWithFallback: vi.fn(), getOrgMembers: vi.fn(), heartbeat: vi.fn(), provider: vi.fn() }));
vi.mock("./db", () => ({ getDb: boundary.getDb, getUserById: boundary.getUserById, getOrgMember: boundary.getOrgMember, getOrgIdForUserWithFallback: boundary.getOrgIdForUserWithFallback, getOrgMembers: boundary.getOrgMembers }));
vi.mock("./_core/heartbeat", () => ({ createHeartbeatJob: boundary.heartbeat, deleteHeartbeatJob: boundary.heartbeat }));
vi.mock("./_core/sdk", () => ({ sdk: { authenticateRequest: vi.fn() } }));
vi.mock("./lib/emailCampaignAudienceResolver", () => ({ resolveRecipients: vi.fn(async () => [{ userId: 77, email: "learner@example.invalid", name: "Learner" }]) }));
vi.mock("./lib/sendgridContacts", () => ({ upsertSendGridContacts: vi.fn(), getOrCreateSendGridList: vi.fn(), removeSendGridContactFromList: vi.fn() }));
vi.mock("./lib/sendgridSuppressions", () => ({ addToSendGridGlobalUnsubscribes: vi.fn(), removeFromSendGridGlobalUnsubscribes: vi.fn() }));
vi.mock("./lib/emailCampaignTracking", () => ({ ensureEmailCampaignEventsTable: vi.fn(), injectTrackingPixel: (s: string) => s, wrapLinksForTracking: (s: string) => s, recordEmailCampaignEvent: vi.fn() }));
import { emailCampaignRouter, executeCampaignSend } from "./routers/emailCampaignRouter";
import { emailCampaignsRouter } from "./emailCampaignsRouter";
import { executeEmailWorkflowExecution } from "./lib/emailWorkflowEngine";
import { emailSendingRouter } from "./routers/emailSendingRouter";
import { getSendingSettings, loadSchoolEmailSettings, requireSchoolEmailTransport, updateSendingSettings } from "./lib/orgEmailSendingSettings";
import { sendCampaignEmailViaOrg, sendEmailViaOrg, getOrgEmailSender } from "./_core/email";
import { encryptOrgKey, decryptOrgKey } from "./sendgrid";
import { encryptSmtpComKey } from "./lib/orgEmailProviderCrypto";
const dialect = new MySqlDialect();
let rows: Record<string, any[]>;
let writes: Array<{ table: string; values: any }>;
let failTable: string | null;
let beforeTransaction: (() => void) | undefined;
let failProviderWrite: boolean;
let locks: string[];
const actor = { id: 77, role: "member" };
const orgId = 6;
function dbMock() {
  const fieldName = (name: string) => name.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());
  const db: any = {
    select(selection?: Record<string, any>) {
      let table = ""; let query: any = { sql: "", params: [] }; let limit = Infinity;
      const builder: any = {
        from(value: any) { table = getTableName(value); return builder; },
        where(value: any) { query = dialect.sqlToQuery(value); return builder; },
        limit(value: number) { limit = value; return builder; },
        orderBy() { return builder; },
        for(mode: string) { locks.push(`${table}:${mode}`); return builder; },
        then(resolve: any, reject: any) {
          if (table === failTable) return Promise.reject(new Error("Synthetic DB error with private details")).then(resolve, reject);
          const fields = [...query.sql.matchAll(/`[^`]+`\.`([^`]+)` = \?/g)].map((match: any) => match[1]);
          return Promise.resolve((rows[table] ?? []).filter(row => fields.every((field: string, i: number) => row[fieldName(field)] === query.params[i] || (typeof row[fieldName(field)] === "boolean" && Number(row[fieldName(field)]) === query.params[i]))).slice(0, limit).map(row => selection ? Object.fromEntries(Object.entries(selection).map(([alias, column]) => [alias, row[fieldName(column.name)]])) : row)).then(resolve, reject);
        },
      }; return builder;
    },
    insert(table: any) {
      const name = getTableName(table);
      return { values(value: any) {
        const write = async (set?: any) => {
          if (name === "org_email_sending_settings" && failProviderWrite) throw new Error("Synthetic insert failure");
          writes.push({ table: name, values: value });
          const old = name === "org_email_sending_settings" ? (rows[name] ?? []).find(r => r.orgId === value.orgId) : undefined;
          if (old && set) Object.assign(old, set); else (rows[name] ??= []).push({ id: (rows[name]?.length ?? 0) + 1, ...(name === "course360_launch_campaign_deliveries" ? { status: "claimed" } : {}), ...value });
          return [{ affectedRows: 1, insertId: 1 }];
        };
        return { onDuplicateKeyUpdate: ({ set }: any) => write(set), then: (resolve: any, reject: any) => write().then(resolve, reject) };
      } };
    },
    update(table: any) { const name = getTableName(table); return { set(value: any) { return { where: async (condition: any) => {
      const query = dialect.sqlToQuery(condition);
      const fields = [...query.sql.matchAll(/`[^`]+`\.`([^`]+)` = \?/g)].map((match: any) => match[1]);
      const found = (rows[name] ?? []).filter(row => fields.every((field: string, i: number) => row[fieldName(field)] === query.params[i] || (typeof row[fieldName(field)] === "boolean" && Number(row[fieldName(field)]) === query.params[i])));
      writes.push({ table: name, values: value }); found.forEach(row => Object.assign(row, value)); return [{ affectedRows: found.length }];
    } }; } }; },
    execute: vi.fn(async () => [[]]),
    async transaction(action: any) {
      beforeTransaction?.(); const saved = structuredClone(rows); const prior = writes.length;
      try { return await action(db); } catch (error) { rows = saved; writes.splice(prior); throw error; }
    },
  }; return db;
}
function context(role = "member") { return { user: { id: 77, role, email: "author@example.invalid", name: "Author" }, req: { headers: {} }, res: {} } as any; }
const caller = () => emailSendingRouter.createCaller(context());
function setSmtp() { rows.org_email_sending_settings = [{ orgId, provider: "smtp_com", smtpComApiKeyEncrypted: encryptSmtpComKey("synthetic-smtp-key", orgId), smtpComChannel: "school-channel", whiteLabelTransactional: false }]; }
function setSendGrid() { rows.organizations[0].ownSendGridKeyEncrypted = encryptOrgKey("synthetic-sendgrid-key"); }
const opts = { to: { name: "Learner", email: "learner@example.invalid" }, subject: "Synthetic notice", htmlBody: "<p>School body stays intact</p>", fromName: "Caller tenant name", fromEmail: "caller@school.invalid", _apiKey: "caller-forbidden-key" };
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("JWT_SECRET", "synthetic-provider-testing-secret"); vi.stubEnv("SENDGRID_API_KEY", "synthetic-platform-key"); vi.stubEnv("SENDGRID_FROM_EMAIL", "verified-platform@example.invalid");
  writes = []; locks = []; failTable = null; beforeTransaction = undefined; failProviderWrite = false;
  rows = {
    users: [{ id: 77, role: "member" }], user_active_org: [{ userId: 77, orgId }], org_members: [{ orgId, userId: 77, role: "org_admin" }],
    organizations: [{ id: orgId, name: "School Six", slug: "six", timezone: "UTC", isActive: true, customSenderName: "School Sender", customSenderEmail: "school@example.invalid", ownSendGridKeyEncrypted: null }],
    org_email_sending_settings: [], org_subscriptions: [{ orgId, plan: "enterprise", status: "active", assignedByUserId: 1 }],
  };
  boundary.getDb.mockResolvedValue(dbMock());
  boundary.getUserById.mockImplementation(async (id: number) => rows.users.find(r => r.id === id));
  boundary.getOrgMember.mockImplementation(async (org: number, user: number) => rows.org_members.find(r => r.orgId === org && r.userId === user));
  boundary.getOrgIdForUserWithFallback.mockResolvedValue(orgId);
  boundary.getOrgMembers.mockResolvedValue([{ userId: 77 }]);
  boundary.heartbeat.mockResolvedValue({ taskUid: "synthetic-job" });
  boundary.provider.mockImplementation(async (url: string) => url.includes("smtp.com") ? new Response(JSON.stringify({ status: "success", data: { msg_id: "synthetic-receipt" } }), { status: 200 }) : new Response(null, { status: 202 }));
  vi.stubGlobal("fetch", boundary.provider);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("safe settings/readiness contract", () => {
  it("absent row defaults existing SendGrid and does no backfill", async () => {
    setSendGrid(); const result = await caller().get({ orgId });
    expect(result).toEqual({ actorId: 77, orgId, provider: "sendgrid", isConfigured: true, hasOwnSendGridKey: true, hasSmtpComKey: false, smtpComChannel: "", customSenderName: "School Sender", customSenderEmail: "school@example.invalid", whiteLabelTransactional: false, whiteLabelEligible: true, whiteLabelActive: false }); expect(writes).toEqual([]);
    expect(JSON.stringify(result)).not.toContain("synthetic-sendgrid-key"); expect(JSON.stringify(result)).not.toContain(rows.organizations[0].ownSendGridKeyEncrypted);
  });
  it("reports credentials present but unusable for malformed ciphertext or absent sender/channel", async () => {
    setSmtp(); rows.org_email_sending_settings[0].smtpComApiKeyEncrypted = "corrupt";
    expect(await caller().get({ orgId })).toMatchObject({ provider: "smtp_com", isConfigured: false, hasSmtpComKey: true });
    setSmtp(); rows.org_email_sending_settings[0].smtpComChannel = ""; expect((await caller().get({ orgId })).isConfigured).toBe(false);
    setSmtp(); rows.organizations[0].customSenderEmail = ""; expect((await caller().get({ orgId })).isConfigured).toBe(false);
  });
  it("selected readiness does not borrow the other saved provider", async () => {
    setSendGrid(); rows.org_email_sending_settings = [{ orgId, provider: "smtp_com", smtpComChannel: "school" }];
    await expect(requireSchoolEmailTransport(orgId)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("DB failure is not absent-row fallback and never exposes private error detail", async () => {
    failTable = "org_email_sending_settings"; await expect(loadSchoolEmailSettings(orgId)).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: "School email settings are unavailable. Please retry or contact support." });
    boundary.getDb.mockResolvedValue(null); await expect(loadSchoolEmailSettings(orgId)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("leaves the legacy SendGrid encryption and getOrgEmailSender API compatible", async () => {
    setSendGrid(); expect(decryptOrgKey(rows.organizations[0].ownSendGridKeyEncrypted)).toBe("synthetic-sendgrid-key");
    expect(await getOrgEmailSender(orgId)).toEqual({ apiKey: "synthetic-sendgrid-key", fromName: "School Sender", fromEmail: "school@example.invalid" });
  });
});
describe("atomic Save and precise authority", () => {
  it("saves either/both independent connections and blank keys preserve them across provider switches", async () => {
    const saved = await caller().update({ orgId, provider: "smtp_com", ownSendGridKey: "synthetic-sg", smtpComApiKey: "synthetic-smtp", smtpComChannel: "channel" });
    expect(saved).toMatchObject({ hasOwnSendGridKey: true, hasSmtpComKey: true, provider: "smtp_com", isConfigured: true });
    const sg = rows.organizations[0].ownSendGridKeyEncrypted, smtp = rows.org_email_sending_settings[0].smtpComApiKeyEncrypted;
    await caller().update({ orgId, provider: "sendgrid", ownSendGridKey: " ", smtpComApiKey: "" });
    expect(rows.organizations[0].ownSendGridKeyEncrypted).toBe(sg); expect(rows.org_email_sending_settings[0].smtpComApiKeyEncrypted).toBe(smtp);
    expect(rows.organizations[0].customSenderName).toBe("School Sender"); expect(rows.organizations[0].customSenderEmail).toBe("school@example.invalid");
    expect(locks).toContain("user_active_org:update");
  });
  it("rolls back an organization sender update if settings write fails", async () => {
    failProviderWrite = true; await expect(caller().update({ orgId, provider: "smtp_com", customSenderName: "Changed", smtpComApiKey: "synthetic" })).rejects.toThrow();
    expect(rows.organizations[0].customSenderName).toBe("School Sender"); expect(writes).toEqual([]);
  });
  it("requires a real JWT_SECRET for SMTP save with no partial organization write", async () => {
    vi.stubEnv("JWT_SECRET", ""); await expect(updateSendingSettings(actor, { orgId, provider: "smtp_com", customSenderName: "Changed", smtpComApiKey: "synthetic" })).rejects.toThrow("JWT_SECRET"); expect(writes).toEqual([]);
  });
  it.each(["stale-actor-role", "foreign-membership", "foreign-selection", "missing-user", "missing-member", "inactive-school"])("rejects %s with no write or provider call", async scenario => {
    if (scenario === "stale-actor-role") rows.org_members[0].role = "member";
    if (scenario === "foreign-membership") rows.org_members[0].orgId = 9;
    if (scenario === "foreign-selection") rows.user_active_org[0].orgId = 9;
    if (scenario === "missing-user") rows.users = [];
    if (scenario === "missing-member") rows.org_members = [];
    if (scenario === "inactive-school") rows.organizations[0].isActive = false;
    const c = emailSendingRouter.createCaller(context("site_owner"));
    await expect(c.get({ orgId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(c.update({ orgId, provider: "sendgrid" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(writes).toEqual([]); expect(boundary.provider).not.toHaveBeenCalled();
  });
  it.each(["selection", "membership", "identity"])("rechecks changed %s inside the transaction", async scenario => {
    beforeTransaction = () => { if (scenario === "selection") rows.user_active_org[0].orgId = 9; if (scenario === "membership") rows.org_members[0].role = "member"; if (scenario === "identity") rows.users[0].id = 88; };
    await expect(caller().update({ orgId, provider: "sendgrid", customSenderName: "Blocked" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(writes).toEqual([]);
  });
  it("accepts first-login exact membership through the existing authoritative absent-selection resolver", async () => {
    rows.user_active_org = []; expect(await getSendingSettings(actor, orgId)).toMatchObject({ actorId: 77, orgId });
    await caller().update({ orgId, provider: "sendgrid", customSenderName: "First Login" }); expect(rows.organizations[0].customSenderName).toBe("First Login");
  });
  it("rejects foreign requested scope even if membership exists there", async () => {
    rows.org_members.push({ orgId: 9, userId: 77, role: "org_admin" }); await expect(caller().update({ orgId: 9, provider: "sendgrid" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(writes).toEqual([]);
  });
});
describe("transactional opt-in and strict marketing routing", () => {
  it.each(["none", "sendgrid", "smtp_com", "both"])("defaults to platform identity with %s credentials saved", async saved => {
    if (["sendgrid", "both"].includes(saved)) setSendGrid(); if (["smtp_com", "both"].includes(saved)) setSmtp();
    expect(await sendEmailViaOrg(opts, orgId)).toBe(true); const [url, request] = boundary.provider.mock.calls[0];
    expect(url).toBe("https://api.sendgrid.com/v3/mail/send"); expect(request.headers.Authorization).toBe("Bearer synthetic-platform-key");
    const body = JSON.parse(request.body); expect(body.from.email).toBe("verified-platform@example.invalid"); expect(body.from.name).not.toBe("Caller tenant name"); expect(body.from.name).toContain("Course360");
  });
  it.each(["sendgrid", "smtp_com"])("eligible opt-in sends selected %s without caller identity/key leakage", async provider => {
    setSmtp(); setSendGrid(); rows.org_email_sending_settings[0].provider = provider; rows.org_email_sending_settings[0].whiteLabelTransactional = true;
    expect(await sendEmailViaOrg(opts, orgId)).toBe(true); const [url, request] = boundary.provider.mock.calls[0]; const body = JSON.parse(request.body);
    expect(url).toContain(provider === "smtp_com" ? "api.smtp.com" : "api.sendgrid.com"); expect(request.headers.Authorization).toBe(provider === "smtp_com" ? "Bearer synthetic-smtp-key" : "Bearer synthetic-sendgrid-key");
    expect(provider === "smtp_com" ? body.originator.from.address : body.from.email).toBe("school@example.invalid"); expect(boundary.provider).toHaveBeenCalledTimes(1);
  });
  it.each(["builder", "free", "expired", "unproven"])("ineligible %s stored opt-in reverts to platform, not stale paid plan", async plan => {
    setSmtp(); rows.org_email_sending_settings[0].whiteLabelTransactional = true;
    if (plan === "expired") rows.org_subscriptions[0] = { orgId, plan: "enterprise", status: "active", stripeSubscriptionId: "synthetic", currentPeriodEnd: new Date("2000-01-01") };
    else if (plan === "unproven") rows.org_subscriptions[0] = { orgId, plan: "enterprise", status: "active" };
    else rows.org_subscriptions[0].plan = plan;
    expect(await sendEmailViaOrg(opts, orgId)).toBe(true); expect(boundary.provider.mock.calls[0][1].headers.Authorization).toBe("Bearer synthetic-platform-key");
    expect((await caller().get({ orgId })).whiteLabelActive).toBe(false);
  });
  it.each(["missing-key", "decrypt", "provider", "db"])("eligible opt-in %s failure never crosses to platform", async failure => {
    setSmtp(); setSendGrid(); rows.org_email_sending_settings[0].whiteLabelTransactional = true;
    if (failure === "missing-key") rows.org_email_sending_settings[0].smtpComApiKeyEncrypted = null;
    if (failure === "decrypt") rows.org_email_sending_settings[0].smtpComApiKeyEncrypted = "malformed";
    if (failure === "provider") boundary.provider.mockResolvedValue(new Response(JSON.stringify({ status: "fail" }), { status: 401 }));
    if (failure === "db") failTable = "org_email_sending_settings";
    expect(await sendEmailViaOrg(opts, orgId)).toBe(false); expect(boundary.provider).toHaveBeenCalledTimes(failure === "provider" ? 1 : 0);
  });
  it("marketing ignores transactional default-off and submits school selected provider", async () => {
    setSmtp(); expect(await sendCampaignEmailViaOrg(opts, orgId)).toBe(true); expect(boundary.provider.mock.calls[0][0]).toBe("https://api.smtp.com/v4/messages");
  });
  it("saves eligible white-label opt-in with both connections and allows explicitly disabling after downgrade", async () => {
    const saved = await caller().update({ orgId, provider: "smtp_com", smtpComApiKey: "synthetic-new-smtp", smtpComChannel: "saved-channel", ownSendGridKey: "synthetic-new-sg", whiteLabelTransactional: true });
    expect(saved).toMatchObject({ isConfigured: true, hasOwnSendGridKey: true, hasSmtpComKey: true, whiteLabelTransactional: true, whiteLabelActive: true, whiteLabelEligible: true });
    expect(locks).toContain("org_subscriptions:update");
    rows.org_subscriptions[0].plan = "builder";
    expect(await caller().update({ orgId, provider: "smtp_com", whiteLabelTransactional: false })).toMatchObject({ whiteLabelTransactional: false, whiteLabelEligible: false, whiteLabelActive: false });
  });
  it.each(["sendgrid", "smtp_com"])("selected %s marketing failure never tries other saved credentials or platform", async provider => {
    setSmtp(); setSendGrid(); rows.org_email_sending_settings[0].provider = provider;
    boundary.provider.mockResolvedValue(new Response("private-provider-body", { status: 500 }));
    expect(await sendCampaignEmailViaOrg(opts, orgId)).toBe(false); expect(boundary.provider).toHaveBeenCalledTimes(1);
    expect(boundary.provider.mock.calls[0][1].headers.Authorization).toBe(provider === "sendgrid" ? "Bearer synthetic-sendgrid-key" : "Bearer synthetic-smtp-key");
  });
  it("missing org transactional send forces the Course360 platform identity and ignores caller key", async () => {
    expect(await sendEmailViaOrg(opts, null)).toBe(true); const request = boundary.provider.mock.calls[0][1];
    expect(request.headers.Authorization).toBe("Bearer synthetic-platform-key"); expect(JSON.parse(request.body).from).toEqual({ name: "Course360™", email: "verified-platform@example.invalid" });
  });
  it.each(["missing", "ineligible"])("white-label Save fails atomically for %s selected setup/tier", async failure => {
    if (failure === "ineligible") { setSmtp(); rows.org_subscriptions[0].plan = "builder"; }
    await expect(caller().update({ orgId, provider: "smtp_com", whiteLabelTransactional: true, customSenderName: "Not saved" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(writes).toEqual([]); expect(rows.organizations[0].customSenderName).toBe("School Sender");
  });
});
describe("validation authority and non-delivery result", () => {
  it("checks active channel without persisting validation flags or disclosing provider data", async () => {
    setSmtp(); boundary.provider.mockResolvedValue(new Response(JSON.stringify({ status: "success", data: { items: [{ label: "school-channel", status: "active", smtp_username: "private" }] } })));
    const result = await caller().validate({ orgId }); expect(result.success).toBe(true); expect(result.message).toContain("No email was sent"); expect(JSON.stringify(result)).not.toContain("private"); expect(writes).toEqual([]);
  });
  it("rechecks current saved selection after provider validation", async () => {
    setSmtp(); boundary.provider.mockImplementation(async () => { rows.user_active_org[0].orgId = 9; return new Response(JSON.stringify({ status: "success", data: { label: "school-channel", status: "active" } })); });
    await expect(caller().validate({ orgId })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(writes).toEqual([]);
  });
});


describe("actual campaign RPCs and saved dispatch paths", () => {
  const content = { subject: "Integration", htmlBody: "<p>Saved school body {{UNSUBSCRIBE_URL}}</p>", audienceFilter: {} };
  it.each(["send", "test", "schedule", "reschedule"])("active %s visibly rejects missing selected transport before business writes", async action => {
    const c = emailCampaignRouter.createCaller(context());
    const result = action === "send" ? c.sendCampaign(content) : action === "test" ? c.sendTestEmail(content) : action === "schedule" ? c.scheduleCampaign({ ...content, scheduledLocalTime: "2030-01-01T12:00" }) : c.rescheduleCampaign({ ...content, id: 1, scheduledLocalTime: "2030-01-01T12:00" });
    await expect(result).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(writes).toEqual([]); expect(boundary.provider).not.toHaveBeenCalled(); expect(boundary.heartbeat).not.toHaveBeenCalled();
  });
  it("draft save remains available without configured transport", async () => {
    const c = emailCampaignRouter.createCaller(context()); const result = await c.saveDraft(content);
    expect(result).toEqual({ id: 1 }); expect(rows.email_campaigns[0].status).toBe("draft"); expect(boundary.provider).not.toHaveBeenCalled();
  });
  it("self-test uses selected school transport to signed-in author and does not create a campaign", async () => {
    setSmtp(); const c = emailCampaignRouter.createCaller(context()); expect(await c.sendTestEmail(content)).toEqual({ success: true, sentTo: "author@example.invalid" });
    const [url, req] = boundary.provider.mock.calls[0]; expect(url).toContain("api.smtp.com"); const body = JSON.parse(req.body); expect(body.recipients.to[0].address).toBe("author@example.invalid"); expect(body.subject).toBe("[Test] Integration"); expect(rows.email_campaigns).toBeUndefined(); expect(body.body.parts[0].content).not.toContain("{{UNSUBSCRIBE_URL}}");
  });
  it("immediate active send uses strict provider and retains campaign/recipient durable acceptance", async () => {
    setSmtp(); rows.users[0].email = "learner@example.invalid";
    const result = await emailCampaignRouter.createCaller(context()).sendCampaign(content);
    expect(result.campaignId).toBe(1); expect(rows.email_campaigns[0].status).toBe("sent"); expect(boundary.provider.mock.calls[0][0]).toContain("api.smtp.com");
    expect(rows.course360_launch_campaign_deliveries[0].status).toBe("accepted");
  });
  it("scheduled dispatch fails visibly before claim when transport was removed", async () => {
    rows.email_campaigns = [{ id: 1, orgId, status: "scheduled", scheduledAt: new Date("2000-01-01"), audienceFilter: "{}" }];
    await executeCampaignSend(1); expect(rows.email_campaigns[0].status).toBe("failed"); expect(rows.email_campaigns[0].errorMessage).toContain("provider configuration"); expect(boundary.provider).not.toHaveBeenCalled();
  });
  it.each(["send", "schedule"])("legacy %s accepts SMTP.com without a SendGrid credential gate", async action => {
    setSmtp(); rows.users[0].email = "learner@example.invalid"; rows.email_campaigns = [{ id: 1, orgId, status: "draft", subject: "Legacy saved", htmlBody: "<p>Legacy</p>" }];
    const c = emailCampaignsRouter.createCaller(context());
    if (action === "schedule") { expect(await c.campaigns.schedule({ orgId, campaignId: 1, scheduledFor: new Date("2030-01-01") })).toEqual({ success: true }); expect(rows.email_campaigns[0].status).toBe("scheduled"); }
    else { const result = await c.campaigns.send({ orgId, campaignId: 1 }); expect(result.sentCount).toBe(1); expect(boundary.provider.mock.calls[0][0]).toContain("api.smtp.com"); expect(rows.email_campaigns[0].status).toBe("sent"); }
  });
  it("legacy get/update enforce saved exact school and retain explicit clearing payload contract", async () => {
    setSendGrid(); const c = emailCampaignsRouter.createCaller(context());
    expect(await c.emailSettings.get({ orgId })).toEqual({ hasOwnSendGridKey: true, customSenderName: "School Sender", customSenderEmail: "school@example.invalid" });
    rows.org_members.push({ userId: 77, orgId: 9, role: "org_admin" });
    await expect(c.emailSettings.get({ orgId: 9 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(c.emailSettings.update({ orgId: 9, clearOwnSendGridKey: true })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(writes).toEqual([]);
    expect(await c.emailSettings.update({ orgId, clearOwnSendGridKey: true })).toEqual({ success: true }); expect(rows.organizations[0].ownSendGridKeyEncrypted).toBeNull();
  });
});

describe("actual school and platform workflow transport separation", () => {
  it.each([false, true])("managedByPlatform=%s preserves correct selected-school versus platform transport", async managedByPlatform => {
    setSmtp();
    rows.email_workflow_executions = [{ id: 1, orgId, workflowId: 1, workflowStepId: 1, status: "pending", dueAt: new Date("2000-01-01"), recipientEmail: "learner@example.invalid" }];
    rows.email_workflows = [{ id: 1, orgId, managedByPlatform, isPlatformWide: false, isActive: true }];
    rows.email_workflow_steps = [{ id: 1, orgId, workflowId: 1, subject: "Workflow", htmlBody: "<p>Hello</p>", isActive: true }];
    const result = await executeEmailWorkflowExecution(1); expect(result.ok).toBe(true);
    expect(boundary.provider.mock.calls[0][0]).toContain(managedByPlatform ? "api.sendgrid.com" : "api.smtp.com");
    expect(rows.email_workflow_executions[0].status).toBe("sent");
  });
});
