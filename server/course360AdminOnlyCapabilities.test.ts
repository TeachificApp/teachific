import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
const m = vi.hoisted(() => ({ mode: "disabled" as "disabled" | "complimentary" | "payment_required", records: [] as any[], grants: [] as any[], enabledRead: vi.fn(), selected: 7 as number | null, active: true, member: { role: "org_admin", memberSubRole: "basic_member" } as any, user: { id: 10, role: "user", studioAccess: "bundle", creatorAccess: "bundle" } as any, paymentDb: vi.fn(), queries: [] as string[], db: null as any }));
vi.mock("./db", () => ({ getDb: async () => m.db, getUserById: async () => m.user, getOrgMember: async () => m.member }));
vi.mock("./lib/course360PrivateToolProfiles", () => ({ getCourse360PrivateToolProfilePolicy: async (...args: unknown[]) => { m.enabledRead(...args); return m.mode; } }));
vi.mock("./lib/course360PaymentLedger", async importOriginal => {
  const actual = await importOriginal<typeof import("./lib/course360PaymentLedger")>();
  return { ...actual, getCourse360PaymentDb: async () => { m.paymentDb(); return m.db; } };
});
import { configureCourse360AppCapabilityLedger, getCourse360AppCapabilityStatus, requireCourse360AppCapability } from "./lib/course360AppCapabilities";
beforeEach(() => {
  vi.clearAllMocks(); m.mode = "disabled"; m.selected = 7; m.active = true;
  m.user = { id: 10, role: "user", studioAccess: "bundle", creatorAccess: "bundle" };
  m.member = { role: "org_admin", memberSubRole: "basic_member" }; m.queries = [];
  m.records = [{ tier: "web", rawStatus: "active", currentPeriodEnd: new Date("2099-01-01T00:00:00Z"), trialEnd: null }]; m.grants = [];
  m.db = {
    select: () => {
      let table: string;
      const rows = () => {
        m.queries.push(table);
        if (table === "user_active_org") return m.selected && m.active ? [{ orgId: m.selected }] : [];
        if (table === "course360_payment_app_subscriptions") return m.records;
        if (table === "course360_payment_manual_grants") return m.grants;
        return [];
      };
      const chain: any = { from: (value: any) => { table = getTableName(value); return chain; }, innerJoin: () => chain, where: () => chain, limit: async () => rows(), then: (resolve: any, reject: any) => Promise.resolve().then(rows).then(resolve, reject) };
      return chain;
    }, insert: () => ({ values: vi.fn() }),
  };
  configureCourse360AppCapabilityLedger({ getDb: async () => m.db, accountId: "acct_privatepolicyfixture", livemode: false });
});

