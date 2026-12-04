import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { funnels, funnelSteps, pageBuilderPages } from "../../drizzle/schema";
import { catalogLandingDraftSchema, catalogLandingGenerationContextSchema } from "../../shared/catalogLanding";
import { buildCatalogNativeLandingBlocks } from "../../shared/catalogNativeLanding";
import { funnel360DraftRequests, funnel360PageLearnSettings } from "./funnel360Tables";
import { funnel360InsertedId } from "./funnelAiDraftStore";
import { catalogDigest, requireCourse360CatalogScope, type Course360CatalogDb } from "./course360CatalogScope";
import { assertCourse360CatalogFingerprint, rehydrateCourse360CatalogSources } from "./course360CatalogSources";

export const course360CatalogCreateSchema = z.object({
  expectedOrgId: z.number().int().positive().safe(), requestId: z.string().uuid(), draft: catalogLandingDraftSchema,
  sourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/), generationContext: catalogLandingGenerationContextSchema.optional(),
}).strict();
export type Course360CatalogCreateInput = z.infer<typeof course360CatalogCreateSchema>;
const conflict = () => new TRPCError({ code: "CONFLICT", message: "This request does not match an unchanged, unpublished draft in the current school. Use a new request ID for new content." });
export function course360CatalogCreatePayloadHash(input: Course360CatalogCreateInput, actorId: number) {
  return catalogDigest({ kind: "course360_catalog_landing_page", version: 1, actorId, orgId: input.expectedOrgId,
    draft: input.draft, sourceFingerprint: input.sourceFingerprint, generationContext: input.generationContext ?? {} });
}
/** No writes before all current authority and exact public sources are locked in
 * the SAME transaction. Only new funnel/page/step/settings rows are inserted;
 * the only UPDATE is our newly reserved request row. Any failure rolls back all. */
