import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { COURSE360_LAUNCH_READINESS_REQUIRED, course360LaunchLiveness, course360LaunchReadinessHandler, course360LaunchReleaseIdentity, inspectCourse360LaunchReadiness } from "./lib/course360LaunchReadiness";
import { probeCourse360LaunchSchema } from "./lib/course360LaunchReadinessSchema";
import { course360AuthState } from "./lib/course360LaunchAuthTables";
const revision = "a".repeat(40);
const good = () => Object.fromEntries(COURSE360_LAUNCH_READINESS_REQUIRED.map(name => [name, vi.fn(async () => true)]));
function response() { const res: any = { code: 200, body: null, headers: {}, setHeader: vi.fn((key, value) => { res.headers[key] = value; }), status: vi.fn(value => { res.code = value; return res; }), json: vi.fn(value => { res.body = value; return res; }) }; return res; }
describe("Course360 launch read-only readiness", () => {
  it("keeps liveness distinct from paid readiness, no dependency calls or release guesses", () => {
    expect(course360LaunchLiveness({}, 0)).toMatchObject({ status: "ok", commercialReadiness: "not_asserted", release: { sourceRevision: null, schemaContract: "0110", artifactVerified: false } });
    expect(course360LaunchReleaseIdentity({ COURSE360_RELEASE_REVISION: "private-provider-error" }).sourceRevision).toBeNull();
    expect(course360LaunchReleaseIdentity({ RAILWAY_GIT_COMMIT_SHA: revision }).sourceRevision).toBe(revision);
    expect(course360LaunchReleaseIdentity({ COURSE360_RELEASE_REVISION: "invalid", RAILWAY_GIT_COMMIT_SHA: revision }).sourceRevision).toBeNull();
  });
  it("reports current required dependencies without falsely certifying delivery, backup or launch", async () => {
    const probes = good(); const result = await inspectCourse360LaunchReadiness({ env: { COURSE360_RELEASE_REVISION: revision }, now: () => 0, probes });
    expect(result.ready).toBe(true); expect(result.launchApproved).toBe(false); expect(result.validUntil).toBe("1970-01-01T00:00:30.000Z");
    expect(result.evidence).toEqual({ backupRestore: "unverified", deployedAcceptance: "unverified", emailDelivery: "unverified", perSchoolMerchantDelivery: "unverified", workerExecution: "unverified" });
    for (const probe of Object.values(probes)) expect(probe).toHaveBeenCalledOnce();
  });
  it.each(COURSE360_LAUNCH_READINESS_REQUIRED)("fails closed and redacts raw failure for %s", async name => {
    const probes = good(); probes[name] = vi.fn(async () => { throw new Error("sk_live_PRIVATE SQL mailbox token"); });
    const result = await inspectCourse360LaunchReadiness({ env: { COURSE360_RELEASE_REVISION: revision }, probes });
    expect(result.ready).toBe(false); expect(result.checks[name].state).toBe("blocked"); expect(JSON.stringify(result)).not.toMatch(/PRIVATE|mailbox|token|SQL/);
  });
  it("requires an immutable release identity even when checks pass", async () => { expect((await inspectCourse360LaunchReadiness({ env: {}, probes: good() })).ready).toBe(false); });
  it("missing probes are unknown, not silently skipped", async () => { const result = await inspectCourse360LaunchReadiness({ env: {}, probes: {} }); expect(result.ready).toBe(false); expect(Object.values(result.checks).every(check => check.state === "unknown")).toBe(true); });
  it("bounds stalled dependency checks", async () => { const probes = good(); probes.database = () => new Promise(() => {}); const result = await inspectCourse360LaunchReadiness({ probes, timeoutMs: 2 }); expect(result.checks.database.state).toBe("blocked"); });
  it.each([false, "throw"])("denies before probing and disables shared caching: %s", async authorization => {
    const inspect = vi.fn(); const res = response(); const handler = course360LaunchReadinessHandler({ authorize: async () => { if (authorization === "throw") throw new Error("private"); return false; }, inspect });
    await handler({} as any, res); expect(res.code).toBe(403); expect(inspect).not.toHaveBeenCalled(); expect(res.headers["Cache-Control"]).toBe("no-store"); expect(res.body).toEqual({ error: "platform_operator_required" });
  });
  it("coalesces simultaneous operator inspections and returns 503 when blocked", async () => {
    const inspect = vi.fn(async () => inspectCourse360LaunchReadiness({ env: {}, probes: good() })); const handler = course360LaunchReadinessHandler({ authorize: async () => true, inspect }); const a = response(), b = response();
    await Promise.all([handler({} as any, a), handler({} as any, b)]); expect(inspect).toHaveBeenCalledOnce(); expect(a.code).toBe(503); expect(b.code).toBe(503);
    await handler({} as any, a); expect(inspect).toHaveBeenCalledTimes(2);
  });
  it("preserves exact legacy health and mounts before fallthrough with no schedule creation", () => {
    const source = readFileSync(new URL("./_core/index.ts", import.meta.url), "utf8");
    expect(source).toContain('res.json({ status: "ok", timestamp: new Date().toISOString(), paymentBootstrap: getCourse360PaymentBootstrapStatus() });');
    expect(source.indexOf('app.get("/api/ready/course360-release"')).toBeLessThan(source.indexOf("serveStatic(app)"));
    expect(source).toContain('app.post("/api/scheduled/scorm-extract", course360LaunchReadinessScormExtract)');
    expect(source).toContain('app.post("/api/scheduled/scorm-health-check", course360LaunchReadinessScormHealth)');
    expect(source).toContain("app.use(course360SchoolStripeWebhookRouter)");
  });
});
describe("Course360 launch schema LIMIT-zero contract", () => {
  function dbFixture(engine = "InnoDB", collationName = "utf8mb4_bin", indexName = "PRIMARY") {
    const limit = vi.fn(async () => []), from = vi.fn(() => ({ limit }));
    const db = { select: vi.fn(() => ({ from })), execute: vi.fn().mockResolvedValueOnce([[{ tableName: "course360_auth_state", engine, collationName }]]).mockResolvedValueOnce([[{ tableName: "course360_auth_state", indexName, nonUnique: 0 }]]) };
    return { db, limit, from };
  }
  it("verifies columns/engine/index with no customer rows or writes", async () => { const { db, limit } = dbFixture(); expect(await probeCourse360LaunchSchema(db as any, { tables: [course360AuthState], binaryIdentity: true, indexes: { course360_auth_state: ["PRIMARY"] } })).toBe(true); expect(limit).toHaveBeenCalledWith(0); expect(db.execute).toHaveBeenCalledTimes(2); expect(db).not.toHaveProperty("update"); });
  it.each([["MyISAM", "utf8mb4_bin", "PRIMARY"], ["InnoDB", "utf8mb4_general_ci", "PRIMARY"], ["InnoDB", "utf8mb4_bin", "other"]])("rejects incompatible engine/collation/index %s %s %s", async (engine, collation, index) => { const { db } = dbFixture(engine, collation, index); expect(await probeCourse360LaunchSchema(db as any, { tables: [course360AuthState], binaryIdentity: true, indexes: { course360_auth_state: ["PRIMARY"] } })).toBe(false); });
  it("missing DB/table fails closed without DDL", async () => { expect(await probeCourse360LaunchSchema(null, { tables: [course360AuthState] })).toBe(false); const { db } = dbFixture(); db.select.mockImplementation(() => { throw new Error("unknown table"); }); await expect(probeCourse360LaunchSchema(db as any, { tables: [course360AuthState] })).rejects.toThrow("unknown table"); });
  it.each([{ columnName: "wrong", prefixLength: null, nonUnique: 0 }, { columnName: "user_id", prefixLength: 8, nonUnique: 0 }, { columnName: "user_id", prefixLength: null, nonUnique: 1 }])("rejects same-named but malformed exact identity indexes: %j", async patch => {
    const { db } = dbFixture(); db.execute = vi.fn().mockResolvedValueOnce([[{ tableName: "course360_auth_state", engine: "InnoDB", collationName: "utf8mb4_bin" }]]).mockResolvedValueOnce([[{ tableName: "course360_auth_state", indexName: "PRIMARY", sequenceNumber: 1, ...patch }]]);
    expect(await probeCourse360LaunchSchema(db as any, { tables: [course360AuthState], indexes: { course360_auth_state: ["PRIMARY"] }, indexColumns: { course360_auth_state: { PRIMARY: ["user_id"] } } })).toBe(false);
  });
  it("accepts exact full-column unique identity index", async () => {
    const { db } = dbFixture(); db.execute = vi.fn().mockResolvedValueOnce([[{ tableName: "course360_auth_state", engine: "InnoDB", collationName: "utf8mb4_bin" }]]).mockResolvedValueOnce([[{ tableName: "course360_auth_state", indexName: "PRIMARY", sequenceNumber: 1, columnName: "user_id", prefixLength: null, nonUnique: 0 }]]);
    expect(await probeCourse360LaunchSchema(db as any, { tables: [course360AuthState], indexes: { course360_auth_state: ["PRIMARY"] }, indexColumns: { course360_auth_state: { PRIMARY: ["user_id"] } } })).toBe(true);
  });
});
