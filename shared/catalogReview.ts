import { z } from "zod";
import { assertCatalogLandingRefsMatch, assertCatalogLandingSchool, catalogLandingItemSchema, type CatalogLandingRef } from "./catalogLanding";

const reviewSchema = z.object({
  orgId: z.number().int().positive().safe(),
  sources: z.array(catalogLandingItemSchema).min(2).max(12),
  sourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  accentColor: z.string().regex(/^#[a-f0-9]{6}$/i).optional(),
});
/** A fresh review must preserve school, typed source order and the exact reviewed facts. */
export function parseCatalogReviewSources(raw: unknown, expected: {
  orgId:number; baseUrl?:string; items:CatalogLandingRef[]; sourceFingerprint:string;
}) {
  const checked = reviewSchema.parse(raw);
  if (checked.orgId !== expected.orgId || checked.sourceFingerprint !== expected.sourceFingerprint)
    throw new Error("The organization or catalog facts changed. Generate and review again; current content is unchanged.");
  assertCatalogLandingSchool(checked.sources, expected.orgId, expected.baseUrl);
  assertCatalogLandingRefsMatch(expected.items, checked.sources);
  return checked;
}