export async function createCourse360CatalogLandingPage(db: Course360CatalogDb, actorId: number, rawInput: Course360CatalogCreateInput) {
  const input = course360CatalogCreateSchema.parse(rawInput);
  const payloadHash = course360CatalogCreatePayloadHash(input, actorId);
  return db.transaction(async tx => {
    const scope = await requireCourse360CatalogScope(tx, actorId, input.expectedOrgId, true);
    // Existing native funnel editor saves require Pro/Enterprise. Do not create
    // a standalone draft the current school cannot subsequently save/edit.
    if (!scope.canCreateStandalone) throw new TRPCError({ code: "FORBIDDEN", message: "Standalone catalog pages require a usable Pro or Enterprise school plan. Starter and Builder can generate comparison blocks and course landing copy." });
    const current = await rehydrateCourse360CatalogSources(tx, scope, input.draft.items.map(({ type, id }) => ({ type, id })), true);
    assertCourse360CatalogFingerprint(current.sourceFingerprint, input.sourceFingerprint);
    const token = catalogDigest({ kind: "course360_catalog_landing_page", orgId: scope.orgId, actorId, requestId: input.requestId }).slice(0, 24);
    const slug = `catalog-${token}`;
    const blocks = buildCatalogNativeLandingBlocks(input.draft, current.sources, `catalog_${token}`, input.generationContext, scope.accentColor);
    const blocksJson = JSON.stringify(blocks);
    // The composite school/UUID namespace never reads another school's requests.
    // Locking reads see concurrent committed reservations rather than a stale MVCC snapshot.
    const requests = await tx.select().from(funnel360DraftRequests).where(and(eq(funnel360DraftRequests.orgId, scope.orgId), eq(funnel360DraftRequests.requestId, input.requestId))).limit(2).for("update");
    if (requests.length) {
      if (requests.length !== 1) throw conflict();
      const request = requests[0];
      if (request.orgId !== scope.orgId || request.actorId !== actorId || request.payloadHash !== payloadHash || !request.funnelId || !request.pageIdsJson) throw conflict();
      let pageIds: number[];
      try { pageIds = z.array(z.number().int().positive().safe()).length(1).parse(JSON.parse(request.pageIdsJson)); } catch { throw conflict(); }
      const [funnel] = await tx.select({ id: funnels.id, orgId: funnels.orgId, isActive: funnels.isActive, name: funnels.name }).from(funnels).where(and(eq(funnels.id, request.funnelId), eq(funnels.orgId, scope.orgId))).limit(1).for("update");
      const pages = await tx.select({ id: pageBuilderPages.id, orgId: pageBuilderPages.orgId, isPublished: pageBuilderPages.isPublished, title: pageBuilderPages.title, metaTitle: pageBuilderPages.metaTitle, metaDescription: pageBuilderPages.metaDescription, slug: pageBuilderPages.slug, blocksJson: pageBuilderPages.blocksJson, courseId: pageBuilderPages.courseId }).from(pageBuilderPages).where(and(eq(pageBuilderPages.orgId, scope.orgId), inArray(pageBuilderPages.id, pageIds))).for("update");
      const steps = await tx.select({ pageId: funnelSteps.pageId }).from(funnelSteps).where(eq(funnelSteps.funnelId, request.funnelId)).limit(2).for("update");
      if (!funnel || funnel.isActive || funnel.name !== input.draft.title || pages.length !== 1 || pages[0].isPublished || pages[0].orgId !== scope.orgId || steps.length !== 1 || steps[0].pageId !== pageIds[0]) throw conflict();
      const page = pages[0];
      if (page.courseId != null || page.title !== input.draft.title || page.metaTitle !== input.draft.seoTitle || page.metaDescription !== input.draft.seoDescription || page.slug !== `${slug}-landing` || page.blocksJson !== blocksJson) throw conflict();
      // Re-evaluate time-dependent entitlement just before returning a replay.
      await requireCourse360CatalogScope(tx, actorId, input.expectedOrgId, true);
      return { orgId: scope.orgId, id: funnel.id, pageIds };
    }
    // Native page builder blocks are bounded; no external media generation/fetch.
    // Existing blocksJson is MySQL TEXT (65,535 bytes), not MEDIUMTEXT. Leave
    // headroom; never truncate reviewed copy or provenance to fit persistence.
    if (Buffer.byteLength(blocksJson, "utf8") > 60000) throw new TRPCError({ code: "BAD_REQUEST", message: "Catalog page draft exceeds this school's existing page storage capacity. Reduce the selection or shorten reviewed summaries; nothing was saved." });
    await requireCourse360CatalogScope(tx, actorId, input.expectedOrgId, true);
    await tx.insert(funnel360DraftRequests).values({ orgId: scope.orgId, actorId, requestId: input.requestId, payloadHash });
    const id = funnel360InsertedId(await tx.insert(funnels).values({ orgId: scope.orgId, name: input.draft.title, description: "Reviewed catalog comparison draft", slug, isActive: false }));
    const pageId = funnel360InsertedId(await tx.insert(pageBuilderPages).values({ orgId: scope.orgId, pageType: "custom", title: input.draft.title, slug: `${slug}-landing`, blocksJson,
      isPublished: false, showHeader: true, showFooter: true, metaTitle: input.draft.seoTitle, metaDescription: input.draft.seoDescription }));
    funnel360InsertedId(await tx.insert(funnelSteps).values({ funnelId: id, pageId, name: input.draft.title, stepType: "landing", sortOrder: 0, slug: `${slug}-landing` }));
    await tx.insert(funnel360PageLearnSettings).values({ orgId: scope.orgId, pageId, seoKeywords: input.draft.seoKeywords, displayName: input.draft.title, showInLibrary: false });
    const result = await tx.update(funnel360DraftRequests).set({ funnelId: id, pageIdsJson: JSON.stringify([pageId]) }).where(and(eq(funnel360DraftRequests.orgId, scope.orgId), eq(funnel360DraftRequests.requestId, input.requestId), eq(funnel360DraftRequests.actorId, actorId), eq(funnel360DraftRequests.payloadHash, payloadHash), isNull(funnel360DraftRequests.funnelId)));
    if (result[0].affectedRows !== 1) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Draft reservation did not complete. Nothing was saved." });
    return { orgId: scope.orgId, id, pageIds: [pageId] };
  });
}
