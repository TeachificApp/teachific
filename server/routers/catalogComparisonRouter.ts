import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { catalogLandingGenerateInputSchema } from "../../shared/catalogLanding";
import { catalogComparisonGenerateInputSchema, createCatalogComparisonData } from "../../shared/catalogComparisonModule";
import { assertCourse360CatalogScopeUnchanged, requireCourse360CatalogScope, validateCourse360CatalogTargets } from "../lib/course360CatalogScope";
import { assertCourse360CatalogFingerprint, course360CatalogRefsSchema, listCourse360CatalogItems, rehydrateCourse360CatalogSources } from "../lib/course360CatalogSources";
import { generateCourse360CatalogComparison, generateCourse360CatalogPage } from "../lib/course360CatalogGeneration";
import { course360CatalogCreateSchema, createCourse360CatalogLandingPage } from "../lib/course360CatalogCreate";

const id = z.number().int().positive().safe();
const expected = { expectedOrgId: id };
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);
async function connection() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Catalog database is unavailable." });
  return db;
}
/** All six APIs bind to fresh persisted identity and exact saved school, including
 * current paid/trial entitlement. ProtectedProcedure supplies identity ID only;
 * it is never used as school/role/paid authority. No cached scope middleware. */
export const catalogComparisonRouter = router({
  scope: protectedProcedure.input(z.object(expected).strict()).query(async ({ ctx, input }) => {
    const scope = await requireCourse360CatalogScope(await connection(), ctx.user.id, input.expectedOrgId);
    return { orgId: scope.orgId, schoolName: scope.schoolName, baseUrl: scope.baseUrl, accentColor: scope.accentColor, canCreateStandalone: scope.canCreateStandalone };
  }),
  listCatalogLandingItems: protectedProcedure.input(z.object({ ...expected, search: z.string().trim().max(200).optional() }).strict()).query(async ({ ctx, input }) => {
    const db = await connection(); const before = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    const items = await listCourse360CatalogItems(db, before, input.search);
    const after = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    assertCourse360CatalogScopeUnchanged(before, after);
    return items;
  }),
  generateCatalogComparisonFeatures: protectedProcedure.input(z.object({ ...expected, input: catalogComparisonGenerateInputSchema }).strict()).mutation(async ({ ctx, input }) => {
    const db = await connection(); const before = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    const initial = await rehydrateCourse360CatalogSources(db, before, input.input.items);
    const features = await generateCourse360CatalogComparison(ctx.user.id, input.input, initial.sources);
    const after = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    assertCourse360CatalogScopeUnchanged(before, after);
    const current = await rehydrateCourse360CatalogSources(db, after, input.input.items);
    assertCourse360CatalogFingerprint(current.sourceFingerprint, initial.sourceFingerprint);
    const finalScope = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    assertCourse360CatalogScopeUnchanged(after, finalScope);
    const data = { ...createCatalogComparisonData(current.sources, features), accentColor: finalScope.accentColor };
    return { orgId: finalScope.orgId, data, ...current };
  }),
  generateCatalogLandingDraft: protectedProcedure.input(z.object({ ...expected, input: catalogLandingGenerateInputSchema }).strict()).mutation(async ({ ctx, input }) => {
    const db = await connection(); const before = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    const initial = await rehydrateCourse360CatalogSources(db, before, input.input.items);
    const draft = await generateCourse360CatalogPage(ctx.user.id, input.input, initial.sources);
    const after = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    assertCourse360CatalogScopeUnchanged(before, after);
    const current = await rehydrateCourse360CatalogSources(db, after, input.input.items);
    assertCourse360CatalogFingerprint(current.sourceFingerprint, initial.sourceFingerprint);
    const finalScope = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    assertCourse360CatalogScopeUnchanged(after, finalScope);
    return { orgId: finalScope.orgId, draft, ...current };
  }),
  validateReview: protectedProcedure.input(z.object({ ...expected, items: course360CatalogRefsSchema, sourceFingerprint: fingerprint, targetCourseId: id.optional(), targetPageId: id.optional() }).strict()).mutation(async ({ ctx, input }) => {
    const db = await connection(); const before = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    await validateCourse360CatalogTargets(db, before.orgId, input.targetCourseId, input.targetPageId);
    const current = await rehydrateCourse360CatalogSources(db, before, input.items);
    assertCourse360CatalogFingerprint(current.sourceFingerprint, input.sourceFingerprint);
    const after = await requireCourse360CatalogScope(db, ctx.user.id, input.expectedOrgId);
    assertCourse360CatalogScopeUnchanged(before, after);
    return { orgId: after.orgId, ...current, accentColor: after.accentColor };
  }),
  createCatalogLandingPage: protectedProcedure.input(course360CatalogCreateSchema).mutation(async ({ ctx, input }) => {
    const db = await connection();
    // Creation performs the fresh guard, source rehydration and all locks inside
    // its insert-only transaction; a stale outer guard would not be sufficient.
    return createCourse360CatalogLandingPage(db, ctx.user.id, input);
  }),
});
