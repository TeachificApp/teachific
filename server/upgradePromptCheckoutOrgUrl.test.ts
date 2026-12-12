import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Course360 upgrade-prompt checkout routes to the school", () => {
  it("sends paid course, download and physical product upgrades to the school's own checkout on its trusted URL", () => {
    const routerSource = readFileSync(new URL("./routers/lmsRouter.ts", import.meta.url), "utf8");
    const start = routerSource.indexOf("upgradePromptCheckout: protectedProcedure");
    const procedure = routerSource.slice(start, routerSource.indexOf("/** Accept group seat invite */", start));
    const blockPreviewSource = readFileSync(new URL("../client/src/components/BlockPreview.tsx", import.meta.url), "utf8");
    const checkoutStart = blockPreviewSource.indexOf("const createCheckout = trpc.lmsLearner.upgradePromptCheckout.useMutation();");
    const checkoutCall = blockPreviewSource.slice(checkoutStart, blockPreviewSource.indexOf("if (result.checkoutUrl)", checkoutStart));

    expect(procedure).toContain("const resolveOrganizationBaseUrl = async (organizationId: number)");
    expect(procedure).toContain("const organizationBaseUrl = await resolveOrganizationBaseUrl(course.orgId);");
    expect(procedure).toContain("const organizationBaseUrl = await resolveOrganizationBaseUrl(product.orgId);");
    // Paid upgrades go to the school's own checkout, which charges the school's Stripe.
    expect(procedure).toContain("`/checkout/course/${encodeURIComponent(course.slug)}`");
    expect(procedure).toContain("`/checkout/download/${encodeURIComponent(product.slug)}`");
    expect(procedure).toContain("`/product/${encodeURIComponent(product.slug)}`");
    expect(procedure).not.toContain("checkout.sessions.create");
    expect(procedure).not.toContain("process.env.STRIPE_SECRET_KEY");
    expect(procedure).not.toContain("const origin = input.origin");
    expect(procedure).not.toContain("origin: z.string()");
    expect(procedure).not.toContain("stripe.promotionCodes.list");
    expect(procedure).not.toContain("allow_promotion_codes: true");
    expect(checkoutCall).not.toContain("origin: window.location.origin");
  });
});