describe("explicit private Web profile gate precedes every old entitlement source", () => {
  it.each(["studio", "creator"] as const)("denies %s without a reserved profile grant even when old paid rows are available", async app => {
    const result = await getCourse360AppCapabilityStatus(10, app, "web");
    expect(result).toMatchObject({ orgId: 7, access: { isActive: false }, isPaid: false, hasManualGrant: false, platformSupport: false, schoolIncluded: false });
    expect(result.reason).toContain("platform administrator");
    expect(m.enabledRead).toHaveBeenCalledWith(7, 10, app);
    expect(m.paymentDb).not.toHaveBeenCalled();
    expect(m.queries).not.toContain("org_subscriptions");
    expect(m.queries).not.toContain("course360_payment_app_subscriptions");
  });
  it.each(["site_owner", "site_admin"])("does not turn persisted %s support authority into a profile enablement", async role => {
    m.user.role = role; m.member = null;
    await expect(requireCourse360AppCapability(10, "studio", "web")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.enabledRead).toHaveBeenCalledWith(7, 10, "studio");
  });
  it.each(["studio", "creator"] as const)("allows enabled %s Web with manual provenance, not fabricated paid/support/included state", async app => {
    m.mode = "complimentary";
    expect(await requireCourse360AppCapability(10, app, "web")).toMatchObject({ orgId: 7, access: { tier: "web", isActive: true, hasManualGrant: true, isInTrial: false }, isPaid: false, hasManualGrant: true, platformSupport: false, schoolIncluded: false, reason: null });
    expect(m.paymentDb).not.toHaveBeenCalled();
  });
  it.each((["site_owner", "site_admin"] as const).flatMap(role =>
    (["studio", "creator"] as const).flatMap(app =>
      (["complimentary", "payment_required"] as const).flatMap(mode =>
        (["missing", "basic-learner"] as const).map(membership => ({ role, app, mode, membership }))))))(
    "denies approved $role/$app/$mode with $membership school membership", async ({ role, app, mode, membership }) => {
      m.user.role = role; m.mode = mode;
      m.member = membership === "missing" ? null : { role: "member", memberSubRole: "basic_member" };
      const records = structuredClone(m.records);
      const result = await getCourse360AppCapabilityStatus(10, app, "web");
      expect(result).toMatchObject({ orgId: 7, profileMode: mode, paymentRequired: false, platformSupport: false, hasManualGrant: false, isPaid: false, access: { isActive: false } });
      expect(result.reason).toContain("author membership");
      await expect(requireCourse360AppCapability(10, app, "web")).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(m.paymentDb).not.toHaveBeenCalled(); expect(m.records).toEqual(records); expect(m.grants).toEqual([]);
    });
  it.each(["complimentary", "payment_required"] as const)("rechecks platform author demotion/removal in %s mode", async mode => {
    m.user.role = "site_admin"; m.mode = mode;
    await expect(requireCourse360AppCapability(10, "creator", "web")).resolves.toMatchObject({ orgId: 7 });
    m.member = { role: "member", memberSubRole: "basic_member" };
    await expect(requireCourse360AppCapability(10, "creator", "web")).rejects.toMatchObject({ code: "FORBIDDEN" });
    m.member = null;
    await expect(requireCourse360AppCapability(10, "creator", "web")).rejects.toMatchObject({ code: "FORBIDDEN" });
    m.member = { role: "member", memberSubRole: "instructor" };
    await expect(requireCourse360AppCapability(10, "creator", "web")).resolves.toMatchObject({ orgId: 7 });
    expect(m.mode).toBe(mode); expect(m.records[0].rawStatus).toBe("active");
  });
  it("rechecks enablement on every request, so toggling off is effective without changing subscription history", async () => {
    m.mode = "complimentary";
    await expect(requireCourse360AppCapability(10, "creator", "web")).resolves.toMatchObject({ orgId: 7 });
    m.mode = "disabled";
    await expect(requireCourse360AppCapability(10, "creator", "web")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.user.creatorAccess).toBe("bundle");
    expect(m.enabledRead).toHaveBeenCalledTimes(2);
  });
  it("does not infer the same grant when the persisted active school changes", async () => {
    await getCourse360AppCapabilityStatus(10, "creator", "web");
    m.selected = 8;
    await getCourse360AppCapabilityStatus(10, "creator", "web");
    expect(m.enabledRead.mock.calls).toEqual([[7, 10, "creator"], [8, 10, "creator"]]);
  });
  it.each(["missing", "inactive", "not-member", "basic-learner"])("preserves school/author boundary for %s", async reason => {
    m.mode = "complimentary";
    if (reason === "missing") m.selected = null;
    if (reason === "inactive") m.active = false;
    if (reason === "not-member") m.member = null;
    if (reason === "basic-learner") m.member = { role: "member", memberSubRole: "basic_member" };
    await expect(requireCourse360AppCapability(10, "creator", "web")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.enabledRead).not.toHaveBeenCalled();
  });
  it("retains instructor authority as an independent prerequisite", async () => {
    m.mode = "complimentary"; m.member = { role: "member", memberSubRole: "instructor" };
    await expect(requireCourse360AppCapability(10, "creator", "web")).resolves.toMatchObject({ orgId: 7 });
  });
  it("leaves the public Quiz Creator add-on on its canonical paid entitlement path", async () => {
    const result = await requireCourse360AppCapability(10, "quiz_creator", "web");
    expect(result).toMatchObject({ orgId: 7, access: { isActive: true, isPaid: true }, hasManualGrant: false });
    expect(m.enabledRead).not.toHaveBeenCalled();
    expect(m.paymentDb).toHaveBeenCalled();
  });
  it("retains desktop entitlement handling separately from the private Web toggles", async () => {
    expect((await getCourse360AppCapabilityStatus(10, "creator", "desktop")).access.isActive).toBe(false);
    expect(m.enabledRead).not.toHaveBeenCalled();
    expect(m.paymentDb).toHaveBeenCalled();
  });
});


