import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  users, userActiveOrg, organizations, orgMembers,
  lmsCollections, lmsCollectionPublishing, lmsCollectionCourses, lmsCourses,
} from "../../drizzle/schema";
import type { getDb } from "../db";

type CollectionDb = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type CollectionReader = Pick<CollectionDb, "select">;
type CollectionWriter = Pick<CollectionDb, "select" | "insert" | "update" | "delete">;
export const collectionScopeFields = {
  orgId: z.number().int().positive().optional(),
  actorId: z.number().int().positive().optional(),
};
export const collectionScopeInput = z.object(collectionScopeFields).optional();
export const collectionDirectoryVisibility = z.enum(["listed", "hidden"]);
export type CollectionScopeInput = { orgId?: number; actorId?: number };
export type CollectionActor = { id: number };
type CollectionScope = { actorId: number; orgId: number; revision: string };
type NativeCollection = typeof lmsCollections.$inferSelect;
type Publishing = typeof lmsCollectionPublishing.$inferSelect;
type MetadataPatch = Partial<Pick<Publishing, "isPublished" | "directoryVisibility" | "label" | "color" | "coverImageUrl" | "position">>;
export type CollectionChanges = MetadataPatch & { title?: string; description?: string };
const denied = () => { throw new TRPCError({ code: "FORBIDDEN", message: "Select the expected current school with current administrator access." }); };
const notFound = () => { throw new TRPCError({ code: "NOT_FOUND", message: "Collection not found" }); };

/** Session identity supplies only the actor ID. Roles and exact saved selection are always reread.
 * Platform support has no arbitrary account-input or primary-school fallback. No campaign tier gate. */
export async function requireCourse360CollectionScope(
  db: CollectionReader, actor: CollectionActor, expected: CollectionScopeInput = {}, lock = false,
): Promise<CollectionScope> {
  if (!Number.isSafeInteger(actor.id) || actor.id <= 0) throw new TRPCError({ code: "UNAUTHORIZED" });
  const identityQuery = db.select({ id: users.id, role: users.role, updatedAt: users.updatedAt })
    .from(users).where(eq(users.id, actor.id)).limit(1);
  const [identity] = await (lock ? identityQuery.for("update") : identityQuery);
  if (!identity || identity.id !== actor.id) throw new TRPCError({ code: "UNAUTHORIZED" });
  if (expected.actorId !== undefined && expected.actorId !== identity.id) return denied();
  const selectionQuery = db.select({ userId: userActiveOrg.userId, orgId: userActiveOrg.orgId, updatedAt: userActiveOrg.updatedAt })
    .from(userActiveOrg).where(eq(userActiveOrg.userId, identity.id)).limit(1);
  const [selection] = await (lock ? selectionQuery.for("update") : selectionQuery);
  if (!selection || selection.userId !== identity.id || !Number.isSafeInteger(selection.orgId) || selection.orgId <= 0
    || (expected.orgId !== undefined && selection.orgId !== expected.orgId)) return denied();
  const orgId = selection.orgId;
  const schoolQuery = db.select({ id: organizations.id, isActive: organizations.isActive, updatedAt: organizations.updatedAt })
    .from(organizations).where(and(eq(organizations.id, orgId), eq(organizations.isActive, true))).limit(1);
  const [school] = await (lock ? schoolQuery.for("update") : schoolQuery);
  if (!school?.isActive || school.id !== orgId) return denied();
  const membershipQuery = db.select({ id: orgMembers.id, orgId: orgMembers.orgId, userId: orgMembers.userId, role: orgMembers.role, joinedAt: orgMembers.joinedAt })
    .from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, identity.id)))
    .orderBy(asc(orgMembers.id)).limit(2);
  const memberships = await (lock ? membershipQuery.for("update") : membershipQuery);
  const support = identity.role === "site_owner" || identity.role === "site_admin";
  if (!support && (memberships.length !== 1 || memberships[0].orgId !== orgId || memberships[0].userId !== identity.id
    || !["org_super_admin", "org_admin"].includes(memberships[0].role))) return denied();
  return { actorId: identity.id, orgId, revision: createHash("sha256")
    .update(JSON.stringify({ identity, selection, school, memberships })).digest("hex") };
}

