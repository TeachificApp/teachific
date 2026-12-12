import { describe, expect, it } from "vitest";
import {
  DEFAULT_ITEM_CHECKOUT_TERMS,
  DEFAULT_SCHOOL_CHECKOUT_TERMS,
  checkoutAdditionalTermsCategory,
  embeddedProductTypeToCheckoutContentType,
  parseItemCheckoutTerms,
  parseSchoolCheckoutTerms,
  resolveCheckoutTerms,
  type ResolveCheckoutTermsInput,
} from "../shared/checkoutTerms";

const base = (over: Partial<ResolveCheckoutTermsInput> = {}): ResolveCheckoutTermsInput => ({
  contentType: "course",
  schoolShowsTerms: false,
  schoolHasTermsOfService: false,
  schoolHasPrivacyPolicy: false,
  platformTermsUrl: "https://platform.example/terms",
  platformPrivacyUrl: "https://platform.example/privacy",
  school: { ...DEFAULT_SCHOOL_CHECKOUT_TERMS },
  item: { ...DEFAULT_ITEM_CHECKOUT_TERMS },
  ...over,
});

describe("resolveCheckoutTerms", () => {
  it("shows nothing when the school switch is off and no additional terms apply", () => {
    const r = resolveCheckoutTerms(base());
    expect(r.required).toBe(false);
    expect(r.showPolicies).toBe(false);
    expect(r.additionalTerms).toBeNull();
  });

  it("follows the school switch and links to the school's own policies", () => {
    const r = resolveCheckoutTerms(base({ schoolShowsTerms: true, schoolHasTermsOfService: true, schoolHasPrivacyPolicy: true }));
    expect(r.required).toBe(true);
    expect(r.agreementText).toBe("I agree to the");
    expect(r.links).toEqual([
      { label: "Terms of Service", kind: "school_terms", url: null },
      { label: "Privacy Policy", kind: "school_privacy", url: null },
    ]);
  });

  it("falls back to platform URLs only when the school wrote no policy", () => {
    const r = resolveCheckoutTerms(base({ schoolShowsTerms: true, schoolHasTermsOfService: true }));
    expect(r.links[0].kind).toBe("school_terms");
    expect(r.links[1]).toEqual({ label: "Privacy Policy", kind: "url", url: "https://platform.example/privacy" });
  });

  it("item display override wins over the school switch in both directions", () => {
    expect(resolveCheckoutTerms(base({ item: { ...DEFAULT_ITEM_CHECKOUT_TERMS, display: "show" } })).showPolicies).toBe(true);
    expect(resolveCheckoutTerms(base({ schoolShowsTerms: true, item: { ...DEFAULT_ITEM_CHECKOUT_TERMS, display: "hide" } })).required).toBe(false);
  });

  it("item sentence and links win over school sentence and links", () => {
    const r = resolveCheckoutTerms(base({
      schoolShowsTerms: true,
      schoolPurchaseTerms: { purchaseTermsAgreement: "School says", purchaseTermsLink1Url: "https://school/terms", purchaseTermsLink1Label: "School Terms" },
      itemPurchaseTerms: { purchaseTermsAgreement: "Course says", purchaseTermsLink1Url: "https://course/terms" },
    }));
    expect(r.agreementText).toBe("Course says");
    expect(r.links[0]).toEqual({ label: "School Terms", kind: "url", url: "https://course/terms" });
  });

  it("applies school download terms to downloads and product terms to products only", () => {
    const school = { downloadTerms: "Personal use only", productTerms: "Ships in 5 days" };
    expect(resolveCheckoutTerms(base({ contentType: "download", school })).additionalTerms).toBe("Personal use only");
    expect(resolveCheckoutTerms(base({ contentType: "bundle", school })).additionalTerms).toBe("Ships in 5 days");
    expect(resolveCheckoutTerms(base({ contentType: "physical_product", school })).additionalTerms).toBe("Ships in 5 days");
    expect(resolveCheckoutTerms(base({ contentType: "course", school })).additionalTerms).toBeNull();
    // Additional terms require agreement even when the policy switch is off
    const dl = resolveCheckoutTerms(base({ contentType: "download", school }));
    expect(dl.required).toBe(true);
    expect(dl.showPolicies).toBe(false);
  });

  it("item can replace or remove the additional terms", () => {
    const school = { downloadTerms: "Personal use only", productTerms: "" };
    expect(resolveCheckoutTerms(base({ contentType: "download", school, item: { display: "inherit", additionalTermsMode: "custom", additionalTermsText: "Team license" } })).additionalTerms).toBe("Team license");
    expect(resolveCheckoutTerms(base({ contentType: "download", school, item: { display: "inherit", additionalTermsMode: "none", additionalTermsText: "" } })).required).toBe(false);
    expect(resolveCheckoutTerms(base({ contentType: "course", item: { display: "inherit", additionalTermsMode: "custom", additionalTermsText: "Course rules" } })).additionalTerms).toBe("Course rules");
  });
});

describe("parsers", () => {
  it("tolerate bad input", () => {
    expect(parseSchoolCheckoutTerms("not json")).toEqual(DEFAULT_SCHOOL_CHECKOUT_TERMS);
    expect(parseItemCheckoutTerms({ display: "weird", additionalTermsMode: 3 })).toEqual(DEFAULT_ITEM_CHECKOUT_TERMS);
    expect(parseItemCheckoutTerms('{"display":"hide","additionalTermsMode":"custom","additionalTermsText":"x"}')).toEqual({ display: "hide", additionalTermsMode: "custom", additionalTermsText: "x" });
  });

  it("maps content types to additional-terms categories", () => {
    expect(checkoutAdditionalTermsCategory("download")).toBe("download");
    expect(checkoutAdditionalTermsCategory("membership_plan")).toBe("product");
    expect(checkoutAdditionalTermsCategory("webinar")).toBeNull();
    expect(checkoutAdditionalTermsCategory("digital_bundle")).toBe("download");
  });

  it("maps page-builder checkout product types", () => {
    expect(embeddedProductTypeToCheckoutContentType("quiz")).toBe("course");
    expect(embeddedProductTypeToCheckoutContentType("bundle")).toBe("digital_bundle");
    expect(embeddedProductTypeToCheckoutContentType("physical")).toBe("physical_product");
    expect(embeddedProductTypeToCheckoutContentType("other")).toBe("other");
    expect(embeddedProductTypeToCheckoutContentType(undefined)).toBe("other");
  });
});
