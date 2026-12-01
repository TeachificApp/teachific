import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ db: null as any, forbidden: () => { throw new Error("Unexpected external operation in isolated profile tests"); } }));
vi.mock("./db", () => ({ getDb: async () => state.db, getOrgById: state.forbidden, getOrgMember: state.forbidden, requireOrgAdmin: state.forbidden, getOrgIdForUserWithFallback: state.forbidden }));
vi.mock("./_core/email", () => ({ sendEmail: state.forbidden, sendEmailViaOrg: state.forbidden, buildPasswordResetEmail: state.forbidden }));
vi.mock("./lib/enrollmentEmail", () => ({ sendEnrollmentEmail: state.forbidden }));
vi.mock("./lib/customerSubscriptionBilling", () => ({ requireCustomerAdminScope: state.forbidden, loadCustomerBillingSnapshots: state.forbidden, scheduleCustomerCancellation: state.forbidden, findCustomerSubscriptionOwner: state.forbidden, getCustomerStripe: state.forbidden, assertCustomerBillingOwner: state.forbidden }));
vi.mock("./lib/customerAccountSubscriptions", () => ({ getCustomerAccountSubscriptions: state.forbidden }));
vi.mock("drizzle-orm", async original => ({
  ...await original<typeof import("drizzle-orm")>(),
  eq: (column: any, value: any) => ({ op: "eq", column, value }),
  and: (...clauses: any[]) => ({ op: "and", clauses }),
  isNull: (column: any) => ({ op: "null", column }),
  or: (...clauses: any[]) => ({ op: "or", clauses }),
}));

import { users, organizations, orgMembers, userActiveOrg, userActivityLogs } from "../drizzle/schema";
import { course360PaymentManualGrants, course360PaymentAppSubscriptions } from "./lib/course360PaymentTables";
import { getCourse360PrivateToolEnabled, getCourse360PrivateToolProfileAccess, getCourse360PrivateToolProfilePolicy, setCourse360PrivateToolProfileAccess } from "./lib/course360PrivateToolProfiles";
import { adminUserRouter } from "./routers/adminUserRouter";
import { COURSE360_PRIVATE_TOOL_PROFILE_SOURCE as source } from "../shared/course360PublicOffering";

