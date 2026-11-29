import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
const m = vi.hoisted(() => ({ db: null as any, remote: [] as any[], remoteRead: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => m.db, isPlatformAdmin: (role: string) => ["site_owner", "site_admin"].includes(role) }));
vi.mock("./teachable", () => ({ createTeachableClient: () => ({ getAllUsers: async () => { await m.remoteRead(); return m.remote; } }) }));
vi.mock("./kajabi", () => ({ createKajabiClient: () => ({ getAllMembers: async () => { await m.remoteRead(); return m.remote; } }) }));
vi.mock("./stripePlans", () => ({ getStripe: () => { throw new Error("No provider calls authorized"); }, getPlatformStripeSecretKey: () => "", getPlatformStripePublishableKey: () => "", STRIPE_PRICE_IDS: {}, PLAN_LIMITS: {}, getPlatformPaymentReadiness: () => ({ ready: false }) }));
import { users, organizations, orgMembers, orgMergeLogs, teachableIntegrations, kajabiIntegrations, thinkificIntegrations, orgSubscriptions, orgLimitOverrides, magicLinkTokens } from "../drizzle/schema";
import { course360AuthState, course360AuthSessions } from "./lib/course360LaunchAuthTables";
import { course360PaymentOwnerClaims as claims } from "./lib/course360PaymentTables";
import { platformImportRouter } from "./routers/platformImportRouter";
import { orgMergeRouter } from "./routers/orgMergeRouter";
import { stripeRouter } from "./stripeRouter";
import { configureCourse360PaymentLedger } from "./lib/course360PaymentLedger";
import * as boundary from "./lib/course360LaunchContinuationIdentityWriters";
import * as auth from "./lib/course360LaunchAuth";
import { course360LaunchTenantFunction } from "./course360LaunchTenantTestHarness";
import { course360LaunchContinuationIdentityTestDb } from "./course360LaunchContinuationIdentityTestDb";
const context = (id = 1, role = "site_owner") => ({ user: { id, role }, req: { headers: {} }, res: {} }) as any;
const user = (id: number) => m.db.rows(users).find((row: any) => row.id === id);
const merge = (role = "site_owner") => orgMergeRouter.createCaller(context(1, role)).execute({ sourceOrgId: 10, targetOrgId: 30, confirmSourceOrgName: "Source" });
const claim = () => stripeRouter.createCaller(context(8, "user")).claimPaidSchool({ claimId: "12345678-1234-4234-8234-123456789012" });
const imported = (provider: "thinkific" | "teachable" | "kajabi") => platformImportRouter.createCaller(context(1, "org_admin"))[provider].syncUsers({ orgId: 10 });
beforeEach(() => {
  m.db = course360LaunchContinuationIdentityTestDb(); m.remoteRead.mockReset(); m.remoteRead.mockResolvedValue(undefined);
  m.db.seed(users, [{ id: 1, role: "site_owner", email: "actor@example.invalid", openId: "actor" }, { id: 8, role: "user", email: "member@example.invalid", openId: "member", emailVerified: true, resetToken: "preserved" }, { id: 9, role: "user", email: "other@example.invalid", openId: "other" }]);
  m.db.seed(organizations, [{ id: 10, ownerId: 1, isActive: true, name: "Source", slug: "source" }, { id: 30, ownerId: 1, isActive: true, name: "Target", slug: "target" }]);
  m.db.seed(orgMembers, [{ id: 1, orgId: 10, userId: 1, role: "org_admin" }, { id: 2, orgId: 10, userId: 8, role: "member" }]);
  for (const table of [teachableIntegrations, kajabiIntegrations, thinkificIntegrations]) m.db.seed(table, [{ id: 1, orgId: 10, apiKey: "synthetic-not-a-credential", subdomain: "synthetic" }]);
  m.remote = [{ id: 44, email: "new@example.invalid", name: "New", first_name: "New", last_name: "Person" }];
  vi.stubGlobal("fetch", vi.fn(async () => { await m.remoteRead(); return { ok: true, status: 200, json: async () => ({ items: m.remote, meta: { pagination: { next_page: null } } }) }; }));
  configureCourse360PaymentLedger({ getDb: async () => m.db, accountId: "acct_synthetic", livemode: false });
});
describe("mounted import identity writers", () => {
  for (const provider of ["thinkific", "teachable", "kajabi"] as const) {
    it(`${provider}: atomically imports new ordinary unverified identity and repeats without upgrading`, async () => {
      expect(await imported(provider)).toMatchObject({ imported: 1, skipped: 0, errors: 0 });
      const created = m.db.rows(users).find((row: any) => row.openId === boundary.course360LaunchContinuationImportKey(provider, 10, 44));
      expect(created).toMatchObject({ role: "member", emailVerified: false, email: "new@example.invalid" });
      const member = m.db.rows(orgMembers).find((row: any) => row.userId === created.id); member.role = "org_admin";
      expect(await imported(provider)).toMatchObject({ imported: 0, skipped: 1, errors: 0 });
      expect(m.db.rows(orgMembers).find((row: any) => row.userId === created.id).role).toBe("org_admin");
      expect(user(8).resetToken).toBe("preserved");
    });
    it(`${provider}: email collision never attaches an existing account`, async () => {
      m.remote[0].email = "member@example.invalid"; m.db.rows(orgMembers).splice(1, 1);
      expect(await imported(provider)).toMatchObject({ imported: 0, errors: 1 });
      expect(m.db.rows(orgMembers).some((row: any) => row.userId === 8)).toBe(false); expect(user(8).resetToken).toBe("preserved");
    });
    it(`${provider}: provider replay never restores a removed membership`, async () => {
      await imported(provider); const target = m.db.rows(users).find((row: any) => row.email === "new@example.invalid");
      await m.db.delete(orgMembers).where(eq(orgMembers.userId, target.id));
      expect(await imported(provider)).toMatchObject({ imported: 0, errors: 1 });
      expect(m.db.rows(orgMembers).some((row: any) => row.userId === target.id)).toBe(false);
    });
    it(`${provider}: actor demotion during remote fetch is rejected under writer locks`, async () => {
      m.remoteRead.mockImplementation(async () => { user(1).role = "user"; m.db.rows(orgMembers)[0].role = "member"; });
      expect(await imported(provider)).toMatchObject({ imported: 0, errors: 1 }); expect(m.db.rows(users)).toHaveLength(3);
    });
    it(`${provider}: membership write failure rolls new identity back`, async () => {
      m.db.fail((op: string, table: string) => { if (op === "insert" && table === "org_members") throw new Error("Synthetic insertion failure"); });
      expect(await imported(provider)).toMatchObject({ imported: 0, errors: 1 }); expect(m.db.rows(users)).toHaveLength(3);
    });
    it(`${provider}: foreign exact school denied before remote fetch`, async () => {
      user(1).role = "user";
      await expect(platformImportRouter.createCaller(context(1, "org_admin"))[provider].syncUsers({ orgId: 30 })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(m.remoteRead).not.toHaveBeenCalled();
    });
  }
  it("retains uniquely scoped legacy imported identity without email proof or credential changes", async () => {
    user(8).openId = "teachable_44_1700000000"; user(8).loginMethod = "teachable_import"; m.remote[0].email = "changed@example.invalid";
    expect(await imported("teachable")).toMatchObject({ imported: 0, skipped: 1, errors: 0 });
    expect(user(8)).toMatchObject({ email: "member@example.invalid", resetToken: "preserved", role: "user" });
  });
  it("legacy removed identity cannot be recreated with a provider's changed email", async () => {
    user(8).openId = "teachable_44_1700000000"; m.db.rows(orgMembers).splice(1, 1);
    expect(await imported("teachable")).toMatchObject({ imported: 0, errors: 1 }); expect(m.db.rows(users)).toHaveLength(3);
  });
  it("membership removed between discovery and identity lock is not restored", async () => {
    user(8).openId = "teachable_44_1700000000"; user(8).loginMethod = "teachable_import";
    m.db.beforeTransaction(() => { m.db.rows(orgMembers).splice(1, 1); });
    await expect(boundary.course360LaunchContinuationImportUser(m.db, { actorId: 1, orgId: 10, provider: "teachable", externalId: 44, email: "changed@example.invalid", name: "Changed" })).rejects.toThrow("membership was removed");
    expect(m.db.rows(orgMembers)).toHaveLength(1); expect(user(8).resetToken).toBe("preserved");
  });
  it("concurrent first import cannot duplicate user or membership and retry uses exact persisted binding", async () => {
    const input = { actorId: 1, orgId: 10, provider: "teachable" as const, externalId: 44, email: "new@example.invalid", name: "New" };
    const results = await Promise.allSettled([boundary.course360LaunchContinuationImportUser(m.db, input), boundary.course360LaunchContinuationImportUser(m.db, input)]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    const target = m.db.rows(users).filter((row: any) => row.email === input.email); expect(target).toHaveLength(1);
    expect(m.db.rows(orgMembers).filter((row: any) => row.userId === target[0].id)).toHaveLength(1);
    expect(await boundary.course360LaunchContinuationImportUser(m.db, input)).toEqual({ userId: target[0].id, created: false });
  });
});
describe("mounted merge current authority and rollback", () => {
  it("moves scoped members/content once and retains target duplicate's current role", async () => {
    m.db.rows(orgMembers).push({ id: 3, orgId: 30, userId: 8, role: "org_admin" });
    m.db.seedRaw("content_folders", [{ id: 4, orgId: 10 }, { id: 5, orgId: 40 }]);
    const result = await merge(); expect(result.sourceOrgDeactivated).toBe(true);
    expect(m.db.rows(orgMembers).find((row: any) => row.id === 3).role).toBe("org_admin");
    expect(m.db.rawRows("content_folders")).toEqual([{ id: 4, orgId: 30 }, { id: 5, orgId: 40 }]);
    expect(m.db.rows(orgMergeLogs)[0].status).toBe("completed"); expect(user(8).resetToken).toBe("preserved");
  });
  it.each(["actor demotion", "target owner elevation", "new membership", "owner changed", "deactivation"])("rejects %s committed while waiting without partial transfer", async race => {
    if (race === "target owner elevation") user(1).role = "site_admin";
    m.db.beforeTransaction(() => {
      if (race === "actor demotion") user(1).role = "user";
      if (race === "target owner elevation") user(8).role = "site_owner";
      if (race === "new membership") m.db.rows(orgMembers).push({ id: 99, userId: 9, orgId: 10, role: "member" });
      if (race === "owner changed") m.db.rows(organizations)[1].ownerId = 9;
      if (race === "deactivation") m.db.rows(organizations)[1].isActive = false;
    });
    await expect(merge(race === "target owner elevation" ? "site_admin" : "site_owner")).rejects.toThrow("Merge failed");
    expect(m.db.rows(orgMembers).find((row: any) => row.id === 2).orgId).toBe(10);
    expect(m.db.rows(organizations)[0].isActive).toBe(true); expect(m.db.rows(orgMergeLogs)[0].status).toBe("failed");
  });
  it("rolls membership/content and deactivation back on log completion failure", async () => {
    m.db.seedRaw("content_folders", [{ id: 4, orgId: 10 }]); let completionFailed = false;
    m.db.fail((op: string, table: string) => { if (op === "update" && table === "org_merge_logs" && !completionFailed) { completionFailed = true; throw new Error("Synthetic final log failure"); } });
    await expect(merge()).rejects.toThrow("Synthetic final log failure");
    expect(m.db.rows(orgMembers).find((row: any) => row.id === 2).orgId).toBe(10); expect(m.db.rawRows("content_folders")[0].orgId).toBe(10); expect(m.db.rows(organizations)[0].isActive).toBe(true);
  });
  it("does not swallow a present table failure as an optional-table absence", async () => {
    m.db.seedRaw("content_folders", [{ id: 4, orgId: 10 }]); m.db.fail((op: string, table: string) => { if (op === "execute" && table === "content_folders") throw new Error("Synthetic write fault"); });
    await expect(merge()).rejects.toThrow("Synthetic write fault"); expect(m.db.rows(orgMembers)[1].orgId).toBe(10);
  });
  it("locks users before schools and membership rows in numeric identity order", async () => {
    await merge(); const locks = m.db.locks;
    expect(locks.slice(0, 2)).toEqual([{ table: "users", ids: [1] }, { table: "users", ids: [8] }]);
    expect(locks[2].table).toBe("organizations"); expect(locks.findIndex((row: any) => row.table === "org_members")).toBeGreaterThan(2);
  });
});
describe("mounted paid-owner claim and self-removal", () => {
  const seed = () => {
    m.db.rows(organizations)[0].ownerId = 8; m.db.rows(orgMembers).splice(1, 1);
    m.db.seed(claims, [{ id: "12345678-1234-4234-8234-123456789012", userId: 8, orgId: 10, email: "member@example.invalid", state: "pending" }]);
  };
  it("verified authenticated exact owner claims once without credentials or active-school change", async () => {
    seed(); expect(await claim()).toEqual({ orgId: 10 }); expect(user(8).resetToken).toBe("preserved");
    await m.db.delete(orgMembers).where(eq(orgMembers.userId, 8)); await expect(claim()).rejects.toThrow("no longer pending");
    expect(m.db.rows(orgMembers).some((row: any) => row.userId === 8)).toBe(false);
  });
  it.each(["mailbox changed", "proof removed", "owner transferred", "school inactive"])("claim denies current %s", async race => {
    seed(); m.db.beforeTransaction(() => { if (race === "mailbox changed") user(8).email = "different@example.invalid"; if (race === "proof removed") user(8).emailVerified = false; if (race === "owner transferred") m.db.rows(organizations)[0].ownerId = 9; if (race === "school inactive") m.db.rows(organizations)[0].isActive = false; });
    await expect(claim()).rejects.toThrow(); expect(m.db.rows(claims)[0].state).toBe("pending");
  });
  it("concurrent explicit membership is not upgraded by a pending paid claim", async () => {
    seed(); m.db.beforeTransaction(() => { m.db.rows(orgMembers).push({ id: 4, orgId: 10, userId: 8, role: "member" }); });
    await claim(); expect(m.db.rows(orgMembers).find((row: any) => row.userId === 8).role).toBe("member");
  });
  it("claim CAS failure rolls inserted membership back", async () => {
    seed(); m.db.fail((op: string, table: string) => { if (op === "update" && table === "course360_payment_owner_claims") throw new Error("Synthetic CAS fault"); });
    await expect(claim()).rejects.toThrow("Synthetic CAS fault"); expect(m.db.rows(orgMembers).some((row: any) => row.userId === 8)).toBe(false);
  });
  it("ordinary member can leave without revoking identity credentials", async () => {
    await stripeRouter.createCaller(context(8, "user")).leaveOrg({ orgId: 10 }); expect(m.db.rows(orgMembers).some((row: any) => row.userId === 8)).toBe(false); expect(user(8).resetToken).toBe("preserved");
  });
  it.each(["admin promotion", "new ownership"])("leave refuses %s while waiting", async race => {
    m.db.beforeTransaction(() => { if (race === "admin promotion") m.db.rows(orgMembers)[1].role = "org_admin"; else m.db.rows(organizations)[0].ownerId = 8; });
    await expect(stripeRouter.createCaller(context(8, "user")).leaveOrg({ orgId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(m.db.rows(orgMembers).some((row: any) => row.userId === 8)).toBe(true);
  });
});
describe("common deletion helpers synthetic only", () => {
  const globals = () => ({ ...boundary, ...auth, getDb: async () => m.db, organizations, users, orgMembers, orgSubscriptions, orgLimitOverrides, eq });
  it("deleteUser revokes only deleted identity credentials in its transaction", async () => {
    m.db.seed(course360AuthSessions, [{ id: "one", userId: 8, revokedAt: null }, { id: "other", userId: 9, revokedAt: null }]);
    m.db.seed(magicLinkTokens, []);
    await course360LaunchTenantFunction("deleteUser", globals())(8);
    expect(user(8)).toBeUndefined(); expect(user(9)).toBeDefined();
    expect(m.db.rows(course360AuthState).map((row: any) => row.userId)).toEqual([8]);
    expect(m.db.rows(course360AuthSessions)[0].revokedAt).toBeInstanceOf(Date); expect(m.db.rows(course360AuthSessions)[1].revokedAt).toBeNull();
  });
  it("school deletion current authorization callback can deny before any destructive write", async () => {
    const authorize = async () => { expect(m.db.insideTransaction).toBe(true); throw new Error("Current authority denied"); };
    await expect(course360LaunchTenantFunction("deleteOrg", globals())(10, authorize, 1)).rejects.toThrow("Current authority denied");
    expect(m.db.rows(organizations)).toHaveLength(2); expect(m.db.rows(orgMembers)).toHaveLength(2);
  });
  it.each(["deleteOrg", "deleteOrgCascade"])("%s locks current identities and rolls deletion back on final failure", async name => {
    m.db.fail((op: string, table: string) => { if (op === "delete" && table === "organizations") throw new Error("Synthetic deletion fault"); });
    await expect(course360LaunchTenantFunction(name, globals())(10)).rejects.toThrow("Synthetic deletion fault");
    expect(m.db.rows(orgMembers)).toHaveLength(2); expect(m.db.rows(organizations)).toHaveLength(2); expect(m.db.locks[0].table).toBe("users");
  });
  it("deleteUser exact revocation and deletion roll back together without invalidating others", async () => {
    m.db.seed(course360AuthSessions, [{ id: "one", userId: 8, revokedAt: null }, { id: "other", userId: 9, revokedAt: null }]);
    m.db.seed(magicLinkTokens, []); m.db.fail((op: string, table: string) => { if (op === "delete" && table === "users") throw new Error("Synthetic deletion fault"); });
    await expect(course360LaunchTenantFunction("deleteUser", globals())(8)).rejects.toThrow("Synthetic deletion fault");
    expect(user(8).resetToken).toBe("preserved"); expect(m.db.rows(course360AuthState)).toHaveLength(0); expect(m.db.rows(course360AuthSessions).every((row: any) => !row.revokedAt)).toBe(true);
  });
});
