import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTableColumns } from "drizzle-orm";
import * as schema from "../drizzle/schema";
import { course360CatalogTestDb } from "./lib/course360CatalogTestDb";
import { course360CatalogCoursePrice, formatCourse360CatalogPrice, selectCourse360CatalogDefaultOption } from "./lib/course360CatalogPricing";
import { assertCourse360CatalogFingerprint, course360CatalogPriceLabel, listCourse360CatalogItems, rehydrateCourse360CatalogSources } from "./lib/course360CatalogSources";
import { requireCourse360CatalogScope } from "./lib/course360CatalogScope";
import { createCatalogComparisonData } from "../shared/catalogComparisonModule";
import { buildCatalogLandingBlocks } from "../shared/catalogLanding";
const mock = vi.hoisted(() => ({ getDb: vi.fn(), generate: vi.fn(), forbidden: vi.fn(() => { throw new Error("Live side effect forbidden"); }) }));
vi.mock("./db", () => ({ getDb: mock.getDb }));
// Router freshness is exercised with a local copy fixture, never a provider.
vi.mock("./lib/course360CatalogGeneration", () => ({ generateCourse360CatalogComparison: mock.generate, generateCourse360CatalogPage: mock.forbidden }));
import { catalogComparisonRouter } from "./routers/catalogComparisonRouter";
const details = "See item details";
const base = { id: 1, orgId: 42, price: "49.99", currency: "usd", pricingType: "subscription", subscriptionInterval: "monthly" };
const option = (patch: Record<string, unknown> = {}) => ({ id: 10, parentId: 1, ownerOrgId: 42, isActive: true, pricingType: "subscription", price: "79.99", subscriptionInterval: "monthly", ...patch });
const seededOption = (patch: Record<string, unknown> = {}) => ({ id: 10, courseId: 1, isActive: true, pricingType: "subscription", price: "79.99", subscriptionInterval: "monthly", label: "Recurring option", sortOrder: 0, ...patch });
let db: ReturnType<typeof course360CatalogTestDb>;
const refs = [{ type: "course" as const, id: 1 }, { type: "product" as const, id: 5 }];
const dataRow = (table: any, id?: number): any => db.state.rows.get(table)?.find((row: any) => id === undefined || row.id === id);
const scope = () => requireCourse360CatalogScope(db, 101, 42);
const snapshot = async () => rehydrateCourse360CatalogSources(db, await scope(), refs);
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("fetch", mock.forbidden);
  db = course360CatalogTestDb(); mock.getDb.mockResolvedValue(db);
  const date = new Date("2026-01-01T00:00:00Z");
  db.seed(schema.users, [{ id: 101, role: "member", updatedAt: date }]);
  db.seed(schema.userActiveOrg, [{ userId: 101, orgId: 42, updatedAt: date }]);
  db.seed(schema.organizations, [{ id: 42, name: "Fixture school", slug: "fixture-school", isActive: true, updatedAt: date }]);
  db.seed(schema.orgMembers, [{ id: 11, orgId: 42, userId: 101, role: "org_admin", memberSubRole: "basic_member", joinedAt: date }]);
  db.seed(schema.orgSubscriptions, [{ id: 1, orgId: 42, plan: "pro", status: "active", assignedByUserId: 999, updatedAt: date }]);
  db.seed(schema.orgThemes, []);
  const course = { ...base, status: "public", isFree: false, description: "Fixture description", title: "Monthly course", slug: "monthly-course", type: "course" };
  db.seed(schema.lmsCourses, [course, { ...course, id: 2, type: "quiz", title: "Annual quiz", slug: "annual-quiz", price: "499.99", subscriptionInterval: "annual", currency: "eur" }, { ...course, id: 3, type: "cohort", title: "Monthly cohort", slug: "monthly-cohort" }, { ...course, id: 99, orgId: 777, title: "FOREIGN", slug: "foreign" }, { ...course, id: 98, status: "private", slug: "private" }, { ...course, id: 97, type: "download", slug: "legacy" }]);
  db.seed(schema.physicalProducts, [{ id: 5, orgId: 42, title: "Physical product", slug: "physical", status: "published", price: "25.00", currency: "usd", checkoutMode: "native", isFree: false }]);
  db.seed(schema.digitalProducts, [{ id: 4, orgId: 42, title: "Download", slug: "download", visibility: "published" }]);
  db.seed(schema.digitalProductPrices, [{ id: 44, productId: 4, type: "one_time", amount: "19.99", currency: "usd", label: "Download", isActive: true }]);
  db.seed(schema.lmsPricingOptions, []); db.seed(schema.physicalProductPricingOptions, []);
  mock.generate.mockResolvedValue(refs.map(() => ["Known format", "Supplied topic", "Listed description"]));
});
afterEach(() => { expect(mock.forbidden).not.toHaveBeenCalled(); expect(db.state.writes).toEqual([]); vi.unstubAllGlobals(); });

