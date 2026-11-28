import { beforeEach, describe, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ db: null as any, rows: new Map<any, any[]>(), writes: [] as any[], org: vi.fn(), member: vi.fn(), require: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => fake.db, getOrgById: (...args: any[]) => fake.org(...args), getOrgMember: (...args: any[]) => fake.member(...args), requireOrgAdmin: (...args: any[]) => fake.require(...args) }));
vi.mock("drizzle-orm", async original => ({ ...await original<typeof import("drizzle-orm")>(), ...(await import("./course360LaunchTenantTestHarness")).course360LaunchTenantPredicates }));
import { organizations, orgMembers, orgLinks, users } from "../drizzle/schema";
import * as policies from "./lib/course360LaunchTenantSecurity";
import * as corrective from "./lib/course360LaunchCorrectiveSecurity";
import { course360LaunchTenantProcedure as procedure, course360LaunchTenantDatabase as database, course360LaunchTenantPredicates } from "./course360LaunchTenantTestHarness";
const ctx = (id = 1, role = "user") => ({ user: { id, role } });
const raw = `${"a".repeat(48)}.r2`;
const send = vi.fn(async () => true);
function globals() { return { ...course360LaunchTenantPredicates, ...policies, ...corrective, getDb: async () => fake.db, getOrgMember: fake.member, getOrgById: fake.org,
  getUserById: async (id: number) => fake.rows.get(users)?.find(u => u.id === id), getUserByEmail: async (email: string) => fake.rows.get(users)?.find(u => u.email === email),
  organizations, orgMembers, orgLinks, users, nanoid: () => "a".repeat(48), sendEmail: send, getOrgLinkInvitationUrl: (_: any, token: string) => `https://school-a.invalid/org-link?token=${token}` }; }
