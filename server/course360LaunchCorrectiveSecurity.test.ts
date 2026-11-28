import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
const m = vi.hoisted(() => ({ db: null as any, hash: vi.fn(), send: vi.fn() }));
vi.mock("./db", () => ({
  getDb: async () => m.db,
  getOrgIdForUserWithFallback: async () => 10,
  getUserById: async (id: number) => m.db.rows(users).find((row: any) => row.id === id),
  getOrgById: async (id: number) => m.db.rows(organizations).find((row: any) => row.id === id),
  getOrgMember: async (orgId: number, userId: number) => m.db.rows(orgMembers).find((row: any) => row.orgId === orgId && row.userId === userId),
  requireOrgAdmin: async (id: number, role: string, orgId: number) => {
    if (["site_owner", "site_admin"].includes(role) || m.db.rows(orgMembers).some((row: any) => row.userId === id && row.orgId === orgId && ["org_admin", "org_super_admin"].includes(row.role))) return orgId;
    throw new Error("Exact admin denied");
  },
}));
vi.mock("bcryptjs", () => ({ default: { hash: (...args: any[]) => m.hash(...args) } }));
vi.mock("./_core/email", () => ({ sendEmail: vi.fn(), sendEmailViaOrg: (...args: any[]) => m.send(...args), buildPasswordResetEmail: () => ({ subject: "Recovery", htmlBody: "synthetic" }) }));
vi.mock("./lib/enrollmentEmail", () => ({ sendEnrollmentEmail: vi.fn() }));
import { users, orgMembers, orgLinks, organizations, userActivityLogs, magicLinkTokens, lmsEnrollments, lmsCertificates, userEmailAliases } from "../drizzle/schema";
import { course360AuthState, course360AuthSessions, course360AuthTokens } from "./lib/course360LaunchAuthTables";
import { adminUserRouter } from "./routers/adminUserRouter";
import * as auth from "./lib/course360LaunchAuth";
import * as policy from "./lib/course360LaunchTenantSecurity";
import * as corrective from "./lib/course360LaunchCorrectiveSecurity";
import * as invitations from "./lib/course360LaunchTenantInvitations";
import { course360LaunchTenantProcedure as productionProcedure, course360LaunchTenantFunction as productionFunction } from "./course360LaunchTenantTestHarness";
import { course360LaunchCorrectiveSecurityTestDb } from "./course360LaunchCorrectiveSecurityTestDb";
const ctx = (id = 1, role = "site_admin") => ({ user: { id, role }, req: { headers: {} }, res: {} }) as any;
const admin = (id = 1, role = "site_admin") => adminUserRouter.createCaller(ctx(id, role));
function globals() {
  return { ...auth, ...policy, ...corrective, ...invitations, users, orgMembers, orgLinks, organizations, eq, and,
    getDb: async () => m.db,
    getUserById: async (id: number) => m.db.rows(users).find((row: any) => row.id === id),
    getOrgMember: async (orgId: number, id: number) => m.db.rows(orgMembers).find((row: any) => row.orgId === orgId && row.userId === id),
    require: (name: string) => name === "bcryptjs" ? { default: { hash: m.hash } } : name.includes("drizzle/schema") ? { users } : (() => { throw new Error(`Unexpected import ${name}`); })(),
    updateUser: productionFunction("updateUser", { ...auth, users, eq, getDb: async () => m.db }),
    updateUserRole: productionFunction("updateUserRole", { ...auth, users, eq, getDb: async () => m.db }),
  };
}
const bulk = (input: any, actor = ctx()) => productionProcedure("bulkUpdate", ["users"], globals())({ input, ctx: actor });
const user = (id = 8) => m.db.rows(users).find((row: any) => row.id === id);
const seedInvite = (raw = "c".repeat(64), patch = {}) => m.db.seed(userActivityLogs, [{ id: 40, userId: 8, eventType: "course360_member_invitation", path: `course360-member-invite:${createHash("sha256").update(raw).digest("hex")}`, metadata: { orgId: 10, invitedBy: 1, role: "org_admin", expiresAt: Date.now() + 3600000, ...patch } }]);
const accept = (raw = "c".repeat(64), actor = ctx(8, "user")) => productionProcedure("acceptInvitation", ["orgs", "members"], globals())({ ctx: actor, input: { token: raw } });
beforeEach(() => {
  vi.stubEnv("JWT_SECRET", "synthetic-corrective-security-only-signing-secret"); vi.clearAllMocks();
  m.db = course360LaunchCorrectiveSecurityTestDb(); m.hash.mockResolvedValue("NEW_HASH"); m.send.mockResolvedValue(true);
  m.db.seed(users, [
    { id: 1, role: "site_admin", email: "admin@example.invalid", emailVerified: true, passwordHash: "ACTOR_HASH" },
    { id: 8, role: "user", email: "recipient@example.invalid", emailVerified: true, passwordHash: "OLD_HASH", resetToken: "old-reset", resetTokenExpiry: new Date(Date.now() + 3600000) },
    { id: 9, role: "user", email: "other@example.invalid", emailVerified: true, passwordHash: "OTHER_HASH" },
    { id: 20, role: "site_owner", email: "owner@example.invalid", emailVerified: true, passwordHash: "OWNER_HASH" },
  ]);
  m.db.seed(organizations, [{ id: 10, ownerId: 20, isActive: true, name: "School", slug: "school" }, { id: 30, ownerId: 20, isActive: true, name: "Other", slug: "other" }]);
  m.db.seed(orgMembers, [{ id: 1, orgId: 10, userId: 1, role: "org_super_admin" }, { id: 2, orgId: 10, userId: 8, role: "member", memberSubRole: "basic_member" }, { id: 3, orgId: 30, userId: 9, role: "member" }]);
  m.db.seed(magicLinkTokens, [8, 9].map(id => ({ id, token: `legacy-magic-${id}`, userId: id, email: user(id).email, createdAt: new Date(1), expiresAt: new Date(Date.now() + 3600000), usedAt: null })));
});
afterEach(() => vi.unstubAllEnvs());

