import { describe, expect, it } from "vitest";
import { parseCatalogReviewSources } from "../shared/catalogReview";
import {
  assertCatalogLandingSchool,
  assertCatalogLandingRefsMatch,
  buildCatalogLandingBlocks,
  catalogLandingButtonUrlSchema,
  catalogLandingImageUrlSchema,
  catalogLandingDraftSchema,
  catalogLandingGenerateInputSchema,
  catalogLandingItemSchema,
  catalogLandingKey,
  type CatalogLandingDraft,
  type CatalogLandingItem,
} from "../shared/catalogLanding";
import {
  catalogComparisonGenerateInputSchema,
  catalogComparisonFeatureBulletsSchema,
  createCatalogComparisonData,
} from "../shared/catalogComparisonModule";
import {
  buildCatalogNativeLandingBlocks,
  toCatalogNativeLandingBlocks,
} from "../shared/catalogNativeLanding";
import {
  findCatalogLandingGroups,
  replaceCatalogLandingGroup,
  recoverLegacyCatalogSelection,
} from "../shared/catalogLandingRegeneration";

function sources(count = 2): CatalogLandingItem[] {
  const types = ["course", "product", "download", "quiz", "cohort"] as const;
  return Array.from({ length: count }, (_, i) => {
    const type = types[i % types.length],
      id = 2 + Math.floor(i / types.length);
    const route =
      type === "product"
        ? "product"
        : type === "download"
          ? "downloads"
          : "courses";
    return {
      orgId: 7,
      type,
      id,
      title: `${type} ${id}`,
      href: `https://school.example/${route}/${type}-${id}`,
      description: "Verified catalog description",
      imageUrl: "/media/resource.png",
      priceLabel: "$29.00 USD",
      features: [
        { label: "Access", value: "Lifetime" },
        { label: "Price", value: "$29.00 USD" },
      ],
    };
  });
}
function draft(items = sources()): CatalogLandingDraft {
  return {
    title: "Reviewed catalog",
    seoTitle: "SEO title",
    seoDescription: "SEO description",
    seoKeywords: "catalog, resources",
    headline: "Find your resource",
    introduction: "Trusted saved details",
    closingHeadline: "Next steps",
    closingText: "Choose a resource",
    comparisonLayout: "cards",
    items: items.map(({ type, id }) => ({
      type,
      id,
      summary: "Reviewed item summary",
      featureBullets: ["Clear goals", "Guided lessons", "Self paced"],
    })),
  };
}