function key(column: any) { return Object.keys(column.table).find(k => column.table[k] === column)!; }
function matches(predicate: any, row: any): boolean {
  if (!predicate) return true;
  if (predicate.op === "or") return predicate.clauses.some((clause: any) => matches(clause, row));
  if (predicate.op === "and") return predicate.clauses.every((clause: any) => matches(clause, row));
  if (predicate.op === "eq") return row[key(predicate.column)] === predicate.value;
  if (predicate.op === "null") return row[key(predicate.column)] === null;
  throw new Error("Unmodeled predicate: test must fail closed");
}
function fixture() {
  let rows = new Map<any, any[]>(), serial = Promise.resolve(), transactionId = 0;
  const log: any[] = [];
  const db: any = {
    log, auditFail: false, beforeTransaction: null as null | (() => void),
    seed(table: any, value: any[]) { rows.set(table, structuredClone(value)); },
    rows(table: any) { return rows.get(table) ?? []; },
    async transaction(fn: any) {
      const previous = serial; let release!: () => void;
      serial = new Promise(resolve => { release = resolve; }); await previous;
      const id = ++transactionId;
      try {
        db.beforeTransaction?.();
        const snapshot = new Map([...rows].map(([table, value]) => [table, structuredClone(value)]));
        try { return await fn(adapter(id)); } catch (error) { rows = snapshot; throw error; }
      } finally { release(); }
    },
  };
  function adapter(tx: number) {
    return {
      select(projection?: any) {
        let table: any, predicate: any, limit = Infinity, lock = false;
        const chain: any = {
          from(value: any) { table = value; return chain; }, where(value: any) { predicate = value; return chain; },
          limit(value: number) { limit = value; return chain; }, orderBy() { return chain; },
          for(mode: string) { expect(mode).toBe("update"); lock = true; return chain; },
          then(resolve: any, reject: any) {
            return Promise.resolve().then(() => {
              log.push({ action: "select", table, tx, lock, predicate });
              return db.rows(table).filter((row: any) => matches(predicate, row)).slice(0, limit).map((row: any) => projection ? Object.fromEntries(Object.entries(projection).map(([name, column]) => [name, row[key(column)]])) : structuredClone(row));
            }).then(resolve, reject);
          },
        }; return chain;
      },
      update(table: any) { return { set(patch: any) { return { async where(predicate: any) {
        expect(tx).toBeGreaterThan(0); log.push({ action: "update", table, tx, predicate });
        db.rows(table).filter((row: any) => matches(predicate, row)).forEach((row: any) => Object.assign(row, patch));
        return [{ affectedRows: 1 }];
      } }; } }; },
      insert(table: any) { return { async values(value: any) {
        expect(tx).toBeGreaterThan(0); log.push({ action: "insert", table, tx });
        if (table === userActivityLogs && db.auditFail) throw new Error("Audit unavailable");
        rows.set(table, [...db.rows(table), structuredClone(value)]); return [{ affectedRows: 1 }];
      } }; },
    };
  }
  Object.assign(db, adapter(0));
  db.seed(users, [{ id: 1, role: "site_admin" }, { id: 10, role: "member", studioAccess: "bundle", creatorAccess: "bundle" }, { id: 11, role: "member" }]);
  db.seed(organizations, [{ id: 7, name: "Selected School", isActive: true }, { id: 8, name: "Other School", isActive: true }]);
  db.seed(userActiveOrg, [{ userId: 1, orgId: 7 }]);
  db.seed(orgMembers, [{ id: 1, orgId: 7, userId: 10, role: "member", memberSubRole: "basic_member" }, { id: 2, orgId: 8, userId: 11, role: "org_admin" }]);
  db.seed(course360PaymentManualGrants, []); db.seed(userActivityLogs, []);
  return db;
}
function grant(patch = {}) { return { id: "old", orgId: 7, userId: 10, product: "studio", tier: "web", actorId: 1, source, revokedAt: null, expiresAt: null, ...patch }; }
const caller = (role = "site_owner", id = 1) => adminUserRouter.createCaller({ user: { id, role }, req: {}, res: {} } as any);
const mutate = (patch = {}) => caller().setProfileAppAccess({ userId: 10, orgId: 7, product: "studio", mode: "complimentary", ...patch } as any);

beforeEach(() => {
  state.db = fixture();
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network forbidden in profile tests"); }));
});
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