describe("pure recurring price formatting", () => {
  it("uses exact dollars and the requested monthly label through the legacy export", () => {
    expect(formatCourse360CatalogPrice(base)).toBe("$49.99 per month");
    expect(course360CatalogPriceLabel(base)).toBe("$49.99 per month");
    expect(formatCourse360CatalogPrice({ ...base, price: "4999.99" })).toBe("$4999.99 per month");
    expect(formatCourse360CatalogPrice({ ...base, price: "0.01" })).toBe("$0.01 per month");
  });
  it.each([["annual", "usd", "$499.99 per year"], ["annual", "eur", "EUR 499.99 per year"], ["monthly", "cad", "CAD 499.99 per month"], ["quarterly", "gbp", "GBP 499.99 per quarter"]])("retains %s and %s without annual arithmetic", (subscriptionInterval, currency, expected) => {
    expect(formatCourse360CatalogPrice({ ...base, price: "499.99", subscriptionInterval, currency })).toBe(expected);
  });
  it.each(["", "-1", "-0.01", "0", "0.00", "NaN", "Infinity", "1e2", " 49.99", "49.990", "1,000.00", "100000000.00", "<b>49</b>", 49.99, null, undefined])("rejects invalid paid amount %j", price => expect(formatCourse360CatalogPrice({ ...base, price })).toBe(details));
  it.each(["", "US", "USDD", " usd", "ZZZ", "123", null, undefined])("rejects malformed/unknown currency %j", currency => expect(formatCourse360CatalogPrice({ ...base, currency })).toBe(details));
  it.each([undefined, null, "yearly", "weekly", "", "<script>", "constructor", "toString", "__proto__"])('does not infer interval %j', subscriptionInterval => expect(formatCourse360CatalogPrice({ ...base, subscriptionInterval })).toBe(details));
  it.each([{ isFree: true }, { bundleOnly: true }, { enrollmentClosed: true }, { hidePricingOptions: true }, { checkoutMode: "external" }, { isTeamPricing: true }, { ctaUrl: "https://external.example/" }, { pricingType: "free" }, { pricingType: "payment_plan" }, { pricingType: "trial_then_subscription" }, { trialDays: -1 }, { trialDays: "bad" }, { downPayment: "5.00" }, { installmentCount: 3 }, { installmentAmount: "10.00" }])("does not simplify guarded pricing %j", patch => expect(formatCourse360CatalogPrice({ ...base, ...patch })).toBe(details));
  it("preserves legitimate one-time labels and the old has-options fallback", () => {
    expect(formatCourse360CatalogPrice({ ...base, pricingType: "one_time" })).toBe("USD 49.99");
    expect(formatCourse360CatalogPrice({ price: "25.00", currency: "eur" })).toBe("EUR 25.00");
    expect(course360CatalogPriceLabel(base, true)).toBe(details);
    expect(formatCourse360CatalogPrice({ ...base, trialDays: 0, downPayment: "0.00", installmentCount: 0, installmentAmount: "0.00" })).toBe("$49.99 per month");
  });
  it.each([7, 14, "7"])("shows the ongoing saved rate with valid trialDays %j without promising a free checkout", trialDays => {
    const label = formatCourse360CatalogPrice({ ...base, price: "49.97", trialDays });
    expect(label).toBe("$49.97 per month");
    expect(label).not.toMatch(/free|trial|guarantee/i);
  });
  it.each([1.5, "1.5", " 7", true, Infinity, "9007199254740992"])("keeps malformed trialDays %j conservative", trialDays => {
    expect(formatCourse360CatalogPrice({ ...base, trialDays })).toBe(details);
  });
});