export async function collectionScope(db: CollectionReader, actor: CollectionActor) {
  const { actorId, orgId } = await requireCourse360CollectionScope(db, actor);
  return { actorId, orgId };
}

/** Only actual row absence gets compatibility defaults. Query/schema failures propagate.
 * A malformed or foreign sidecar is not treated as an absent legacy row. */
function metadata(col: NativeCollection, publishing: Publishing | null) {
  if (publishing && (publishing.orgId !== col.orgId || publishing.collectionId !== col.id
    || typeof publishing.isPublished !== "boolean" || !["listed", "hidden"].includes(publishing.directoryVisibility))) {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Collection publication metadata unavailable." });
  }
  return {
    isPublished: publishing?.isPublished ?? true,
    directoryVisibility: publishing?.directoryVisibility ?? "listed" as "listed" | "hidden",
    label: publishing?.label ?? null,
    color: publishing?.color ?? "#24abbc",
    coverImageUrl: publishing?.coverImageUrl ?? null,
    position: publishing?.position ?? col.id,
  };
}

async function readCollections(db: CollectionReader, orgId: number, id?: number) {
  const rows = await db.select({ collection: lmsCollections, publishing: lmsCollectionPublishing })
    .from(lmsCollections).leftJoin(lmsCollectionPublishing, eq(lmsCollectionPublishing.collectionId, lmsCollections.id))
    .where(and(eq(lmsCollections.orgId, orgId), id === undefined ? undefined : eq(lmsCollections.id, id)));
  return rows.map(({ collection, publishing }) => ({ ...collection, title: collection.name, ...metadata(collection, publishing) }))
    .sort((a, b) => a.position - b.position || a.id - b.id);
}

async function associatedCourses(db: CollectionReader, orgId: number, ids: number[], publicOnly: boolean) {
  if (!ids.length) return [];
  // Project cards explicitly: never expose lesson/player/checkout/internal configuration.
  return db.select({
    collectionId: lmsCollectionCourses.collectionId,
    id: lmsCourses.id, title: lmsCourses.title, slug: lmsCourses.slug, type: lmsCourses.type,
    coverImageUrl: lmsCourses.coverImageUrl, price: lmsCourses.price, isFree: lmsCourses.isFree,
  }).from(lmsCollectionCourses).innerJoin(lmsCourses, and(
    eq(lmsCourses.id, lmsCollectionCourses.courseId), eq(lmsCourses.orgId, orgId),
    publicOnly ? eq(lmsCourses.status, "public") : undefined,
  )).where(and(eq(lmsCollectionCourses.orgId, orgId), inArray(lmsCollectionCourses.collectionId, ids)))
    .orderBy(asc(lmsCollectionCourses.position), asc(lmsCollectionCourses.id));
}
function cardsFor(rows: Awaited<ReturnType<typeof associatedCourses>>, id: number) {
  const seen = new Set<number>();
  return rows.filter(row => row.collectionId === id && !seen.has(row.id) && !!seen.add(row.id))
    .map(({ collectionId: _collectionId, ...card }) => ({ ...card, _source: "lms_course" as const }));
}

export async function listAdminCollections(db: CollectionReader, actor: CollectionActor, expected?: CollectionScopeInput) {
  const scope = await requireCourse360CollectionScope(db, actor, expected);
  const collections = await readCollections(db, scope.orgId);
  const courses = await associatedCourses(db, scope.orgId, collections.map(col => col.id), false);
  // Fence changes that occurred while the read model was being assembled.
  const after = await requireCourse360CollectionScope(db, actor, { actorId: scope.actorId, orgId: scope.orgId });
  assertUnchanged(scope, after);
  return collections.map(col => {
    const courseIds = cardsFor(courses, col.id).map(course => course.id);
    return { ...col, actorId: scope.actorId, courseCount: courseIds.length, courseIds };
  });
}
function publicMetadata(col: Awaited<ReturnType<typeof readCollections>>[number]) {
  const { id, name, title, description, createdAt, label, color, coverImageUrl, position, isPublished, directoryVisibility } = col;
  return { id, name, title, description, createdAt, label, color, coverImageUrl, position, isPublished, directoryVisibility };
}
export async function listPublicCollections(db: CollectionReader, orgId: number) {
  // Server-controlled filtering only; a client cannot request hidden directory rows.
  const collections = (await readCollections(db, orgId)).filter(col => col.isPublished && col.directoryVisibility === "listed");
  const courses = await associatedCourses(db, orgId, collections.map(col => col.id), true);
  return collections.map(col => ({ ...publicMetadata(col), courseCount: cardsFor(courses, col.id).length }));
}
export async function getPublicCollection(db: CollectionReader, orgId: number, id: number) {
  const [col] = await readCollections(db, orgId, id);
  if (!col?.isPublished) return notFound();
  const courses = cardsFor(await associatedCourses(db, orgId, [id], true), id);
  return { ...publicMetadata(col), courseCount: courses.length, courses };
}