describe("launch corrective actual global-role routes", () => {
  for (const writer of ["users.bulkUpdate", "adminUser.revokeAppRole"] as const) {
    const mutate = () => writer === "users.bulkUpdate" ? bulk({ userIds: [8], role: "member" }) : admin().revokeAppRole({ userId: 8, role: "user" });
    it(`${writer}: changed role revokes exact registered/legacy sessions and purpose/legacy links only`, async () => {
      const token = await auth.createCourse360Session(8), other = await auth.createCourse360Session(9);
      const reset = await auth.issueCourse360AuthToken({ userId: 8, purpose: "reset_password" });
      const otherReset = await auth.issueCourse360AuthToken({ userId: 9, purpose: "reset_password" });
      expect((await auth.validateCourse360Session("legacy-cookie", { userId: 8, ts: 1 }))?.id).toBe(8);
      await mutate();
      expect(user().role).toBe("member");
      expect(await auth.validateCourse360Session(token)).toBeNull();
      expect(await auth.validateCourse360Session("legacy-cookie", { userId: 8, ts: 1 })).toBeNull();
      await expect(auth.consumeCourse360AuthToken(reset, "password", async () => true)).rejects.toThrow("Invalid or expired");
      await expect(auth.consumeCourse360AuthToken("old-reset", "password", async () => true)).rejects.toThrow("Invalid or expired");
      await expect(auth.consumeCourse360AuthToken("legacy-magic-8", "magic_login", async () => true)).rejects.toThrow("Invalid or expired");
      expect((await auth.validateCourse360Session(other))?.id).toBe(9);
      expect((await auth.validateCourse360Session("other-legacy", { userId: 9, ts: 1 }))?.id).toBe(9);
      expect(await auth.consumeCourse360AuthToken(otherReset, "password", async () => true)).toBe(true);
      expect(await auth.consumeCourse360AuthToken("legacy-magic-9", "magic_login", async () => true)).toBe(true);
    });
    it(`${writer}: unchanged role preserves registered/legacy sessions and outstanding links`, async () => {
      user().role = "member";
      const token = await auth.createCourse360Session(8), reset = await auth.issueCourse360AuthToken({ userId: 8, purpose: "reset_password" });
      await mutate();
      expect((await auth.validateCourse360Session(token))?.id).toBe(8);
      expect((await auth.validateCourse360Session("legacy-cookie", { userId: 8, ts: 1 }))?.id).toBe(8);
      expect(m.db.rows(course360AuthState)).toHaveLength(0);
      expect(await auth.consumeCourse360AuthToken(reset, "password", async () => true)).toBe(true);
      expect(await auth.consumeCourse360AuthToken("legacy-magic-8", "magic_login", async () => true)).toBe(true);
    });
    it(`${writer}: unavailable auth schema rolls role mutation back`, async () => {
      const token = await auth.createCourse360Session(8);
      m.db.fail((operation: string, table: string) => { if (operation === "insert" && table === "course360_auth_state") throw new Error("auth schema unavailable"); });
      await expect(mutate()).rejects.toThrow("auth schema unavailable");
      m.db.fail();
      expect(user().role).toBe("user"); expect((await auth.validateCourse360Session(token))?.id).toBe(8);
      expect(m.db.rows(magicLinkTokens)[0].usedAt).toBeNull();
    });
    it(`${writer}: final user write failure rolls all revocation evidence back`, async () => {
      const token = await auth.createCourse360Session(8);
      const update = m.db.update;
      m.db.update = (table: any) => ({ set: (patch: any) => {
        if (table === users && patch.role) throw new Error("synthetic final write failure");
        return update(table).set(patch);
      } });
      await expect(mutate()).rejects.toThrow("synthetic final write failure");
      expect(user().role).toBe("user"); expect(m.db.rows(course360AuthState)).toHaveLength(0);
      expect((await auth.validateCourse360Session(token))?.id).toBe(8);
      expect(m.db.rows(magicLinkTokens)[0].usedAt).toBeNull();
    });
    it(`${writer}: target owner elevation while waiting is denied without revocation`, async () => {
      m.db.beforeTransaction(() => { user().role = "site_owner"; });
      await expect(mutate()).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(user().role).toBe("site_owner"); expect(m.db.rows(course360AuthState)).toHaveLength(0);
    });
    it(`${writer}: actor demotion while waiting is denied without mutation`, async () => {
      m.db.beforeTransaction(() => { user(1).role = "user"; });
      await expect(mutate()).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(user().role).toBe("user"); expect(m.db.rows(course360AuthState)).toHaveLength(0);
    });
  }
  it("batch validates every protected target before changing any exact identity", async () => {
    await expect(bulk({ userIds: [8, 20], role: "member" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(user().role).toBe("user"); expect(m.db.rows(course360AuthState)).toHaveLength(0);
  });
  it("batch revokes only changed targets and leaves duplicate/no-op/unrelated targets usable", async () => {
    user(9).role = "member"; const unchanged = await auth.createCourse360Session(9);
    await bulk({ userIds: [9, 8, 8], role: "member" });
    expect(m.db.rows(course360AuthState).map((row: any) => row.userId)).toEqual([8]);
    expect((await auth.validateCourse360Session(unchanged))?.id).toBe(9);
  });
  it.each(["grantAppRole", "updateUserRole"] as const)("%s rechecks owner protection and persisted actor authority under locks", async name => {
    m.db.beforeTransaction(() => { user().role = "site_owner"; });
    await expect(admin()[name]({ userId: 8, role: "member" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.db.rows(course360AuthState)).toHaveLength(0);
  });
  it("alternate users.update transaction authorization refuses a target promoted after its initial read", async () => {
    m.db.beforeTransaction(() => { user().role = "site_owner"; });
    await expect(productionProcedure("update", ["users"], globals())({ ctx: ctx(), input: { userId: 8, name: "Forbidden overwrite" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(user().name).toBeUndefined();
  });
});

describe("launch corrective actual manual reset interleavings", () => {
  const reset = (route: string) => route === "adminUser.setPassword" ? admin(1, "user").setPassword({ userId: 8, newPassword: "new-synthetic-password" }) : productionProcedure("resetPassword", route === "users.resetPassword" ? ["users"] : ["orgs", "members"], globals())({ ctx: ctx(1, route === "users.resetPassword" ? "site_admin" : "user"), input: { orgId: 10, userId: 8, newPassword: "new-synthetic-password" } });
  for (const route of ["adminUser.setPassword", "orgs.members.resetPassword"] as const) {
    it(`${route}: isolated school reset succeeds and revokes only its exact target`, async () => {
      user(1).role = "user"; const other = await auth.createCourse360Session(9);
      await reset(route);
      expect(user().passwordHash).toBe("NEW_HASH"); expect(user().emailVerified).toBe(true);
      expect(await auth.validateCourse360Session("legacy", { userId: 8, ts: 1 })).toBeNull();
      expect((await auth.validateCourse360Session(other))?.id).toBe(9);
    });
    for (const race of ["second school", "target global elevation", "new school ownership", "actor membership demotion", "school deactivation"] as const) {
      it(`${route}: denies ${race} committed during bcrypt before any credential/revocation write`, async () => {
        user(1).role = "user";
        m.hash.mockImplementation(async () => {
          if (race === "second school") m.db.rows(orgMembers).push({ id: 10, orgId: 30, userId: 8, role: "member" });
          if (race === "target global elevation") user().role = "site_admin";
          if (race === "new school ownership") m.db.rows(organizations)[1].ownerId = 8;
          if (race === "actor membership demotion") m.db.rows(orgMembers)[0].role = "member";
          if (race === "school deactivation") m.db.rows(organizations)[0].isActive = false;
          return "NEW_HASH";
        });
        await expect(reset(route)).rejects.toMatchObject({ code: race === "school deactivation" ? "NOT_FOUND" : "FORBIDDEN" });
        expect(user().passwordHash).toBe("OLD_HASH"); expect(m.db.rows(course360AuthState)).toHaveLength(0);
      });
    }
  }
  it("platform reset rechecks protected owner after bcrypt", async () => {
    m.hash.mockImplementation(async () => { user().role = "site_owner"; return "NEW_HASH"; });
    await expect(reset("users.resetPassword")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(user().passwordHash).toBe("OLD_HASH"); expect(m.db.rows(course360AuthState)).toHaveLength(0);
  });
  it("platform reset rejects actor demotion during bcrypt", async () => {
    m.hash.mockImplementation(async () => { user(1).role = "user"; return "NEW_HASH"; });
    await expect(reset("users.resetPassword")).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(user().passwordHash).toBe("OLD_HASH");
  });
  it("site owner still manually resets protected/shared target", async () => {
    user(1).role = "site_owner"; user().role = "site_owner"; m.db.rows(orgMembers).push({ id: 10, orgId: 30, userId: 8, role: "org_admin" });
    await admin(1, "site_owner").setPassword({ userId: 8, newPassword: "new-synthetic-password" });
    expect(user().passwordHash).toBe("NEW_HASH");
  });
});

describe("launch corrective actual invitation consent transactions", () => {
  beforeEach(() => { user(1).role = "user"; m.db.seed(orgMembers, m.db.rows(orgMembers).filter((row: any) => row.userId !== 8)); seedInvite(); });
  it.each(["removed membership", "demoted super admin", "deactivated school", "recipient proof withdrawn"] as const)("rechecks %s on the exact mutation transaction", async race => {
    if (race === "demoted super admin") seedInvite("c".repeat(64), { role: "org_super_admin" });
    m.db.beforeTransaction(() => {
      if (race === "removed membership") m.db.seed(orgMembers, m.db.rows(orgMembers).filter((row: any) => row.userId !== 1));
      if (race === "demoted super admin") m.db.rows(orgMembers)[0].role = "org_admin";
      if (race === "deactivated school") m.db.rows(organizations)[0].isActive = false;
      if (race === "recipient proof withdrawn") user().emailVerified = false;
    });
    await expect(accept()).rejects.toMatchObject({ code: race === "deactivated school" ? "NOT_FOUND" : "FORBIDDEN" });
    expect(m.db.rows(userActivityLogs)[0].eventType).toBe("course360_member_invitation");
    expect(m.db.rows(orgMembers).some((row: any) => row.userId === 8)).toBe(false);
  });
  it("concurrent consent creates one membership and one accepted invitation", async () => {
    const results = await Promise.allSettled([accept(), accept()]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(m.db.rows(orgMembers).filter((row: any) => row.orgId === 10 && row.userId === 8)).toHaveLength(1);
    expect(user().passwordHash).toBe("OLD_HASH"); expect(user().role).toBe("user");
  });
  it("membership created while waiting is preserved rather than upgraded by old invitation", async () => {
    m.db.beforeTransaction(() => { m.db.rows(orgMembers).push({ id: 10, orgId: 10, userId: 8, role: "member" }); });
    expect(await accept()).toMatchObject({ membershipCreated: false });
    expect(m.db.rows(orgMembers).find((row: any) => row.userId === 8).role).toBe("member");
  });
  it("membership insert failure rolls invitation CAS consumption back", async () => {
    m.db.fail((operation: string, table: string) => { if (operation === "insert" && table === "org_members") throw new Error("synthetic membership write failure"); });
    await expect(accept()).rejects.toThrow("synthetic membership write failure");
    expect(m.db.rows(userActivityLogs)[0].eventType).toBe("course360_member_invitation");
    expect(m.db.rows(orgMembers).some((row: any) => row.userId === 8)).toBe(false);
  });
  it("wrong recipient cannot consume another identity's invitation", async () => {
    await expect(accept("c".repeat(64), ctx(9, "user"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(m.db.rows(userActivityLogs)[0].eventType).toBe("course360_member_invitation");
  });
  it("inviter helpers are not queried outside the transaction during acceptance", async () => {
    const select = m.db.select;
    m.db.select = (...args: any[]) => {
      const chain = select(...args), from = chain.from;
      chain.from = (table: any) => {
        if (!m.db.insideTransaction && table !== userActivityLogs) throw new Error("Out-of-transaction authority read");
        return from(table);
      }; return chain;
    };
    expect(await accept()).toMatchObject({ membershipCreated: true });
    expect(m.db.locks.filter((lock: any) => lock.table === "users").map((lock: any) => lock.ids[0])).toEqual([1, 8]);
  });
});


describe("launch corrective participating identity and membership writers", () => {
  const writer = (name: string, extra = {}) => productionFunction(name, { ...auth, users, organizations, orgMembers, eq, and, getDb: async () => m.db, ENV: { ownerOpenId: "synthetic-owner" }, ...extra });
  it("actual existing-identity upsert revokes changed role but preserves no-op credentials and unrelated users", async () => {
    user().openId = "synthetic-existing"; const other = await auth.createCourse360Session(9);
    const mutate = writer("upsertUser");
    await mutate({ openId: "synthetic-existing", role: "user", name: "Profile only" });
    expect((await auth.validateCourse360Session("legacy", { userId: 8, ts: 1 }))?.id).toBe(8);
    expect(m.db.rows(course360AuthState)).toHaveLength(0);
    await mutate({ openId: "synthetic-existing", role: "member" });
    expect(user().role).toBe("member"); expect(await auth.validateCourse360Session("legacy", { userId: 8, ts: 1 })).toBeNull();
    expect((await auth.validateCourse360Session(other))?.id).toBe(9); expect(m.db.rows(users)).toHaveLength(4);
  });
  it("upsert unavailable revocation schema rolls an existing role change back", async () => {
    user().openId = "synthetic-existing";
    m.db.fail((operation: string, table: string) => { if (operation === "insert" && table === "course360_auth_state") throw new Error("auth schema unavailable"); });
    await expect(writer("upsertUser")({ openId: "synthetic-existing", role: "member" })).rejects.toThrow("auth schema unavailable");
    expect(user().role).toBe("user");
  });
  it("existing-identity upsert ownership auto-promotion also revokes compatibility credentials", async () => {
    user().openId = "synthetic-owner";
    await writer("upsertUser")({ openId: "synthetic-owner" });
    expect(user().role).toBe("site_owner"); expect(await auth.validateCourse360Session("legacy", { userId: 8, ts: 1 })).toBeNull();
  });
  it("actual addOrgMember serializes on target identity and updates rather than duplicating an existing membership", async () => {
    const add = writer("addOrgMember");
    await add(10, 8, "org_admin"); await add(10, 8, "member");
    expect(m.db.rows(orgMembers).filter((row: any) => row.orgId === 10 && row.userId === 8)).toHaveLength(1);
    expect(m.db.locks[0]).toEqual({ table: "users", ids: [8] });
    expect(user().role).toBe("user"); expect(m.db.rows(course360AuthState)).toHaveLength(0);
  });
  it("actual membership removal and role mutation lock identity before school and preserve global role", async () => {
    await writer("updateOrgMemberRole")(10, 8, "org_admin");
    expect(m.db.locks.slice(0, 2)).toEqual([{ table: "users", ids: [8] }, { table: "organizations", ids: [10] }]);
    await writer("removeOrgMember")(10, 8);
    expect(m.db.rows(orgMembers).some((row: any) => row.userId === 8)).toBe(false); expect(user().role).toBe("user");
  });
  it("actual school ownership acquisition locks new owner before organization mutation", async () => {
    await writer("updateOrg")(30, { ownerId: 8 });
    expect(m.db.locks[0]).toEqual({ table: "users", ids: [8] }); expect(m.db.rows(organizations)[1].ownerId).toBe(8);
    await writer("createOrg")({ name: "New school", slug: "new-school", ownerId: 8 });
    expect(m.db.locks.at(-1)).toEqual({ table: "users", ids: [8] }); expect(m.db.rows(organizations)).toHaveLength(3);
  });
  it("actual profile writer rechecks owner elevation and actor demotion inside transaction", async () => {
    m.db.beforeTransaction(() => { user().role = "site_owner"; });
    await expect(admin().updateUserProfile({ userId: 8, firstName: "Forbidden" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(user().firstName).toBeUndefined(); expect(m.db.rows(course360AuthState)).toHaveLength(0);
  });
  it("owner-approved identical email remains a no-op under current identity lock", async () => {
    const token = await auth.createCourse360Session(8);
    await admin().updateUserProfile({ userId: 8, email: user().email });
    expect((await auth.validateCourse360Session(token))?.id).toBe(8); expect(user().emailVerified).toBe(true);
  });
  it("platform school reset retains its old ability to reset a nonmember without weakening school-admin target membership", async () => {
    m.db.seed(orgMembers, m.db.rows(orgMembers).filter((row: any) => row.userId !== 8));
    const reset = productionProcedure("resetPassword", ["orgs", "members"], globals());
    await reset({ ctx: ctx(), input: { orgId: 10, userId: 8, newPassword: "new-synthetic-password" } });
    expect(user().passwordHash).toBe("NEW_HASH");
    user(1).role = "user";
    await expect(reset({ ctx: ctx(1, "user"), input: { orgId: 10, userId: 8, newPassword: "again-synthetic-password" } })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("invite issuance denies actor demotion before saving or sending", async () => {
    m.db.seed(orgMembers, m.db.rows(orgMembers).filter((row: any) => row.userId !== 8));
    m.db.beforeTransaction(() => { user(1).role = "user"; m.db.rows(orgMembers)[0].role = "member"; });
    await expect(invitations.course360LaunchTenantInviteExisting({ id: 1, role: "site_admin" }, { orgId: 10, userId: 8, role: "member" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.db.rows(userActivityLogs)).toHaveLength(0); expect(m.send).not.toHaveBeenCalled();
  });
  it("target user-lock acquisition order is numeric and independent of batch order", async () => {
    await bulk({ userIds: [9, 8, 9], role: "member" });
    expect(m.db.locks.filter((lock: any) => lock.table === "users").slice(0, 3)).toEqual([{ table: "users", ids: [1] }, { table: "users", ids: [8] }, { table: "users", ids: [9] }]);
  });
  it("platform demotion between authorize and write fails closed in every role route", async () => {
    for (const name of ["grantAppRole", "updateUserRole"] as const) {
      user(1).role = "site_admin";
      m.db.beforeTransaction(() => { user(1).role = "user"; });
      await expect(admin()[name]({ userId: 8, role: "member" })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(user().role).toBe("user");
    }
  });
});


describe("launch corrective actual link consent and merge transactions", () => {
  const linkToken = `${"a".repeat(48)}.r8`;
  const seedLink = () => {
    user(1).role = "user";
    m.db.rows(orgMembers).push({ id: 40, orgId: 30, userId: 8, role: "org_admin" });
    m.db.seed(orgLinks, [{ id: 50, primaryOrgId: 10, linkedOrgId: 30, initiatedByUserId: 1, inviteToken: policy.course360LaunchTenantLinkToken(linkToken), inviteTokenExpiry: new Date(Date.now() + 3600000), status: "pending" }]);
  };
  const acceptLink = () => productionProcedure("accept", ["orgs", "link"], globals())({ ctx: ctx(8, "user"), input: { token: linkToken } });
  it("source admin demotion during the link transaction wait cannot authorize branding consent", async () => {
    seedLink(); m.db.beforeTransaction(() => { m.db.rows(orgMembers)[0].role = "member"; });
    await expect(acceptLink()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.db.rows(orgLinks)[0].status).toBe("pending");
  });
  it("recipient target-school demotion during the link transaction wait is denied", async () => {
    seedLink(); m.db.beforeTransaction(() => { m.db.rows(orgMembers).find((row: any) => row.id === 40).role = "member"; });
    await expect(acceptLink()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.db.rows(orgLinks)[0].status).toBe("pending");
  });
  it("link consent has one successful CAS, ordered identity locks and no global/paid grants", async () => {
    seedLink(); const results = await Promise.allSettled([acceptLink(), acceptLink()]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(m.db.rows(orgLinks)[0]).toMatchObject({ status: "accepted", acceptedByUserId: 8 });
    expect(m.db.locks.filter((lock: any) => lock.table === "users").slice(0, 2).map((lock: any) => lock.ids[0])).toEqual([1, 8]);
    expect(user().role).toBe("user"); expect(m.db.rows(course360AuthState)).toHaveLength(0);
  });
  it("bulk membership failure rolls back its global role and all exact-target revocations", async () => {
    const token = await auth.createCourse360Session(8);
    m.db.fail((operation: string, table: string) => { if (operation === "update" && table === "org_members") throw new Error("synthetic membership failure"); });
    await expect(bulk({ userIds: [8], role: "member", orgId: 10, orgRole: "org_admin" })).rejects.toThrow("synthetic membership failure");
    m.db.fail(); expect(user().role).toBe("user"); expect(m.db.rows(course360AuthState)).toHaveLength(0);
    expect((await auth.validateCourse360Session(token))?.id).toBe(8);
  });
  it("bulk membership role change with unchanged global role preserves sessions", async () => {
    const token = await auth.createCourse360Session(8);
    await bulk({ userIds: [8], role: "user", orgId: 10, orgRole: "org_admin" });
    expect(m.db.rows(orgMembers).find((row: any) => row.userId === 8).role).toBe("org_admin");
    expect((await auth.validateCourse360Session(token))?.id).toBe(8); expect(m.db.rows(course360AuthState)).toHaveLength(0);
  });
  function seedMerge() {
    m.db.rows(orgMembers).find((row: any) => row.userId === 9).orgId = 10;
    m.db.seed(lmsEnrollments, [{ id: 60, userId: 9, orgId: 10 }]);
    m.db.seed(lmsCertificates, [{ id: 70, userId: 9, orgId: 10 }]);
  }
  it("merge preserves controls and moves exact-school data atomically while revoking only secondary credentials", async () => {
    seedMerge(); const primaryToken = await auth.createCourse360Session(8), secondaryToken = await auth.createCourse360Session(9);
    await admin().mergeUsers({ primaryUserId: 8, secondaryUserId: 9 });
    expect(m.db.rows(lmsEnrollments)[0].userId).toBe(8); expect(m.db.rows(lmsCertificates)[0].userId).toBe(8);
    expect(user(9).email).toBe("merged-9@deleted.invalid"); expect(await auth.validateCourse360Session(secondaryToken)).toBeNull();
    expect((await auth.validateCourse360Session(primaryToken))?.id).toBe(8);
    expect(m.db.rows(userEmailAliases)[0]).toMatchObject({ userId: 8, email: "other@example.invalid" });
  });
  it("merge rechecks new cross-school membership after waiting", async () => {
    seedMerge(); m.db.beforeTransaction(() => { m.db.rows(orgMembers).push({ id: 20, userId: 9, orgId: 30, role: "member" }); });
    await expect(admin().mergeUsers({ primaryUserId: 8, secondaryUserId: 9 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.db.rows(lmsEnrollments)[0].userId).toBe(9); expect(user(9).email).toBe("other@example.invalid");
  });
  it("merge final write failure rolls transferred membership/content and revocations back", async () => {
    seedMerge(); const token = await auth.createCourse360Session(9), update = m.db.update;
    m.db.update = (table: any) => ({ set: (patch: any) => { if (table === users && patch.email?.startsWith("merged-")) throw new Error("synthetic merge final failure"); return update(table).set(patch); } });
    await expect(admin().mergeUsers({ primaryUserId: 8, secondaryUserId: 9 })).rejects.toThrow("synthetic merge final failure");
    expect(m.db.rows(lmsEnrollments)[0].userId).toBe(9); expect(m.db.rows(orgMembers).some((row: any) => row.userId === 9)).toBe(true);
    expect((await auth.validateCourse360Session(token))?.id).toBe(9); expect(m.db.rows(course360AuthState)).toHaveLength(0);
  });
});


describe("launch corrective alias current-authority and retained recovery", () => {
  it("alias insert rechecks owner target promotion inside the exact write transaction", async () => {
    m.db.beforeTransaction(() => { user().role = "site_owner"; });
    await expect(admin().addEmailAlias({ userId: 8, email: "alias@example.invalid" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.db.rows(userEmailAliases)).toHaveLength(0);
  });
  it("alias removal rechecks persisted actor platform authority after waiting", async () => {
    m.db.seed(userEmailAliases, [{ id: 80, userId: 8, email: "alias@example.invalid" }]);
    m.db.beforeTransaction(() => { user(1).role = "user"; });
    await expect(admin().removeEmailAlias({ aliasId: 80 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.db.rows(userEmailAliases)).toHaveLength(1);
  });
  it("same-school protected identity recovery still issues owner-mediated link rather than choosing its password", async () => {
    user(1).role = "user"; user().role = "site_owner"; m.db.rows(orgMembers).push({ id: 90, orgId: 30, userId: 8, role: "org_admin" });
    expect(await admin(1, "user").sendPasswordReset({ userId: 8 })).toMatchObject({ success: true, email: "recipient@example.invalid" });
    expect(user().passwordHash).toBe("OLD_HASH"); expect(user().role).toBe("site_owner");
    expect(m.hash).not.toHaveBeenCalled(); expect(m.send).toHaveBeenCalledOnce();
    expect(m.db.rows(course360AuthTokens)[0].purpose).toBe("reset_password");
  });
});
