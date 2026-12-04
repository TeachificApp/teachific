import { z } from "zod";
import {
  catalogLandingBlockPrefixSchema,
  catalogLandingButtonUrlSchema,
  catalogLandingGenerateInputSchema,
  catalogLandingGenerationContextSchema,
  catalogLandingItemSchema,
  catalogLandingKey,
  catalogLandingTypeLabels,
  type CatalogLandingGenerationContext,
  type CatalogLandingItem,
} from "./catalogLanding";

/** Structural compatibility with native editor blocks, without a client import. */
export type CatalogLandingBlock = {
  id: string;
  type: string;
  data: Record<string, unknown>;
};
export type CatalogLandingNativeBlock = CatalogLandingBlock & {
  type: "hero" | "image" | "text" | "cta_standalone" | "comparison_table" | "banner" | "html" | "cta" | "catalog_comparison";
};
export type CatalogLandingGroup = {
  id: string;
  chartId: string;
  blockIds: string[];
  /** Deep snapshots, never live references to the editor's blocks. */
  blocks: CatalogLandingNativeBlock[];
  seed?: {
    title: string;
    items: CatalogLandingItem[];
  } & CatalogLandingGenerationContext;
  legacyColumns?: unknown[];
};
export type CatalogLandingReplacementResult<T extends CatalogLandingBlock> =
  | { ok: true; blocks: T[] }
  | { ok: false; error: string };

const isChart = (block:CatalogLandingBlock) => block.type === "comparison_table" || block.type === "catalog_comparison";
const nativeTypes = new Set([
  "banner", "html", "cta", "catalog_comparison",
  "hero",
  "image",
  "text",
  "cta_standalone",
  "comparison_table",
]);
const metadataSchema = z
  .object({
    orgId: z.number().int().positive().safe(),
    version: z.union([z.literal(1), z.literal(2)]),
    chartIds: z.array(z.string().min(1).max(220)).min(1).max(3).optional(),
    groupId: catalogLandingBlockPrefixSchema,
    blockIds: z.array(z.string().min(1).max(220)).min(3).max(60),
    title: z.string().trim().min(1).max(255),
    items: z.array(catalogLandingItemSchema).min(2).max(12),
    ...catalogLandingGenerationContextSchema.shape,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.items.some(item => item.orgId !== value.orgId)) ctx.addIssue({code:z.ZodIssueCode.custom,message:"Comparison sources must belong to their organization."});
    if ((value.version === 1 && value.chartIds !== undefined) ||
        (value.version === 2 && (!value.chartIds || new Set(value.chartIds).size !== value.chartIds.length)))
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid comparison block ownership." });
    if (new Set(value.blockIds).size !== value.blockIds.length)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Duplicate block IDs." });
    if (!catalogLandingGenerateInputSchema.safeParse({
      title: value.title,
      items: value.items.map(({ type, id }) => ({ type, id })),
      details: value.details,
      audience: value.audience,
      goal: value.goal,
    }).success)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid selection." });
  });

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function isBlock(value: unknown): value is CatalogLandingBlock {
  return isRecord(value) && typeof value.id === "string" &&
    typeof value.type === "string" && isRecord(value.data);
}
/** The final positive numeric suffix is the only namespace boundary. */
function namespace(id: string): string | null {
  const match = /^(.*)_([1-9]\d*)$/.exec(id);
  return match && catalogLandingBlockPrefixSchema.safeParse(match[1]).success
    ? match[1]
    : null;
}
function hasMetadata(block: CatalogLandingBlock): boolean {
  return Object.prototype.hasOwnProperty.call(block.data, "catalogLandingGeneration");
}
function generatedChart(block: CatalogLandingBlock): boolean {
  return isChart(block) &&
    (block.data.presentation === "catalog" ||
      (block.data.headline === "Compare selected resources" &&
        block.data.subtext === "Catalog facts at review time. See each item for current details."));
}
function validMembers(
  members: CatalogLandingBlock[],
  chartId: string,
  counts: Map<string, number>,
  chartIds: string[] = [chartId]
): members is CatalogLandingNativeBlock[] {
  const charts = members.filter(isChart);
  return members.length >= 3 &&
    members.every(block => nativeTypes.has(block.type) && counts.get(block.id) === 1) &&
    members.some(block => block.type === "hero" || block.type === "banner") &&
    members.some(block => block.type === "text" || block.type === "html") &&
    charts.length === chartIds.length && charts.every(chart => chartIds.includes(chart.id)) &&
    chartIds.includes(chartId) &&
    members.some(block => block.id === chartId && isChart(block));
}

