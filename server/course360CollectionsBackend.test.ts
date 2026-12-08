import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import * as schema from "../drizzle/schema";
import { collectionTestDb } from "./course360CollectionsTestDb";

const boundary = vi.hoisted(() => ({ getDb: vi.fn(), put: vi.fn(), forbidden: vi.fn(() => { throw new Error("Unrelated DB/provider path forbidden"); }) }));
vi.mock("./db", () => ({ getDb: boundary.getDb, getOrCreateAccessToken: boundary.forbidden, isPlatformAdmin: boundary.forbidden, getOrgIdForUser: boundary.forbidden, getOrgIdForUserWithFallback: boundary.forbidden, requireOrgAdmin: boundary.forbidden }));
vi.mock("./storage", () => ({ storagePut: boundary.put }));
vi.mock("./_core/llm", () => ({ invokeLLM: boundary.forbidden }));
vi.mock("./_core/imageGeneration", () => ({ generateImage: boundary.forbidden }));
vi.mock("./_core/email", () => ({ sendEmail: boundary.forbidden, sendEmailViaOrg: boundary.forbidden, buildFreePreviewConfirmationEmail: boundary.forbidden, emailWrapper: boundary.forbidden }));
vi.mock("./_core/notification", () => ({ notifyOwner: boundary.forbidden }));
vi.mock("./lib/certificateGenerator", () => ({ generateCertificatePdf: boundary.forbidden }));
vi.mock("./lib/certificateEmail", () => ({ sendCertificateEmail: boundary.forbidden }));
vi.mock("./lib/enrollmentEmail", () => ({ sendEnrollmentEmail: boundary.forbidden }));
vi.mock("./lib/emailListHelper", () => ({ addToAllContacts: boundary.forbidden }));
vi.mock("./lib/emailWorkflowEngine", () => ({ emitEmailWorkflowEvent: boundary.forbidden }));
vi.mock("./stripeRouter", () => ({ getOrCreateOrgPaymentSettings: boundary.forbidden }));
vi.mock("./stripePaymentLinks", () => ({ createStripePaymentLink: boundary.forbidden, deactivateStripePaymentLink: boundary.forbidden }));
vi.mock("./routers/lmsHelpers", () => ({ assertAdmin: boundary.forbidden, assertCourseOwnership: boundary.forbidden, generateSlug: boundary.forbidden, uniqueSlug: boundary.forbidden, recalcProgress: boundary.forbidden, issueCertificateIfEnabled: boundary.forbidden }));
vi.mock("./routers/lmsCourseBuilderRouter", () => ({ lmsCourseBuilderRouter: { _def: { procedures: {} } } }));
vi.mock("./routers/lmsQuizLandingRouter", () => ({ lmsQuizLandingRouter: { _def: { procedures: {} } } }));
vi.mock("./routers/lmsCohortAdminRouter", () => ({ lmsCohortAdminRouter: { _def: { procedures: {} } } }));
import { lmsEnrollmentAdminRouter } from "./routers/lmsEnrollmentAdminRouter";
import { lmsPublicRouter, lmsAdminRouter } from "./routers/lmsRouter";
import { requireCourse360CollectionScope } from "./lib/course360Collections";