describe("saved primary subscription and exact option fallback", () => {
  it("chooses a unique persisted option default only when the saved base is invalid, not first or cheapest", () => {
    const first = option({ id: 11, price: "1.00", sortOrder: -1, isDefault: false });
    const actual = option({ id: 12, price: "129.99", sortOrder: 9, isDefault: true });
    expect(selectCourse360CatalogDefaultOption([first, actual], 1, 42)).toBe(actual);
    expect(course360CatalogCoursePrice({ ...base, price: undefined }, [first, actual])).toBe("$129.99 per month");
    expect(course360CatalogCoursePrice(base, [first, actual])).toBe("$49.99 per month");
  });
  it("uses the fallback annual interval and parent currency when base amount is absent", () => {
    expect(course360CatalogCoursePrice({ ...base, price: undefined, currency: "eur" }, [option({ isDefault: true, price: "999.99", subscriptionInterval: "annual" }), option({ id: 11 })])).toBe("EUR 999.99 per year");
  });
  it("supports a single option and rejects ambiguous or duplicate fallback defaults", () => {
    const actual = option();
    expect(selectCourse360CatalogDefaultOption([actual], 1, 42)).toBe(actual);
    expect(selectCourse360CatalogDefaultOption([actual, option({ id: 11 })], 1, 42)).toBeUndefined();
    expect(selectCourse360CatalogDefaultOption([option({ isDefault: true }), option({ id: 11, isDefault: true })], 1, 42)).toBeUndefined();
    expect(selectCourse360CatalogDefaultOption([option({ isDefault: "true" }), option({ id: 11 })], 1, 42)).toBeUndefined();
  });
  it("never selects inactive/foreign/wrong-parent fallback defaults", () => {
    const actual = option({ isDefault: false });
    const excluded = [option({ id: 20, isActive: false, isDefault: true }), option({ id: 21, ownerOrgId: 777, isDefault: true }), option({ id: 22, parentId: 2, isDefault: true })];
    expect(selectCourse360CatalogDefaultOption([...excluded, actual], 1, 42)).toBe(actual);
    expect(selectCourse360CatalogDefaultOption(excluded, 1, 42)).toBeUndefined();
    expect(selectCourse360CatalogDefaultOption([actual], undefined, 42)).toBeUndefined();
    expect(course360CatalogCoursePrice({ ...base, price: undefined }, excluded)).toBe(details);
  });
  it("does not choose another tier when a fallback is unsafe or bypass guarded parents", () => {
    for (const patch of [{ price: "0" }, { price: "-1" }, { isTeamPricing: true }, { ctaUrl: "https://external.example/" }, { pricingType: "payment_plan" }, { pricingType: "one_time" }]) {
      expect(course360CatalogCoursePrice({ ...base, price: undefined }, [option({ ...patch, isDefault: true }), option({ id: 11 })])).toBe(details);
    }
    expect(course360CatalogCoursePrice({ ...base, hidePricingOptions: true }, [option()])).toBe(details);
    expect(course360CatalogCoursePrice({ ...base, isFree: true }, [option()])).toBe(details);
    expect(course360CatalogCoursePrice({ ...base, trialDays: "bad" }, [option()])).toBe(details);
    for (const pricingType of ["free", "payment_plan", "trial_then_subscription"]) expect(course360CatalogCoursePrice({ ...base, pricingType }, [option()])).toBe(details);
  });
  it("uses saved primary monthly pricing despite multiple cheaper active options without isDefault", () => {
    const primary = { ...base, price: "49.97" };
    const cheaper = [option({ price: "1.00", sortOrder: -5 }), option({ id: 11, price: "9.99", sortOrder: -1 })];
    expect(course360CatalogCoursePrice(primary, cheaper)).toBe("$49.97 per month");
    expect(course360CatalogCoursePrice(primary, [...cheaper].reverse())).toBe("$49.97 per month");
    expect(course360CatalogCoursePrice(primary, [option({ price: "1.00" })])).toBe("$49.97 per month");
  });
  it("uses saved primary annual pricing and currency rather than a monthly option or annual/12", () => {
    const primary = { ...base, price: "499.97", subscriptionInterval: "annual" };
    const cheaper = [option({ price: "1.00" }), option({ id: 11, price: "9.99" })];
    expect(course360CatalogCoursePrice(primary, cheaper)).toBe("$499.97 per year");
    expect(course360CatalogCoursePrice({ ...primary, currency: "eur" }, cheaper)).toBe("EUR 499.97 per year");
  });
  it("does not let unsafe secondary options suppress a valid saved primary", () => {
    expect(course360CatalogCoursePrice(base, [option({ isDefault: true, isTeamPricing: true }), option({ id: 11, pricingType: "one_time" })])).toBe("$49.99 per month");
  });
  it("shows ongoing trial subscription primary and single-option fallback rates", () => {
    const primary = { ...base, price: "49.97", trialDays: 7 };
    expect(course360CatalogCoursePrice(primary, [option({ price: "1.00" }), option({ id: 11, price: "9.99" })])).toBe("$49.97 per month");
    expect(course360CatalogCoursePrice({ ...primary, price: undefined }, [option({ price: "49.97" })])).toBe("$49.97 per month");
  });
  it.each([undefined, "invalid", "0", "-1"])("uses only an unambiguous subscription fallback for invalid base price %j", price => {
    const invalid = { ...base, price };
    expect(course360CatalogCoursePrice(invalid, [option({ price: "49.97" })])).toBe("$49.97 per month");
    expect(course360CatalogCoursePrice(invalid, [option({ price: "1.00" }), option({ id: 11, price: "9.99" })])).toBe(details);
    expect(course360CatalogCoursePrice(invalid, [])).toBe(details);
  });
  it.each([{ bundleOnly: true }, { enrollmentClosed: true }, { checkoutMode: "external" }, { isTeamPricing: true }, { downPayment: "5.00" }, { installmentCount: 3 }, { installmentAmount: "10.00" }])("does not bypass guarded subscription parent %j with fallback options", patch => {
    expect(course360CatalogCoursePrice({ ...base, price: undefined, ...patch }, [option()])).toBe(details);
  });
});

