import { z } from "zod";
import {
  catalogLandingItemSchema,
  assertCatalogLandingSchool,
  catalogLandingKey,
  catalogLandingRefSchema,
  catalogLandingTypeLabels,
  type CatalogLandingItem,
} from "./catalogLanding";

/** Model copy is text only; identity, public media, destinations and pricing stay server-owned. */
export const catalogComparisonFeatureBulletsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(240)
      .refine(
        value =>
          !/[\r\n]|<\/?[a-z][^>]*>|<!--|<!doctype\b|<\?xml\b|(?:https?:\/\/|www\.)|\]\s*\(|\b(?:javascript|data):|[$€£]\s*\d|\b(?:USD|EUR|GBP)\s*\d/i.test(
            value
          ),
        "Use short plain-text features without links, HTML or prices."
      )
  )
  .min(3)
  .max(6);

export const catalogComparisonGenerateInputSchema = z
  .object({
    // Lazy to allow catalogLanding's page builder to reuse this module safely.
    items: z
      .array(z.lazy(() => catalogLandingRefSchema))
      .min(2)
      .max(4),
    instructions: z.string().trim().max(2000).optional(),
  })
  .strict()
  .superRefine(({ items }, ctx) => {
    if (new Set(items.map(catalogLandingKey)).size !== items.length)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["items"],
        message: "Choose 2–4 unique catalog items.",
      });
  });
export type CatalogComparisonGenerateInput = z.infer<
  typeof catalogComparisonGenerateInputSchema
>;

/**
 * Native comparison_table data, usable in both lesson and landing-page editors.
 * Each module compares 2–4 items; the page builder may compose multiple modules.
 * No saved/manual blocks are migrated here.
 */
export function createCatalogComparisonData(
  rawSources: CatalogLandingItem[],
  featureBullets?: string[][]
) {
  const sources = z
    .array(catalogLandingItemSchema)
    .min(2)
    .max(4)
    .parse(rawSources);
  assertCatalogLandingSchool(sources, sources[0]?.orgId);
  if (new Set(sources.map(catalogLandingKey)).size !== sources.length)
    throw new Error("Choose unique catalog items for the comparison.");
  if (featureBullets && featureBullets.length !== sources.length)
    throw new Error(
      "Comparison features must match the selected sources in order."
    );
  // Empty entries are permitted for legacy summary-only page drafts. When
  // present, generated feature lists still use the same 3–6 bullet contract.
  const bullets = featureBullets?.map(values =>
    values.length
      ? catalogComparisonFeatureBulletsSchema.parse(values)
      : undefined
  );
  const labels = [
    ...new Set(
      sources.flatMap(source => source.features.map(feature => feature.label))
    ),
  ];
  return {
    orgId: sources[0].orgId,
    catalogComparisonSources: sources,
    presentation: "catalog" as const,
    layout: "cards" as const,
    headline: "Compare selected resources",
    subtext: "Catalog facts at review time. See each item for current details.",
    selectedItems: sources.map(({ type, id }) => ({ type, id })),
    columns: sources.map((source, index) => ({
      label: source.title,
      badge: catalogLandingTypeLabels[source.type],
      ...(source.imageUrl ? { imageUrl: source.imageUrl } : {}),
      description: source.description,
      ...(source.priceLabel ? { priceLabel: source.priceLabel } : {}),
      ...(bullets?.[index] ? { featureBullets: bullets[index] } : {}),
      itemRef: { type: source.type, id: source.id },
      highlight: false,
      buttonEnabled: true,
      buttonText: "View item details",
      buttonLink: source.href,
    })),
    rows: labels.map(label => ({
      feature: label,
      values: sources.map(
        source =>
          source.features.find(feature => feature.label === label)?.value ??
          "Not specified"
      ),
    })),
    accentColor: "#24abbc",
    bgColor: "#ffffff",
  };
}
export type CatalogComparisonData = ReturnType<
  typeof createCatalogComparisonData
>;
