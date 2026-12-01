import { describe, expect, it } from "vitest";
import { COURSE360_PUBLIC_OFFERING, COURSE360_PRIVATE_TOOL_PROFILE_SOURCE, course360IsPrivateTool, course360IsPublicAppPurchase, course360IsPublicCrossToolOffer } from "../shared/course360PublicOffering";
import { assertCourse360PublicAppPurchase, assertCourse360PublicCrossToolPurchase } from "./lib/course360PublicOfferingGuard";
import { COURSE360_PRICES } from "../shared/course360Pricing";

describe("owner-selected LMS and separate Quiz Creator public offering", () => {
  it("exposes school and Quiz, not Studio, Creator or the retained Creator packages", () => {
    expect(COURSE360_PUBLIC_OFFERING).toEqual({ school: true, quizCreator: true, studio: false, creator: false, creatorSchoolPackages: false });
    expect(Object.isFrozen(COURSE360_PUBLIC_OFFERING)).toBe(true);
  });
  it.each(["studio", "creator"])("recognizes only the exact private %s identifier", app => {
    expect(course360IsPrivateTool(app)).toBe(true);
    expect(course360IsPublicAppPurchase(app)).toBe(false);
    expect(() => assertCourse360PublicAppPurchase(app)).toThrow(/not available for registration, purchase or upgrade/);
  });
  it.each(["Studio", "creator_web", "studio_bundle", "quizcreator", "quiz_creator_web", "", null, undefined, {}, "platform"])("fails closed for unrecognized acquisition key %j", app => {
    expect(course360IsPublicAppPurchase(app)).toBe(false);
    expect(() => assertCourse360PublicAppPurchase(app)).toThrow();
  });
  it("keeps the canonical separate Quiz add-on purchasable", () => {
    expect(course360IsPrivateTool("quiz_creator")).toBe(false);
    expect(course360IsPublicAppPurchase("quiz_creator")).toBe(true);
    expect(() => assertCourse360PublicAppPurchase("quiz_creator")).not.toThrow();
  });
  it.each(["builder_creator_web", "pro_creator_web", null])("blocks new acquisition of retained package %j", key => {
    expect(course360IsPublicCrossToolOffer(key)).toBe(false);
    expect(() => assertCourse360PublicCrossToolPurchase()).toThrow(/separate Quiz Creator add-on/);
  });
  it("uses a dedicated profile source and retains every original private and Quiz catalog price", () => {
    expect(COURSE360_PRIVATE_TOOL_PROFILE_SOURCE).toBe("admin-profile-private-tools:v1");
    for (const app of ["studio", "creator", "quiz_creator"] as const) {
      for (const tier of ["web", "desktop", "bundle"] as const) {
        expect(COURSE360_PRICES[`${app}_${tier}`].monthly).toBeGreaterThan(0);
        expect(COURSE360_PRICES[`${app}_${tier}`].annual).toBeGreaterThan(0);
      }
    }
  });
});