describe("Catalog shared contracts (pure helpers, no provider or persistence)", () => {
  it("distinguishes same numeric IDs by type and rejects duplicate, one-item and oversized modules", () => {
    const refs = sources(4).map(({ type, id }) => ({ type, id }));
    expect(new Set(refs.map(catalogLandingKey)).size).toBe(4);
    expect(
      catalogComparisonGenerateInputSchema.parse({ items: refs }).items
    ).toEqual(refs);
    for (const items of [
      [refs[0]],
      [refs[0], refs[0]],
      [...refs, { type: "cohort", id: 4 }],
    ])
      expect(
        catalogComparisonGenerateInputSchema.safeParse({ items }).success
      ).toBe(false);
    expect(
      catalogLandingGenerateInputSchema.safeParse({
        title: "Page",
        items: refs,
      }).success
    ).toBe(true);
  });
  it.each(Array.from({ length: 11 }, (_, i) => i + 2))(
    "balances %i page items into 2–4 card modules with exact order and row refcounts",
    count => {
      const items = sources(count),
        blocks = buildCatalogLandingBlocks(
          draft(items),
          items,
          `group_${count}`
        );
      const charts = blocks.filter(b => b.type === "comparison_table");
      const sizes = charts.map(b => (b.data.columns as any[]).length);
      expect(charts).toHaveLength(Math.ceil(count / 4));
      expect(sizes.every(n => n >= 2 && n <= 4)).toBe(true);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      expect(charts.flatMap(b => b.data.selectedItems as any[])).toEqual(
        items.map(({ type, id }) => ({ type, id }))
      );
      expect(
        charts.flatMap(b => (b.data.columns as any[]).map(c => c.buttonLink))
      ).toEqual(items.map(i => i.href));
      charts.forEach(chart => {
        const columns = chart.data.columns as any[];
        (chart.data.rows as any[]).forEach(row =>
          expect(row.values).toHaveLength(columns.length)
        );
        columns.forEach(column => expect(column.priceLabel).toBe("$29.00 USD"));
      });
      expect(new Set(blocks.map(b => b.id)).size).toBe(blocks.length);
      const groups = findCatalogLandingGroups(blocks);
      expect(groups).toHaveLength(1);
      expect(groups[0].blockIds).toEqual(blocks.map(b => b.id));
      expect(groups[0].seed?.items).toEqual(items);
    }
  );
  it("preserves canonical dollar labels and URLs, escaping source and AI text in HTML", () => {
    const items = sources();
    items[0].title = '<img src=x onerror="evil()"> & resource';
    items[0].description = "<script>evil()</script>";
    const copy = draft(items);
    copy.headline = "<script>alert(1)</script>";
    copy.items[0].summary = '<b onclick="evil()">summary</b>';
    const blocks = buildCatalogLandingBlocks(copy, items, "escaped");
    const hero = blocks.find(b => b.type === "hero")!;
    expect(hero.data.headline).toContain("&lt;script&gt;");
    const html = blocks
      .filter(b => b.type === "text")
      .map(b => b.data.html)
      .join("\n");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img");
    expect(html).toContain("$29.00 USD");
    const chart = blocks.find(b => b.type === "comparison_table")!;
    expect((chart.data.columns as any[])[0].buttonLink).toBe(items[0].href);
    expect((chart.data.columns as any[])[0].imageUrl).toBe(items[0].imageUrl);
    expect(
      catalogLandingDraftSchema.safeParse({
        ...copy,
        href: "https://ai.example/offer",
      }).success
    ).toBe(false);
    expect(
      catalogLandingDraftSchema.safeParse({
        ...copy,
        items: copy.items.map(i => ({
          ...i,
          imageUrl: "https://ai.example/image",
        })),
      }).success
    ).toBe(false);
  });
  it.each([
    "javascript:alert(1)",
    "data:image/svg+xml,x",
    "http://school.example/x",
    "//evil.example/x",
    "https://localhost/x",
    "https://127.0.0.1/x",
    "/media/../private",
    "/media/%2e%2e/private",
    "https://school.example/a\\b",
    "https://u:p@school.example/x",
  ])("rejects unsafe button/media URL %s", url => {
    expect(catalogLandingButtonUrlSchema.safeParse(url).success).toBe(false);
    expect(catalogLandingImageUrlSchema.safeParse(url).success).toBe(false);
  });
  it("requires verified typed links and own-organization sources at every shared builder", () => {
    expect(
      catalogLandingItemSchema.safeParse({ ...sources()[0], orgId: undefined })
        .success
    ).toBe(false);
    expect(
      catalogLandingItemSchema.safeParse({
        ...sources()[0],
        href: "https://school.example/product/not-course",
      }).success
    ).toBe(false);
    const mixed = sources().map((s, i) => ({ ...s, orgId: i ? 8 : 7 }));
    expect(() => createCatalogComparisonData(mixed)).toThrow(/organization/);
    expect(() =>
      buildCatalogLandingBlocks(draft(mixed), mixed, "foreign")
    ).toThrow(/organization/);
    expect(() =>
      buildCatalogNativeLandingBlocks(draft(mixed), mixed, "foreign_native")
    ).toThrow(/organization/);
    expect(() => assertCatalogLandingSchool(sources(), 8)).toThrow(
      /organization/
    );
    expect(() =>
      assertCatalogLandingSchool(sources(), 7, "https://other.example")
    ).toThrow(/organization/);
    expect(() =>
      assertCatalogLandingRefsMatch(draft().items, [...sources()].reverse())
    ).toThrow(/order/);
  });
  it.each([
    "Read https://evil.example",
    "<b>Bold</b>",
    "Pay $20",
    "javascript:alert(1)",
    "Line\nbreak",
    "[Buy](https://evil.example)",
  ])("denies non-plain model feature %s", bad => {
    expect(
      catalogComparisonFeatureBulletsSchema.safeParse([
        bad,
        "Good feature",
        "Another feature",
      ]).success
    ).toBe(false);
  });
  it("builds module data from sources without aliasing AI features or changing source order", () => {
    const items = sources(),
      bullets = [
        ["One", "Two", "Three"],
        ["Four", "Five", "Six"],
      ];
    const data = createCatalogComparisonData(items, bullets);
    expect(data.selectedItems).toEqual(
      items.map(({ type, id }) => ({ type, id }))
    );
    expect(data.columns.map(c => c.buttonLink)).toEqual(items.map(i => i.href));
    expect(data.rows.find(r => r.feature === "Price")?.values).toEqual([
      "$29.00 USD",
      "$29.00 USD",
    ]);
    bullets[0][0] = "Edited elsewhere";
    expect(data.columns[0].featureBullets?.[0]).toBe("One");
  });
});

