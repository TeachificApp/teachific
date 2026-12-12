import { describe, expect, it } from "vitest";
import { pickAffiliateFields } from "./lmsRouter";
import { decodeCertificatePdfDataUri } from "./routers/lmsAdminRouter";

describe("affiliate updates", () => {
  it("keeps only editable affiliate fields", () => {
    expect(pickAffiliateFields({
      id: 4, orgId: 99, name: " Ann ", commissionType: "fixed", commissionValue: 15,
      isActive: false, totalEarned: 1000, code: "HACK",
    })).toEqual({ name: "Ann", commissionType: "fixed", commissionValue: 15, isActive: false });
  });
  it("ignores bad commission values", () => {
    expect(pickAffiliateFields({ commissionType: "other", commissionValue: -2 })).toEqual({});
  });
});

describe("certificate PDF upload", () => {
  const pdf = (body: string) => `data:application/pdf;base64,${Buffer.from(body).toString("base64")}`;
  it("accepts a PDF", () => {
    expect(decodeCertificatePdfDataUri(pdf("%PDF-1.7 hello")).subarray(0, 5).toString()).toBe("%PDF-");
  });
  it("refuses other files", () => {
    expect(() => decodeCertificatePdfDataUri(pdf("<html>"))).toThrow(/not a valid PDF/);
    expect(() => decodeCertificatePdfDataUri("data:image/png;base64,AAAA")).toThrow(/Upload a PDF/);
  });
});

import { cmePlanAllowed } from "./lib/cmeEntitlement";

describe("CME plan gate", () => {
  it("allows only active Pro and Enterprise schools", () => {
    expect(cmePlanAllowed({ plan: "pro", status: "active", assignedByUserId: 1 } as any)).toBe(true);
    expect(cmePlanAllowed({ plan: "enterprise", status: "active", assignedByUserId: 1 } as any)).toBe(true);
    expect(cmePlanAllowed({ plan: "builder", status: "active", assignedByUserId: 1 } as any)).toBe(false);
    expect(cmePlanAllowed({ plan: "pro", status: "cancelled", assignedByUserId: 1 } as any)).toBe(false);
    expect(cmePlanAllowed(null)).toBe(false);
  });
});
