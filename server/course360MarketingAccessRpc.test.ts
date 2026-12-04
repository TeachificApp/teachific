import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";

const boundary = vi.hoisted(() => ({ getDb: vi.fn(), getUserById: vi.fn(), getOrgMember: vi.fn(), getOrgIdForUserWithFallback: vi.fn(), provider: vi.fn(() => { throw new Error("Provider/network operations forbidden"); }) }));
vi.mock("./db", () => ({ getDb: boundary.getDb, getUserById: boundary.getUserById, getOrgMember: boundary.getOrgMember, getOrgIdForUserWithFallback: boundary.getOrgIdForUserWithFallback }));
vi.mock("./_core/email", () => ({ sendEmail: boundary.provider, sendEmailViaOrg: boundary.provider }));
vi.mock("./_core/heartbeat", () => ({ createHeartbeatJob: boundary.provider, deleteHeartbeatJob: boundary.provider }));
vi.mock("./_core/llm", () => ({ invokeLLM: boundary.provider }));
vi.mock("./_core/sdk", () => ({ sdk: { createSessionToken: boundary.provider, authenticateRequest: boundary.provider } }));
vi.mock("./_core/notification", () => ({ notifyOwner: boundary.provider }));
vi.mock("./lib/sendgridContacts", () => ({ upsertSendGridContacts: boundary.provider, getOrCreateSendGridList: boundary.provider, removeSendGridContactFromList: boundary.provider }));
vi.mock("./lib/sendgridSuppressions", () => ({ addToSendGridGlobalUnsubscribes: boundary.provider }));
vi.mock("./lib/emailCampaignTracking", () => ({ ensureEmailCampaignEventsTable: vi.fn(), injectTrackingPixel: vi.fn(), wrapLinksForTracking: vi.fn(), recordEmailCampaignEvent: boundary.provider }));
import { emailCampaignRouter } from "./routers/emailCampaignRouter";
import { newsletterRouter } from "./routers/newsletterRouter";
import { emailWorkflowRouter } from "./routers/emailWorkflowRouter";
import { marketingSchoolEntitlement } from "../shared/marketingAccess";

const dialect = new MySqlDialect();
const NOW = new Date("2026-12-04T18:00:00Z");
const future = new Date("2027-01-04T18:00:00Z");
const past = new Date("2026-11-04T18:00:00Z");
let activeOrg = 6;
let identity: any;
let membership: any;
let schoolActive = true;
let subscription: any;
let failTable: string | null;
let queries: Array<{ table: string; sql: string; params: unknown[] }>;
let audits: any[];
let writes: any[];
let rows: Record<string, any[]>;