let db: ReturnType<typeof collectionTestDb>;
const actorId = 77, orgId = 6;
const scope = { actorId, orgId };
const context = (role = "site_owner", id = actorId, hostname = "six.course360.app") => ({ user: { id, role }, req: { hostname, headers: { host: hostname } }, res: {} }) as any;
const admin = () => lmsEnrollmentAdminRouter.createCaller(context());
const publicCaller = (hostname = "six.course360.app") => lmsPublicRouter.createCaller({ ...context("member", actorId, hostname), user: null });
const native = (id: number, school = orgId) => ({ id, orgId: school, name: `Collection ${id}`, description: `Description ${id}`, createdAt: new Date("2026-01-01") });
const publishing = (collectionId: number, directoryVisibility: "listed" | "hidden" = "listed", isPublished = true, school = orgId) => ({ collectionId, orgId: school, directoryVisibility, isPublished, label: "Topic", color: "#24abbc", coverImageUrl: null, position: collectionId });
const course = (id: number, status = "public", school = orgId) => ({ id, orgId: school, slug: `course-${id}`, title: `Course ${id}`, status, type: "course", coverImageUrl: null, price: "20.00", isFree: false, checkoutPageConfig: "INTERNAL_PRIVATE_CONFIG", createdByUserId: 100 });
function members(role = "org_admin") { db.seed(schema.orgMembers, [{ id: 1, orgId, userId: actorId, role, joinedAt: new Date("2026-01-01") }]); }
beforeEach(() => {
  vi.clearAllMocks(); db = collectionTestDb(); boundary.getDb.mockResolvedValue(db);
  db.seed(schema.users, [{ id: actorId, role: "member", updatedAt: new Date("2026-01-01") }]);
  db.seed(schema.userActiveOrg, [{ userId: actorId, orgId, updatedAt: new Date("2026-01-01") }]);
  db.seed(schema.organizations, [
    { id: orgId, slug: "six", isActive: true, isPrimary: true, customDomain: "six.example.invalid", domainVerificationStatus: "verified", updatedAt: new Date("2026-01-01") },
    { id: 9, slug: "nine", isActive: true, isPrimary: false, customDomain: "nine.example.invalid", domainVerificationStatus: "verified" },
  ]);
  members();
  db.seed(schema.lmsCollections, [native(10), native(11), native(12), native(13), native(90, 9)]);
  db.seed(schema.lmsCollectionPublishing, [publishing(11, "hidden"), publishing(12, "listed", false), publishing(13, "hidden", false), publishing(90, "listed", true, 9)]);
  db.seed(schema.lmsCourses, [course(101), course(102, "draft"), course(103, "hidden"), course(104, "private"), course(105, "archived"), course(109, "public", 9)]);
  db.seed(schema.lmsCollectionCourses, [
    { id: 1, orgId, collectionId: 10, courseId: 101, position: 0 },
    { id: 2, orgId, collectionId: 10, courseId: 102, position: 1 },
    { id: 3, orgId, collectionId: 10, courseId: 109, position: 2 },
    { id: 4, orgId: 9, collectionId: 10, courseId: 101, position: 3 },
    { id: 5, orgId, collectionId: 11, courseId: 101, position: 0 },
    { id: 6, orgId, collectionId: 11, courseId: 103, position: 1 },
    { id: 7, orgId, collectionId: 11, courseId: 104, position: 2 },
    { id: 8, orgId, collectionId: 11, courseId: 105, position: 3 },
  ]);
  boundary.put.mockResolvedValue({ url: "https://synthetic.invalid/hero.png" });
});

