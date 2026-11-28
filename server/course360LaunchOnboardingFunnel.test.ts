import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ select: vi.fn(), admin: vi.fn(), scope: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => ({ select: m.select }), requireOrgAdmin: m.admin, getOrgIdForUserWithFallback: m.scope }));
import { requireFunnel360School } from "./lib/funnel360Scope";
let subscription: any;
beforeEach(() => {
  vi.clearAllMocks(); m.scope.mockResolvedValue(7); m.admin.mockResolvedValue(7);
  subscription = { plan: "pro", status: "active", stripeSubscriptionId: "sub_fixture", currentPeriodEnd: new Date(Date.now() + 3600000) };
  m.select.mockImplementation(() => { let count = 0; const chain: any = { from: () => chain, where: () => chain, limit: async () => count++ === 0 ? [] : [] }; return chain; });
  let call = 0;
  m.select.mockImplementation(() => { const rows = call++ % 2 === 0 ? [{ id: 7, slug: "school", isActive: true }] : [subscription]; const chain: any = { from: () => chain, where: () => chain, limit: async () => rows }; return chain; });
});
const ctx = { user: { id: 10, role: "org_super_admin" } };
describe("launch actual advanced Funnel360 school gate", () => {
  it("keeps current exact-school Pro access and reviewed manual Enterprise", async () => {
    expect(await requireFunnel360School(ctx, true)).toMatchObject({ orgId: 7 });
    subscription = { plan: "enterprise", status: "active", assignedByUserId: 99 };
    expect(await requireFunnel360School(ctx, true)).toMatchObject({ orgId: 7 });
    expect(m.admin).toHaveBeenCalledWith(10, "org_super_admin", 7);
  });
  it.each(["expired-paid", "expired-trial", "provider-denied", "manual-expired", "unknown-paid"])("denies %s with cached usable status", async failure => {
    if (failure === "expired-paid") subscription.currentPeriodEnd = new Date(0);
    if (failure === "expired-trial") Object.assign(subscription, { status: "trialing", trialEndsAt: new Date(0) });
    if (failure === "provider-denied") subscription.rawStripeStatus = "unpaid";
    if (failure === "manual-expired") subscription = { plan: "enterprise", status: "active", assignedByUserId: 99, currentPeriodEnd: new Date(0) };
    if (failure === "unknown-paid") subscription = { plan: "pro", status: "active" };
    await expect(requireFunnel360School(ctx, true)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("retains ordinary school funnel access independently from advanced paid operations", async () => {
    subscription = { plan: "free", status: "active" };
    expect(await requireFunnel360School(ctx, false)).toMatchObject({ orgId: 7 });
    expect(m.select).toHaveBeenCalledTimes(1);
  });
});