describe("reserved-source profile state independent of billing", () => {
  it("defaults false despite legacy flags, paid history and unrelated manual sources", async () => {
    state.db.seed(course360PaymentManualGrants, [grant({ source: "historical-reviewed" }), grant({ id: "desktop", tier: "desktop" }), grant({ id: "bundle", tier: "bundle" })]);
    state.db.seed(course360PaymentAppSubscriptions, [{ orgId: 7, userId: 10, product: "studio", tier: "bundle", rawStatus: "active" }]);
    expect(await caller().getProfileAppAccess({ userId: 10 })).toEqual({ orgId: 7, orgName: "Selected School", targetUserId: 10, studioEnabled: false, creatorWebEnabled: false, studioMode: "disabled", creatorWebMode: "disabled" });
    expect(await getCourse360PrivateToolEnabled(7, 10, "studio")).toBe(false);
  });
  it.each([
    { orgId: 8 }, { userId: 11 }, { product: "creator" }, { source: "support" }, { tier: "bundle" }, { tier: "desktop" },
    { revokedAt: new Date() }, { expiresAt: new Date(0) }, { expiresAt: new Date("invalid") },
  ])("does not initialize Studio from foreign, other-mode or noncurrent source %o", async patch => {
    state.db.seed(course360PaymentManualGrants, [grant(patch)]);
    expect(await getCourse360PrivateToolEnabled(7, 10, "studio")).toBe(false);
  });
  it("reads exact current grants with no Stripe account, customer, readiness or network", async () => {
    state.db.seed(course360PaymentManualGrants, [grant(), grant({ id: "creator", product: "creator", expiresAt: new Date(Date.now() + 60_000) })]);
    expect(await getCourse360PrivateToolEnabled(7, 10, "studio")).toBe(true);
    expect(await caller("member").getProfileAppAccess({ userId: 10, orgId: 7 })).toMatchObject({ studioEnabled: true, creatorWebEnabled: true });
    expect(state.db.log.every((entry: any) => entry.action === "select")).toBe(true);
  });
  it("fails closed when persistence is unavailable and rejects unsupported helper product", async () => {
    expect(await getCourse360PrivateToolEnabled(7, 10, "quiz_creator" as any)).toBe(false);
    state.db = null;
    await expect(getCourse360PrivateToolEnabled(7, 10, "studio")).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(caller().getProfileAppAccess({ userId: 10 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
});

describe("mounted adminUser procedure authorization and scope", () => {
  it.each(["org_admin", "org_super_admin", "member", "user", "admin", "platform_owner"])("rejects persisted %s despite a privileged session claim", async role => {
    state.db.rows(users)[0].role = role;
    await expect(caller().getProfileAppAccess({ userId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(mutate()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state.db.rows(course360PaymentManualGrants)).toEqual([]);
    expect(state.db.rows(userActivityLogs)).toEqual([]);
  });
  it("accepts persisted site_owner or site_admin even if stale session role is unprivileged", async () => {
    state.db.rows(users)[0].role = "site_owner";
    expect(await caller("member").getProfileAppAccess({ userId: 10 })).toMatchObject({ orgId: 7 });
    expect(await caller("member").setProfileAppAccess({ userId: 10, orgId: 7, product: "creator", mode: "complimentary" })).toMatchObject({ creatorWebEnabled: true, studioEnabled: false });
  });
  it("denies unauthenticated access and validates mandatory mutation orgId/product/boolean", async () => {
    const anonymous = adminUserRouter.createCaller({ user: null } as any);
    await expect(anonymous.getProfileAppAccess({ userId: 10 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    for (const patch of [{ orgId: undefined }, { orgId: -7 }, { userId: 1.5 }, { product: "quiz_creator" }, { mode: true }, { tier: "bundle" }]) await expect(mutate(patch)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(state.db.log).toEqual([]);
  });
  it("requires explicit active-school selection without first/primary/owner fallback", async () => {
    state.db.seed(userActiveOrg, []);
    await expect(mutate()).rejects.toMatchObject({ code: "FORBIDDEN" });
    state.db.seed(userActiveOrg, [{ userId: 1, orgId: 7 }]); state.db.rows(organizations)[0].isActive = false;
    await expect(mutate()).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("rejects stale requested school on query and mutation and exact-school target mismatch", async () => {
    await expect(caller().getProfileAppAccess({ userId: 10, orgId: 8 })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(mutate({ orgId: 8 })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(mutate({ userId: 11 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state.db.rows(userActivityLogs)).toEqual([]);
  });
  it.each(["role", "school", "membership", "inactive"])("re-reads %s after entering the owned transaction", async change => {
    state.db.beforeTransaction = () => {
      if (change === "role") state.db.rows(users)[0].role = "member";
      if (change === "school") state.db.rows(userActiveOrg)[0].orgId = 8;
      if (change === "membership") state.db.seed(orgMembers, []);
      if (change === "inactive") state.db.rows(organizations)[0].isActive = false;
    };
    await expect(mutate()).rejects.toBeDefined();
    expect(state.db.rows(course360PaymentManualGrants)).toEqual([]);
    expect(state.db.rows(userActivityLogs)).toEqual([]);
  });
});

describe("atomic scoped grants, revocation and audit", () => {
  it("creates fresh reserved Web grants, preserves all unrelated sources and never promotes a role", async () => {
    const preserved = [grant({ id: "historical", source: "support-approved" }), grant({ id: "other-school", orgId: 8 }), grant({ id: "other-user", userId: 11 }), grant({ id: "other-tool", product: "creator" }), grant({ id: "desktop", tier: "desktop" })];
    state.db.seed(course360PaymentManualGrants, preserved);
    const originalUsers = structuredClone(state.db.rows(users)), originalMembers = structuredClone(state.db.rows(orgMembers));
    expect(await mutate()).toMatchObject({ studioEnabled: true, creatorWebEnabled: true });
    const created = state.db.rows(course360PaymentManualGrants).find((row: any) => !preserved.some(p => p.id === row.id));
    expect(created).toMatchObject({ orgId: 7, userId: 10, product: "studio", tier: "web", source, actorId: 1, revokedAt: null, expiresAt: null });
    expect(state.db.rows(course360PaymentManualGrants).slice(0, preserved.length)).toEqual(preserved);
    expect(state.db.rows(users)).toEqual(originalUsers); expect(state.db.rows(orgMembers)).toEqual(originalMembers);
    const audit = state.db.rows(userActivityLogs)[0];
    expect(audit).toMatchObject({ userId: 1, eventType: "course360_private_tool_profile_access", metadata: { actorId: 1, orgId: 7, targetUserId: 10, product: "studio", source, mode: "complimentary", grantId: created.id, before: { studioEnabled: false }, after: { studioEnabled: true } } });
    const writes = state.db.log.filter((entry: any) => entry.action !== "select");
    expect(new Set(writes.map((entry: any) => entry.tx)).size).toBe(1);
    expect(writes.every((entry: any) => [course360PaymentManualGrants, userActivityLogs].includes(entry.table))).toBe(true);
    for (const table of [users, userActiveOrg, organizations, orgMembers, course360PaymentManualGrants]) expect(state.db.log.some((entry: any) => entry.table === table && entry.tx > 0 && entry.lock)).toBe(true);
  });
  it("turning off revokes only reserved Web rows and preserves paid/manual/other-school/other-tool history", async () => {
    const values = [grant(), grant({ id: "already-revoked", revokedAt: new Date(0) }), grant({ id: "expired", expiresAt: new Date(0) }), grant({ id: "legacy", source: "platform-admin" }), grant({ id: "creator", product: "creator" }), grant({ id: "other", orgId: 8 }), grant({ id: "desktop", tier: "desktop" })];
    state.db.seed(course360PaymentManualGrants, values);
    expect(await mutate({ mode: "disabled" })).toMatchObject({ studioEnabled: false, creatorWebEnabled: true });
    const result = state.db.rows(course360PaymentManualGrants);
    expect(result).toHaveLength(values.length); expect(result[0].revokedAt).toBeInstanceOf(Date); expect(result[2].revokedAt).toBeInstanceOf(Date);
    for (const index of [1, 3, 4, 5, 6]) expect(result[index]).toEqual(values[index]);
    expect(await getCourse360PrivateToolEnabled(7, 10, "studio")).toBe(false);
  });
  it("same-mode requests are state-idempotent but every accepted save is audited", async () => {
    await mutate(); const first = structuredClone(state.db.rows(course360PaymentManualGrants));
    await mutate();
    expect(state.db.rows(course360PaymentManualGrants)).toEqual(first);
    expect(state.db.rows(userActivityLogs)).toHaveLength(2);
    expect(state.db.rows(userActivityLogs)[1].metadata).toMatchObject({ changed: false, grantId: first[0].id });
    await mutate({ mode: "disabled" }); await mutate();
    const rows = state.db.rows(course360PaymentManualGrants);
    expect(rows).toHaveLength(2); expect(rows[0].revokedAt).toBeInstanceOf(Date); expect(rows[1].id).not.toBe(first[0].id);
  });
  it("rolls back grant insert and revocation if audit append fails", async () => {
    state.db.seed(course360PaymentManualGrants, [grant({ expiresAt: new Date(0) })]); state.db.auditFail = true;
    await expect(mutate()).rejects.toThrow("Audit unavailable");
    expect(state.db.rows(course360PaymentManualGrants)).toEqual([grant({ expiresAt: new Date(0) })]); expect(state.db.rows(userActivityLogs)).toEqual([]);
    await expect(mutate({ mode: "disabled" })).rejects.toThrow("Audit unavailable");
    expect(state.db.rows(course360PaymentManualGrants)).toEqual([grant({ expiresAt: new Date(0) })]);
  });
  it("serializes concurrent profile writers through locked identities and keeps both tool settings", async () => {
    await Promise.all([mutate(), mutate({ product: "creator" })]);
    expect(await getCourse360PrivateToolProfileAccess(1, 10)).toMatchObject({ studioEnabled: true, creatorWebEnabled: true });
    await Promise.all([mutate({ mode: "disabled" }), mutate({ mode: "complimentary" })]);
    expect(await getCourse360PrivateToolEnabled(7, 10, "studio")).toBe(true);
    expect(state.db.rows(course360PaymentManualGrants).filter((row: any) => row.product === "studio" && row.revokedAt === null)).toHaveLength(1);
  });
  it("validates helper IDs and boolean even outside the router", async () => {
    await expect(getCourse360PrivateToolProfileAccess(1, 0)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(setCourse360PrivateToolProfileAccess(1, 10, undefined as any, "studio", "complimentary")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(setCourse360PrivateToolProfileAccess(1, 10, 7, "studio", true as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});


describe("complimentary versus payment-required profile approval", () => {
  const paymentSource = `${source}:payment-required`;
  it("payment approval turns on the profile switch but never complimentary activation", async () => {
    const result = await mutate({ mode: "payment_required" });
    expect(result).toMatchObject({ studioEnabled: true, studioMode: "payment_required", creatorWebEnabled: false, creatorWebMode: "disabled" });
    expect(await getCourse360PrivateToolProfilePolicy(7, 10, "studio")).toBe("payment_required");
    expect(await getCourse360PrivateToolEnabled(7, 10, "studio")).toBe(false);
    expect(state.db.rows(course360PaymentManualGrants)[0]).toMatchObject({ source: paymentSource, tier: "web", reason: expect.stringContaining("approval alone does not activate") });
    expect(state.db.rows(userActivityLogs)[0].metadata).toMatchObject({ mode: "payment_required", source: paymentSource, changed: true });
  });
  it("paid history does not create payment approval or initialize either switch", async () => {
    state.db.seed(course360PaymentAppSubscriptions, [{ orgId: 7, userId: 10, product: "creator", tier: "web", rawStatus: "active", currentPeriodEnd: new Date(Date.now() + 60_000) }]);
    expect(await getCourse360PrivateToolProfilePolicy(7, 10, "creator")).toBe("disabled");
    expect(await caller().getProfileAppAccess({ userId: 10 })).toMatchObject({ studioMode: "disabled", creatorWebMode: "disabled", studioEnabled: false, creatorWebEnabled: false });
  });
  it("payment approval is exact-scope/current/Web-only; source prefixes are not trusted", async () => {
    for (const patch of [{ orgId: 8 }, { userId: 11 }, { product: "creator" }, { tier: "desktop" }, { tier: "bundle" }, { revokedAt: new Date() }, { expiresAt: new Date(0) }, { source: `${paymentSource}:unapproved` }]) {
      state.db.seed(course360PaymentManualGrants, [grant({ source: paymentSource, ...patch })]);
      expect(await getCourse360PrivateToolProfilePolicy(7, 10, "studio")).toBe("disabled");
    }
  });
  it("mode transitions revoke only both exact reserved families and create fresh rows without reviving history", async () => {
    const preserved = [grant({ id: "unrelated", source: `${source}:future` }), grant({ id: "legacy", source: "platform-admin" }), grant({ id: "other-school", source: paymentSource, orgId: 8 }), grant({ id: "desktop", source: paymentSource, tier: "desktop" }), grant({ id: "other-user", userId: 11 }), grant({ id: "creator", source: paymentSource, product: "creator" })];
    state.db.seed(course360PaymentManualGrants, preserved);
    await mutate(); const complimentaryId = state.db.rows(course360PaymentManualGrants).at(-1).id;
    await mutate({ mode: "payment_required" }); const paymentId = state.db.rows(course360PaymentManualGrants).at(-1).id;
    expect(paymentId).not.toBe(complimentaryId);
    expect(state.db.rows(course360PaymentManualGrants).find((row: any) => row.id === complimentaryId).revokedAt).toBeInstanceOf(Date);
    expect(await getCourse360PrivateToolEnabled(7, 10, "studio")).toBe(false);
    await mutate();
    expect(state.db.rows(course360PaymentManualGrants).find((row: any) => row.id === paymentId).revokedAt).toBeInstanceOf(Date);
    expect(await getCourse360PrivateToolEnabled(7, 10, "studio")).toBe(true);
    await mutate({ mode: "disabled" });
    expect(await getCourse360PrivateToolProfilePolicy(7, 10, "studio")).toBe("disabled");
    expect(state.db.rows(course360PaymentManualGrants).slice(0, preserved.length)).toEqual(preserved);
    expect(state.db.rows(course360PaymentManualGrants).filter((row: any) => row.orgId === 7 && row.userId === 10 && row.product === "studio" && row.tier === "web" && [source, paymentSource].includes(row.source) && row.revokedAt === null)).toHaveLength(0);
  });
  it("payment-required wins conflicting sources, and a same-mode save repairs duplicates", async () => {
    state.db.seed(course360PaymentManualGrants, [grant(), grant({ id: "payment", source: paymentSource })]);
    expect(await getCourse360PrivateToolProfilePolicy(7, 10, "studio")).toBe("payment_required");
    expect(await getCourse360PrivateToolEnabled(7, 10, "studio")).toBe(false);
    await mutate({ mode: "payment_required" });
    const current = state.db.rows(course360PaymentManualGrants).filter((row: any) => row.revokedAt === null);
    expect(current).toHaveLength(1); expect(current[0].source).toBe(paymentSource); expect(current[0].id).not.toBe("payment");
  });
  it("duplicate payment-required and disabled requests preserve grant state but retain separate audit events", async () => {
    await mutate({ mode: "payment_required" }); const first = structuredClone(state.db.rows(course360PaymentManualGrants));
    await mutate({ mode: "payment_required" });
    expect(state.db.rows(course360PaymentManualGrants)).toEqual(first);
    expect(state.db.rows(userActivityLogs).at(-1).metadata.changed).toBe(false);
    await mutate({ mode: "disabled" }); const disabled = structuredClone(state.db.rows(course360PaymentManualGrants));
    await mutate({ mode: "disabled" }); expect(state.db.rows(course360PaymentManualGrants)).toEqual(disabled);
    expect(state.db.rows(userActivityLogs)).toHaveLength(4); expect(state.db.rows(userActivityLogs).at(-1).metadata.changed).toBe(false);
  });
  it("audit failure rolls back a payment-to-complimentary transition and disabled payment approval", async () => {
    state.db.seed(course360PaymentManualGrants, [grant({ source: paymentSource })]); state.db.auditFail = true;
    await expect(mutate()).rejects.toThrow("Audit unavailable");
    expect(state.db.rows(course360PaymentManualGrants)).toEqual([grant({ source: paymentSource })]);
    await expect(mutate({ mode: "disabled" })).rejects.toThrow("Audit unavailable");
    expect(await getCourse360PrivateToolProfilePolicy(7, 10, "studio")).toBe("payment_required");
    expect(state.db.rows(userActivityLogs)).toEqual([]);
  });
  it("rejects untrusted actor/source/tier and old enabled fields rather than accepting payment claims", async () => {
    for (const patch of [{ actorId: 1 }, { source: paymentSource }, { tier: "web" }, { enabled: true }, { paid: true }, { mode: "paid" }]) await expect(mutate(patch)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(state.db.log).toEqual([]);
  });
});
