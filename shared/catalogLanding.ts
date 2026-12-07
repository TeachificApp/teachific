import { z } from "zod";
const escapeFunnelAiText = (value:string) => value.replace(/[&<>"']/g, character => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]!));

/** Products are physical/external products; digital_products are Downloads in this app. */
export const catalogLandingItemTypeSchema = z.enum([
  "course",
  "quiz",
  "product",
  "cohort",
  "download",
]);
export type CatalogLandingItemType = z.infer<
  typeof catalogLandingItemTypeSchema
>;
export const catalogLandingTypeLabels: Record<CatalogLandingItemType, string> =
  {
    course: "Course",
    quiz: "Quiz",
    cohort: "Cohort",
    product: "Product",
    download: "Download",
  };
function safePublicHost(hostname: string): boolean {
  return (
    !!hostname &&
    !/^(?:localhost|.*\.(?:local|internal))$/i.test(hostname) &&
    !/^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname) &&
    !hostname.includes(":")
  );
}
function safeCatalogUrlPath(value: string): boolean {
  try {
    const decoded = decodeURIComponent(value.split(/[?#]/)[0]);
    return (
      !/[\\\s<>\u0000-\u001f\u007f]/.test(decoded) &&
      !decoded.split("/").some(segment => segment === "." || segment === "..")
    );
  } catch {
    return false;
  }
}
/** Owner-editable buttons may target a safe HTTPS page or a relative internal page. */
export const catalogLandingButtonUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine(value => {
    if (/[\\\s<>\u0000-\u001f\u007f]/.test(value) || !safeCatalogUrlPath(value))
      return false;
    if (/^\/(?!\/)/.test(value)) return true;
    try {
      const url = new URL(value);
      return (
        /^https:\/\//.test(value) &&
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        safePublicHost(url.hostname)
      );
    } catch {
      return false;
    }
  }, "Use a safe HTTPS URL or a relative internal page path.");
/** Public catalog media only; never use this to accept model-generated URLs. */
export const catalogLandingImageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine(value => {
    if (/[\\\s<>\u0000-\u001f\u007f]/.test(value) || !safeCatalogUrlPath(value))
      return false;
    try {
      const url = new URL(value, "https://catalog.invalid");
      if (url.username || url.password) return false;
      if (/^https:\/\//.test(value))
        return url.protocol === "https:" && safePublicHost(url.hostname);
      if (!/^\/(?:storage|manus-storage|media|api\/media)\//.test(value)) return false;
      return true;
    } catch {
      return false;
    }
  }, "Use a safe HTTPS image URL or a known public media path.");
const nonempty = (max: number) => z.string().trim().min(1).max(max);
export const catalogLandingRefSchema = z
  .object({
    type: catalogLandingItemTypeSchema,
    id: z.number().int().positive().safe(),
  })
  .strict();
export type CatalogLandingRef = z.infer<typeof catalogLandingRefSchema>;
export const catalogLandingKey = (item: CatalogLandingRef) =>
  `${item.type}:${item.id}`;
const uniqueRefs = (items: CatalogLandingRef[], ctx: z.RefinementCtx) => {
  if (new Set(items.map(catalogLandingKey)).size !== items.length)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["items"],
      message: "Choose 2–12 unique catalog items.",
    });
};
export const catalogLandingItemSchema = z
  .object({
    type: catalogLandingItemTypeSchema,
    id: z.number().int().positive().safe(),
    orgId: z.number().int().positive().safe(),
    title: nonempty(255),
    href: nonempty(2000).refine(
      value =>
        /^https:\/\/[^/]+\/(?:courses|downloads|product)\/[A-Za-z0-9_-]+$/.test(
          value
        ) && catalogLandingButtonUrlSchema.safeParse(value).success,
      "Catalog item needs a verified public item link."
    ),
    description: nonempty(3000),
    features: z
      .array(z.object({ label: nonempty(100), value: nonempty(1000) }).strict())
      .min(1)
      .max(16),
    priceLabel: nonempty(200).optional(),
    imageUrl: catalogLandingImageUrlSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const path =
      value.type === "download"
        ? "downloads"
        : value.type === "product"
          ? "product"
          : "courses";
    if (!value.href.includes(`/${path}/`))
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["href"],
        message: "Catalog item type and public link must match.",
      });
  });
export type CatalogLandingItem = z.infer<typeof catalogLandingItemSchema>;
export const catalogLandingGenerationContextSchema = z
  .object({
    details: z.string().trim().max(12000).optional(),
    audience: z.string().trim().max(1000).optional(),
    goal: z.string().trim().max(1000).optional(),
  })
  .strict();
export type CatalogLandingGenerationContext = z.infer<
  typeof catalogLandingGenerationContextSchema
>;
/** A caller-owned namespace, never a model-controlled ID or HTML fragment. */
export const catalogLandingBlockPrefixSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_-]+$/);
export const catalogLandingGenerateInputSchema = z
  .object({
    title: nonempty(255),
    ...catalogLandingGenerationContextSchema.shape,
    items: z.array(catalogLandingRefSchema).min(2).max(12),
  })
  .strict()
  .superRefine((value, ctx) => uniqueRefs(value.items, ctx));
