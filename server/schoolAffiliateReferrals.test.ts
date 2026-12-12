import { describe, expect, it } from "vitest";
import { affiliateCommission, normalizeAffiliateCode } from "./lib/schoolAffiliateReferrals";

describe("school affiliate commission", () => {
  it("uses the member's percentage", () => {
    expect(affiliateCommission(200, { commissionType: "percentage", commissionValue: 20 }, null)).toEqual({ amount: 40, label: "20%" });
  });
  it("lets the course rate win over the member's rate", () => {
    expect(affiliateCommission(99.99, { commissionType: "fixed", commissionValue: 50 }, 10).amount).toBe(10);
  });
  it("caps a fixed commission at the sale amount", () => {
    expect(affiliateCommission(30, { commissionType: "fixed", commissionValue: 50 }, null).amount).toBe(30);
  });
  it("never goes above 100% or below zero", () => {
    expect(affiliateCommission(100, { commissionType: "percentage", commissionValue: 250 }, null).amount).toBe(100);
    expect(affiliateCommission(-5, { commissionType: "percentage", commissionValue: 20 }, null).amount).toBe(0);
  });
  it("normalizes referral codes and rejects unsafe ones", () => {
    expect(normalizeAffiliateCode(" jordan_10 ")).toBe("JORDAN_10");
    expect(normalizeAffiliateCode("bad code!")).toBeNull();
    expect(normalizeAffiliateCode("")).toBeNull();
  });
});
