import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { hasTeachGamesEntitlement } from "./lib/teachGamesAccess";
import { course360LaunchTenantOrgDto } from "./lib/course360LaunchTenantSecurity";

const now = new Date("2026-12-04T18:00:00.000Z");
const future = new Date("2027-01-04T18:00:00.000Z");

const paid = {
  plan: "pro",
  status: "active",
  rawStripeStatus: "active",
  stripeSubscriptionId: "sub_school",
  currentPeriodEnd: future,
};

describe("Teach Games AS-01 entitlement", () => {
  it.each([
    ["Enterprise", { ...paid, plan: "enterprise" }],
    ["Pro", paid],
    ["valid paid trial", { plan: "pro", status: "trialing", rawStripeStatus: "trialing", trialEndsAt: future, currentPeriodEnd: future }],
    ["valid manual assignment", { plan: "enterprise", status: "active", assignedByUserId: 7, currentPeriodEnd: future }],
  ])("allows %s with a valid date/provenance record", (_label, subscription) => {
    expect(hasTeachGamesEntitlement(subscription, now)).toBe(true);
  });

  it.each([
    ["missing subscription", null],
    ["expired paid", { ...paid, currentPeriodEnd: new Date("2026-12-03T18:00:00.000Z") }],
    ["expired trial", { plan: "pro", status: "trialing", rawStripeStatus: "trialing", trialEndsAt: new Date("2026-12-03T18:00:00.000Z"), currentPeriodEnd: future }],
    ["unverified paid assignment", { plan: "pro", status: "active" }],
    ["unsupported plan", { ...paid, plan: "builder" }],
    ["unknown provider status", { ...paid, rawStripeStatus: "unpaid" }],
  ])("denies %s", (_label, subscription) => {
    expect(hasTeachGamesEntitlement(subscription, now)).toBe(false);
  });

  it("keeps the safe organization DTO free of plan and subscription credentials", () => {
    const dto = course360LaunchTenantOrgDto({ id: 10, name: "School", slug: "school", ownerId: 1, isActive: true, plan: "enterprise", stripeCustomerId: "private" } as any, "org_admin");
    expect(dto).not.toHaveProperty("plan");
    expect(dto).not.toHaveProperty("stripeCustomerId");
  });

  it("uses orgSubscriptions and preserves exact current-org/admin gates", () => {
    const source = readFileSync(new URL("./routers/teachGamesRouter.ts", import.meta.url), "utf8");
    expect(source).toContain("orgSubscriptions");
    expect(source).toContain("requireOrgAdmin(userId, role, orgId)");
    expect(source).not.toContain("organizations.plan");
    expect(source).not.toContain("ctx.user.role === \"site_owner\"");
  });
});