export type CatalogLandingGenerateInput = z.infer<
  typeof catalogLandingGenerateInputSchema
>;
export const catalogLandingDraftSchema = z
  .object({
    title: nonempty(255),
    seoTitle: nonempty(255),
    seoDescription: nonempty(500),
    seoKeywords: nonempty(1000),
    headline: nonempty(255),
    introduction: nonempty(4000),
    closingHeadline: nonempty(255),
    closingText: nonempty(2000),
    comparisonLayout: z.enum(["cards", "table"]).optional(),
    items: z
      .array(
        catalogLandingRefSchema.extend({
          summary: nonempty(2000),
          featureBullets: z.array(nonempty(500)).max(12).optional(),
        }).strict()
      )
      .min(2)
      .max(12),
  })
  .strict()
  .superRefine((value, ctx) => uniqueRefs(value.items, ctx));
export type CatalogLandingDraft = z.infer<typeof catalogLandingDraftSchema>;
export const catalogLandingListInputSchema = z
  .object({ search: z.string().trim().max(200).optional() })
  .strict()
  .optional();
export const catalogLandingCreateInputSchema = z
  .object({
    requestId: z.string().uuid(),
    targetFunnelId: z.number().int().positive().safe().optional(),
    draft: catalogLandingDraftSchema,
    sourceFingerprint: z
      .string()
      .regex(
        /^[a-f0-9]{64}$/,
        "Review the catalog sources before creating a page."
      ),
    generationContext: catalogLandingGenerationContextSchema.optional(),
  })
  .strict();
export type CatalogLandingCreateInput = z.infer<
  typeof catalogLandingCreateInputSchema
>;

/** No silent reordering, missing items or type/id substitutions. */
export function assertCatalogLandingRefsMatch(
  refs: CatalogLandingRef[],
  sources: CatalogLandingRef[]
): void {
  if (
    refs.length !== sources.length ||
    refs.some(
      (ref, index) =>
        catalogLandingKey(ref) !== catalogLandingKey(sources[index])
    )
  )
    throw new Error(
      "Catalog draft references must match the selected sources in order."
    );
}