/** Invalid explicit metadata never falls back to the less certain legacy path. */
export function findCatalogLandingGroups(
  blocks: readonly CatalogLandingBlock[]
): CatalogLandingGroup[] {
  if (!Array.isArray(blocks) || blocks.some(block => !isBlock(block))) return [];
  const counts = new Map<string, number>();
  blocks.forEach(block => counts.set(block.id, (counts.get(block.id) ?? 0) + 1));
  const groups: CatalogLandingGroup[] = [];
  for (const chart of blocks) {
    if (!isChart(chart) || counts.get(chart.id) !== 1) continue;
    const id = namespace(chart.id);
    if (!id) continue;
    if (hasMetadata(chart)) {
      const parsed = metadataSchema.safeParse(chart.data.catalogLandingGeneration);
      if (!parsed.success || parsed.data.groupId !== id) continue;
      const metadata = parsed.data;
      if (!metadata.blockIds.includes(chart.id) ||
          metadata.blockIds.some(blockId => namespace(blockId) !== id)) continue;
      const ids = new Set(metadata.blockIds);
      const members = blocks.filter(block => ids.has(block.id));
      if (members.length !== ids.size || !validMembers(members, chart.id, counts, metadata.chartIds) ||
          members.some(block => block.id !== chart.id && hasMetadata(block))) continue;
      if (metadata.version === 2 && members.some(block => isChart(block) &&
          (block.data.layout !== "cards" || !Array.isArray(block.data.columns) ||
            block.data.columns.length < 2 || block.data.columns.length > 4))) continue;
      // Only the provenance list owns members. Later, unrelated additions are not
      // swallowed just because an owner happened to reuse a namespace.
      const { title, items, details, audience, goal } = metadata;
      const seed = {
        title,
        items,
        ...(details !== undefined ? { details } : {}),
        ...(audience !== undefined ? { audience } : {}),
        ...(goal !== undefined ? { goal } : {}),
      };
      try {
        groups.push({
          id,
          chartId: chart.id,
          blockIds: members.map(block => block.id),
          blocks: structuredClone(members),
          seed: structuredClone(seed),
        });
      } catch {
        // Non-persistable native data cannot be a reliable replacement snapshot.
      }
      continue;
    }
    if (!generatedChart(chart) || !Array.isArray(chart.data.columns) ||
        chart.data.columns.length < 2 || chart.data.columns.length > 12) continue;
    const members = blocks.filter(block => namespace(block.id) === id);
    if (!validMembers(members, chart.id, counts) || members.some(hasMetadata)) continue;
    // A complete generated numeric namespace starts at _1 without gaps. This
    // avoids classifying a standalone owner table or a partially removed group.
    const suffixes = members.map(block => Number(block.id.slice(id.length + 1))).sort((a, b) => a - b);
    if (suffixes.some((suffix, index) => suffix !== index + 1)) continue;
    try {
      groups.push({
        id,
        chartId: chart.id,
        blockIds: members.map(block => block.id),
        blocks: structuredClone(members),
        legacyColumns: structuredClone(chart.data.columns),
      });
    } catch {
      // Leave non-persistable or ambiguous historical content untouched.
    }
  }
  // No block can belong to two groups, even with forged stored metadata.
  const ownership = new Map<string, number>();
  groups.forEach(group => group.blockIds.forEach(id =>
    ownership.set(id, (ownership.get(id) ?? 0) + 1)));
  return groups.filter(group => group.blockIds.every(id => ownership.get(id) === 1));
}

