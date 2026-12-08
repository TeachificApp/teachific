import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { remapCopiedCourseCheckoutCtas, remapCheckoutUrlsInString } from "./lib/course360CopiedCourseCheckoutCtas";

const remap = { oldCourseId: 10, newCourseId: 99, oldSlug: "intro-course", newSlug: "intro-course-copy", courseType: "course" };

describe("copied course checkout CTAs", () => {
  it("points direct-checkout product pickers for the original course at the copy", () => {
    const blocks = [
      { type: "hero", data: { heroBehavior: "direct_checkout", heroCheckoutProductType: "course", heroCheckoutProductId: 10,
        buttons: [{ behavior: "direct_checkout", checkoutProductType: "course", checkoutProductId: 10 }] } },
      { type: "cta", data: { ctaBehavior: "direct_checkout", checkoutProductType: "course", checkoutProductId: "10" } },
      { type: "link", data: { linkBehavior: "direct_checkout", linkCheckoutProductType: "cohort", linkCheckoutProductId: 10 } },
    ];
    const out = JSON.parse(remapCopiedCourseCheckoutCtas(JSON.stringify(blocks), remap));
    expect(out[0].data.heroCheckoutProductId).toBe(99);
    expect(out[0].data.buttons[0].checkoutProductId).toBe(99);
    expect(out[1].data.checkoutProductId).toBe(99);
    expect(out[2].data.linkCheckoutProductId).toBe(99);
  });

  it("leaves CTAs for other products alone", () => {
    const blocks = [
      { data: { ctaBehavior: "direct_checkout", checkoutProductType: "course", checkoutProductId: 11 } },
      { data: { ctaBehavior: "direct_checkout", checkoutProductType: "download", checkoutProductId: 10 } },
      { data: { ctaBehavior: "pricing_option", ctaPricingOptionCourseId: 12, ctaPricingOptionId: 5 } },
    ];
    expect(remapCopiedCourseCheckoutCtas(blocks, remap)).toEqual(blocks);
  });

  it("turns pricing-option checkouts of the original course into the copy's default checkout", () => {
    const out = remapCopiedCourseCheckoutCtas(
      [{ data: { tiers: [{ ctaBehavior: "pricing_option", ctaPricingOptionCourseId: 10, ctaPricingOptionId: 4 }],
        buttons: [{ behavior: "pricing_option", pricingOptionCourseId: 10, pricingOptionId: 4 }] } }],
      remap,
    ) as any;
    expect(out[0].data.tiers[0]).toMatchObject({ ctaBehavior: "direct_checkout", checkoutProductType: "course", checkoutProductId: 99, ctaPricingOptionCourseId: null, ctaPricingOptionId: null });
    expect(out[0].data.buttons[0]).toMatchObject({ behavior: "direct_checkout", checkoutProductId: 99, pricingOptionCourseId: null, pricingOptionId: null });
  });

  it("rewrites hard-coded checkout URLs and drops original-course options", () => {
    expect(remapCheckoutUrlsInString("https://x.com/checkout/intro-course?option=4&utm=a", remap)).toBe("https://x.com/checkout/intro-course-copy?utm=a");
    expect(remapCheckoutUrlsInString("/checkout/course/intro-course?pricing_option_id=3", remap)).toBe("/checkout/course/intro-course-copy");
    expect(remapCheckoutUrlsInString('<a href="/courses/intro-course?pricingOptionId=2&amp;checkout=1">Buy</a>', remap)).toBe('<a href="/courses/intro-course-copy?checkout=1">Buy</a>');
    // Not a checkout link, or a different slug: unchanged.
    expect(remapCheckoutUrlsInString("/courses/intro-course", remap)).toBe("/courses/intro-course");
    expect(remapCheckoutUrlsInString("/checkout/intro-course-advanced", remap)).toBe("/checkout/intro-course-advanced");
  });

  it("is wired into course duplication", () => {
    const src = readFileSync(path.join(__dirname, "routers/lmsEnrollmentAdminRouter.ts"), "utf8");
    const dup = src.slice(src.indexOf("duplicateCourse: protectedProcedure"));
    expect(dup).toContain("remapCopiedCourseCheckoutCtas(lpRest.blocks, ctaRemap)");
    expect(dup).toContain("orgId: src.orgId");
  });
});
