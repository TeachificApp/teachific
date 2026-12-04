import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import * as s from "../drizzle/schema";
import { funnel360DraftRequests, funnel360PageLearnSettings } from "./lib/funnel360Tables";
import { course360CatalogTestDb } from "./lib/course360CatalogTestDb";
const m = vi.hoisted(() => ({ db: null as any, provider: vi.fn(), getDb: vi.fn(), forbidden: vi.fn(() => { throw new Error("External side effects forbidden"); }) }));
vi.mock("./db", () => ({ getDb: m.getDb, getOrgIdForUserWithFallback: m.forbidden, requireOrgAdmin: m.forbidden }));
vi.mock("./_core/llm", () => ({ invokeLLM: m.provider }));
vi.mock("./storage", () => ({ storagePut: m.forbidden }));
import { catalogComparisonRouter } from "./routers/catalogComparisonRouter";
import { course360CatalogPriceLabel, course360CatalogPublicImageUrl, rehydrateCourse360CatalogSources } from "./lib/course360CatalogSources";
import { requireCourse360CatalogScope } from "./lib/course360CatalogScope";
import { course360CatalogCreatePayloadHash } from "./lib/course360CatalogCreate";

let actor = 100;
const expectedOrgId = 42;
const refs = [{ type: "course", id: 1 }, { type: "product", id: 5 }] as const;
const selection = () => refs.map(x => ({ ...x }));
const pageInput = () => ({ title: "Explore our resources", items: selection(), audience: "Interested learners" });
const bullets = () => ["Explore supplied topics", "Review the resource description", "Compare known formats"];
const pageCopy = () => ({ title: "Explore our resources", seoTitle: "Resource guide", seoDescription: "Explore these resources", seoKeywords: "resources, topics", headline: "Find your resource", introduction: "Explore the supplied topics and formats", closingHeadline: "Take the next step", closingText: "View individual item details to choose your fit", items: refs.map(() => ({ summary: "Explore the described topics and format", featureBullets: bullets() })) });
const draft = () => ({ ...pageCopy(), comparisonLayout: "cards" as const, items: refs.map((ref, i) => ({ ...ref, ...pageCopy().items[i] })) });
const response = (data: unknown) => ({ id: "mock", model: "configured", created: 1, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(data) } }] });
const caller = (ctxUser: any = { id: actor, role: "site_owner", orgId: 777 }) => catalogComparisonRouter.createCaller({ user: ctxUser, req: { headers: {} }, res: {} } as any);
const row = (table: any, id?: number) => (m.db.state.rows.get(table) ?? []).find((value: any) => id === undefined || value.id === id);
const writes = () => m.db.state.writes;
const reads = () => m.db.state.reads;
async function snapshot(items = selection()) { return rehydrateCourse360CatalogSources(m.db, await requireCourse360CatalogScope(m.db, actor, expectedOrgId), items); }
async function createInput(requestId = "b87652b1-d455-4b9f-94ae-5786a31d71d2") { return { expectedOrgId, requestId, draft: draft(), sourceFingerprint: (await snapshot()).sourceFingerprint }; }