/** AI contributes text only. All destinations and chart facts come from rehydrated catalog metadata. */
export function buildCatalogLandingBlocks(
  rawDraft: CatalogLandingDraft,
  rawSources: CatalogLandingItem[],
  prefix: string,
  context?: CatalogLandingGenerationContext,
  schoolAccent?: string
) {
  const draft = catalogLandingDraftSchema.parse(rawDraft);
  const sources = rawSources.map(source =>
    catalogLandingItemSchema.parse(source)
  );
  catalogLandingBlockPrefixSchema.parse(prefix);
  const generationContext = catalogLandingGenerationContextSchema.parse(
    context ?? {}
  );
  assertCatalogLandingRefsMatch(draft.items, sources);
  assertCatalogLandingSchool(sources, sources[0]?.orgId);
  let sequence = 0;
  const nextId = () => `${prefix}_${++sequence}`;
  const html = (value: string) =>
    escapeFunnelAiText(value).replace(/\n/g, "<br />");
  // Compose only newly created blocks. Saved/manual blocks are never migrated.
  // These are native hero/image/text/CTA settings, not a new renderer or block type.
  const palette = {
    teal: /^#[0-9a-f]{6}$/i.test(schoolAccent ?? "") ? schoolAccent! : "#24abbc",
    navy: "#0b1d35",
    aqua: "#eafbfd",
    white: "#ffffff",
  };
  const overviewAnchor = `${prefix}_resources`;
  const closingAnchor = `${prefix}_next_steps`;
  const heroImage = sources.find(source => source.imageUrl)?.imageUrl;
  const headingStyle = `margin:0 0 20px;color:${palette.navy};font-size:clamp(24px,4vw,36px);font-weight:700;line-height:1.2;letter-spacing:-0.02em;overflow-wrap:anywhere`;
  const bodyStyle = "margin:0;line-height:1.8;overflow-wrap:anywhere";
  // The caller supplies a fresh namespace for editable native blocks; no model-generated IDs.
  const blocks: Array<{
    id: string;
    type: "hero" | "text" | "image" | "comparison_table" | "cta_standalone";
    data: Record<string, unknown>;
  }> = [
    {
      id: nextId(),
      type: "hero",
      data: {
        headline: html(draft.headline),
        subheadline: html(draft.introduction),
        bgType: "gradient",
        gradientFrom: palette.navy,
        gradientTo: palette.teal,
        gradientDir: "to bottom right",
        textColor: palette.white,
        align: "left",
        heroMinHeight: 0,
        heroBottomBorder: true,
        heroBottomBorderWidth: 4,
        heroBottomBorderColor: palette.teal,
        ...(heroImage
          ? {
              inlineMediaUrl: heroImage,
              inlineMediaType: "image",
              inlineMediaPlacement: "right",
              inlineMediaStyle: "shadow",
            }
          : {}),
        hideButtons: false,
        buttons: [
          {
            text: "Explore selected resources",
            behavior: "scroll_to_section",
            scrollAnchor: overviewAnchor,
            style: "filled",
            color: palette.white,
            textColor: palette.navy,
          },
          {
            text: "View individual item details",
            behavior: "scroll_to_section",
            scrollAnchor: closingAnchor,
            style: "outline",
            color: palette.white,
            textColor: palette.white,
          },
        ],
      },
    },
  ];
  sources.forEach((source, index) => {
    if (source.imageUrl)
      blocks.push({
        id: nextId(),
        type: "image",
        data: {
          presentation: "catalog",
          url: source.imageUrl,
          alt: source.title,
          maxWidth: "400px",
          align: "center",
          borderRadius: 16,
          bgColor: palette.aqua,
          imageBgColor: palette.navy,
          linkBehavior: "url",
          linkUrl: source.href,
          openInNewTab: false,
        },
      });
    const details = source.features.filter(
      feature => feature.label !== "Description"
    );
    const price =
      source.priceLabel &&
      !source.features.some(feature => feature.value === source.priceLabel)
        ? `<p style="${bodyStyle};margin-top:16px;font-weight:600">${html(source.priceLabel)}</p>`
        : "";
    blocks.push({
      id: nextId(),
      type: "text",
      data: {
        html: `<article${index === 0 ? ` id="${html(overviewAnchor)}"` : ""} style="min-width:0;max-width:100%;border-radius:24px;background:${palette.white};padding:clamp(20px,4vw,40px);border-top:4px solid ${palette.teal};box-shadow:0 12px 32px ${palette.navy}0a;color:${palette.navy}"><p style="margin:0 0 16px"><span style="display:inline-block;border-radius:999px;background:${palette.aqua};color:${palette.navy};padding:6px 12px;font-size:12px;font-weight:600;letter-spacing:0.04em">${catalogLandingTypeLabels[source.type]}</span></p><h2 style="${headingStyle}">${html(source.title)}</h2><p style="${bodyStyle};font-size:18px;font-weight:600;border-left:3px solid ${palette.teal};padding-left:20px">${html(draft.items[index].summary)}</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:28px;margin-top:28px;align-items:start"><section style="min-width:0"><h3 style="margin:0 0 12px;font-size:16px;font-weight:700;color:${palette.navy}">About this ${catalogLandingTypeLabels[source.type].toLowerCase()}</h3><p style="${bodyStyle};font-size:15px">${html(source.description)}</p>${price}</section><section style="min-width:0;border-radius:16px;background:${palette.aqua};padding:20px"><h3 style="margin:0 0 16px;font-size:16px;font-weight:700;color:${palette.navy}">Resource details</h3><dl style="margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:16px;font-size:14px;line-height:1.7">${details.map(feature => `<div style="min-width:0"><dt style="font-weight:700;color:${palette.navy};overflow-wrap:anywhere">${html(feature.label)}</dt><dd style="margin:4px 0 0;overflow-wrap:anywhere">${html(feature.value)}</dd></div>`).join("")}</dl></section></div></article>`,
        bgColor: palette.aqua,
        textColor: palette.navy,
        align: "left",
      },
    });
    // Keep a separate, owner-editable native CTA for every item, beside its narrative.
    blocks.push({
      id: nextId(),
      type: "cta_standalone",
      data: {
        headline: `<span style="display:block;overflow-wrap:anywhere">${html(source.title)}</span>`,
        subtext: "View the individual item for full details.",
        ctaText: "View item details",
        ctaBehavior: "url",
        ctaLink: source.href,
        ctaColor: palette.teal,
        ctaTextColor: palette.navy,
        bgColor: palette.aqua,
        align: "left",
      },
    });
  });
  const labels = [
    ...new Set(
      sources.flatMap(source => source.features.map(feature => feature.label))
    ),
  ];
  // The opt-in applies only to fresh drafts; historical drafts retain their table.
  // Balance larger page selections into independently editable 2–4 item blocks.
  const cardLayout = draft.comparisonLayout === "cards";
  const groups: Array<{ source: CatalogLandingItem; index: number }[]> = [];
  let remaining = sources.map((source, index) => ({ source, index }));
  const groupCount = cardLayout ? Math.ceil(sources.length / 4) : 1;
  for (let index = 0; index < groupCount; index++) {
    const size = Math.ceil(remaining.length / (groupCount - index));
    groups.push(remaining.slice(0, size));
    remaining = remaining.slice(size);
  }
  for (const group of groups) blocks.push({
    id: nextId(),
    type: "comparison_table",
    data: {
      presentation: "catalog",
      ...(cardLayout ? {
        layout: "cards",
        selectedItems: group.map(({ source }) => ({ type: source.type, id: source.id })),
      } : {}),
      headline: "Compare selected resources",
      subtext:
        "Catalog facts at review time. See each item for current details.",
      columns: group.map(({ source, index }) => ({
        label: source.title,
        badge: catalogLandingTypeLabels[source.type],
        ...(source.imageUrl ? { imageUrl: source.imageUrl } : {}),
        ...(cardLayout ? {
          itemRef: { type: source.type, id: source.id },
          description: draft.items[index].summary,
          ...(source.priceLabel ? { priceLabel: source.priceLabel } : {}),
          ...(draft.items[index].featureBullets ? { featureBullets: [...draft.items[index].featureBullets!] } : {}),
        } : {}),
        highlight: false,
        buttonEnabled: true,
        buttonText: "View item details",
        buttonLink: source.href,
      })),
      rows: labels.map(label => ({
        feature: label,
        values: group.map(
          ({ source }) =>
            source.features.find(feature => feature.label === label)?.value ??
            "Not specified"
        ),
      })),
      accentColor: palette.teal,
      bgColor: palette.white,
    },
  });
  blocks.push({
    id: nextId(),
    type: "text",
    data: {
      html: `<section id="${html(closingAnchor)}" style="min-width:0;max-width:100%;padding:clamp(20px,4vw,40px);border-radius:24px;background:${palette.navy};color:${palette.white};border-top:4px solid ${palette.teal}"><h2 style="${headingStyle};color:${palette.white}">${html(draft.closingHeadline)}</h2><p style="${bodyStyle};font-size:18px;max-width:760px">${html(draft.closingText)}</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:16px;margin-top:28px">${sources.map(source => `<a href="${html(source.href)}" style="display:block;min-width:0;padding:20px;border-radius:16px;background:${palette.white};color:${palette.navy};text-decoration:none;overflow-wrap:anywhere"><span style="display:block;margin-bottom:8px;font-size:12px;font-weight:600;letter-spacing:0.04em">${catalogLandingTypeLabels[source.type]}</span><span style="display:block;font-size:16px;font-weight:700;line-height:1.5">${html(source.title)}</span><span style="display:block;margin-top:16px;font-size:14px;font-weight:700;color:${palette.navy};text-decoration:underline;text-underline-offset:4px">View item details &rarr;</span></a>`).join("")}</div></section>`,
      bgColor: palette.white,
      textColor: palette.navy,
      align: "left",
    },
  });
  // Provenance lives on the newly built chart only; native layout and saved
  // blocks remain unchanged. Parsed sources/context are independent snapshots.
  const chart = blocks.find(block => block.type === "comparison_table")!;
  chart.data.catalogLandingGeneration = {
    version: cardLayout ? 2 : 1,
    ...(cardLayout ? { chartIds: blocks.filter(block => block.type === "comparison_table").map(block => block.id) } : {}),
    orgId: sources[0].orgId,
    groupId: prefix,
    blockIds: blocks.map(block => block.id),
    title: draft.title,
    items: sources,
    ...generationContext,
  };
  return blocks;
}

/** Server callers must additionally bind every href to the verified school origin. */
export function assertCatalogLandingSchool(sources: CatalogLandingItem[], orgId: number, baseUrl?: string) {
  if (!Number.isSafeInteger(orgId) || orgId <= 0 || sources.some(source => source.orgId !== orgId || (baseUrl && new URL(source.href).origin !== new URL(baseUrl).origin)))
    throw new Error("Catalog sources must belong to the active organization.");
}