describe("actual source queries and shared snapshots", () => {
  it("enumerates only the same five supported types and feeds exact prices into columns, rows and pages", async () => {
    const sources = await listCourse360CatalogItems(db, await scope());
    expect(sources.map(s => s.type).sort()).toEqual(["cohort", "course", "download", "product", "quiz"]);
    expect(sources.find(s => s.type === "course")?.priceLabel).toBe("$49.99 per month");
    expect(sources.find(s => s.type === "quiz")?.priceLabel).toBe("EUR 499.99 per year");
    expect(sources.find(s => s.type === "download")?.priceLabel).toBe("USD 19.99");
    expect(sources.find(s => s.type === "product")?.priceLabel).toBe("USD 25.00");
    const current = await snapshot(); const comparison = createCatalogComparisonData(current.sources);
    expect(comparison.columns[0].priceLabel).toBe("$49.99 per month");
    expect(comparison.rows.find(r => r.feature === "Pricing")?.values[0]).toBe("$49.99 per month");
    const blocks = buildCatalogLandingBlocks({ title: "Fixture page", seoTitle: "Fixture", seoDescription: "Fixture resources", seoKeywords: "fixture", headline: "Fixture heading", introduction: "Fixture introduction", closingHeadline: "Explore", closingText: "Explore resources", comparisonLayout: "cards", items: refs.map(ref => ({ ...ref, summary: "Known topic" })) }, current.sources, "fixture");
    expect(JSON.stringify(blocks)).toContain("$49.99 per month");
    expect((blocks.find(b => b.type === "comparison_table")?.data.columns as any[])[0].priceLabel).toBe("$49.99 per month");
  });
  it("projects active/default fields only when the actual schema has them, with exact joined SQL guards", async () => {
    db.seed(schema.lmsPricingOptions, [seededOption(), seededOption({ id: 11, isActive: false, price: "1.00" }), seededOption({ id: 12, courseId: 99, price: "2.00" }), seededOption({ id: 13, courseId: 98, price: "3.00" })]);
    const current = await snapshot();
    expect(current.sources[0].priceLabel).toBe("$49.99 per month");
    const query = db.state.reads.find((r: any) => r.table === "lms_pricing_options");
    expect(query.joins).toEqual(["lms_courses"]); expect(query.projection).toContain("isActive");
    expect(query.projection.includes("isDefault")).toBe("isDefault" in getTableColumns(schema.lmsPricingOptions));
    for (const token of ["`lms_pricing_options`.`is_active`", "`lms_pricing_options`.`course_id`", "`lms_courses`.`orgId`", "`lms_courses`.`status`", "`lms_courses`.`type`"]) expect(query.sql.sql).toContain(token);
    expect(query.sql.params).toEqual([1, true, 42, "public", "course", "quiz", "cohort"]);
    expect(JSON.stringify(current.sources)).not.toMatch(/FOREIGN/);
    expect(query.projection).not.toContain("stripePriceId");
  });
  it("changes fingerprints on option amount/interval/sort order/active changes even with primary price unchanged", async () => {
    db.seed(schema.lmsPricingOptions, [seededOption()]);
    for (const patch of [{ price: "89.99" }, { subscriptionInterval: "annual" }, { sortOrder: 4 }, { isActive: false }]) {
      const before = await snapshot(); Object.assign(dataRow(schema.lmsPricingOptions), patch);
      const after = await snapshot(); expect(after.sources[0].priceLabel).toBe("$49.99 per month");
      expect(after.sourceFingerprint).not.toBe(before.sourceFingerprint);
      expect(() => assertCourse360CatalogFingerprint(after.sourceFingerprint, before.sourceFingerprint)).toThrow(/changed/);
    }
  });
  it("uses primary subscription pricing with multiple options and only falls back when base is invalid", async () => {
    db.seed(schema.lmsPricingOptions, [seededOption({ price: "1.00", sortOrder: -1 }), seededOption({ id: 11, price: "9.99", sortOrder: 9 })]);
    dataRow(schema.lmsCourses, 1).price = "49.97";
    expect((await snapshot()).sources[0].priceLabel).toBe("$49.97 per month");
    dataRow(schema.lmsCourses, 1).price = "invalid";
    expect((await snapshot()).sources[0].priceLabel).toBe(details);
    dataRow(schema.lmsPricingOptions, 10).isActive = false;
    expect((await snapshot()).sources[0].priceLabel).toBe("$9.99 per month");
  });
  it("preserves option-based one-time, external physical and unsupported download subscription fallback", async () => {
    dataRow(schema.lmsCourses, 1).pricingType = "one_time";
    db.seed(schema.lmsPricingOptions, [seededOption({ pricingType: "one_time" })]);
    expect((await snapshot()).sources[0].priceLabel).toBe(details);
    dataRow(schema.physicalProducts).checkoutMode = "external";
    expect((await snapshot()).sources[1].priceLabel).toBe(details);
    dataRow(schema.digitalProductPrices).type = "subscription";
    expect((await listCourse360CatalogItems(db, await scope())).find(s => s.type === "download")?.priceLabel).toBe(details);
  });
  it("honors course and download hidden/closed guards and preserves the options cap", async () => {
    for (const field of ["hidePricingOptions", "enrollmentClosed", "bundleOnly", "isFree"]) {
      dataRow(schema.lmsCourses, 1)[field] = true;
      expect((await snapshot()).sources[0].priceLabel).toBe(details); dataRow(schema.lmsCourses, 1)[field] = false;
    }
    dataRow(schema.digitalProducts).hidePricingOptions = true;
    expect((await listCourse360CatalogItems(db, await scope())).find(s => s.type === "download")?.priceLabel).toBe(details);
    db.seed(schema.lmsPricingOptions, Array.from({ length: 13 }, (_, i) => seededOption({ id: i + 10 })));
    await expect(snapshot()).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("Too many active") });
  });
  it("the actual router rejects option pricing changes after a mocked generation step without writes", async () => {
    db.seed(schema.lmsPricingOptions, [seededOption()]);
    mock.generate.mockImplementation(async () => { dataRow(schema.lmsPricingOptions).subscriptionInterval = "annual"; return refs.map(() => ["Known format", "Supplied topic", "Listed description"]); });
    const caller = catalogComparisonRouter.createCaller({ user: { id: 101, role: "site_owner", orgId: 777 }, req: { headers: {} }, res: {} } as any);
    await expect(caller.generateCatalogComparisonFeatures({ expectedOrgId: 42, input: { items: refs } })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mock.generate).toHaveBeenCalledTimes(1);
  });
  it("propagates the saved annual primary and ongoing trial rate through real source snapshots", async () => {
    dataRow(schema.lmsCourses, 1).price = "499.97";
    dataRow(schema.lmsCourses, 1).subscriptionInterval = "annual";
    dataRow(schema.lmsCourses, 1).trialDays = 7;
    db.seed(schema.lmsPricingOptions, [seededOption({ price: "1.00" }), seededOption({ id: 11, price: "9.99" })]);
    const current = await snapshot();
    expect(current.sources[0].priceLabel).toBe("$499.97 per year");
    expect(current.sources[0].features.find(f => f.label === "Pricing")?.value).toBe("$499.97 per year");
    const comparison = createCatalogComparisonData(current.sources);
    expect(comparison.columns[0].priceLabel).toBe("$499.97 per year");
    expect(comparison.rows.find(r => r.feature === "Pricing")?.values[0]).toBe("$499.97 per year");
  });
  it("fingerprints saved primary amount, interval and trial changes", async () => {
    db.seed(schema.lmsPricingOptions, [seededOption({ price: "1.00" }), seededOption({ id: 11, price: "9.99" })]);
    for (const patch of [{ price: "49.97" }, { subscriptionInterval: "annual" }, { trialDays: 7 }]) {
      const before = await snapshot(); Object.assign(dataRow(schema.lmsCourses, 1), patch);
      const after = await snapshot();
      expect(after.sourceFingerprint).not.toBe(before.sourceFingerprint);
      expect(() => assertCourse360CatalogFingerprint(after.sourceFingerprint, before.sourceFingerprint)).toThrow(/changed/);
    }
  });
});