beforeEach(() => {
  actor++; vi.clearAllMocks(); vi.stubGlobal("fetch", m.forbidden);
  m.db = course360CatalogTestDb(); m.getDb.mockResolvedValue(m.db); m.provider.mockReset(); m.provider.mockResolvedValue(response({ items: refs.map(() => ({ featureBullets: bullets() })) }));
  const date = new Date("2026-01-01T00:00:00Z");
  m.db.seed(s.users, [{ id: actor, role: "member", updatedAt: date }]);
  m.db.seed(s.userActiveOrg, [{ userId: actor, orgId: expectedOrgId, updatedAt: date }]);
  m.db.seed(s.organizations, [{ id: expectedOrgId, name: "Our school", slug: "our-school", isActive: true, updatedAt: date, customDomain: null, domainVerificationStatus: "unverified" }, { id: 777, name: "Foreign school", slug: "foreign", isActive: true }]);
  m.db.seed(s.orgMembers, [{ id: 11, orgId: expectedOrgId, userId: actor, role: "org_admin", memberSubRole: "basic_member", joinedAt: date }]);
  m.db.seed(s.orgSubscriptions, [{ id: 1, orgId: expectedOrgId, plan: "pro", status: "active", assignedByUserId: 999, updatedAt: date }]);
  m.db.seed(s.orgThemes, [{ orgId: expectedOrgId, schoolName: "Our learning school", accentColor: "#111111", studentAccentColor: "#24abbc" }]);
  const course = { orgId: expectedOrgId, status: "public", description: "Study the supplied introduction to gardening", subtitle: "Gardening foundations", price: "49.99", currency: "usd", isFree: false, pricingType: "one_time", accessDurationDays: 30, creditHours: null, coverImageUrl: "https://cdn.example.com/garden.jpg", thumbnailUrl: null };
  m.db.seed(s.lmsCourses, [{ ...course, id: 1, slug: "gardening", title: "Gardening course", type: "course" }, { ...course, id: 2, slug: "quiz", title: "Gardening quiz", type: "quiz" }, { ...course, id: 3, slug: "cohort", title: "Gardening cohort", type: "cohort" }, { ...course, id: 99, orgId: 777, slug: "secret", title: "FOREIGN SECRET", type: "course" }, { ...course, id: 98, status: "private", slug: "private", title: "PRIVATE SECRET", type: "course" }, { ...course, id: 97, type: "download", slug: "legacy", title: "LMS download not canonical" }]);
  m.db.seed(s.digitalProducts, [{ id: 4, orgId: expectedOrgId, slug: "worksheet", title: "Gardening worksheet", description: "A gardening worksheet", visibility: "published", fileUrl: "PRIVATE FILE", fileKey: "PRIVATE KEY", defaultAccessDays: 7 }, { id: 99, orgId: 777, slug: "secret-download", title: "FOREIGN DOWNLOAD SECRET", visibility: "published" }]);
  m.db.seed(s.digitalProductPrices, [{ id: 44, productId: 4, type: "one_time", amount: "19.99", currency: "usd", label: "Worksheet", isActive: true }]);
  m.db.seed(s.physicalProducts, [{ id: 5, orgId: expectedOrgId, slug: "garden-kit", title: "Garden kit", description: "A physical garden kit", details: "Tools for gardening", status: "published", price: "25.00", currency: "usd", checkoutMode: "native", isFree: false }, { id: 99, orgId: 777, slug: "foreign-kit", title: "FOREIGN KIT SECRET", status: "published" }, { id: 77, orgId: null, slug: "unowned", title: "UNOWNED SECRET", status: "published" }]);
  m.db.seed(s.lmsPricingOptions, []); m.db.seed(s.physicalProductPricingOptions, []);
});
afterEach(() => { expect(m.forbidden).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

describe("strict router and fresh exact-school scope", () => {
  it("returns the exact persisted school and theme despite stale ctx role/org", async () => {
    expect(await caller().scope({ expectedOrgId })).toEqual({ orgId: expectedOrgId, schoolName: "Our learning school", baseUrl: "https://our-school.course360.app", accentColor: "#24abbc", canCreateStandalone: true });
  });
  it("fails every API without current paid permission", async () => {
    const input = await createInput(); row(s.orgSubscriptions).plan = "free";
    for (const invoke of [() => caller().scope({ expectedOrgId }), () => caller().listCatalogLandingItems({ expectedOrgId }), () => caller().generateCatalogComparisonFeatures({ expectedOrgId, input: { items: selection() } }), () => caller().generateCatalogLandingDraft({ expectedOrgId, input: pageInput() }), () => caller().validateReview({ expectedOrgId, items: selection(), sourceFingerprint: input.sourceFingerprint }), () => caller().createCatalogLandingPage(input)]) await expect(invoke()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.provider).not.toHaveBeenCalled(); expect(writes()).toEqual([]);
  });
  it.each(["identity", "selection", "school", "member", "duplicateMember", "wrongSchool"])("rejects missing/revoked %s before source/provider reads", async kind => {
    if (kind === "identity") m.db.seed(s.users, []);
    if (kind === "selection") m.db.seed(s.userActiveOrg, []);
    if (kind === "school") row(s.organizations).isActive = false;
    if (kind === "member") row(s.orgMembers).role = "member";
    if (kind === "duplicateMember") m.db.seed(s.orgMembers, [row(s.orgMembers), { ...row(s.orgMembers), id: 12 }]);
    if (kind === "wrongSchool") row(s.userActiveOrg).orgId = 777;
    await expect(caller().generateCatalogComparisonFeatures({ expectedOrgId, input: { items: selection() } })).rejects.toMatchObject({ code: kind === "identity" ? "UNAUTHORIZED" : "FORBIDDEN" });
    expect(reads().some((r: any) => r.table === "lms_courses")).toBe(false); expect(m.provider).not.toHaveBeenCalled();
  });
  it("allows current persisted site support only with exact saved paid school", async () => {
    row(s.users).role = "site_admin"; m.db.seed(s.orgMembers, []);
    await expect(caller({ id: actor, role: "member" }).scope({ expectedOrgId })).resolves.toMatchObject({ orgId: expectedOrgId });
    await expect(caller().scope({ expectedOrgId: 777 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each(["past_due", "unpaid", "cancelled"])("denies persisted %s plan status", async status => {
    row(s.orgSubscriptions).status = status; await expect(caller().scope({ expectedOrgId })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("allows valid paid trial and rejects expired trial and unknown paid provenance", async () => {
    Object.assign(row(s.orgSubscriptions), { status: "trialing", rawStripeStatus: "trialing", trialEndsAt: new Date(Date.now() + 60000) });
    await expect(caller().scope({ expectedOrgId })).resolves.toMatchObject({ orgId: expectedOrgId });
    row(s.orgSubscriptions).trialEndsAt = new Date(1);
    await expect(caller().scope({ expectedOrgId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    Object.assign(row(s.orgSubscriptions), { status: "active", rawStripeStatus: null, assignedByUserId: null });
    await expect(caller().scope({ expectedOrgId })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("strictly rejects unknown outer/nested keys and accepts a two-item module review", async () => {
    const input = await createInput();
    for (const invoke of [() => caller().scope({ expectedOrgId, role: "site_owner" } as any), () => caller().listCatalogLandingItems({ expectedOrgId, orgId: 777 } as any), () => caller().generateCatalogComparisonFeatures({ expectedOrgId, input: { items: selection(), price: "1" } } as any), () => caller().generateCatalogLandingDraft({ expectedOrgId, input: { ...pageInput(), source: "fake" } } as any), () => caller().validateReview({ expectedOrgId, items: selection(), sourceFingerprint: input.sourceFingerprint, targetFunnelId: 1 } as any), () => caller().createCatalogLandingPage({ ...input, targetFunnelId: 1 } as any), () => caller().createCatalogLandingPage({ ...input, draft: { ...input.draft, hidden: true } } as any)]) await expect(invoke()).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().validateReview({ expectedOrgId, items: selection(), sourceFingerprint: input.sourceFingerprint })).resolves.toMatchObject({ orgId: expectedOrgId });
  });
  it("rejects duplicate/oversized refs and unauthenticated context", async () => {
    await expect(caller().generateCatalogComparisonFeatures({ expectedOrgId, input: { items: [refs[0], refs[0]] } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().listCatalogLandingItems({ expectedOrgId, search: "x".repeat(201) })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller(null).scope({ expectedOrgId })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("exact public catalog and conservative dollar prices", () => {
  it("lists all five native types, excludes private/unowned/foreign/legacy rows, hydrates exact prices", async () => {
    const items = await caller().listCatalogLandingItems({ expectedOrgId });
    expect(items.map(x => x.type).sort()).toEqual(["cohort", "course", "download", "product", "quiz"]);
    expect(items.find(x => x.type === "course")?.priceLabel).toBe("USD 49.99");
    expect(items.find(x => x.type === "download")?.priceLabel).toBe("USD 19.99");
    expect(items.find(x => x.type === "product")?.href).toBe("https://our-school.course360.app/product/garden-kit");
    expect(JSON.stringify(items)).not.toMatch(/PRIVATE|FOREIGN|UNOWNED/);
    expect(reads().filter((r: any) => r.table === "digital_products").every((r: any) => !r.projection.includes("fileUrl") && !r.projection.includes("fileKey"))).toBe(true);
    expect(reads().find((r: any) => r.table === "digital_product_prices")).toMatchObject({ joins: ["digital_products"], sql: { sql: expect.stringContaining("`digital_products`.`orgId`") } });
  });
  it("uses verified custom school origin and never brand hardcoded origins", async () => {
    Object.assign(row(s.organizations), { customDomain: "https://school.example.com", domainVerificationStatus: "verified" });
    const items = await caller().listCatalogLandingItems({ expectedOrgId });
    expect(items.every(item => item.href.startsWith("https://school.example.com/"))).toBe(true);
    row(s.organizations).domainVerificationStatus = "unverified";
    expect((await caller().scope({ expectedOrgId })).baseUrl).toBe("https://our-school.course360.app");
  });
  it.each([{ isFree: true }, { price: "0" }, { pricingType: "subscription" }, { checkoutMode: "external" }, { bundleOnly: true }, { price: "invalid" }, { currency: "unknown" }])("does not overstate ambiguous/free pricing %j", patch => {
    expect(course360CatalogPriceLabel({ price: "49.99", currency: "usd", pricingType: "one_time", ...patch })).toBe("See item details");
    expect(course360CatalogPriceLabel({ price: "49.99", currency: "usd" }, true)).toBe("See item details");
  });
  it("hides price when active options/multiple download prices exist; inactive prices do not count", async () => {
    m.db.seed(s.lmsPricingOptions, [{ id: 30, courseId: 1, pricingType: "one_time", price: "50.00", label: "Alternative", isActive: true }]);
    m.db.seed(s.digitalProductPrices, [...m.db.state.rows.get(s.digitalProductPrices), { id: 45, productId: 4, type: "one_time", amount: "29.00", currency: "usd", isActive: true }]);
    const items = await caller().listCatalogLandingItems({ expectedOrgId });
    expect(items.find(x => x.type === "course")?.priceLabel).toBe("See item details"); expect(items.find(x => x.type === "download")?.priceLabel).toBe("See item details");
    row(s.digitalProductPrices, 45).isActive = false;
    expect((await caller().listCatalogLandingItems({ expectedOrgId })).find(x => x.type === "download")?.priceLabel).toBe("USD 19.99");
  });
  it("requires exact table/type/id with no cross-table fallback or foreign source reads", async () => {
    for (const ref of [{ type: "quiz", id: 1 }, { type: "product", id: 1 }, { type: "download", id: 1 }, { type: "course", id: 99 }, { type: "product", id: 77 }, { type: "course", id: 98 }]) await expect(snapshot([ref as any, refs[1]])).rejects.toThrow();
  });
  it("hashes full description beyond bounded display and active option changes", async () => {
    row(s.lmsCourses, 1).description = "A".repeat(7000) + "tail";
    const before = await snapshot(); row(s.lmsCourses, 1).description = "A".repeat(7000) + "changed";
    const after = await snapshot(); expect(before.sources).toEqual(after.sources); expect(before.sourceFingerprint).not.toBe(after.sourceFingerprint);
    m.db.seed(s.lmsPricingOptions, [{ id: 11, courseId: 1, pricingType: "one_time", price: "10.00", label: "Option", isActive: true }]);
    const optionBefore = await snapshot(); row(s.lmsPricingOptions).price = "15.00";
    expect((await snapshot()).sourceFingerprint).not.toBe(optionBefore.sourceFingerprint);
  });
  it("includes organization and origin in source fingerprint and bounds active options", async () => {
    const before = await snapshot(); Object.assign(row(s.organizations), { customDomain: "school.example.com", domainVerificationStatus: "verified" });
    expect((await snapshot()).sourceFingerprint).not.toBe(before.sourceFingerprint);
    m.db.seed(s.lmsPricingOptions, Array.from({ length: 13 }, (_, i) => ({ id: 50 + i, courseId: 1, isActive: true, label: "Option", pricingType: "one_time", price: "10.00" })));
    await expect(snapshot()).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("keeps only existing safe public images without fetching, signing or uploading", () => {
    expect(course360CatalogPublicImageUrl("https://cdn.example.com/image.jpg")).toBe("https://cdn.example.com/image.jpg");
    for (const value of ["private/key.jpg", "https://localhost/image.jpg", "https://10.0.0.1/image.jpg", "https://cdn.example.com/img?X-Amz-Signature=secret", "/api/private/image", "/media/../private.jpg"]) expect(course360CatalogPublicImageUrl(value)).toBeUndefined();
  });
});

describe("provider-safe generation and stale review rejection", () => {
  it("returns complete editable module with server-owned metadata and current accent", async () => {
    m.provider.mockImplementation(async () => { row(s.orgThemes).studentAccentColor = "#abcdef"; return response({ items: refs.map(() => ({ featureBullets: bullets() })) }); });
    const result = await caller().generateCatalogComparisonFeatures({ expectedOrgId, input: { items: selection() } });
    expect(result).toMatchObject({ orgId: expectedOrgId, sourceFingerprint: expect.stringMatching(/^[a-f0-9]{64}$/), data: { orgId: expectedOrgId, layout: "cards", accentColor: "#abcdef" } });
    expect(result.data.columns).toHaveLength(2); expect(result.data.columns[0]).toMatchObject({ priceLabel: "USD 49.99", buttonLink: "https://our-school.course360.app/courses/gardening", featureBullets: bullets() });
    const params = m.provider.mock.calls[0][0]; expect(params.maxTokens).toBe(3500); expect(params).not.toHaveProperty("model"); expect(params).not.toHaveProperty("signal");
    expect(params.messages[1].content).not.toMatch(/USD 49|fileUrl|PRIVATE|FOREIGN/); expect(writes()).toEqual([]);
  });
  it("returns full page narrative, SEO, positional refs and feature cards without writes", async () => {
    m.provider.mockResolvedValue(response(pageCopy())); const result = await caller().generateCatalogLandingDraft({ expectedOrgId, input: pageInput() });
    expect(result.draft).toEqual(draft()); expect(result.sources.map(x => ({ type: x.type, id: x.id }))).toEqual(selection()); expect(writes()).toEqual([]);
  });
  it.each(["switch", "role", "membership", "subscription", "source"])("rejects %s changes during provider latency", async kind => {
    m.provider.mockImplementation(async () => {
      if (kind === "switch") row(s.userActiveOrg).updatedAt = new Date("2026-01-02T00:00:00Z");
      if (kind === "role") row(s.users).role = "site_admin";
      if (kind === "membership") row(s.orgMembers).role = "member";
      if (kind === "subscription") row(s.orgSubscriptions).status = "past_due";
      if (kind === "source") row(s.lmsCourses, 1).description = "Changed public description";
      return response({ items: refs.map(() => ({ featureBullets: bullets() })) });
    });
    await expect(caller().generateCatalogComparisonFeatures({ expectedOrgId, input: { items: selection() } })).rejects.toMatchObject({ code: ["membership", "subscription"].includes(kind) ? "FORBIDDEN" : "CONFLICT" });
    expect(writes()).toEqual([]);
  });
  it.each(["extra", "missing", "price", "link", "markup", "truncated", "tools", "failure"])("rejects unsafe/incomplete provider response %s without leaking it", async kind => {
    const data: any = { items: refs.map(() => ({ featureBullets: bullets() })) };
    if (kind === "extra") data.orgId = 777;
    if (kind === "missing") data.items.pop();
    if (kind === "price") data.items[0].featureBullets[0] = "$49.99 sale";
    if (kind === "link") data.items[0].featureBullets[0] = "https://evil.example.com";
    if (kind === "markup") data.items[0].featureBullets[0] = "<script>bad</script>";
    const out: any = response(data);
    if (kind === "truncated") out.choices[0].finish_reason = "length";
    if (kind === "tools") out.choices[0].message.tool_calls = [{ id: "tool" }];
    if (kind === "failure") m.provider.mockRejectedValue(new Error("PRIVATE PROVIDER TOKEN")); else m.provider.mockResolvedValue(out);
    await expect(caller().generateCatalogComparisonFeatures({ expectedOrgId, input: { items: selection() } })).rejects.toMatchObject({ code: "BAD_GATEWAY", message: expect.not.stringContaining("PRIVATE") });
    expect(writes()).toEqual([]);
  });
  it("rejects stale review and validates owning course/page before applying", async () => {
    const initial = await snapshot(); m.db.seed(s.pageBuilderPages, [{ id: 200, orgId: 777 }, { id: 201, orgId: expectedOrgId, courseId: 99 }, { id: 202, orgId: expectedOrgId, courseId: 1 }]);
    await expect(caller().validateReview({ expectedOrgId, items: selection(), sourceFingerprint: initial.sourceFingerprint, targetCourseId: 99 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    for (const targetPageId of [200, 201]) await expect(caller().validateReview({ expectedOrgId, items: selection(), sourceFingerprint: initial.sourceFingerprint, targetPageId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller().validateReview({ expectedOrgId, items: selection(), sourceFingerprint: initial.sourceFingerprint, targetCourseId: 1, targetPageId: 202 })).resolves.toMatchObject({ orgId: expectedOrgId });
    row(s.physicalProducts, 5).price = "40.00";
    await expect(caller().validateReview({ expectedOrgId, items: selection(), sourceFingerprint: initial.sourceFingerprint })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("atomic insert-only explicit creation and replay races", () => {
  it("inserts one unpublished native draft after locked fresh checks, with only own reservation update", async () => {
    const result = await caller().createCatalogLandingPage(await createInput());
    expect(result.orgId).toBe(expectedOrgId); expect(result.pageIds).toHaveLength(1);
    const page = row(s.pageBuilderPages, result.pageIds[0]); expect(page.isPublished).toBe(false); expect(row(s.funnels, result.id).isActive).toBe(false);
    const blocks = JSON.parse(page.blocksJson); expect(blocks.some((b: any) => b.type === "banner")).toBe(true); expect(blocks.some((b: any) => b.type === "html")).toBe(true); expect(blocks.some((b: any) => b.type === "catalog_comparison")).toBe(true);
    expect(blocks.every((b: any) => !["hero", "text", "comparison_table", "cta_standalone"].includes(b.type))).toBe(true);
    expect(row(funnel360PageLearnSettings).showInLibrary).toBe(false);
    expect(writes().map((w: any) => [w.operation, w.table])).toEqual([["insert", "funnel360_draft_requests"], ["insert", "funnels"], ["insert", "page_builder_pages"], ["insert", "funnel_steps"], ["insert", "funnel360_page_learn_settings"], ["update", "funnel360_draft_requests"]]);
    for (const table of ["users", "user_active_org", "organizations", "org_members", "org_subscriptions", "lms_courses", "physical_products"]) expect(reads().some((r: any) => r.table === table && r.locked && r.transaction)).toBe(true);
    expect(reads().filter((r: any) => r.table === "funnel360_draft_requests").every((r: any) => r.sql.sql.includes("`orgId`") && r.sql.params.includes(expectedOrgId))).toBe(true);
  });
  it("concurrent identical UUID creation serializes to one same-school draft", async () => {
    const input = await createInput(); const [a, b] = await Promise.all([caller().createCatalogLandingPage(input), caller().createCatalogLandingPage(input)]);
    expect(a).toEqual(b); expect(writes().filter((w: any) => w.table === "funnels")).toHaveLength(1); expect(m.db.state.rows.get(funnel360DraftRequests)).toHaveLength(1);
  });
  it("concurrent different content with same UUID rejects loser without overwriting winner", async () => {
    const input = await createInput(); const results = await Promise.allSettled([caller().createCatalogLandingPage(input), caller().createCatalogLandingPage({ ...input, draft: { ...input.draft, title: "Different title" } })]);
    expect(results.map(x => x.status).sort()).toEqual(["fulfilled", "rejected"]); expect(writes().filter((w: any) => w.table === "funnels")).toHaveLength(1);
  });
  it("same UUID in foreign school is an independent namespace never read", async () => {
    const input = await createInput(); m.db.seed(funnel360DraftRequests, [{ orgId: 777, requestId: input.requestId, actorId: 999, payloadHash: "foreign-private-hash", funnelId: 99, pageIdsJson: "[99]" }]);
    await expect(caller().createCatalogLandingPage(input)).resolves.toMatchObject({ orgId: expectedOrgId });
    expect(m.db.state.rows.get(funnel360DraftRequests)).toHaveLength(2);
  });
  it("rejects actor/content/kind mismatch and published/removed replay targets", async () => {
    const input = await createInput(); const original = await caller().createCatalogLandingPage(input); const request = row(funnel360DraftRequests);
    request.actorId = actor + 1; await expect(caller().createCatalogLandingPage(input)).rejects.toMatchObject({ code: "CONFLICT" }); request.actorId = actor;
    request.payloadHash = "a".repeat(64); await expect(caller().createCatalogLandingPage(input)).rejects.toMatchObject({ code: "CONFLICT" }); request.payloadHash = course360CatalogCreatePayloadHash(input, actor);
    row(s.pageBuilderPages).isPublished = true; await expect(caller().createCatalogLandingPage(input)).rejects.toMatchObject({ code: "CONFLICT" }); row(s.pageBuilderPages).isPublished = false;
    m.db.seed(s.funnels, []); await expect(caller().createCatalogLandingPage(input)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(original.pageIds).toHaveLength(1); expect(writes().filter((w: any) => w.table === "page_builder_pages")).toHaveLength(1);
  });
  it.each(["funnel_steps", "funnel360_page_learn_settings", "page_builder_pages"])("rolls back reservation and every insertion when %s fails", async table => {
    const input = await createInput(); m.db.state.failOn = table;
    await expect(caller().createCatalogLandingPage(input)).rejects.toThrow("Injected insertion failure");
    expect(writes()).toEqual([]); for (const t of [funnel360DraftRequests, s.funnels, s.pageBuilderPages, s.funnelSteps, funnel360PageLearnSettings]) expect(m.db.state.rows.get(t) ?? []).toEqual([]);
  });
  it("fresh transaction rejects authority revoked after outer review and source changes before insert", async () => {
    const input = await createInput(); m.db.state.beforeTransaction = () => { row(s.orgMembers).role = "member"; };
    await expect(caller().createCatalogLandingPage(input)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(writes()).toEqual([]);
    row(s.orgMembers).role = "org_admin"; m.db.state.beforeTransaction = () => { row(s.lmsCourses, 1).description = "Changed before locked source read"; };
    await expect(caller().createCatalogLandingPage(input)).rejects.toMatchObject({ code: "CONFLICT" }); expect(writes()).toEqual([]);
  });
  it("rejects oversized MySQL TEXT page before reservation instead of truncating reviewed content", async () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ ...row(s.lmsCourses, 1), id: 300 + i, title: `Topic ${i}`, slug: `topic-${i}`, description: "Long public description ".repeat(150) }));
    m.db.seed(s.lmsCourses, eight); const items = eight.map(x => ({ type: "course" as const, id: x.id })); const source = await snapshot(items);
    await expect(caller().createCatalogLandingPage({ expectedOrgId, requestId: "ba2a22fa-59b4-47f5-a5a3-0ae3eb2d30bc", sourceFingerprint: source.sourceFingerprint, draft: { ...draft(), items: items.map(item => ({ ...item, summary: "A supported summary", featureBullets: bullets() })) } })).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("storage capacity") });
    expect(writes()).toEqual([]);
  });
});

describe("existing native editor plan compatibility", () => {
  it.each(["starter", "builder"])("allows %s comparison generation and review but not standalone creation", async plan => {
    row(s.orgSubscriptions).plan = plan;
    expect(await caller().scope({ expectedOrgId })).toMatchObject({ canCreateStandalone: false });
    await expect(caller().generateCatalogComparisonFeatures({ expectedOrgId, input: { items: selection() } })).resolves.toMatchObject({ orgId: expectedOrgId });
    const input = await createInput();
    await expect(caller().validateReview({ expectedOrgId, items: selection(), sourceFingerprint: input.sourceFingerprint })).resolves.toMatchObject({ orgId: expectedOrgId });
    await expect(caller().createCatalogLandingPage(input)).rejects.toMatchObject({ code: "FORBIDDEN", message: expect.stringContaining("Pro or Enterprise") });
    expect(writes()).toEqual([]);
  });
  it.each(["pro", "enterprise"])("allows standalone on current %s plan including valid paid trial", async plan => {
    Object.assign(row(s.orgSubscriptions), { plan, status: "trialing", trialEndsAt: new Date(Date.now() + 60000) });
    expect(await caller().scope({ expectedOrgId })).toMatchObject({ canCreateStandalone: true });
    await expect(caller().createCatalogLandingPage(await createInput())).resolves.toMatchObject({ orgId: expectedOrgId });
  });
});

describe("router generator race and replay content integrity", () => {
  it("blocks same actor from simultaneous module and full-page provider requests", async () => {
    let finish!: (value: unknown) => void;
    m.provider.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const pending = caller().generateCatalogComparisonFeatures({ expectedOrgId, input: { items: selection() } });
    await vi.waitFor(() => expect(m.provider).toHaveBeenCalledTimes(1));
    await expect(caller().generateCatalogLandingDraft({ expectedOrgId, input: pageInput() })).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    finish(response({ items: refs.map(() => ({ featureBullets: bullets() })) }));
    await expect(pending).resolves.toMatchObject({ orgId: expectedOrgId });
    expect(m.provider).toHaveBeenCalledTimes(1);
  });
  it("replay never adopts or overwrites edited draft page blocks or SEO", async () => {
    const input = await createInput(); const result = await caller().createCatalogLandingPage(input); const saved = row(s.pageBuilderPages, result.pageIds[0]);
    const originalJson = saved.blocksJson; saved.blocksJson = "[]";
    await expect(caller().createCatalogLandingPage(input)).rejects.toMatchObject({ code: "CONFLICT" }); expect(saved.blocksJson).toBe("[]");
    saved.blocksJson = originalJson; saved.metaTitle = "Owner edited SEO";
    await expect(caller().createCatalogLandingPage(input)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(writes().filter((write: any) => write.table === "page_builder_pages")).toHaveLength(1);
  });
});
