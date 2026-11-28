import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ user: null as any, actor: { id: 7, role: "site_admin" } as any, dbAvailable: true, paymentState: "ready", schoolReady: true, packageReady: true, emailReady: true, gatewayReady: true, schemaReady: true }));
const calls = vi.hoisted(() => ({ context: vi.fn(), select: vi.fn(), schema: vi.fn(), refresh: vi.fn(), school: vi.fn(), package: vi.fn() }));
vi.mock("./_core/context", () => ({ createContext: async () => { calls.context(); return { user: state.user }; } }));
vi.mock("./db", () => ({ getDb: async () => state.dbAvailable ? { select: () => { calls.select(); return { from: () => ({ where: () => ({ limit: async () => state.actor ? [state.actor] : [] }) }) }; }, execute: async () => [[{ ok: 1 }]] } : null }));
vi.mock("./lib/course360PaymentBootstrap", () => ({ refreshCourse360LaunchReadinessPaymentBootstrap: async () => { calls.refresh(); }, getCourse360PaymentBootstrapStatus: () => ({ state: state.paymentState }) }));
vi.mock("./lib/course360LaunchReadinessSchema", () => ({ probeCourse360LaunchSchema: async (_db, contract) => { calls.schema(contract); return state.schemaReady; } }));
vi.mock("./lib/course360LaunchOnboardingCatalog", () => ({ getCourse360LaunchOnboardingSchoolReadiness: async () => { calls.school(); return { ready: state.schoolReady }; } }));
vi.mock("./lib/course360CrossToolCatalog", () => ({ getCourse360CrossToolCatalog: async () => { calls.package(); return { ready: state.packageReady }; } }));
vi.mock("./lib/course360CrossToolOnboardingReadiness", () => ({ isCourse360LaunchOnboardingConfigured: () => state.emailReady }));
vi.mock("./lib/course360LaunchSchoolCommerce", () => ({ getCourse360LaunchSchoolCommerceReadiness: () => ({ ready: state.gatewayReady }) }));
vi.mock("./lib/course360HostedCheckout", async () => { const { mysqlTable, varchar } = await import("drizzle-orm/mysql-core"); return { course360HostedCheckoutPurchases: mysqlTable("course360_hosted_checkout_purchases", { id: varchar("id", { length: 64 }) }) }; });
import { getTableName } from "drizzle-orm";
import { configuredCourse360LaunchReadinessHandler, inspectConfiguredCourse360LaunchReadiness, resolveCourse360LaunchReadinessOperator } from "./lib/course360LaunchReadinessRuntime";
function response() { const res: any = { code: 200, body: null, setHeader: vi.fn(), status: vi.fn(code => { res.code = code; return res; }), json: vi.fn(body => { res.body = body; return res; }) }; return res; }
beforeEach(() => { Object.assign(state, { user: { id: 7, role: "site_admin" }, actor: { id: 7, role: "site_admin" }, dbAvailable: true, paymentState: "ready", schoolReady: true, packageReady: true, emailReady: true, gatewayReady: true, schemaReady: true }); vi.clearAllMocks(); vi.stubEnv("COURSE360_RELEASE_REVISION", "b".repeat(40)); });
describe("actual guarded readiness runtime", () => {
  it.each([null, { id: 7, role: "org_super_admin" }, { id: -1, role: "site_admin", isCron: true }, { id: 7, role: "site_admin", impersonatedBy: "operator" }])("rejects nonplatform, cron and impersonated identity %j", async user => { state.user = user; expect(await resolveCourse360LaunchReadinessOperator({} as any)).toBeNull(); expect(calls.select).not.toHaveBeenCalled(); });
  it("rechecks persisted platform role, not browser/session role alone", async () => { state.actor.role = "member"; expect(await resolveCourse360LaunchReadinessOperator({} as any)).toBeNull(); state.actor.role = "site_owner"; expect(await resolveCourse360LaunchReadinessOperator({} as any)).toBe(7); });
  it("denies inspection before all provider/schema probes for unauthorized identity", async () => { state.user = { id: 7, role: "member" }; const res = response(); await configuredCourse360LaunchReadinessHandler({} as any, res); expect(res.code).toBe(403); expect(calls.refresh).not.toHaveBeenCalled(); expect(calls.schema).not.toHaveBeenCalled(); });
  it("actual readiness calls retained read-only catalog and payment verifiers and all five auth tables", async () => {
    const result = await inspectConfiguredCourse360LaunchReadiness(); expect(result.ready).toBe(true); expect(calls.refresh).toHaveBeenCalledOnce(); expect(calls.school).toHaveBeenCalledOnce(); expect(calls.package).toHaveBeenCalledOnce();
    const contracts = calls.schema.mock.calls.map(([contract]) => contract); const auth = contracts.find(contract => contract.tables.some(table => getTableName(table) === "course360_auth_state")); expect(auth.tables.map(getTableName).sort()).toEqual(["course360_auth_events", "course360_auth_limits", "course360_auth_sessions", "course360_auth_state", "course360_auth_tokens"]);
    expect(contracts).toHaveLength(6); expect(result.evidence.deployedAcceptance).toBe("unverified");
  });
  it.each(["paymentState", "schoolReady", "packageReady", "emailReady", "gatewayReady", "schemaReady"])("fail-closed when current dependency is unavailable: %s", async key => { (state as any)[key] = key === "paymentState" ? "blocked" : false; const res = response(); await configuredCourse360LaunchReadinessHandler({} as any, res); expect(res.code).toBe(503); expect(res.body.ready).toBe(false); });
});
