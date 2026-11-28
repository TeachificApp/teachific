import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
const fake = vi.hoisted(() => ({ db: null as any, rows: new Map<any, any[]>(), writes: [] as any[], member: vi.fn(), org: vi.fn(), require: vi.fn(), user: vi.fn(), send: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => fake.db, getOrgById: (...args: any[]) => fake.org(...args), getOrgMember: (...args: any[]) => fake.member(...args), getUserById: (...args: any[]) => fake.user(...args), requireOrgAdmin: (...args: any[]) => fake.require(...args) }));
vi.mock("drizzle-orm", async original => ({ ...await original<typeof import("drizzle-orm")>(), ...(await import("./course360LaunchTenantTestHarness")).course360LaunchTenantPredicates }));
vi.mock("./_core/email", () => ({ sendEmailViaOrg: (...args: any[]) => fake.send(...args) }));
import { organizations, orgMembers, users, userActivityLogs } from "../drizzle/schema";
import { course360LaunchTenantInviteExisting as invite, course360LaunchTenantAcceptInvitation as accept, course360LaunchTenantReviewInvitation as review } from "./lib/course360LaunchTenantInvitations";
import { course360LaunchTenantDatabase as database } from "./course360LaunchTenantTestHarness";
const actor = { id: 1, role: "user" }; const recipient = { id: 8, role: "user" };
const raw = "c".repeat(64);
function seed(patch = {}) { fake.rows.set(userActivityLogs, [{ id: 40, userId: 8, eventType: "course360_member_invitation", path: `course360-member-invite:${createHash("sha256").update(raw).digest("hex")}`, metadata: { orgId: 10, invitedBy: 1, role: "org_admin", expiresAt: Date.now() + 3600000, ...patch } }]); }
beforeEach(() => {
  vi.clearAllMocks(); fake.rows.clear(); fake.writes.length = 0; fake.db = database(fake.rows, fake.writes); fake.send.mockResolvedValue(true);
  fake.rows.set(organizations, [{ id: 10, ownerId: 1, name: "School A", slug: "a", isActive: true }, { id: 20, ownerId: 2, name: "School B", slug: "b", isActive: true }]);
  fake.rows.set(orgMembers, [{ id: 1, orgId: 10, userId: 1, role: "org_super_admin" }, { id: 2, orgId: 20, userId: 8, role: "member" }]);
  fake.rows.set(users, [{ id: 1, role: "user", emailVerified: true }, { id: 8, role: "user", emailVerified: true, email: "owner@example.invalid", passwordHash: "OLD_HASH" }]);
  fake.org.mockImplementation(async id => fake.rows.get(organizations)?.find(o => o.id === id)); fake.member.mockImplementation(async (orgId, userId) => fake.rows.get(orgMembers)?.find(m => m.orgId === orgId && m.userId === userId));
  fake.user.mockImplementation(async id => fake.rows.get(users)?.find(u => u.id === id));
  fake.require.mockImplementation(async (id, role, orgId) => { if (!(fake.rows.get(orgMembers) ?? []).some(m => m.userId === id && m.orgId === orgId && ["org_admin", "org_super_admin"].includes(m.role))) throw new Error("Exact admin denied"); return orgId; });
});
describe("owner-accepted existing identity membership invitations", () => {
  it("sending an invitation stores only a digest and never attaches or changes credentials", async () => {
    expect(await invite(actor, { orgId: 10, userId: 8, role: "org_admin" })).toMatchObject({ success: true, invitationPending: true });
    expect(fake.writes).toHaveLength(1); expect(fake.writes[0].table).toBe(userActivityLogs); expect(fake.writes[0].patch.path).toMatch(/^course360-member-invite:[a-f0-9]{64}$/);
    expect(fake.rows.get(orgMembers)).toHaveLength(2); expect(fake.rows.get(users)![1]).toMatchObject({ role: "user", passwordHash: "OLD_HASH" });
    const html = fake.send.mock.calls[0][0].htmlBody; const token = /schoolInvitation=([a-f0-9]{64})/.exec(html)![1];
    expect(JSON.stringify(fake.writes.map(write => write.patch))).not.toContain(token);
  });
  it("verified exact recipient accepts membership without changing other schools or global authority", async () => {
    seed(); expect(await accept(recipient, raw)).toEqual({ success: true, orgId: 10, membershipCreated: true });
    expect(fake.rows.get(orgMembers)).toHaveLength(3); expect(fake.rows.get(orgMembers)![1].orgId).toBe(20);
    expect(fake.rows.get(users)![1]).toMatchObject({ role: "user", passwordHash: "OLD_HASH" }); expect(fake.writes.every(w => w.table !== users)).toBe(true);
    await expect(accept(recipient, raw)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("wrong signed-in identity or unverified recipient cannot claim school membership", async () => {
    seed(); await expect(accept(actor, raw)).rejects.toMatchObject({ code: "NOT_FOUND" });
    fake.rows.get(users)![1].emailVerified = false;
    await expect(accept(recipient, raw)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(fake.writes).toHaveLength(0);
  });
  it("expiry and removed source admin prevent acceptance", async () => {
    seed({ expiresAt: Date.now() - 1 }); await expect(accept(recipient, raw)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    seed(); fake.rows.set(orgMembers, fake.rows.get(orgMembers)!.filter(m => m.userId !== 1));
    await expect(accept(recipient, raw)).rejects.toThrow("Exact admin denied"); expect(fake.writes).toHaveLength(0);
  });
  it("concurrent acceptance yields one consent and one membership insert", async () => {
    seed(); const result = await Promise.allSettled([accept(recipient, raw), accept(recipient, raw)]);
    expect(result.filter(r => r.status === "fulfilled")).toHaveLength(1); expect(result.filter(r => r.status === "rejected")).toHaveLength(1);
    expect(fake.writes.filter(w => w.table === orgMembers)).toHaveLength(1);
  });
  it("review is recipient-bound, safe and makes no membership decision automatically", async () => {
    seed(); expect(await review(recipient, raw)).toMatchObject({ schoolName: "School A", role: "org_admin", changesExistingCredentials: false });
    await expect(review(actor, raw)).rejects.toMatchObject({ code: "NOT_FOUND" }); expect(fake.writes).toHaveLength(0);
  });
  it("saved email failure is actionable and never falsely reports acceptance", async () => {
    fake.send.mockResolvedValue(false); await expect(invite(actor, { orgId: 10, userId: 8, role: "member" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(fake.rows.get(orgMembers)).toHaveLength(2);
  });
});