describe("actual collection routers: fresh actor/current-school authority", () => {
  it("adds scope and preserves both admin router mounts without using cached role or global fallback", async () => {
    expect(await admin().collectionScope()).toEqual(scope);
    expect(await lmsAdminRouter.createCaller(context("member")).collectionScope()).toEqual(scope);
    const listed = await admin().listCollections();
    expect(listed.map(col => col.id)).toEqual([10, 11, 12, 13]);
    expect(listed[0]).toMatchObject({ title: "Collection 10", name: "Collection 10", orgId, actorId, courseCount: 2, courseIds: [101, 102], isPublished: true, directoryVisibility: "listed", color: "#24abbc", position: 10 });
    expect(listed[1]).toMatchObject({ isPublished: true, directoryVisibility: "hidden" });
    expect(listed[2]).toMatchObject({ isPublished: false, directoryVisibility: "listed" });
    expect(db.writes).toEqual([]); expect(boundary.forbidden).not.toHaveBeenCalled();
  });
  it.each(["missing-actor", "stale-role", "foreign-member", "missing-member", "duplicate-member", "missing-selection", "inactive-school", "stale-org", "stale-actor"])("denies %s on read and write despite cached site_owner", async scenario => {
    let expected = scope;
    if (scenario === "missing-actor") db.seed(schema.users, []);
    if (scenario === "stale-role") members("member");
    if (scenario === "foreign-member") db.rows(schema.orgMembers)[0].orgId = 9;
    if (scenario === "missing-member") db.seed(schema.orgMembers, []);
    if (scenario === "duplicate-member") db.rows(schema.orgMembers).push({ ...db.rows(schema.orgMembers)[0], id: 2 });
    if (scenario === "missing-selection") db.seed(schema.userActiveOrg, []);
    if (scenario === "inactive-school") db.rows(schema.organizations)[0].isActive = false;
    if (scenario === "stale-org") expected = { ...scope, orgId: 9 };
    if (scenario === "stale-actor") expected = { ...scope, actorId: 88 };
    const code = scenario === "missing-actor" ? "UNAUTHORIZED" : "FORBIDDEN";
    await expect(admin().listCollections(expected)).rejects.toMatchObject({ code });
    await expect(admin().updateCollection({ id: 10, title: "Blocked", ...expected })).rejects.toMatchObject({ code });
    expect(db.writes).toEqual([]); expect(boundary.put).not.toHaveBeenCalled();
  });
  it.each(["org_super_admin", "org_admin"])("accepts exact native admin role %s independent of cached role or subscription", async role => {
    members(role); expect(await lmsEnrollmentAdminRouter.createCaller(context("member")).listCollections(scope)).toHaveLength(4);
    expect(db.reads.some(read => read.table === "org_subscriptions")).toBe(false);
  });
  it("fresh persisted platform support still cannot select an arbitrary foreign school input", async () => {
    db.rows(schema.users)[0].role = "site_admin"; db.seed(schema.orgMembers, []);
    expect(await admin().collectionScope()).toEqual(scope);
    await expect(admin().listCollections({ orgId: 9 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(admin().updateCollection({ id: 90 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    db.seed(schema.userActiveOrg, []); await expect(admin().collectionScope()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("fences actor/school changes between query reads", async () => {
    db.beforeRead(table => { if (table === "lms_collection_courses") db.rows(schema.userActiveOrg)[0].orgId = 9; });
    await expect(admin().listCollections(scope)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("reads fresh selection and membership inside the write transaction", async () => {
    db.beforeTransaction(() => members("member"));
    await expect(admin().createCollection({ title: "Blocked", ...scope })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.writes).toEqual([]);
    expect(db.reads.filter(read => ["users", "user_active_org", "organizations", "org_members"].includes(read.table)).every(read => read.locked && read.inside)).toBe(true);
  });
  it("protected procedures reject anonymous actors and malformed scope/IDs/visibility", async () => {
    await expect(lmsEnrollmentAdminRouter.createCaller({ ...context(), user: null }).collectionScope()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    for (const input of [{ id: 0 }, { id: 10.5 }, { id: 10, directoryVisibility: "all" }, { id: 10, actorId: -2 }]) await expect(admin().updateCollection(input as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("actual public directory and direct-link visibility", () => {
  it("directory shows only listed published same-school collections and safe public course counts", async () => {
    const directory = await publicCaller().listCollections();
    expect(directory.map(col => col.id)).toEqual([10]); expect(directory[0].courseCount).toBe(1);
    expect(directory[0]).not.toHaveProperty("actorId"); expect(directory[0]).not.toHaveProperty("orgId");
    const forged = await publicCaller().listCollections({ orgSlug: "nine", directoryVisibility: "hidden", isPublished: false } as any);
    expect(forged.map(col => col.id)).toEqual([10]);
  });
  it("hidden direct link is readable but reveals only safe same-school public course cards", async () => {
    const result = await publicCaller().getCollection({ id: 11 });
    expect(result).toMatchObject({ id: 11, title: "Collection 11", directoryVisibility: "hidden", isPublished: true, courseCount: 1 });
    expect(result.courses).toEqual([{ id: 101, title: "Course 101", slug: "course-101", type: "course", coverImageUrl: null, price: "20.00", isFree: false, _source: "lms_course" }]);
    expect(JSON.stringify(result)).not.toContain("INTERNAL_PRIVATE_CONFIG");
    expect(db.writes).toEqual([]); expect(boundary.forbidden).not.toHaveBeenCalled();
  });
  it.each([12, 13, 90, 999])("draft, foreign or unknown %s have identical not-found responses", async id => {
    await expect(publicCaller().getCollection({ id, orgSlug: "nine" })).rejects.toMatchObject({ code: "NOT_FOUND", message: "Collection not found" });
  });
  it("host authority takes priority on custom domains, subdomains and trusted worker proxy; hints only work on platform", async () => {
    expect((await publicCaller("six.example.invalid").listCollections({ orgSlug: "nine" })).map(col => col.id)).toEqual([10]);
    expect((await publicCaller("course360.app").listCollections({ orgSlug: "nine" })).map(col => col.id)).toEqual([90]);
    const c = lmsPublicRouter.createCaller({ user: null, req: { hostname: "scormhost-fjxmsdmk.manus.space", headers: { "cf-worker": "course360.app", "x-course360-original-host": "six.course360.app" } }, res: {} } as any);
    expect((await c.listCollections({ orgSlug: "nine" })).map(col => col.id)).toEqual([10]);
    expect(await publicCaller("unknown.example.invalid").listCollections({ orgSlug: "six" })).toEqual([]);
    await expect(publicCaller("unknown.example.invalid").getCollection({ id: 10, orgSlug: "six" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("schema/query failures never become row-absence defaults or leak hidden rows", async () => {
    db.failTable("lms_collection_publishing");
    await expect(publicCaller().listCollections()).rejects.toThrow("Synthetic table unavailable");
    await expect(publicCaller().getCollection({ id: 10 })).rejects.toThrow("Synthetic table unavailable");
    await expect(admin().listCollections()).rejects.toThrow("Synthetic table unavailable");
    expect(db.writes).toEqual([]);
  });
  it("foreign/malformed sidecar fails closed rather than listing a hidden legacy collection", async () => {
    db.rows(schema.lmsCollectionPublishing)[0].orgId = 9;
    await expect(publicCaller().listCollections()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
  it("all collection and course-count reads contain exact school predicates", async () => {
    await admin().listCollections(scope); await publicCaller().listCollections(); await publicCaller().getCollection({ id: 11 });
    const collectionReads = db.reads.filter(read => ["lms_collections", "lms_collection_courses"].includes(read.table));
    expect(collectionReads.length).toBeGreaterThan(0);
    expect(collectionReads.every(read => read.sql.includes("`orgId` = ?") && read.params.includes(orgId))).toBe(true);
  });
});

describe("transactional native CRUD and metadata separation", () => {
  it("creates native name/orgId/description only with sidecar defaults, then round-trips listed/hidden independent of publishing", async () => {
    const { id } = await admin().createCollection({ title: "New Collection", description: "Native description", ...scope });
    expect(db.rows(schema.lmsCollections).find((row: any) => row.id === id)).toMatchObject({ name: "New Collection", description: "Native description", orgId });
    expect(db.writes.find(write => write.table === "lms_collections")?.values).toEqual({ name: "New Collection", description: "Native description", orgId });
    expect(db.rows(schema.lmsCollectionPublishing).find((row: any) => row.collectionId === id)).toMatchObject({ orgId, isPublished: true, directoryVisibility: "listed", color: "#24abbc" });
    await admin().updateCollection({ id, directoryVisibility: "hidden", isPublished: false, title: "Renamed", ...scope });
    await admin().updateCollection({ id, isPublished: true, ...scope });
    const saved = (await admin().listCollections(scope)).find(col => col.id === id)!;
    expect(saved).toMatchObject({ title: "Renamed", directoryVisibility: "hidden", isPublished: true });
    expect((await publicCaller().listCollections()).some(col => col.id === id)).toBe(false);
    expect((await publicCaller().getCollection({ id })).directoryVisibility).toBe("hidden");
  });
  it("metadata updates materialize legacy defaults without changing content status, enrollment, memberships or assignments", async () => {
    const courses = structuredClone(db.rows(schema.lmsCourses)), relations = structuredClone(db.rows(schema.lmsCollectionCourses)), memberships = structuredClone(db.rows(schema.orgMembers));
    await admin().updateCollection({ id: 10, directoryVisibility: "hidden", ...scope });
    expect(db.rows(schema.lmsCollectionPublishing).find((row: any) => row.collectionId === 10)).toMatchObject({ isPublished: true, directoryVisibility: "hidden", position: 10, color: "#24abbc" });
    expect(db.rows(schema.lmsCourses)).toEqual(courses); expect(db.rows(schema.lmsCollectionCourses)).toEqual(relations); expect(db.rows(schema.orgMembers)).toEqual(memberships);
    expect(db.writes.map(write => write.table)).toEqual(["lms_collection_publishing"]);
  });
  it("rolls back native creation when sidecar insertion fails", async () => {
    const prior = structuredClone(db.rows(schema.lmsCollections));
    db.beforeWrite((operation, table) => { if (operation === "insert" && table === "lms_collection_publishing") throw new Error("Synthetic sidecar insert failure"); });
    await expect(admin().createCollection({ title: "Rollback", ...scope })).rejects.toThrow();
    expect(db.rows(schema.lmsCollections)).toEqual(prior); expect(db.writes).toEqual([]);
  });
  it("rolls back name update when sidecar write fails", async () => {
    db.beforeWrite((operation, table) => { if (operation === "insert" && table === "lms_collection_publishing") throw new Error("Synthetic sidecar insert failure"); });
    await expect(admin().updateCollection({ id: 10, title: "Rollback", ...scope })).rejects.toThrow();
    expect(db.rows(schema.lmsCollections)[0].name).toBe("Collection 10"); expect(db.writes).toEqual([]);
  });
  it("allocates new position from exact-school native/sidecar rows while holding the school lock", async () => {
    db.rows(schema.lmsCollectionPublishing).find((row: any) => row.collectionId === 90).position = 1000000;
    const { id } = await admin().createCollection({ title: "Next", ...scope });
    expect(db.rows(schema.lmsCollectionPublishing).find((row: any) => row.collectionId === id).position).toBe(14);
    expect(db.reads.some(read => read.table === "organizations" && read.locked && read.inside)).toBe(true);
  });
  it.each(["update", "delete", "set", "reorder", "upload"])("foreign collection preflight rejects %s without touching same-school rows or storage", async operation => {
    const work = operation === "update" ? admin().updateCollection({ id: 90, title: "Blocked", ...scope })
      : operation === "delete" ? admin().deleteCollection({ id: 90, ...scope })
      : operation === "set" ? admin().setCollectionCourses({ collectionId: 90, courseIds: [101], ...scope })
      : operation === "reorder" ? admin().reorderCollections({ orderedIds: [10, 90], ...scope })
      : admin().uploadCollectionImage({ collectionId: 90, dataUri: "YQ==", mimeType: "image/png", ...scope });
    await expect(work).rejects.toMatchObject({ code: "NOT_FOUND" }); expect(db.writes).toEqual([]); expect(boundary.put).not.toHaveBeenCalled();
  });
  it("deletes only exact collection associations and metadata, never courses or enrollments", async () => {
    const courses = structuredClone(db.rows(schema.lmsCourses)); await admin().deleteCollection({ id: 11, ...scope });
    expect(db.rows(schema.lmsCollections).some((row: any) => row.id === 11)).toBe(false);
    expect(db.rows(schema.lmsCollections).some((row: any) => row.id === 90)).toBe(true);
    expect(db.rows(schema.lmsCourses)).toEqual(courses);
    expect(db.writes.map(write => write.table)).toEqual(["lms_collection_courses", "lms_collection_publishing", "lms_collections"]);
  });
  it("batch reorder preserves metadata and preflights all collections before any write", async () => {
    await admin().reorderCollections({ orderedIds: [11, 10, 13, 12], ...scope });
    expect((await admin().listCollections(scope)).map(col => col.id)).toEqual([11, 10, 13, 12]);
    expect(db.rows(schema.lmsCollectionPublishing).find((row: any) => row.collectionId === 11).directoryVisibility).toBe("hidden");
    expect(db.rows(schema.lmsCollectionPublishing).find((row: any) => row.collectionId === 12).isPublished).toBe(false);
    expect(db.writes.every(write => write.table === "lms_collection_publishing")).toBe(true);
    const nativeLocks = db.reads.filter(read => read.table === "lms_collections" && read.locked);
    expect(nativeLocks.every(read => read.inside)).toBe(true);
  });
  it.each([{ ids: [101, 109] }, { ids: [101, 999] }])("rejects foreign or absent course refs $ids before deletion and preserves all relations", async ({ ids }) => {
    const prior = structuredClone(db.rows(schema.lmsCollectionCourses));
    await expect(admin().setCollectionCourses({ collectionId: 10, courseIds: ids, ...scope })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.rows(schema.lmsCollectionCourses)).toEqual(prior); expect(db.writes).toEqual([]);
  });
  it("sets courses with exact orgId/position, includes admin drafts, and leaves foreign relations untouched", async () => {
    await admin().setCollectionCourses({ collectionId: 10, courseIds: [102, 101], ...scope });
    expect(db.rows(schema.lmsCollectionCourses).filter((row: any) => row.collectionId === 10 && row.orgId === orgId).map((row: any) => ({ orgId: row.orgId, courseId: row.courseId, position: row.position }))).toEqual([{ orgId, courseId: 102, position: 0 }, { orgId, courseId: 101, position: 1 }]);
    expect(db.rows(schema.lmsCollectionCourses).some((row: any) => row.id === 4 && row.orgId === 9)).toBe(true);
    expect(db.reads.some(read => read.table === "lms_courses" && read.locked && read.inside)).toBe(true);
    await admin().setCollectionCourses({ collectionId: 10, courseIds: [], ...scope });
    expect((await admin().listCollections(scope))[0].courseIds).toEqual([]);
  });
  it("rolls back relation deletion if replacement insert fails", async () => {
    const prior = structuredClone(db.rows(schema.lmsCollectionCourses));
    db.beforeWrite((operation, table) => { if (operation === "insert" && table === "lms_collection_courses") throw new Error("Synthetic replacement insert failure"); });
    await expect(admin().setCollectionCourses({ collectionId: 10, courseIds: [101], ...scope })).rejects.toThrow();
    expect(db.rows(schema.lmsCollectionCourses)).toEqual(prior); expect(db.writes).toEqual([]);
  });
  it("rolls back already reordered sidecars if a later metadata write fails", async () => {
    const prior = structuredClone(db.rows(schema.lmsCollectionPublishing)); let writes = 0;
    db.beforeWrite((_operation, table) => { if (table === "lms_collection_publishing" && ++writes === 2) throw new Error("Synthetic second metadata write failure"); });
    await expect(admin().reorderCollections({ orderedIds: [11, 12], ...scope })).rejects.toThrow();
    expect(db.rows(schema.lmsCollectionPublishing)).toEqual(prior); expect(db.writes).toEqual([]);
  });
  it("rejects duplicate course/reorder IDs rather than duplicating counts or producing partial writes", async () => {
    await expect(admin().setCollectionCourses({ collectionId: 10, courseIds: [101, 101], ...scope })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(admin().reorderCollections({ orderedIds: [10, 10], ...scope })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.writes).toEqual([]);
  });
});

describe("image upload current authority and no access widening", () => {
  it("writes scoped storage key then rereads authority and writes sidecar only", async () => {
    boundary.put.mockImplementation(async (key: string) => { expect(db.insideTransaction).toBe(false); expect(key).toMatch(/^lms-collection-hero\/6\/11-/); return { url: "https://synthetic.invalid/hero.png" }; });
    expect(await admin().uploadCollectionImage({ collectionId: 11, dataUri: "data:image/png;base64,YQ==", mimeType: "image/png", ...scope })).toEqual({ url: "https://synthetic.invalid/hero.png" });
    expect(db.rows(schema.lmsCollectionPublishing)[0]).toMatchObject({ directoryVisibility: "hidden", isPublished: true, coverImageUrl: "https://synthetic.invalid/hero.png" });
    expect(db.writes.map(write => write.table)).toEqual(["lms_collection_publishing"]);
    expect(db.reads.filter(read => read.table === "user_active_org")).toHaveLength(2);
  });
  it.each(["selection", "member", "identity", "collection", "revision"])("rejects changed %s after storage upload with no metadata write", async scenario => {
    boundary.put.mockImplementation(async () => {
      if (scenario === "selection") db.rows(schema.userActiveOrg)[0].orgId = 9;
      if (scenario === "member") members("member");
      if (scenario === "identity") db.rows(schema.users)[0].id = 88;
      if (scenario === "collection") db.rows(schema.lmsCollections).find((row: any) => row.id === 11).orgId = 9;
      if (scenario === "revision") db.rows(schema.users)[0].updatedAt = new Date("2026-02-01");
      return { url: "https://synthetic.invalid/orphan.png" };
    });
    await expect(admin().uploadCollectionImage({ collectionId: 11, dataUri: "YQ==", mimeType: "image/png", ...scope })).rejects.toMatchObject({ code: scenario === "identity" ? "UNAUTHORIZED" : scenario === "collection" ? "NOT_FOUND" : scenario === "revision" ? "CONFLICT" : "FORBIDDEN" });
    expect(db.writes).toEqual([]); expect(db.rows(schema.lmsCollectionPublishing)[0].coverImageUrl).toBeNull();
  });
  it("provider failure leaves all persisted data unchanged", async () => {
    boundary.put.mockRejectedValue(new Error("Synthetic storage unavailable"));
    await expect(admin().uploadCollectionImage({ collectionId: 11, dataUri: "YQ==", mimeType: "image/png", ...scope })).rejects.toThrow("Synthetic storage unavailable");
    expect(db.writes).toEqual([]);
  });
});

describe("additive integration preservation", () => {
  it("preserves exact original router bytes outside owned collection regions, excluding permitted import additions", () => {
    // Later owner-requested edits outside the collection regions, reverted before comparing:
    // course duplication keeps the source org and points copied checkout CTAs at the new course.
    const duplicateCourseEdits: Array<[string, string]> = [
      ["        orgId: src.orgId,\n        slug: newSlug,", "        slug: newSlug,"],
      [
        "        // Enrollment CTAs that checked out the original course now check out the copy.\n" +
        "        const { remapCopiedCourseCheckoutCtas } = await import(\"../lib/course360CopiedCourseCheckoutCtas\");\n" +
        "        const ctaRemap = { oldCourseId: src.id, newCourseId, oldSlug: src.slug, newSlug, courseType: src.type };\n" +
        "        await db.insert(lmsLandingPages).values({\n" +
        "          ...lpRest,\n" +
        "          courseId: newCourseId,\n" +
        "          blocks: remapCopiedCourseCheckoutCtas(lpRest.blocks, ctaRemap),\n" +
        "          bodyContent: remapCopiedCourseCheckoutCtas(lpRest.bodyContent, ctaRemap),\n" +
        "        });",
        "        await db.insert(lmsLandingPages).values({ ...lpRest, courseId: newCourseId });",
      ],
    ];
    for (const [file, oldBegin, newBegin, end, addition, edits] of [
      ["server/routers/lmsEnrollmentAdminRouter.ts", "  // ─── Collections Admin", "  // ─── Collections Admin", "\n  // ─── Duplicate Course", 'import * as course360Collections from "../lib/course360Collections";\n\n', duplicateCourseEdits],
      ["server/routers/lmsRouter.ts", "  /** List all published collections", "  /** Directory discovery", "\n  /** Fetch course title + sections", 'import { listPublicCollections, getPublicCollection } from "../lib/course360Collections";\n', []],
    ] as Array<[string, string, string, string, string, Array<[string, string]>]>) {
      const old = execFileSync("git", ["show", `c6353088:${file}`], { cwd: process.cwd(), encoding: "utf8" });
      let now = readFileSync(file, "utf8").replace(addition, "");
      for (const [edited, original] of edits) {
        expect(now).toContain(edited);
        now = now.replace(edited, original);
      }
      expect(now.slice(0, now.indexOf(newBegin))).toBe(old.slice(0, old.indexOf(oldBegin)));
      expect(now.slice(now.indexOf(end))).toBe(old.slice(old.indexOf(end)));
    }
  });
  it("has no collection-specific database fallback/provider calls or enrollment mutation", async () => {
    await requireCourse360CollectionScope(db, { id: actorId }, scope);
    expect(boundary.forbidden).not.toHaveBeenCalled();
    expect(db.reads.some(read => [getTableName(schema.lmsEnrollments), "org_subscriptions"].includes(read.table))).toBe(false);
  });
});
