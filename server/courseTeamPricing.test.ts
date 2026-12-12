import { describe, expect, it } from "vitest";
import { teamDiscountPercent, teamPerSeatPrice, teamTierBilling } from "./lib/courseTeamPricing";
import { courseSettingRequiredPlan } from "../shared/courseSettingsPlanGates";
import { getLimits } from "../shared/tierLimits";

describe("course team pricing tiers", () => {
  it("computes per-seat price from the course price and discount", () => {
    expect(teamPerSeatPrice(39.97, 15)).toBe(33.97);
    expect(teamPerSeatPrice(100, 0)).toBe(100);
    expect(teamPerSeatPrice(100, 150)).toBe(0);
  });

  it("recovers the discount so a price change keeps each tier's percent off", () => {
    const perSeat = teamPerSeatPrice(200, 20);
    const discount = teamDiscountPercent(200, perSeat);
    expect(discount).toBe(20);
    expect(teamPerSeatPrice(300, discount)).toBe(240);
  });

  it("bills team tiers the way the course bills", () => {
    expect(teamTierBilling({ pricingType: "one_time" })).toEqual({ pricingType: "one_time", subscriptionInterval: null });
    expect(teamTierBilling({ pricingType: "trial_then_subscription", subscriptionInterval: "annual" })).toEqual({ pricingType: "subscription", subscriptionInterval: "annual" });
  });
});

describe("course settings plan gates", () => {
  it("offers affiliates and team pricing only on Pro and above", () => {
    expect(courseSettingRequiredPlan("affiliates")).toBe("pro");
    expect(courseSettingRequiredPlan("teamPricing")).toBe("pro");
    expect(getLimits("builder").affiliates).toBe(false);
    expect(getLimits("enterprise").teamPricing).toBe(true);
  });

  it("keeps drip on Builder, certificates on Starter and upsells on Builder", () => {
    expect(courseSettingRequiredPlan("drip")).toBe("builder");
    expect(courseSettingRequiredPlan("certificate")).toBe("starter");
    expect(courseSettingRequiredPlan("upsell")).toBe("builder");
  });
});
