import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
const boundary = vi.hoisted(() => ({ getDb: vi.fn(), identity: vi.fn(), membership: vi.fn(), fallback: vi.fn(), members: vi.fn(), provider: vi.fn(), heartbeat: vi.fn(), legacyWrite: vi.fn(), list: vi.fn(), stats: vi.fn() }));
vi.mock("./db", async original => ({ ...(await original<typeof import("./db")>()), getDb: boundary.getDb, getUserById: boundary.identity, getOrgMember: boundary.membership, getOrgIdForUserWithFallback: boundary.fallback, getOrgMembers: boundary.members }));
vi.mock("./lmsDb", async original => ({ ...(await original<typeof import("./lmsDb")>()), createEmailCampaign: boundary.legacyWrite, updateEmailCampaign: boundary.legacyWrite, deleteEmailCampaign: boundary.legacyWrite, getEmailCampaignById: boundary.legacyWrite, listEmailCampaigns: boundary.list, getEmailCampaignStats: boundary.stats }));
vi.mock("./_core/heartbeat", () => ({ createHeartbeatJob: boundary.heartbeat, deleteHeartbeatJob: vi.fn() }));
vi.mock("./_core/sdk", () => ({ sdk: { authenticateRequest: vi.fn() } }));
vi.mock("./lib/sendgridSuppressions", () => ({ addToSendGridGlobalUnsubscribes: vi.fn(), removeFromSendGridGlobalUnsubscribes: vi.fn() }));
import { lmsRouter } from "./lmsRouter";
import { encryptOrgKey } from "./sendgrid";
import { encryptSmtpComKey } from "./lib/orgEmailProviderCrypto";
const dialect = new MySqlDialect();
let rows: Record<string, any[]>;
let writes: Array<{ table: string; action: string; values?: any }>;
let reads: Array<{ table: string; sql: string }>;
let failTable: string | undefined;
let beforeTransaction: (() => void) | undefined;
const orgId = 6;
const fieldName = (name: string) => name.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());
function matches(condition: any, row: any) {
  if (!condition) return true;
  const query = dialect.sqlToQuery(condition); let index = 0;
  const expression = query.sql.replace(/`[^`]+`\.`([^`]+)`\s+(in\s*\([^)]*\)|=\s*\?|is\s+(?:not\s+)?null)/gi, (_all: string, field: string, operation: string) => {
    const value = row[fieldName(field)];
    if (operation.startsWith("=")) return String(value === query.params[index++] || (typeof value === "boolean" && Number(value) === query.params[index - 1]));
    if (/^in/i.test(operation)) { const count = (operation.match(/\?/g) ?? []).length; const values = query.params.slice(index, index + count); index += count; return String(values.includes(value)); }
    return String(/not/i.test(operation) ? value != null : value == null);
  }).replace(/\band\b/gi, "&&").replace(/\bor\b/gi, "||");
  if (!/^[truefals()&|\s]+$/.test(expression)) throw new Error(`Unmodeled synthetic predicate: ${expression}`);
  return Function(`return (${expression})`)();
}
function dbMock() {
  const db: any = {
    select(selection?: Record<string, any>) {
      let table = ""; let condition: any; let limit = Infinity;
      const builder: any = {
        from(value: any) { table = getTableName(value); return builder; }, where(value: any) { condition = value; return builder; }, limit(value: number) { limit = value; return builder; }, orderBy() { return builder; }, for() { return builder; },
        then(resolve: any, reject: any) {
          reads.push({ table, sql: condition ? dialect.sqlToQuery(condition).sql : "" });
          if (table === failTable) return Promise.reject(new Error("Synthetic unavailable settings")).then(resolve, reject);
          return Promise.resolve((rows[table] ?? []).filter(row => matches(condition, row)).slice(0, limit).map(row => selection ? Object.fromEntries(Object.entries(selection).map(([alias, column]) => [alias, row[fieldName(column.name)]])) : row)).then(resolve, reject);
        },
      }; return builder;
    },
    insert(table: any) { const name = getTableName(table); return { values: async (value: any) => {
      if (name === "course360_launch_campaign_deliveries" && (rows[name] ?? []).some(row => row.campaignId === value.campaignId && row.email === value.email)) throw Object.assign(new Error("Synthetic duplicate"), { code: "ER_DUP_ENTRY" });
      const id = Math.max(0, ...(rows[name] ?? []).map(row => row.id ?? 0)) + 1;
      writes.push({ table: name, action: "insert", values: value });
      (rows[name] ??= []).push({ id, recipientCount: 0, sentCount: 0, failedCount: 0, ...(name === "course360_launch_campaign_deliveries" ? { status: "claimed" } : {}), ...value });
      return [{ affectedRows: 1, insertId: id }];
    } }; },
    update(table: any) { const name = getTableName(table); return { set: (value: any) => ({ where: async (condition: any) => {
      const found = (rows[name] ?? []).filter(row => matches(condition, row)); writes.push({ table: name, action: "update", values: value }); found.forEach(row => Object.assign(row, value)); return [{ affectedRows: found.length }];
    } }) }; },
    delete(table: any) { const name = getTableName(table); return { where: async (condition: any) => { const found = (rows[name] ?? []).filter(row => matches(condition, row)); writes.push({ table: name, action: "delete" }); rows[name] = (rows[name] ?? []).filter(row => !found.includes(row)); return [{ affectedRows: found.length }]; } }; },
    async transaction(action: any) { beforeTransaction?.(); const saved = structuredClone(rows); const prior = writes.length; try { return await action(db); } catch (error) { rows = saved; writes.splice(prior); throw error; } },
  }; return db;
}
function context(role = "member") { return { user: { id: 77, role, email: "author@example.invalid", name: "Author" }, req: { headers: {} }, res: {} } as any; }
const caller = (role?: string) => lmsRouter.createCaller(context(role));
const content = { orgId, name: "Preserved campaign title", subject: "Saved subject", htmlBody: "<p>Preserved saved HTML body</p>" };
function smtp() { rows.org_email_sending_settings = [{ orgId, provider: "smtp_com", smtpComApiKeyEncrypted: encryptSmtpComKey("synthetic-smtp", orgId), smtpComChannel: "school-channel", whiteLabelTransactional: false }]; }
function campaign() { return rows.email_campaigns[0]; }
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("JWT_SECRET", "synthetic-legacy-provider-test-secret"); vi.stubEnv("SENDGRID_API_KEY", "synthetic-platform");
  rows = {
    users: [{ id: 77, role: "member", email: "author@example.invalid", name: "Author", unsubscribeToken: "synthetic-unsubscribe" }, { id: 88, role: "member", email: "suppressed@example.invalid", unsubscribeToken: "synthetic-suppressed" }],
    user_active_org: [{ userId: 77, orgId }], org_members: [{ orgId, userId: 77, role: "org_admin" }],
    organizations: [{ id: orgId, isActive: true, name: "School Six", slug: "six", customSenderName: "School Sender", customSenderEmail: "school@example.invalid", ownSendGridKeyEncrypted: null }],
    org_email_sending_settings: [], org_subscriptions: [{ orgId, plan: "enterprise", status: "active", assignedByUserId: 1 }],
    email_campaigns: [{ id: 51, ...content, status: "draft", sentCount: 0, failedCount: 0, recipientCount: 0, openCount: 9, clickCount: 3 }],
    email_campaign_recipients: [], course360_launch_campaign_deliveries: [], email_unsubscribes: [], contacts: [], contact_consents: [],
  };
  writes = []; reads = []; failTable = undefined; beforeTransaction = undefined;
  boundary.getDb.mockResolvedValue(dbMock());
  boundary.identity.mockImplementation(async id => rows.users.find(row => row.id === id));
  boundary.membership.mockImplementation(async (org, user) => rows.org_members.find(row => row.orgId === org && row.userId === user));
  boundary.fallback.mockResolvedValue(orgId); boundary.members.mockResolvedValue([{ userId: 77 }]);
  boundary.provider.mockImplementation(async url => String(url).includes("smtp.com") ? new Response(JSON.stringify({ status: "success", data: { msg_id: "synthetic-receipt" } })) : new Response(null, { status: 202 }));
  boundary.heartbeat.mockResolvedValue({ taskUid: "synthetic-job" });
  boundary.legacyWrite.mockImplementation(() => { throw new Error("Old unscoped/destructive helper must not be used"); });
  boundary.list.mockImplementation(async org => rows.email_campaigns.filter(row => row.orgId === org)); boundary.stats.mockResolvedValue({ totalCampaigns: 1 });
  vi.stubGlobal("fetch", boundary.provider);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("actual legacy emailMarketing send delegates selected-provider durable dispatch", () => {
  it.each(["smtp-only", "both-smtp", "both-sendgrid"])("sends with %s, preserving same campaign and response", async configuration => {
    smtp(); if (configuration !== "smtp-only") rows.organizations[0].ownSendGridKeyEncrypted = encryptOrgKey("synthetic-sg");
    if (configuration === "both-sendgrid") rows.org_email_sending_settings[0].provider = "sendgrid";
    const result = await caller().emailMarketing.send({ id: 51, audience: "custom", courseId: 999 });
    expect(result).toEqual({ sentCount: 1, failedCount: 0, total: 1 });
    expect(rows.email_campaigns).toHaveLength(1); expect(campaign()).toMatchObject({ id: 51, ...content, status: "sent", openCount: 9, clickCount: 3 });
    const [url, request] = boundary.provider.mock.calls[0]; expect(url).toContain(configuration === "both-sendgrid" ? "api.sendgrid.com" : "api.smtp.com");
    expect(request.headers.Authorization).toBe(configuration === "both-sendgrid" ? "Bearer synthetic-sg" : "Bearer synthetic-smtp");
    expect(request.body).toContain("Saved subject"); expect(request.body).not.toContain("synthetic-platform");
    expect(rows.course360_launch_campaign_deliveries[0]).toMatchObject({ campaignId: 51, orgId, status: "accepted" });
    expect(writes.some(write => write.action === "delete")).toBe(false); expect(boundary.legacyWrite).not.toHaveBeenCalled();
    await expect(caller().emailMarketing.send({ id: 51 })).rejects.toMatchObject({ code: "CONFLICT" }); expect(boundary.provider).toHaveBeenCalledTimes(1);
  });
  it.each(["missing-key", "missing-channel", "missing-sender", "settings-db"])("fails %s before status writes, recipient deletion or claims", async failure => {
    smtp(); rows.organizations[0].ownSendGridKeyEncrypted = encryptOrgKey("synthetic-sg");
    if (failure === "missing-key") rows.org_email_sending_settings[0].smtpComApiKeyEncrypted = null;
    if (failure === "missing-channel") rows.org_email_sending_settings[0].smtpComChannel = "";
    if (failure === "missing-sender") rows.organizations[0].customSenderEmail = "";
    if (failure === "settings-db") failTable = "org_email_sending_settings";
    rows.email_campaign_recipients = [{ id: 1, campaignId: 51, email: "historical@example.invalid", status: "sent" }];
    await expect(caller().emailMarketing.send({ id: 51 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(writes).toEqual([]); expect(campaign().status).toBe("draft"); expect(rows.email_campaign_recipients).toHaveLength(1); expect(rows.course360_launch_campaign_deliveries).toEqual([]); expect(boundary.provider).not.toHaveBeenCalled();
  });
  it.each(["sent", "sending", "scheduled", "failed"])("does not resend %s or alter tracking", async status => {
    smtp(); campaign().status = status;
    await expect(caller().emailMarketing.send({ id: 51 })).rejects.toMatchObject({ code: "CONFLICT" }); expect(writes).toEqual([]); expect(boundary.provider).not.toHaveBeenCalled();
  });
  it("retains an existing durable claim without replay or deletion", async () => {
    smtp(); rows.course360_launch_campaign_deliveries = [{ id: 1, orgId, campaignId: 51, email: "author@example.invalid", status: "uncertain" }];
    rows.email_campaign_recipients = [{ id: 1, campaignId: 51, email: "author@example.invalid", status: "failed" }];
    expect(await caller().emailMarketing.send({ id: 51 })).toEqual({ sentCount: 0, failedCount: 0, total: 1 }); expect(boundary.provider).not.toHaveBeenCalled(); expect(rows.course360_launch_campaign_deliveries[0].status).toBe("uncertain"); expect(rows.email_campaign_recipients).toHaveLength(1); expect(writes.some(write => write.action === "delete")).toBe(false);
  });
  it.each(["org-unsubscribe", "global-unsubscribe", "deleted-contact", "withdrawn-consent"])("suppresses %s before claiming the recipient", async suppression => {
    smtp(); if (suppression.includes("unsubscribe")) rows.email_unsubscribes = [{ id: 1, orgId: suppression === "global-unsubscribe" ? null : orgId, email: "author@example.invalid" }];
    if (suppression === "deleted-contact") rows.contacts = [{ id: 1, orgId, emailNormalized: "author@example.invalid", deletedAt: new Date() }];
    if (suppression === "withdrawn-consent") { rows.contacts = [{ id: 1, orgId, emailNormalized: "author@example.invalid", deletedAt: null }]; rows.contact_consents = [{ orgId, contactId: 1, consentType: "marketing_email", status: "withdrawn" }]; }
    expect(await caller().emailMarketing.send({ id: 51 })).toEqual({ sentCount: 0, failedCount: 0, total: 1 }); expect(boundary.provider).not.toHaveBeenCalled(); expect(rows.course360_launch_campaign_deliveries).toEqual([]);
  });
  it("uncertain provider acceptance never falls back and cannot be retried through update", async () => {
    smtp(); rows.organizations[0].ownSendGridKeyEncrypted = encryptOrgKey("synthetic-sg"); boundary.provider.mockResolvedValue(new Response("Synthetic failure", { status: 503 }));
    expect(await caller().emailMarketing.send({ id: 51 })).toEqual({ sentCount: 0, failedCount: 1, total: 1 }); expect(rows.course360_launch_campaign_deliveries[0].status).toBe("uncertain");
    await expect(caller().emailMarketing.update({ id: 51, status: "draft" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller().emailMarketing.send({ id: 51 })).rejects.toMatchObject({ code: "CONFLICT" }); expect(boundary.provider).toHaveBeenCalledTimes(1);
  });
});

describe("fresh current-school authority and tier", () => {
  it.each(["list", "stats", "get", "analytics", "create", "update", "delete", "duplicate"])("checks fresh exact-school authority on %s before content or mutation", async route => {
    rows.org_members[0].isActive = false;
    const api = caller("site_owner").emailMarketing;
    const result = route === "list" ? api.list({ orgId }) : route === "stats" ? api.stats({ orgId }) : route === "get" ? api.get({ id: 51 }) : route === "analytics" ? api.analytics({ id: 51 }) : route === "create" ? api.create(content) : route === "update" ? api.update({ id: 51, subject: "Blocked" }) : route === "delete" ? api.delete({ id: 51 }) : api.duplicate({ id: 51 });
    await expect(result).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(reads.filter(read => read.table === "email_campaigns")).toEqual([]); expect(writes).toEqual([]); expect(boundary.list).not.toHaveBeenCalled(); expect(boundary.stats).not.toHaveBeenCalled();
  });
  it.each(["foreign-selection", "missing-user", "stale-role", "foreign-membership", "inactive-membership", "inactive-school"])("rejects %s before content query or writes despite forged actor role", async scenario => {
    smtp(); if (scenario === "foreign-selection") rows.user_active_org[0].orgId = 9;
    if (scenario === "missing-user") rows.users = [];
    if (scenario === "stale-role") rows.org_members[0].role = "member";
    if (scenario === "foreign-membership") rows.org_members[0].orgId = 9;
    if (scenario === "inactive-membership") rows.org_members[0].isActive = false;
    if (scenario === "inactive-school") rows.organizations[0].isActive = false;
    await expect(caller("site_owner").emailMarketing.send({ id: 51 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(reads.filter(read => read.table === "email_campaigns")).toEqual([]); expect(writes).toEqual([]); expect(boundary.provider).not.toHaveBeenCalled();
  });
  it("scopes campaign IDs to the saved school before returning content", async () => {
    smtp(); campaign().orgId = 9; await expect(caller().emailMarketing.get({ id: 51 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(caller().emailMarketing.send({ id: 51 })).rejects.toMatchObject({ code: "NOT_FOUND" }); expect(writes).toEqual([]);
    expect(reads.filter(read => read.table === "email_campaigns").every(read => read.sql.includes("`orgId`"))).toBe(true);
  });
  it.each(["builder", "free", "expired", "unproven"])("blocks sending on %s while retaining content", async tier => {
    smtp(); if (tier === "expired") rows.org_subscriptions[0] = { orgId, plan: "pro", status: "active", stripeSubscriptionId: "synthetic", currentPeriodEnd: new Date("2000-01-01") };
    else if (tier === "unproven") rows.org_subscriptions[0] = { orgId, plan: "enterprise", status: "active" };
    else rows.org_subscriptions[0].plan = tier;
    await expect(caller().emailMarketing.send({ id: 51 })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(writes).toEqual([]); expect(boundary.provider).not.toHaveBeenCalled(); expect(campaign().htmlBody).toBe(content.htmlBody);
  });
});

describe("legacy draft save lifecycle and real scheduler separation", () => {
  it("creates and updates drafts without provider or tier requirement", async () => {
    rows.org_subscriptions[0].plan = "builder";
    const created = await caller().emailMarketing.create(content); expect(created).toMatchObject({ ...content, status: "draft", createdBy: 77 });
    expect(await caller().emailMarketing.update({ id: 51, name: "Edited", htmlBody: "<p>Edited</p>", status: "draft", scheduledAt: null })).toMatchObject({ id: 51, name: "Edited", status: "draft", openCount: 9 });
    expect(boundary.provider).not.toHaveBeenCalled(); expect(boundary.heartbeat).not.toHaveBeenCalled(); expect(boundary.legacyWrite).not.toHaveBeenCalled();
  });
  it.each(["scheduled", "sending", "sent", "failed"])("rejects client lifecycle %s on create/update without partial writes", async status => {
    smtp(); await expect(caller().emailMarketing.create({ ...content, status: status as any, scheduledAt: new Date("2035-01-01") })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().emailMarketing.update({ id: 51, subject: "Must not save", status: status as any })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(writes).toEqual([]); expect(boundary.heartbeat).not.toHaveBeenCalled();
  });
  it("rejects schedule dates hidden in otherwise draft saves", async () => {
    await expect(caller().emailMarketing.create({ ...content, scheduledAt: new Date("2035-01-01") })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().emailMarketing.update({ id: 51, scheduledAt: new Date("2000-01-01") })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(writes).toEqual([]);
  });
  it.each(["scheduled", "sending", "sent", "failed"])("cannot reset or edit/delete %s campaign", async status => {
    campaign().status = status; await expect(caller().emailMarketing.update({ id: 51, status: "draft", subject: "Blocked" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller().emailMarketing.delete({ id: 51 })).rejects.toMatchObject({ code: "CONFLICT" }); expect(writes).toEqual([]); expect(campaign().subject).toBe(content.subject);
  });
  it.each(["tracking", "claim"])("retains %s history even on a mislabeled draft", async history => {
    if (history === "tracking") rows.email_campaign_recipients = [{ id: 1, campaignId: 51, email: "past@example.invalid" }]; else rows.course360_launch_campaign_deliveries = [{ id: 1, orgId, campaignId: 51, email: "past@example.invalid", status: "accepted" }];
    await expect(caller().emailMarketing.update({ id: 51, subject: "Blocked" })).rejects.toMatchObject({ code: "CONFLICT" }); await expect(caller().emailMarketing.delete({ id: 51 })).rejects.toMatchObject({ code: "CONFLICT" }); expect(writes).toEqual([]);
  });
  it("duplicates saved content into a new pristine draft but preserves original history", async () => {
    campaign().status = "sent"; campaign().templateId = 23;
    const duplicate = await caller().emailMarketing.duplicate({ id: 51 }); expect(duplicate).toMatchObject({ name: `${content.name} (Copy)`, htmlBody: content.htmlBody, templateId: 23, status: "draft", sentCount: 0, recipientCount: 0 }); expect(campaign().status).toBe("sent"); expect(rows.email_campaigns).toHaveLength(2);
  });
  it("deletes only a pristine draft without deleting recipient rows or durable claims", async () => {
    expect(await caller().emailMarketing.delete({ id: 51 })).toEqual({ ok: true }); expect(writes).toEqual([{ table: "email_campaigns", action: "delete" }]);
  });
  it.each(["selection", "membership", "identity"])("rechecks changed %s before any draft write", async changed => {
    beforeTransaction = () => { if (changed === "selection") rows.user_active_org[0].orgId = 9; if (changed === "membership") rows.org_members[0].role = "member"; if (changed === "identity") rows.users[0].isActive = false; };
    await expect(caller().emailMarketing.update({ id: 51, subject: "Blocked" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(writes).toEqual([]);
  });
  it("retains reviewed scheduler with selected own SMTP and no SendGrid dependency", async () => {
    smtp(); expect(await caller().emailCampaigns.campaigns.schedule({ campaignId: 51, orgId, scheduledFor: new Date("2035-01-01") })).toEqual({ success: true }); expect(campaign()).toMatchObject({ id: 51, status: "scheduled", scheduleCronTaskUid: "synthetic-job" }); expect(boundary.heartbeat).toHaveBeenCalledTimes(1); expect(boundary.provider).not.toHaveBeenCalled();
  });
  it.each(["missing-provider", "ineligible", "past-time"])("reviewed scheduler blocks %s before writes or heartbeat", async failure => {
    if (failure !== "missing-provider") smtp(); if (failure === "ineligible") rows.org_subscriptions[0].plan = "builder";
    await expect(caller().emailCampaigns.campaigns.schedule({ campaignId: 51, orgId, scheduledFor: new Date(failure === "past-time" ? "2000-01-01" : "2035-01-01") })).rejects.toThrow(); expect(writes).toEqual([]); expect(boundary.heartbeat).not.toHaveBeenCalled();
  });
});