function fakeDb() {
  return {
    select: () => {
      let table = "";
      let sqlText = "";
      let params: unknown[] = [];
      let limit = Infinity;
      let offset = 0;
      const builder: any = {
        from(value: any) { table = getTableName(value); return builder; },
        where(value: any) { const query = value ? dialect.sqlToQuery(value) : { sql: "", params: [] }; sqlText = query.sql; params = query.params; return builder; },
        orderBy() { return builder; },
        limit(value: number) { limit = value; return builder; },
        offset(value: number) { offset = value; return builder; },
        then(resolve: any, reject: any) {
          if (table === failTable) return Promise.reject(new Error("Synthetic read failure")).then(resolve, reject);
          queries.push({ table, sql: sqlText, params });
          let values = table === "user_active_org" ? (activeOrg ? [{ userId: 77, orgId: activeOrg }] : [])
            : table === "organizations" ? [{ id: 6, isActive: schoolActive }, { id: 9, isActive: true }]
            : table === "org_subscriptions" ? [{ ...subscription, orgId: 6 }, { orgId: 9, plan: "free", status: "active" }]
            : rows[table] ?? [];
          const equals = Array.from(sqlText.matchAll(/`[^`]+`\.`([^`]+)` = \?/g));
          const field = (name: string) => name.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
          values = values.filter(row => equals.every((match, index) => row[field(match[1])] === params[index] || (typeof row[field(match[1])] === "boolean" && Number(row[field(match[1])]) === params[index])));
          return Promise.resolve(values.slice(offset, offset + limit)).then(resolve, reject);
        },
      };
      return builder;
    },
    execute: vi.fn(async () => [[]]),
    insert: (table: any) => ({ values: async (value: any) => { if (getTableName(table) !== "user_activity_logs") throw new Error("Business writes forbidden"); audits.push(value); return [{ insertId: 1 }]; } }),
    update: (table: any) => ({ set: (value: any) => ({ where: async () => { writes.push({ table: getTableName(table), value }); throw new Error("Business writes forbidden"); } }) }),
    delete: (table: any) => ({ where: async () => { writes.push({ table: getTableName(table) }); throw new Error("Business writes forbidden"); } }),
  };
}
function context(actorRole = "member") { return { user: { id: 77, role: actorRole, orgId: 9 }, req: { headers: {} }, res: {} } as any; }
function callers(actorRole?: string) { const ctx = context(actorRole); return { campaign: emailCampaignRouter.createCaller(ctx), newsletter: newsletterRouter.createCaller(ctx), workflow: emailWorkflowRouter.createCaller(ctx) }; }

beforeEach(() => {
  vi.clearAllMocks(); vi.useFakeTimers(); vi.setSystemTime(NOW);
  activeOrg = 6; schoolActive = true; failTable = null;
  identity = { id: 77, role: "member" };
  membership = { userId: 77, orgId: 6, role: "org_admin" };
  subscription = { plan: "enterprise", status: "active", assignedByUserId: 1 };
  queries = []; audits = []; writes = [];
  rows = {
    email_campaigns: [{ id: 61, orgId: 6, name: "School six campaign" }, { id: 91, orgId: 9, name: "Other school campaign" }],
    newsletter_subscribers: [{ id: 62, orgId: 6, email: "six@example.invalid" }, { id: 92, orgId: 9, email: "nine@example.invalid" }],
    email_workflows: [{ id: 63, orgId: 6, name: "School six workflow", managedByPlatform: false }, { id: 93, orgId: 9, name: "Other school workflow", managedByPlatform: false }],
    email_workflow_steps: [],
  };
  boundary.getDb.mockResolvedValue(fakeDb());
  boundary.getUserById.mockImplementation(async (userId) => identity?.id === userId ? identity : undefined);
  boundary.getOrgMember.mockImplementation(async (orgId, userId) => membership?.orgId === orgId && membership?.userId === userId ? membership : undefined);
  boundary.getOrgIdForUserWithFallback.mockResolvedValue(null);
  vi.stubGlobal("fetch", boundary.provider);
});
import { afterEach } from "vitest";
afterEach(() => { expect(boundary.provider).not.toHaveBeenCalled(); expect(writes).toEqual([]); vi.unstubAllGlobals(); vi.useRealTimers(); });

const endpoints = ["access", "campaigns", "newsletter", "availability", "workflows"] as const;
function run(endpoint: typeof endpoints[number], requestedOrgId?: number, actorRole = "member") {
  const c = callers(actorRole); const input = requestedOrgId === undefined ? undefined : { orgId: requestedOrgId };
  switch (endpoint) {
    case "access": return c.campaign.getAccess(input);
    case "campaigns": return c.campaign.listCampaigns(input);
    case "newsletter": return c.newsletter.listSubscribers(input);
    case "availability": return c.workflow.getAvailability(input);
    case "workflows": return c.workflow.listWorkflows(input);
  }
}
describe("actual current-school marketing RPC authorization", () => {
  it.each(["org_admin", "org_super_admin", "sub_admin"])("accepts persisted exact-school %s despite stale primary org/member actor", async role => {
    membership.role = role;
    expect(await run("access", 6)).toEqual({ orgId: 6, actorId: 77, canManage: true, plan: "enterprise", automationAvailable: true });
    expect(await run("availability", 6)).toMatchObject({ orgId: 6, available: true });
    expect(boundary.getOrgMember).toHaveBeenCalledWith(6, 77);
  });
  it.each(["site_owner", "site_admin"])("accepts fresh persisted %s support only for saved school and audits", async role => {
    identity.role = role; membership = null;
    expect(await run("access", 6)).toMatchObject({ orgId: 6, canManage: true });
    expect(await run("newsletter", 6)).toEqual([rows.newsletter_subscribers[0]]);
    expect(audits).toHaveLength(2); expect(audits[0].metadata.orgId).toBe(6);
    await expect(run("access", 9, role)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each(endpoints)("%s uses saved school instead of actor primary org", async endpoint => {
    const result: any = await run(endpoint);
    if (Array.isArray(result)) expect(result.every(row => row.orgId === 6)).toBe(true);
    else expect(result.orgId).toBe(6);
    expect(queries.filter(q => ["email_campaigns", "newsletter_subscribers", "email_workflows", "org_subscriptions"].includes(q.table)).every(q => q.params.includes(6) && /orgId|org_id/.test(q.sql))).toBe(true);
  });
  for (const scenario of ["member", "cross-org-admin", "actor-role-only", "removed-member", "inactive-school", "inactive-member", "inactive-user", "missing-selection", "missing-user"] as const) {
    it.each(endpoints)(`%s fails closed for ${scenario}`, async endpoint => {
      let actorRole = "org_admin";
      if (scenario === "member") membership.role = "member";
      if (scenario === "cross-org-admin") membership.orgId = 9;
      if (scenario === "actor-role-only") { membership.role = "member"; actorRole = "site_owner"; }
      if (scenario === "removed-member") membership = null;
      if (scenario === "inactive-school") schoolActive = false;
      if (scenario === "inactive-member") membership.status = "suspended";
      if (scenario === "inactive-user") identity.isActive = false;
      if (scenario === "missing-selection") activeOrg = 0;
      if (scenario === "missing-user") identity = null;
      await expect(run(endpoint, undefined, actorRole)).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(queries.some(q => ["email_campaigns", "newsletter_subscribers", "email_workflows", "org_subscriptions"].includes(q.table))).toBe(false);
    });
  }
  it.each(endpoints)("%s rejects explicit other-org input, even where user is that org admin", async endpoint => { await expect(run(endpoint, 9)).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it.each(endpoints)("%s fails safely when the DB is unavailable", async endpoint => { boundary.getDb.mockResolvedValue(null); await expect(run(endpoint)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); });
  it.each(endpoints)("%s admits valid first-login admin via existing authoritative resolver when saved row is absent", async endpoint => {
    activeOrg = 0; boundary.getOrgIdForUserWithFallback.mockResolvedValue(6);
    const result: any = await run(endpoint, undefined, "site_owner");
    expect(boundary.getOrgIdForUserWithFallback).toHaveBeenCalledWith(77, "member");
    expect(boundary.getOrgMember).toHaveBeenCalledWith(6, 77);
    expect(Array.isArray(result) ? result.every(row => row.orgId === 6) : result.orgId === 6).toBe(true);
  });
  it.each(["member", "cross-org", "inactive-school", "requested-other-school"])("first-login default-school resolver is not authority for %s", async scenario => {
    activeOrg = 0; boundary.getOrgIdForUserWithFallback.mockResolvedValue(6);
    if (scenario === "member") membership.role = "member";
    if (scenario === "cross-org") membership.orgId = 9;
    if (scenario === "inactive-school") schoolActive = false;
    await expect(run("access", scenario === "requested-other-school" ? 9 : undefined, "site_owner")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("invalid existing saved selection never silently falls back to another school", async () => {
    activeOrg = 9; boundary.getOrgIdForUserWithFallback.mockResolvedValue(6);
    await expect(run("access")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(boundary.getOrgIdForUserWithFallback).not.toHaveBeenCalled();
  });
  it("subscription read errors are not returned as an upgrade denial", async () => { failTable = "org_subscriptions"; await expect(run("availability", 6)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" }); });
  it("saved switch invalidates old input scope and rechecks exact membership", async () => {
    expect(await run("access", 6)).toMatchObject({ orgId: 6, automationAvailable: true });
    activeOrg = 9;
    await expect(run("access", 6)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(run("access", 9)).rejects.toMatchObject({ code: "FORBIDDEN" });
    membership = { orgId: 9, userId: 77, role: "org_admin" };
    expect(await run("access", 9)).toMatchObject({ orgId: 9, plan: "free", automationAvailable: false });
  });
  it.each(["updateSubscriber", "deleteSubscriber"] as const)("%s rejects a subscriber from another school before any mutation", async endpoint => {
    const caller = callers().newsletter;
    await expect(endpoint === "updateSubscriber" ? caller.updateSubscriber({ id: 92, isActive: false }) : caller.deleteSubscriber({ id: 92 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

const paidCases: Array<[string, any, boolean]> = [
  ["assigned Enterprise", { plan: "enterprise", status: "active", assignedByUserId: 1 }, true],
  ["Stripe Pro", { plan: "pro", status: "active", stripeSubscriptionId: "synthetic", currentPeriodEnd: future }, true],
  ["paid trial", { plan: "pro", status: "trialing", trialEndsAt: future, currentPeriodEnd: future }, true],
  ["scheduled cancellation paid-through", { plan: "enterprise", status: "active", stripeSubscriptionId: "synthetic", currentPeriodEnd: future, cancelAtPeriodEnd: true }, true],
  ["expired paid-through", { plan: "enterprise", status: "active", stripeSubscriptionId: "synthetic", currentPeriodEnd: past }, false],
  ["expired trial", { plan: "pro", status: "trialing", trialEndsAt: past }, false],
  ["unpaid", { plan: "enterprise", status: "unpaid", assignedByUserId: 1 }, false],
  ["past due raw Stripe", { plan: "enterprise", status: "active", rawStripeStatus: "past_due", assignedByUserId: 1 }, false],
  ["cancelled", { plan: "enterprise", status: "cancelled", assignedByUserId: 1 }, false],
  ["unknown paid provenance", { plan: "enterprise", status: "active" }, false],
  ["Builder", { plan: "builder", status: "active", assignedByUserId: 1 }, false],
  ["Free", { plan: "free", status: "active" }, false],
];
describe("actual automation availability uses authoritative current-school subscription", () => {
  it.each(paidCases)("%s preserves existing policy, without role-based unpaid bypass", async (_name, value, allowed) => {
    subscription = value;
    expect(marketingSchoolEntitlement(value, NOW).automationAvailable).toBe(allowed);
    expect(await run("availability", 6)).toEqual({ orgId: 6, available: allowed, requiredPlan: "pro" });
    identity.role = "site_owner"; membership = null;
    expect((await run("access", 6) as any).automationAvailable).toBe(allowed);
  });
  it("saveWorkflow rejects expired entitlement before resource reads, saves, scheduling or activation", async () => {
    subscription = { plan: "enterprise", status: "active", stripeSubscriptionId: "synthetic", currentPeriodEnd: past };
    await expect(callers().workflow.saveWorkflow({ name: "Offline denied test", triggerType: "course_enrolled", isActive: true, steps: [{ subject: "Test", htmlBody: "<p>Test</p>", delayMinutes: 0 }] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