/** JSON-shaped deep equality, including undefined and key-independent objects. */
function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right))
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => sameValue(value, right[index]));
  if (!isRecord(left) || !isRecord(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length &&
    keys.every(key => Object.prototype.hasOwnProperty.call(right, key) && sameValue(left[key], right[key]));
}

/** Apply only after the caller has reviewed and explicitly confirmed replacement. */
export function replaceCatalogLandingGroup<T extends CatalogLandingBlock>(
  currentBlocks: readonly T[],
  snapshotGroup: CatalogLandingGroup,
  replacementBlocks: readonly T[]
): CatalogLandingReplacementResult<T> {
  const stale = () => ({ ok: false as const, error: "The comparison group changed. Reopen it and review again before replacing." });
  if (!Array.isArray(currentBlocks) || currentBlocks.some(block => !isBlock(block)) ||
      new Set(currentBlocks.map(block => block.id)).size !== currentBlocks.length) return stale();
  if (!snapshotGroup || !Array.isArray(snapshotGroup.blocks) || !Array.isArray(snapshotGroup.blockIds)) return stale();
  const captured = findCatalogLandingGroups(snapshotGroup.blocks).find(group =>
    group.id === snapshotGroup.id && group.chartId === snapshotGroup.chartId);
  if (!captured || !sameValue(captured.blockIds, snapshotGroup.blockIds) ||
      !sameValue(captured.blocks, snapshotGroup.blocks)) return stale();
  const current = findCatalogLandingGroups(currentBlocks).find(group =>
    group.id === snapshotGroup.id && group.chartId === snapshotGroup.chartId);
  if (!current || !sameValue(current.blockIds, snapshotGroup.blockIds) ||
      !sameValue(current.blocks, snapshotGroup.blocks)) return stale();
  const removed = new Set(snapshotGroup.blockIds);
  if (!Array.isArray(replacementBlocks) || !replacementBlocks.length ||
      replacementBlocks.some(block => !isBlock(block) || !nativeTypes.has(block.type) || !namespace(block.id)) ||
      new Set(replacementBlocks.map(block => block.id)).size !== replacementBlocks.length ||
      replacementBlocks.some(block => currentBlocks.some(existing => !removed.has(existing.id) && existing.id === block.id)))
    return { ok: false, error: "The replacement contains invalid or duplicate block IDs. Generate and review it again." };
  const replacements = findCatalogLandingGroups(replacementBlocks);
  if (replacements.length !== 1 || replacements[0].blockIds.length !== replacementBlocks.length)
    return { ok: false, error: "The replacement must be one complete generated comparison group." };
  let replacement: T[];
  try {
    replacement = structuredClone([...replacementBlocks]);
  } catch {
    return { ok: false, error: "The replacement could not be snapshotted. Generate and review it again." };
  }
  const result: T[] = [];
  let inserted = false;
  currentBlocks.forEach(block => {
    if (!removed.has(block.id)) {
      // Preserve every latest outside value and its relative order, verbatim.
      result.push(block);
    } else if (!inserted) {
      result.push(...replacement);
      inserted = true;
    }
  });
  return { ok: true, blocks: result };
}

/**
 * Recover current, source-controlled identities only. A usable link is decisive:
 * an edited/unavailable link must not fall through to an unrelated title match.
 * The caller may explicitly remove a column and retry with revised legacyColumns.
 */
export function recoverLegacyCatalogSelection(
  group: CatalogLandingGroup,
  catalogItems: readonly CatalogLandingItem[]
): CatalogLandingItem[] | null {
  const columns = group.legacyColumns;
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > 12 ||
      !Array.isArray(catalogItems)) return null;
  const parsed = catalogItems.map(item => catalogLandingItemSchema.safeParse(item));
  if (parsed.some(item => !item.success)) return null;
  const items = parsed.flatMap(item => item.success ? [item.data] : []);
  const selected: CatalogLandingItem[] = [];
  for (const column of columns) {
    if (!isRecord(column) || typeof column.badge !== "string") return null;
    const type = (Object.keys(catalogLandingTypeLabels) as Array<keyof typeof catalogLandingTypeLabels>)
      .find(type => catalogLandingTypeLabels[type] === column.badge);
    if (!type) return null;
    const link = catalogLandingButtonUrlSchema.safeParse(column.buttonLink);
    // Canonical links are exact strings, not normalized URLs, slugs or numeric IDs.
    const matches = link.success
      ? items.filter(item => item.type === type && item.href === column.buttonLink)
      : typeof column.label === "string"
        ? items.filter(item => item.type === type && item.title === column.label)
        : [];
    if (matches.length !== 1 || selected.some(item => catalogLandingKey(item) === catalogLandingKey(matches[0]))) return null;
    // Duplicated current identities are ambiguous even if only one URL matches.
    if (items.filter(item => catalogLandingKey(item) === catalogLandingKey(matches[0])).length !== 1) return null;
    selected.push(matches[0]);
  }
  return selected;
}