describe("Catalog generated-group provenance and replacement", () => {
  it.each(["traditional", "native"])(
    "finds and safely replaces one %s group, preserving unrelated latest values and legacy owner tables",
    mode => {
      const items = sources(5),
        copy = draft(items);
      const original =
        mode === "native"
          ? buildCatalogNativeLandingBlocks(copy, items, "old")
          : buildCatalogLandingBlocks(copy, items, "old");
      const added =
        mode === "native"
          ? buildCatalogNativeLandingBlocks(copy, items, "new")
          : buildCatalogLandingBlocks(copy, items, "new");
      const before = {
        id: "manual_before",
        type: "text",
        data: { html: "LATEST outside text", seo: "retain" },
        visible: false,
      };
      const ownerTable = {
        id: "owner_table",
        type: "comparison_table",
        data: { columns: [{ label: "Owner" }, { label: "Manual" }], rows: [] },
      };
      const after = {
        id: "manual_after",
        type: "text",
        data: { nested: { latest: 42 } },
      };
      const current = [before, ...original, ownerTable, after],
        snapshot = structuredClone(current);
      const group = findCatalogLandingGroups(current)[0];
      expect(findCatalogLandingGroups(current)).toHaveLength(1);
      expect(group.blockIds).not.toContain(ownerTable.id);
      group.seed!.items[0].title = "snapshot mutation";
      expect(findCatalogLandingGroups(current)[0].seed!.items[0].title).toBe(
        items[0].title
      );
      const result = replaceCatalogLandingGroup(
        current,
        findCatalogLandingGroups(current)[0],
        added
      );
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.blocks).toEqual([before, ...added, ownerTable, after]);
        expect(result.blocks[0]).toBe(before);
        expect(result.blocks.at(-1)).toBe(after);
        expect(result.blocks.find(b => b.id === ownerTable.id)).toBe(
          ownerTable
        );
      }
      expect(current).toEqual(snapshot);
      if (mode === "native")
        expect(original.every(b => b.data.orgId === 7)).toBe(true);
    }
  );
  it("denies stale snapshots, missing members, duplicated IDs, collision and forged foreign provenance", () => {
    const old = buildCatalogLandingBlocks(draft(), sources(), "old"),
      replacement = buildCatalogLandingBlocks(draft(), sources(), "new");
    const group = findCatalogLandingGroups(old)[0];
    const edited = structuredClone(old);
    edited[0].data.headline = "Manual change";
    expect(replaceCatalogLandingGroup(edited, group, replacement).ok).toBe(
      false
    );
    expect(
      replaceCatalogLandingGroup(old.slice(1), group, replacement).ok
    ).toBe(false);
    expect(
      replaceCatalogLandingGroup([...old, old[0]], group, replacement).ok
    ).toBe(false);
    expect(
      replaceCatalogLandingGroup([...old, replacement[0]], group, replacement)
        .ok
    ).toBe(false);
    const forged = structuredClone(old),
      chart = forged.find(b => b.type === "comparison_table")!;
    (chart.data.catalogLandingGeneration as any).items[0].orgId = 8;
    expect(findCatalogLandingGroups(forged)).toEqual([]);
    expect(
      replaceCatalogLandingGroup(old, group, replacement.slice(1)).ok
    ).toBe(false);
  });
  it("keeps legacy saved table layout untouched and recovers typed sources only with decisive canonical links", () => {
    const copy = { ...draft(), comparisonLayout: undefined },
      items = sources();
    const old = buildCatalogLandingBlocks(copy, items, "legacy");
    const chart = old.find(b => b.type === "comparison_table")!;
    expect(chart.data.layout).toBeUndefined();
    expect(chart.data.selectedItems).toBeUndefined();
    const stored = structuredClone(old);
    delete chart.data.catalogLandingGeneration;
    const groups = findCatalogLandingGroups(old);
    expect(groups).toHaveLength(1);
    expect(recoverLegacyCatalogSelection(groups[0], items)).toEqual(items);
    const unavailable = structuredClone(groups[0]);
    (unavailable.legacyColumns![0] as any).buttonLink =
      "https://school.example/courses/unavailable";
    expect(recoverLegacyCatalogSelection(unavailable, items)).toBeNull();
    expect(
      recoverLegacyCatalogSelection(groups[0], [...items, items[0]])
    ).toBeNull();
    expect(
      stored.find(b => b.type === "comparison_table")!.data.layout
    ).toBeUndefined();
    const native = toCatalogNativeLandingBlocks(stored);
    expect(findCatalogLandingGroups(native)).toHaveLength(1);
    expect(stored[0].type).toBe("hero");
  });
});