async function requireCollection(db: CollectionReader, orgId: number, id: number, lock = true) {
  const query = db.select().from(lmsCollections).where(and(eq(lmsCollections.orgId, orgId), eq(lmsCollections.id, id))).limit(1);
  const [col] = await (lock ? query.for("update") : query);
  if (!col || col.orgId !== orgId) return notFound();
  return col;
}
async function saveMetadata(db: CollectionWriter, col: NativeCollection, patch: MetadataPatch) {
  const [existing] = await db.select().from(lmsCollectionPublishing)
    .where(eq(lmsCollectionPublishing.collectionId, col.id)).limit(1).for("update");
  const defaults = metadata(col, existing ?? null);
  if (existing) {
    if (Object.keys(patch).length) await db.update(lmsCollectionPublishing).set(patch)
      .where(and(eq(lmsCollectionPublishing.collectionId, col.id), eq(lmsCollectionPublishing.orgId, col.orgId)));
  } else {
    await db.insert(lmsCollectionPublishing).values({ collectionId: col.id, orgId: col.orgId, ...defaults, ...patch });
  }
}
function metadataPatch(input: CollectionChanges): MetadataPatch {
  const patch: MetadataPatch = {};
  for (const key of ["isPublished", "directoryVisibility", "label", "color", "coverImageUrl", "position"] as const) {
    if (input[key] !== undefined) Object.assign(patch, { [key]: input[key] });
  }
  return patch;
}
function assertUnchanged(before: CollectionScope, after: CollectionScope) {
  if (before.revision !== after.revision) throw new TRPCError({ code: "CONFLICT", message: "Current school or administrator authority changed. Reload and try again." });
}
function uniqueIds(ids: number[]) {
  if (new Set(ids).size !== ids.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Duplicate collection or course IDs are not allowed." });
}

export async function createCollection(db: CollectionDb, actor: CollectionActor, input: CollectionChanges & CollectionScopeInput & { title: string }) {
  return db.transaction(async tx => {
    const scope = await requireCourse360CollectionScope(tx, actor, input, true);
    // School-row lock serializes position allocation for this school only.
    const current = await readCollections(tx, scope.orgId);
    const position = Math.max(-1, ...current.map(col => col.position)) + 1;
    const [result] = await tx.insert(lmsCollections).values({ orgId: scope.orgId, name: input.title, description: input.description ?? null }).$returningId();
    await tx.insert(lmsCollectionPublishing).values({ collectionId: result.id, orgId: scope.orgId,
      isPublished: true, directoryVisibility: "listed", label: null, color: "#24abbc", coverImageUrl: null,
      ...metadataPatch(input), position });
    return { id: result.id };
  });
}
export async function updateCollection(db: CollectionDb, actor: CollectionActor, input: CollectionChanges & CollectionScopeInput & { id: number }) {
  return db.transaction(async tx => {
    const scope = await requireCourse360CollectionScope(tx, actor, input, true);
    const col = await requireCollection(tx, scope.orgId, input.id);
    const native: Partial<typeof lmsCollections.$inferInsert> = {};
    if (input.title !== undefined) native.name = input.title;
    if (input.description !== undefined) native.description = input.description;
    if (Object.keys(native).length) await tx.update(lmsCollections).set(native)
      .where(and(eq(lmsCollections.orgId, scope.orgId), eq(lmsCollections.id, col.id)));
    await saveMetadata(tx, col, metadataPatch(input));
    return { success: true };
  });
}
export async function deleteCollection(db: CollectionDb, actor: CollectionActor, input: CollectionScopeInput & { id: number }) {
  return db.transaction(async tx => {
    const scope = await requireCourse360CollectionScope(tx, actor, input, true);
    await requireCollection(tx, scope.orgId, input.id);
    await tx.delete(lmsCollectionCourses).where(and(eq(lmsCollectionCourses.orgId, scope.orgId), eq(lmsCollectionCourses.collectionId, input.id)));
    await tx.delete(lmsCollectionPublishing).where(and(eq(lmsCollectionPublishing.orgId, scope.orgId), eq(lmsCollectionPublishing.collectionId, input.id)));
    await tx.delete(lmsCollections).where(and(eq(lmsCollections.orgId, scope.orgId), eq(lmsCollections.id, input.id)));
    return { success: true };
  });
}
export async function setCollectionCourses(db: CollectionDb, actor: CollectionActor, input: CollectionScopeInput & { collectionId: number; courseIds: number[] }) {
  uniqueIds(input.courseIds);
  return db.transaction(async tx => {
    const scope = await requireCourse360CollectionScope(tx, actor, input, true);
    await requireCollection(tx, scope.orgId, input.collectionId);
    if (input.courseIds.length) {
      const courses = await tx.select({ id: lmsCourses.id, orgId: lmsCourses.orgId }).from(lmsCourses)
        .where(and(eq(lmsCourses.orgId, scope.orgId), inArray(lmsCourses.id, input.courseIds)))
        .orderBy(asc(lmsCourses.id)).for("update");
      if (courses.length !== input.courseIds.length || courses.some(course => course.orgId !== scope.orgId)) return notFound();
    }
    // All requested refs are validated and locked before replacing any relation.
    await tx.delete(lmsCollectionCourses).where(and(eq(lmsCollectionCourses.orgId, scope.orgId), eq(lmsCollectionCourses.collectionId, input.collectionId)));
    if (input.courseIds.length) await tx.insert(lmsCollectionCourses).values(input.courseIds.map((courseId, position) => ({ orgId: scope.orgId, collectionId: input.collectionId, courseId, position })));
    return { success: true };
  });
}
export async function reorderCollections(db: CollectionDb, actor: CollectionActor, input: CollectionScopeInput & { orderedIds: number[] }) {
  uniqueIds(input.orderedIds);
  return db.transaction(async tx => {
    const scope = await requireCourse360CollectionScope(tx, actor, input, true);
    const locked = new Map<number, NativeCollection>();
    // Deterministic lock order, with full preflight before the first metadata write.
    for (const id of [...input.orderedIds].sort((a, b) => a - b)) locked.set(id, await requireCollection(tx, scope.orgId, id));
    for (const [position, id] of input.orderedIds.entries()) await saveMetadata(tx, locked.get(id)!, { position });
    return { success: true };
  });
}
export async function uploadCollectionImage(
  db: CollectionDb, actor: CollectionActor,
  input: CollectionScopeInput & { collectionId: number; dataUri: string; mimeType: string },
  put: (key: string, data: Buffer, mimeType: string) => Promise<{ url: string }>,
) {
  const before = await db.transaction(async tx => {
    const scope = await requireCourse360CollectionScope(tx, actor, input, true);
    await requireCollection(tx, scope.orgId, input.collectionId);
    // Detect sidecar errors before any external storage side effect.
    await readCollections(tx, scope.orgId, input.collectionId);
    return scope;
  });
  const marker = ";base64,";
  const idx = input.dataUri.indexOf(marker);
  const data = Buffer.from(idx >= 0 ? input.dataUri.slice(idx + marker.length) : input.dataUri, "base64");
  const key = `lms-collection-hero/${before.orgId}/${input.collectionId}-${randomBytes(4).toString("hex")}.${input.mimeType.split("/")[1]}`;
  const { url } = await put(key, data, input.mimeType);
  await db.transaction(async tx => {
    const after = await requireCourse360CollectionScope(tx, actor, { actorId: before.actorId, orgId: before.orgId }, true);
    assertUnchanged(before, after);
    const col = await requireCollection(tx, after.orgId, input.collectionId);
    await saveMetadata(tx, col, { coverImageUrl: url });
  });
  return { url };
}
