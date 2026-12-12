import { describe, expect, it } from "vitest";
import { chooseInPageCheckoutSrc, inPageCheckoutPath } from "../client/src/lib/inPageCheckout";
import { checkoutGoUrl, ctaHrefOrPageCheckout, pageProductCheckoutUrl } from "../client/src/lib/pageCheckoutProduct";
import { isLivePagePath, pageProductFromPath } from "../client/src/components/LiveCheckoutScope";
import { embeddedCheckoutPublishableKey } from "./routers/lmsCheckoutRouter";
import { CHECKOUT_GO_TYPES } from "./routes/checkoutGoRoute";

describe("in-page checkout frame src", () => {
  const target = { path: "/checkout/course/intro", url: "https://acme.course360.app/checkout/course/intro", orgSlug: "acme", customDomain: null };

  it("uses a relative path on the school's own host so the buyer stays signed in", () => {
    expect(chooseInPageCheckoutSrc(target, "acme.course360.app")).toBe("/checkout/course/intro?embed=1");
  });

  it("uses the school's custom domain path when the page is served there", () => {
    const custom = { ...target, url: "https://learn.acme.com/checkout/course/intro", customDomain: "learn.acme.com" };
    expect(chooseInPageCheckoutSrc(custom, "learn.acme.com")).toBe("/checkout/course/intro?embed=1");
    // The school's subdomain still counts as the school's host.
    expect(chooseInPageCheckoutSrc(custom, "acme.course360.app")).toBe("/checkout/course/intro?embed=1");
  });

  it("uses the absolute school URL anywhere else (editor previews)", () => {
    expect(chooseInPageCheckoutSrc(target, "app.course360.app")).toBe("https://acme.course360.app/checkout/course/intro?embed=1");
  });

  it("builds embed paths", () => {
    expect(inPageCheckoutPath("download", "my guide")).toBe("/checkout/download/my%20guide?embed=1");
  });
});

describe("page product from the URL", () => {
  it("knows the product of each public product page", () => {
    expect(pageProductFromPath("/courses/intro-to-echo")).toEqual({ contentType: "course", slug: "intro-to-echo" });
    expect(pageProductFromPath("/courses/intro-to-echo/player")).toEqual({ contentType: "course", slug: "intro-to-echo" });
    expect(pageProductFromPath("/learn/42/lesson/7")).toEqual({ contentType: "course", pickerType: "course", id: 42 });
    expect(pageProductFromPath("/downloads/cheat-sheet")).toEqual({ contentType: "download", slug: "cheat-sheet" });
    expect(pageProductFromPath("/shop/cheat-sheet")).toEqual({ contentType: "download", slug: "cheat-sheet" });
    expect(pageProductFromPath("/products/mug")).toEqual({ contentType: "physical_product", slug: "mug" });
    expect(pageProductFromPath("/webinar/live-qa/register")).toEqual({ contentType: "webinar", slug: "live-qa" });
    expect(pageProductFromPath("/p/about")).toBeNull();
  });

  it("treats public pages as live and editors as not live", () => {
    expect(isLivePagePath("/")).toBe(true);
    expect(isLivePagePath("/courses/intro")).toBe(true);
    expect(isLivePagePath("/p/about")).toBe(true);
    expect(isLivePagePath("/lms/courses/3/landing-builder")).toBe(false);
    expect(isLivePagePath("/products/memberships/3/edit")).toBe(false);
    expect(isLivePagePath("/admin/downloads/3/page-builder")).toBe(false);
    expect(isLivePagePath("/marketing/email/4/edit")).toBe(false);
  });
});

describe("checkout buttons", () => {
  it("links a picked product through the checkout redirect", () => {
    expect(checkoutGoUrl("course", 12)).toBe("/api/checkout/go/course/12");
    expect(checkoutGoUrl("physical", 3, 9)).toBe("/api/checkout/go/physical/3?option=9");
  });

  it("falls back to the page's product when the button URL is empty", () => {
    const product = { contentType: "download", slug: "guide" };
    expect(ctaHrefOrPageCheckout("", product)).toBe("/checkout/download/guide");
    expect(ctaHrefOrPageCheckout("#", product)).toBe("/checkout/download/guide");
    expect(ctaHrefOrPageCheckout("https://example.com", product)).toBe("https://example.com");
    expect(ctaHrefOrPageCheckout("", null)).toBe("#");
    expect(pageProductCheckoutUrl({ contentType: "course", pickerType: "course", id: 5 })).toBe("/api/checkout/go/course/5");
  });

  it("maps every page-builder product type that has a checkout", () => {
    expect(CHECKOUT_GO_TYPES).toMatchObject({ course: "course", cohort: "course", quiz: "course", download: "download", physical: "physical_product", webinar: "webinar", workshop: "workshop", membership_plan: "membership_plan" });
  });
});

describe("embedded Stripe key for a school", () => {
  it("uses the platform key for Connect schools only when modes match", () => {
    expect(embeddedCheckoutPublishableKey({ gateway: "connect" }, {}, "sk_test_abc", "pk_test_xyz")).toBe("pk_test_xyz");
    expect(embeddedCheckoutPublishableKey({ gateway: "connect" }, {}, "sk_live_abc", "pk_test_xyz")).toBeNull();
    expect(embeddedCheckoutPublishableKey({ gateway: "connect" }, {}, "sk_test_abc", "")).toBeNull();
  });

  it("uses the school's own publishable key for own-gateway schools", () => {
    expect(embeddedCheckoutPublishableKey({ gateway: "own_gateway" }, { ownStripePublishableKey: "pk_live_school" }, "sk_test_platform", "pk_test_platform")).toBe("pk_live_school");
    expect(embeddedCheckoutPublishableKey({ gateway: "own_gateway" }, { ownStripePublishableKey: null }, "sk_test_platform", "pk_test_platform")).toBeNull();
  });
});