describe("Fresh catalog review receipt boundary", () => {
  const fingerprint = "a".repeat(64);
  const expected = () => ({
    orgId: 7,
    baseUrl: "https://school.example",
    items: sources().map(({ type, id }) => ({ type, id })),
    sourceFingerprint: fingerprint,
  });
  const receipt = () => ({
    orgId: 7,
    sources: sources(),
    sourceFingerprint: fingerprint,
    accentColor: "#124455",
  });
  it("returns independently parsed canonical ordered sources for the exact reviewed organization/fingerprint", () => {
    const input = receipt(),
      result = parseCatalogReviewSources(input, expected());
    expect(result).toEqual(input);
    input.sources[0].features[0].value = "External mutation";
    expect(result.sources[0].features[0].value).toBe("Lifetime");
  });
  it.each([
    "org",
    "fingerprint",
    "missingFingerprint",
    "malformedFingerprint",
    "sourceOrg",
    "sourceOrigin",
    "missingSource",
    "reorderedSources",
    "foreignRef",
    "malformedSource",
    "unsafeUrl",
    "unsafeAccent",
  ])("rejects %s fresh receipt without touching sources", kind => {
    const input: any = receipt();
    if (kind === "org") input.orgId = 8;
    if (kind === "fingerprint") input.sourceFingerprint = "b".repeat(64);
    if (kind === "missingFingerprint") delete input.sourceFingerprint;
    if (kind === "malformedFingerprint") input.sourceFingerprint = "invalid";
    if (kind === "sourceOrg") input.sources[0].orgId = 8;
    if (kind === "sourceOrigin")
      input.sources[0].href = "https://foreign.example/courses/resource";
    if (kind === "missingSource") input.sources.pop();
    if (kind === "reorderedSources") input.sources.reverse();
    if (kind === "foreignRef") input.sources[0].id = 999;
    if (kind === "malformedSource") delete input.sources[0].features;
    if (kind === "unsafeUrl") input.sources[0].href = "javascript:alert(1)";
    if (kind === "unsafeAccent") input.accentColor = "url(javascript:bad())";
    const snapshot = structuredClone(input);
    expect(() => parseCatalogReviewSources(input, expected())).toThrow();
    expect(input).toEqual(snapshot);
  });
});