function seedLink(patch = {}) { fake.rows.set(orgLinks, [{ id: 11, primaryOrgId: 10, linkedOrgId: 20, initiatedByUserId: 1, inviteToken: policies.course360LaunchTenantLinkToken(raw), inviteTokenExpiry: new Date(Date.now() + 3600000), status: "pending", ...patch }]); }
beforeEach(() => {
  vi.clearAllMocks(); fake.rows.clear(); fake.writes.length = 0; fake.db = database(fake.rows, fake.writes);
  fake.rows.set(organizations, [{ id: 10, name: "School A", slug: "school-a", isActive: true, ownerId: 1 }, { id: 20, name: "School B", slug: "school-b", isActive: true, ownerId: 2 }, { id: 30, name: "School C", slug: "school-c", isActive: true, ownerId: 3 }]);
  fake.rows.set(users, [{ id: 1, role: "user", email: "a@invalid.example" }, { id: 2, role: "user", email: "b@invalid.example" }, { id: 3, role: "site_admin", email: "c@invalid.example" }]);
  fake.rows.set(orgMembers, [{ id: 1, orgId: 10, userId: 1, role: "org_super_admin" }, { id: 2, orgId: 20, userId: 2, role: "org_admin" }, { id: 3, orgId: 20, userId: 4, role: "member" }]);
  fake.org.mockImplementation(async id => fake.rows.get(organizations)?.find(o => o.id === id));
  fake.member.mockImplementation(async (orgId, userId) => fake.rows.get(orgMembers)?.find(m => m.orgId === orgId && m.userId === userId));
  fake.require.mockImplementation(async (id, role, orgId) => {
    if (["site_owner", "site_admin"].includes(role)) return orgId;
    if (!(fake.rows.get(orgMembers) ?? []).some(m => m.userId === id && m.orgId === orgId && ["org_super_admin", "org_admin"].includes(m.role))) throw new Error("Source exact admin denied");
    return orgId;
  });
});
describe("actual org linking consent and concurrent acceptance", () => {
  it("source admin A cannot initiate as school B", async () => {
    await expect(procedure("initiate", ["orgs", "link"], globals())({ ctx: ctx(), input: { primaryOrgId: 20, linkedOrgEmail: "b@invalid.example", targetOrgId: 30 } })).rejects.toThrow("Source exact admin denied");
    expect(fake.writes).toHaveLength(0); expect(send).not.toHaveBeenCalled();
  });
  it("recipient cannot be bound to an unrelated school by explicit target ID", async () => {
    await expect(procedure("initiate", ["orgs", "link"], globals())({ ctx: ctx(), input: { primaryOrgId: 10, linkedOrgEmail: "b@invalid.example", targetOrgId: 30 } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fake.writes).toHaveLength(0);
  });
  it("legitimate source/recipient link persists only recipient-bound token digest and grants no membership", async () => {
    const result = await procedure("initiate", ["orgs", "link"], globals())({ ctx: ctx(), input: { primaryOrgId: 10, linkedOrgEmail: "b@invalid.example", targetOrgId: 20 } });
    expect(result.linkedOrgId).toBe(20); expect(send).toHaveBeenCalledOnce();
    expect(fake.writes).toHaveLength(1); expect(fake.writes[0].table).toBe(orgLinks);
    expect(fake.writes[0].patch.inviteToken).toMatch(/^sha256:r2:[a-f0-9]{64}$/); expect(fake.writes[0].patch.inviteToken).not.toContain("a".repeat(48));
    expect(fake.rows.get(orgMembers)).toHaveLength(3);
  });
  it("pending-list authorization is exact, before pending-school read", async () => {
    seedLink(); await expect(procedure("listPending", ["orgs", "link"], globals())({ ctx: ctx(), input: { orgId: 20 } })).rejects.toThrow("Source exact admin denied");
    const result = await procedure("listPending", ["orgs", "link"], globals())({ ctx: ctx(), input: { orgId: 10 } }); expect(result).toHaveLength(1); expect(JSON.stringify(result)).not.toContain("sha256");
  });
  it("new recipient-bound token rejects another target admin and global unrelated administrator", async () => {
    seedLink(); fake.rows.get(orgMembers)!.push({ orgId: 20, userId: 5, role: "org_admin" });
    for (const actor of [ctx(5), ctx(3, "site_admin")]) await expect(procedure("accept", ["orgs", "link"], globals())({ ctx: actor, input: { token: raw } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fake.writes).toHaveLength(0);
  });
  it("legacy valid raw invitations remain readable but unrelated platform admin cannot bypass school consent", async () => {
    seedLink({ inviteToken: "legacy-valid-token" });
    const handler = procedure("accept", ["orgs", "link"], globals());
    await expect(handler({ ctx: ctx(3, "site_admin"), input: { token: "legacy-valid-token" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await handler({ ctx: ctx(2), input: { token: "legacy-valid-token" } })).toEqual({ ok: true });
  });
  it("concurrent recipient acceptance has exactly one successful compare-and-set", async () => {
    seedLink(); const handler = procedure("accept", ["orgs", "link"], globals());
    const results = await Promise.allSettled([handler({ ctx: ctx(2), input: { token: raw } }), handler({ ctx: ctx(2), input: { token: raw } })]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1); expect(results.filter(r => r.status === "rejected")).toHaveLength(1);
    expect(fake.rows.get(orgLinks)![0].status).toBe("accepted");
    expect(fake.writes.filter(write => write.ids?.length === 1)).toHaveLength(1);
  });
  it("expired tokens and removed source authority reject without acceptance", async () => {
    seedLink({ inviteTokenExpiry: new Date(Date.now() - 1) }); const handler = procedure("accept", ["orgs", "link"], globals());
    await expect(handler({ ctx: ctx(2), input: { token: raw } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    seedLink(); fake.rows.set(orgMembers, fake.rows.get(orgMembers)!.filter(m => m.userId !== 1));
    await expect(handler({ ctx: ctx(2), input: { token: raw } })).rejects.toThrow("Source exact admin denied"); expect(fake.writes).toHaveLength(0);
  });
});