describe("administrator-approved payment is not activation", () => {
  it.each(["studio", "creator"] as const)("allows approved %s only after canonical active paid Web state", async app => {
    m.mode = "payment_required";
    expect(await requireCourse360AppCapability(10, app, "web")).toMatchObject({ orgId: 7, profileMode: "payment_required", paymentRequired: false, isPaid: true, hasManualGrant: false, access: { tier: "web", isActive: true, isInTrial: false } });
    expect(m.paymentDb).toHaveBeenCalled();
  });
  it.each(["trialing", "past_due", "unpaid", "incomplete", "incomplete_expired", "paused", "canceled"])("does not activate payment-required mode for %s", async rawStatus => {
    m.mode = "payment_required"; m.records[0].rawStatus = rawStatus; m.records[0].trialEnd = new Date("2099-01-01T00:00:00Z");
    expect(await getCourse360AppCapabilityStatus(10, "creator", "web")).toMatchObject({ profileMode: "payment_required", paymentRequired: true, isPaid: false, hasManualGrant: false, access: { isActive: false } });
    await expect(requireCourse360AppCapability(10, "creator", "web")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("does not activate from an old manual grant or payment approval marker", async () => {
    m.mode = "payment_required"; m.records = []; m.grants = [{ tier: "web", source: "old-manual", expiresAt: null, revokedAt: null }, { tier: "web", source: "admin-profile-private-tools:v1:payment-required", expiresAt: null, revokedAt: null }];
    expect(await getCourse360AppCapabilityStatus(10, "studio", "web")).toMatchObject({ paymentRequired: true, hasManualGrant: false, access: { isActive: false } });
  });
  it("does not activate Web from a paid Desktop subscription", async () => {
    m.mode = "payment_required"; m.records[0].tier = "desktop";
    expect(await getCourse360AppCapabilityStatus(10, "studio", "web")).toMatchObject({ paymentRequired: true, access: { isActive: false } });
  });
  it("denies expired paid-through state", async () => {
    m.mode = "payment_required"; m.records[0].currentPeriodEnd = new Date("2000-01-01T00:00:00Z");
    expect(await getCourse360AppCapabilityStatus(10, "creator", "web")).toMatchObject({ paymentRequired: true, access: { isActive: false } });
  });
  it("revokes paid tool use when profile approval is disabled without mutating paid records", async () => {
    m.mode = "payment_required"; await expect(requireCourse360AppCapability(10, "studio", "web")).resolves.toMatchObject({ isPaid: true });
    m.mode = "disabled"; await expect(requireCourse360AppCapability(10, "studio", "web")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.records[0].rawStatus).toBe("active");
  });
  it("complimentary activation ignores unpaid billing history", async () => {
    m.mode = "complimentary"; m.records[0].rawStatus = "unpaid";
    expect(await requireCourse360AppCapability(10, "creator", "web")).toMatchObject({ profileMode: "complimentary", paymentRequired: false, isPaid: false, hasManualGrant: true });
    expect(m.paymentDb).not.toHaveBeenCalled();
  });
});
