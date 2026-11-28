import { beforeEach, describe, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ db: null as any, rows: new Map<any, any[]>(), writes: [] as any[], member: vi.fn(), org: vi.fn(), require: vi.fn(), send: vi.fn(), hash: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => fake.db, getOrgIdForUserWithFallback: async () => 10, getOrgById: (...args: any[]) => fake.org(...args), getOrgMember: (...args: any[]) => fake.member(...args), requireOrgAdmin: (...args: any[]) => fake.require(...args) }));
vi.mock("drizzle-orm", async original => ({ ...await original<typeof import("drizzle-orm")>(), ...(await import("./course360LaunchTenantTestHarness")).course360LaunchTenantPredicates }));
vi.mock("bcryptjs", () => ({ default: { hash: (...args: any[]) => fake.hash(...args) } }));
vi.mock("./_core/email", () => ({ sendEmail: vi.fn(), sendEmailViaOrg: (...args: any[]) => fake.send(...args), buildPasswordResetEmail: () => ({ subject: "Recovery", htmlBody: "synthetic" }) }));
vi.mock("./lib/enrollmentEmail", () => ({ sendEnrollmentEmail: vi.fn() }));
import { adminUserRouter } from "./routers/adminUserRouter";
import { organizations, orgMembers, users } from "../drizzle/schema";
import * as policies from "./lib/course360LaunchTenantSecurity";
import { revokeCourse360UserSessionsInTransaction, issueCourse360AuthToken, lockCourse360AuthUser } from "./lib/course360LaunchAuth";
import { course360LaunchTenantProcedure as procedure, course360LaunchTenantDatabase as database, course360LaunchTenantPredicates } from "./course360LaunchTenantTestHarness";
const ctx = (id = 1, role = "user") => ({ user: { id, role }, req: { headers: {} }, res: {} }) as any;
const caller = (role = "user") => {
  // The synthetic authenticated actor must also exist in persisted authority.
  fake.rows.get(users)!.find(user => user.id === 1).role = role;
  return adminUserRouter.createCaller(ctx(1, role));
};
beforeEach(() => {
  vi.stubEnv("JWT_SECRET", "synthetic-tenant-identity-test-secret"); vi.clearAllMocks(); fake.rows.clear(); fake.writes.length = 0; fake.db = database(fake.rows, fake.writes); fake.hash.mockResolvedValue("NEW_SYNTHETIC_HASH"); fake.send.mockResolvedValue(true);
  fake.rows.set(organizations, [{ id: 10, name: "A", slug: "a", ownerId: 1, isActive: true }]);
  fake.rows.set(users, [{ id: 8, role: "user", email: "member@example.invalid", name: "Learner", emailVerified: false, passwordHash: "UNCHANGED", resetToken: "existing-recovery" }, { id: 1, role: "user", email: "admin@example.invalid", emailVerified: true }]);
  fake.rows.set(orgMembers, [{ id: 1, orgId: 10, userId: 1, role: "org_super_admin" }, { id: 2, orgId: 10, userId: 8, role: "member" }]);
  fake.org.mockImplementation(async id => fake.rows.get(organizations)?.find(o => o.id === id)); fake.member.mockImplementation(async (orgId, userId) => fake.rows.get(orgMembers)?.find(m => m.orgId === orgId && m.userId === userId));
  fake.require.mockResolvedValue(10);
});
describe("actual adminUser global identity mutation boundaries", () => {
  it("isolated nonprivileged manual reset remains functional without falsely verifying a mailbox", async () => {
    expect(await caller().setPassword({ userId: 8, newPassword: "new-synthetic-password" })).toMatchObject({ success: true });
    const target = fake.rows.get(users)![0]; expect(target.passwordHash).toBe("NEW_SYNTHETIC_HASH"); expect(target.emailVerified).toBe(false); expect(target.resetToken).toBeNull();
  });
  it.each(["user", "org_admin", "org_super_admin", "site_admin", "site_owner"])("shared or privileged %s password cannot be chosen by school admin", async role => {
    fake.rows.get(users)![0].role = role;
    if (role === "user") fake.rows.get(orgMembers)!.push({ orgId: 20, userId: 8, role: "member" });
    await expect(caller().setPassword({ userId: 8, newPassword: "new-synthetic-password" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fake.hash).not.toHaveBeenCalled(); expect(fake.writes).toHaveLength(0); expect(fake.rows.get(users)![0].passwordHash).toBe("UNCHANGED");
  });
  it("isolated profile remains editable but school-admin global email replacement is owner-mediated", async () => {
    await caller().updateUserProfile({ userId: 8, firstName: "Updated", email: "member@example.invalid" });
    expect(fake.rows.get(users)![0].firstName).toBe("Updated"); expect(fake.rows.get(users)![0].emailVerified).toBe(false);
    await expect(caller().updateUserProfile({ userId: 8, email: "replacement@example.invalid" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fake.rows.get(users)![0].email).toBe("member@example.invalid");
  });
  it("shared identity profile cannot be globally altered by one school", async () => {
    fake.rows.get(orgMembers)!.push({ orgId: 20, userId: 8, role: "member" });
    await expect(caller().updateUserProfile({ userId: 8, firstName: "Hijack" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(fake.writes).toHaveLength(0);
  });
  it("platform-approved email replacement resets ownership proof", async () => {
    await caller("site_owner").updateUserProfile({ userId: 8, email: "replacement@example.invalid" });
    expect(fake.rows.get(users)![0]).toMatchObject({ email: "replacement@example.invalid", emailVerified: false, resetToken: null });
  });
  it.each(["grantAppRole", "updateUserRole", "revokeAppRole"] as const)("%s cannot bypass owner-only policy", async name => {
    if (name === "revokeAppRole") fake.rows.get(users)![0].role = "site_owner";
    await expect((caller("site_admin")[name] as any)({ userId: 8, role: "site_owner" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(fake.writes).toHaveLength(0);
  });
  it("owner-mediated shared-user recovery stays functional and notices transport rejection", async () => {
    fake.rows.get(orgMembers)!.push({ orgId: 20, userId: 8, role: "member" });
    expect(await caller().sendPasswordReset({ userId: 8 })).toMatchObject({ success: true });
    expect(fake.rows.get(users)![0].passwordHash).toBe("UNCHANGED"); expect(fake.send).toHaveBeenCalledOnce();
    fake.send.mockResolvedValue(false); await expect(caller().sendPasswordReset({ userId: 8 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
});
describe("actual member creation existing-identity attachment", () => {
  function globals() { return { revokeCourse360UserSessionsInTransaction, issueCourse360AuthToken, lockCourse360AuthUser, ...course360LaunchTenantPredicates, ...policies, getDb: async () => fake.db, getOrgMember: fake.member, getUserByEmail: async () => fake.rows.get(users)![0], getOrgById: fake.org, users, orgMembers, organizations }; }
  it("existing foreign identity cannot be attached by matching its email", async () => {
    const add = vi.fn(); fake.rows.set(orgMembers, [{ orgId: 10, userId: 1, role: "org_super_admin" }, { orgId: 20, userId: 8, role: "member" }]);
    const handler = procedure("createAndAdd", ["orgs", "members"], { ...globals(), addOrgMember: add });
    await expect(handler({ ctx: ctx(), input: { orgId: 10, name: "Hijack", email: "member@example.invalid", password: "ignored-password", role: "user" } })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(add).not.toHaveBeenCalled(); expect(fake.writes).toHaveLength(0);
  });
  it("existing same-school member stays usable without changing password/name/role", async () => {
    const add = vi.fn(); const handler = procedure("createAndAdd", ["orgs", "members"], { ...globals(), addOrgMember: add });
    expect(await handler({ ctx: ctx(), input: { orgId: 10, name: "Ignored", email: "member@example.invalid", password: "ignored-password", role: "org_admin" } })).toMatchObject({ success: true, userId: 8 });
    expect(add).not.toHaveBeenCalled(); expect(fake.rows.get(users)![0]).toMatchObject({ name: "Learner", role: "user", passwordHash: "UNCHANGED" });
  });
});
