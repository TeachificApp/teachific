import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const fake = vi.hoisted(() => ({ db: null as any, rows: new Map<any, any[]>(), writes: [] as any[], orgId: 10, member: vi.fn(), org: vi.fn(), require: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => fake.db, getOrgMember: (...args: any[]) => fake.member(...args), getOrgById: (...args: any[]) => fake.org(...args), requireOrgAdmin: (...args: any[]) => fake.require(...args) }));
vi.mock("drizzle-orm", async original => ({ ...await original<typeof import("drizzle-orm")>(), ...(await import("./course360LaunchTenantTestHarness")).course360LaunchTenantPredicates }));
import { organizations, orgMembers, orgLinks, users } from "../drizzle/schema";
import * as policies from "./lib/course360LaunchTenantSecurity";
import { course360LaunchTenantProcedure as procedure, course360LaunchTenantFunction as dbFunction, course360LaunchTenantDatabase as database, course360LaunchTenantPredicates } from "./course360LaunchTenantTestHarness";
const a: any = { id: 10, name: "School A", slug: "school-a", isActive: true, ownerId: 1, logoUrl: "https://assets.invalid/a.png", customSenderEmail: "office@school-a.invalid", customSenderName: "School A", adminNotes: "PRIVATE_NOTE", ownStripeSecretKeyEncrypted: "PRIVATE_STRIPE", ownSendGridKeyEncrypted: "PRIVATE_SENDGRID", printifyApiKey: "PRIVATE_PRINT", cmeDriveRefreshToken: "PRIVATE_REFRESH" };
const b: any = { ...a, id: 20, name: "School B", slug: "school-b", ownerId: 2 };
const person: any = { id: 8, role: "user", name: "Learner", email: "learner@invalid.example", passwordHash: "PRIVATE_PASSWORD", resetToken: "PRIVATE_RESET", emailVerificationToken: "PRIVATE_VERIFY", unsubscribeToken: "PRIVATE_UNSUBSCRIBE" };
const ctx = (id = 1, role = "user") => ({ user: { id, role } });
function globals(extra = {}) {
  return { ...course360LaunchTenantPredicates, ...policies, getDb: async () => fake.db, getOrgMember: fake.member, getOrgById: fake.org,
    getOrgBySlug: async (slug: string) => fake.rows.get(organizations)?.find(o => o.slug === slug), getOrgMembers: async (orgId: number) => fake.rows.get(orgMembers)?.filter(m => m.orgId === orgId) ?? [],
    getUserById: async (id: number) => fake.rows.get(users)?.find(u => u.id === id), getOrgSubscription: async (orgId: number) => ({ orgId, plan: "pro", status: "active", stripeCustomerId: "PRIVATE_CUSTOMER", adminNotes: "PRIVATE_BILLING_NOTE" }),
    getEffectiveSubscriptionPlan: (plan: string) => plan, getOrgIdForUserWithFallback: async () => fake.orgId,
    organizations, orgMembers, orgLinks, users, ...extra };
}
beforeEach(() => {
  vi.clearAllMocks(); fake.rows.clear(); fake.writes.length = 0; fake.db = database(fake.rows, fake.writes); fake.orgId = 10;
  fake.rows.set(organizations, [{ ...a }, { ...b }]); fake.rows.set(users, [{ ...person }, { id: 1, role: "user" }, { id: 2, role: "user" }]);
  fake.rows.set(orgMembers, [{ id: 1, orgId: 10, userId: 1, role: "org_super_admin" }, { id: 2, orgId: 20, userId: 2, role: "org_admin" }, { id: 3, orgId: 10, userId: 8, role: "member" }]);
  fake.member.mockImplementation(async (orgId, userId) => fake.rows.get(orgMembers)?.find(m => m.orgId === orgId && m.userId === userId));
  fake.org.mockImplementation(async id => fake.rows.get(organizations)?.find(o => o.id === id));
  fake.require.mockImplementation(async (id, role, orgId) => {
    const memberships = fake.rows.get(orgMembers) ?? [];
    if (["site_owner", "site_admin"].includes(role)) return orgId ?? 10;
    if (!memberships.some(m => m.userId === id && (!orgId || m.orgId === orgId) && ["org_super_admin", "org_admin"].includes(m.role))) throw new Error("Exact admin denied");
    return orgId ?? 10;
  });
});
function safe(value: any) { expect(JSON.stringify(value)).not.toContain("PRIVATE_"); }
describe("actual tenant read procedures and DTO serialization", () => {
  it("auth.me returns safe profile/product flags without password and bearer-token fields", async () => {
    const result = await procedure("me", ["auth"], globals())({ ctx: { user: { ...person, studioAccess: "web", isPremium: true } } });
    safe(result); expect(result.studioAccess).toBe("web"); expect(result.isPremium).toBe(true); expect(result).not.toHaveProperty("openId");
    expect(await procedure("me", ["auth"], globals())({ ctx: { user: null } })).toBeNull();
  });
  it.each(["get", "getBySlug"])("%s denies cross-school ID/slug and preserves safe own-school branding", async name => {
    const handler = procedure(name, ["orgs"], globals());
    await expect(handler({ ctx: ctx(), input: name === "get" ? { id: 20 } : { slug: "school-b" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const own = await handler({ ctx: ctx(8), input: name === "get" ? { id: 10 } : { slug: "school-a" } });
    expect(own.logoUrl).toBe(a.logoUrl); expect(own.customSenderEmail).toBe(a.customSenderEmail); expect(own).not.toHaveProperty("ownerId"); safe(own);
  });
  it("exact admin member list returns profile DTOs and no passwords/tokens", async () => {
    const handler = procedure("list", ["orgs", "members"], globals());
    await expect(handler({ ctx: ctx(), input: { orgId: 20 } })).rejects.toThrow("Exact admin denied");
    await expect(handler({ ctx: ctx(8), input: { orgId: 10 } })).rejects.toThrow("Exact admin denied");
    const own = await handler({ ctx: ctx(), input: { orgId: 10 } }); safe(own);
    expect(own.find((m: any) => m.userId === 8).user.email).toBe(person.email);
    expect(own.find((m: any) => m.userId === 8).user).not.toHaveProperty("passwordHash");
  });
  it("myContext returns role-appropriate own-school DTO and safe subscription", async () => {
    const result = await procedure("myContext", ["orgs"], globals())({ ctx: ctx(8), input: { subdomain: "school-a" } });
    safe(result); expect(result.role).toBe("member"); expect(result.subscription.plan).toBe("pro");
    expect(result.subscription).not.toHaveProperty("stripeCustomerId");
  });
  it("explicit foreign slug never silently falls back to a caller's other school", async () => {
    expect(await procedure("myContext", ["orgs"], globals())({ ctx: ctx(), input: { subdomain: "school-b" } })).toBeNull();
  });
  it("accepted link returns branding only, not inherited admin role or paid access", async () => {
    fake.rows.set(orgLinks, [{ id: 1, primaryOrgId: 10, linkedOrgId: 20, status: "accepted" }]);
    const result = await procedure("myContext", ["orgs"], globals())({ ctx: ctx(), input: { subdomain: "school-b" } });
    safe(result); expect(result.org.id).toBe(20); expect(result.role).toBe("member"); expect(result.subscription).toBeNull(); expect(result.permissions).toEqual({ branding: true, administer: false, contentAccess: false });
  });
  it("new unknown database columns cannot enter administrator or learner DTOs", () => {
    for (const role of ["member", "org_admin", "org_super_admin", "site_owner"]) {
      const result = policies.course360LaunchTenantOrgDto({ ...a, futureSecret: "PRIVATE_FUTURE" }, role); safe(result);
      expect(result).not.toHaveProperty("adminNotes"); expect(result).not.toHaveProperty("futureSecret");
    }
  });
  it("platform-selected active school wins over unrelated highest-role own school", async () => {
    fake.rows.get(orgMembers)!.push({ id: 4, orgId: 20, userId: 1, role: "org_admin" }); fake.orgId = 20;
    const result = await procedure("myContext", ["orgs"], globals())({ ctx: ctx(), input: {} }); expect(result.org.id).toBe(20); expect(result.role).toBe("org_admin");
  });
});
describe("persisted membership and global authority separation", () => {
  it("exact persisted org_super_admin with global user role can administer only that school", async () => {
    const actual = dbFunction("requireOrgAdmin", globals());
    expect(await actual(1, "user", 10)).toBe(10);
    await expect(actual(1, "org_super_admin", 20)).rejects.toMatchObject({ code: "FORBIDDEN" });
    fake.rows.get(organizations)![0].isActive = false;
    await expect(actual(1, "user", 10)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each(["addOrgMember", "updateOrgMemberRole"])("%s preserves existing global identity role", async name => {
    await dbFunction(name, globals())(10, 8, "org_super_admin");
    expect(fake.writes.every(write => write.table !== users)).toBe(true);
    expect(fake.rows.get(users)!.find(u => u.id === 8).role).toBe("user");
  });
  it.each(["site_owner", "site_admin", "org_super_admin", "org_admin", "instructor", "affiliate"])("school admin cannot manually control privileged %s identity", role => {
    try {
      policies.course360LaunchTenantIdentityPolicy({ id: 1, role: "user" }, { role }, 10, [{ orgId: 10, role: "member" }], false, "password");
      throw new Error("Privileged identity unexpectedly permitted");
    } catch (error) { expect(error).toMatchObject({ code: "FORBIDDEN" }); }
  });
  it("isolated nonprivileged reset remains permitted but shared/owner/global-email edits do not", () => {
    const actor = { id: 1, role: "user" }; const target = { role: "user" }; const own = [{ orgId: 10, role: "member" }];
    expect(() => policies.course360LaunchTenantIdentityPolicy(actor, target, 10, own, false, "password")).not.toThrow();
    expect(() => policies.course360LaunchTenantIdentityPolicy(actor, target, 10, [...own, { orgId: 20, role: "member" }], false, "password")).toThrow("Send password reset");
    expect(() => policies.course360LaunchTenantIdentityPolicy(actor, target, 10, own, true, "password")).toThrow("protected");
    expect(() => policies.course360LaunchTenantIdentityPolicy(actor, target, 10, own, false, "email")).toThrow("protected");
    expect(() => policies.course360LaunchTenantIdentityPolicy({ id: 1, role: "site_owner" }, { role: "site_owner" }, 10, [], true, "password")).not.toThrow();
  });
  it.each(["instructor", "group_manager"])("school administrative subrole %s is not an isolated nonprivileged reset target", memberSubRole => {
    expect(() => policies.course360LaunchTenantIdentityPolicy({ id: 1, role: "user" }, { role: "user" }, 10, [{ orgId: 10, role: "member", memberSubRole }], false, "password")).toThrow("protected");
  });
  it("users.update alternate cannot elevate to owner or modify an existing owner", async () => {
    const update = vi.fn(); const handler = procedure("update", ["users"], globals({ updateUser: update }));
    await expect(handler({ ctx: ctx(2, "site_admin"), input: { userId: 8, role: "site_owner" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    fake.rows.get(users)!.find(u => u.id === 8).role = "site_owner";
    await expect(handler({ ctx: ctx(2, "site_admin"), input: { userId: 8, email: "changed@example.invalid" } })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(update).not.toHaveBeenCalled();
    await handler({ ctx: ctx(2, "site_owner"), input: { userId: 8, role: "site_owner" } }); expect(update).toHaveBeenCalledOnce();
  });
  it("middleware uses persisted admin check and never demands a globally promoted role", () => {
    const source = readFileSync(new URL("./routers.ts", import.meta.url), "utf8");
    const middleware = source.slice(source.indexOf("const orgAdminProcedure"), source.indexOf("const ownerProcedure"));
    expect(middleware).toContain("await requireOrgAdmin(ctx.user.id, ctx.user.role)"); expect(middleware).not.toContain("includes(ctx.user.role)");
  });
});
