import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, like, sql } from "drizzle-orm";
import { z } from "zod";
import { lmsCourses, lmsPricingOptions, digitalProducts, digitalProductPrices, physicalProducts, physicalProductPricingOptions } from "../../drizzle/schema";
import { assertCatalogLandingRefsMatch, assertCatalogLandingSchool, catalogLandingImageUrlSchema, catalogLandingItemSchema, catalogLandingKey, catalogLandingRefSchema, type CatalogLandingItem, type CatalogLandingRef } from "../../shared/catalogLanding";
import { catalogDigest, type Course360CatalogReader, type Course360CatalogScope } from "./course360CatalogScope";
import { course360CatalogCoursePrice, formatCourse360CatalogPrice } from "./course360CatalogPricing";

const LIMIT = 60;
const MAX_OPTIONS = 12;
const DETAILS = "See item details";
const courseTypes = ["course", "quiz", "cohort"] as const;
export const course360CatalogRefsSchema = z.array(catalogLandingRefSchema).min(2).max(12).superRefine((refs, ctx) => {
  if (new Set(refs.map(catalogLandingKey)).size !== refs.length) ctx.addIssue({ code: "custom", message: "Choose unique catalog items." });
});
// Only display/public commerce fields. No file URL/key, learner records, provider
// identifiers, sales-page blocks or private member content are selected.
const courseSelection = {
  id: lmsCourses.id, orgId: lmsCourses.orgId, slug: lmsCourses.slug, title: lmsCourses.title,
  description: sql<string>`LEFT(${lmsCourses.description}, 6000)`, descriptionHash: sql<string>`SHA2(COALESCE(${lmsCourses.description}, ''), 256)`,
  type: lmsCourses.type, status: lmsCourses.status, subtitle: lmsCourses.subtitle,
  coverImageUrl: lmsCourses.coverImageUrl, thumbnailUrl: lmsCourses.thumbnailUrl,
  price: lmsCourses.price, currency: lmsCourses.currency, isFree: lmsCourses.isFree, pricingType: lmsCourses.pricingType,
  bundleOnly: lmsCourses.bundleOnly, accessDurationDays: lmsCourses.accessDurationDays, creditHours: lmsCourses.creditHours,
  subscriptionInterval: lmsCourses.subscriptionInterval, trialDays: lmsCourses.trialDays, downPayment: lmsCourses.downPayment,
  installmentCount: lmsCourses.installmentCount, installmentAmount: lmsCourses.installmentAmount, installmentIntervalDays: lmsCourses.installmentIntervalDays,
  hidePricingOptions: lmsCourses.hidePricingOptions, enrollmentClosed: lmsCourses.enrollmentClosed, enrollmentCloseDate: lmsCourses.enrollmentCloseDate,
};
const downloadSelection = {
  id: digitalProducts.id, orgId: digitalProducts.orgId, slug: digitalProducts.slug, title: digitalProducts.title,
  description: sql<string>`LEFT(${digitalProducts.description}, 6000)`, descriptionHash: sql<string>`SHA2(COALESCE(${digitalProducts.description}, ''), 256)`,
  visibility: digitalProducts.visibility, thumbnailUrl: digitalProducts.thumbnailUrl,
  defaultAccessDays: digitalProducts.defaultAccessDays, hidePricingOptions: digitalProducts.hidePricingOptions, enrollmentClosed: digitalProducts.enrollmentClosed,
};
const productSelection = {
  id: physicalProducts.id, orgId: physicalProducts.orgId, slug: physicalProducts.slug, title: physicalProducts.title,
  description: sql<string>`LEFT(${physicalProducts.description}, 6000)`, descriptionHash: sql<string>`SHA2(COALESCE(${physicalProducts.description}, ''), 256)`,
  details: sql<string>`LEFT(${physicalProducts.details}, 6000)`, detailsHash: sql<string>`SHA2(COALESCE(${physicalProducts.details}, ''), 256)`,
  status: physicalProducts.status, subtitle: physicalProducts.subtitle, thumbnailUrl: physicalProducts.thumbnailUrl,
  price: physicalProducts.price, currency: physicalProducts.currency, isFree: physicalProducts.isFree, checkoutMode: physicalProducts.checkoutMode,
};
// Current LMS schema has no isDefault. Select/hash it only if the real table
// schema exposes it; never fabricate a SQL column or adopt bundle defaults.
const courseDefaultColumn = (lmsPricingOptions as typeof lmsPricingOptions & { isDefault?: typeof lmsPricingOptions.isActive }).isDefault;
const courseOptionSelection = {
  id: lmsPricingOptions.id, parentId: lmsPricingOptions.courseId, ownerOrgId: lmsCourses.orgId,
  pricingType: lmsPricingOptions.pricingType, price: lmsPricingOptions.price,
  label: sql<string>`LEFT(${lmsPricingOptions.label}, 255)`, sublabel: sql<string>`LEFT(${lmsPricingOptions.sublabel}, 500)`,
  subscriptionInterval: lmsPricingOptions.subscriptionInterval, downPayment: lmsPricingOptions.downPayment,
  installmentCount: lmsPricingOptions.installmentCount, installmentAmount: lmsPricingOptions.installmentAmount, installmentIntervalDays: lmsPricingOptions.installmentIntervalDays,
  isTeamPricing: lmsPricingOptions.isTeamPricing, minSeats: lmsPricingOptions.minSeats, maxSeats: lmsPricingOptions.maxSeats, perSeatPrice: lmsPricingOptions.perSeatPrice,
  ctaUrl: lmsPricingOptions.ctaUrl, sortOrder: lmsPricingOptions.sortOrder,
  isActive: lmsPricingOptions.isActive,
  ...(courseDefaultColumn ? { isDefault: courseDefaultColumn } : {}),
};
const downloadPriceSelection = {
  id: digitalProductPrices.id, parentId: digitalProductPrices.productId, ownerOrgId: digitalProducts.orgId,
  label: sql<string>`LEFT(${digitalProductPrices.label}, 255)`, pricingType: digitalProductPrices.type,
  price: digitalProductPrices.amount, currency: digitalProductPrices.currency, installments: digitalProductPrices.installments,
  installmentAmount: digitalProductPrices.installmentAmount, intervalDays: digitalProductPrices.intervalDays,
};
const productOptionSelection = {
  id: physicalProductPricingOptions.id, parentId: physicalProductPricingOptions.productId, ownerOrgId: physicalProducts.orgId,
  pricingType: physicalProductPricingOptions.pricingType, price: physicalProductPricingOptions.price,
  label: sql<string>`LEFT(${physicalProductPricingOptions.label}, 255)`, sublabel: sql<string>`LEFT(${physicalProductPricingOptions.sublabel}, 500)`,
  compareAtPrice: physicalProductPricingOptions.compareAtPrice, sortOrder: physicalProductPricingOptions.sortOrder,
};
type Row = Record<string, unknown>;
export function course360CatalogPlainText(value: unknown, max = 3000): string {
  return typeof value === "string" ? value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/\s+/g, " ").trim().slice(0, max) : "";
}
export function course360CatalogPublicImageUrl(value: unknown): string | undefined {
  // Do not resolve private storage keys, sign URLs, download or upload media.
  if (typeof value !== "string" || !catalogLandingImageUrlSchema.safeParse(value).success) return undefined;
  const url = value.trim();
  if (/[?&](?:token|signature|x-amz-|x-goog-|key|expires|credential)/i.test(url)) return undefined;
  if (url.startsWith("/") && (!/^\/(?:storage|manus-storage|media|api\/media)\/[A-Za-z0-9][A-Za-z0-9/_%.-]*$/.test(url) || url.includes(".."))) return undefined;
  return url;
}
/** All local base and option amounts are stored in DOLLARS; never divide by 100. */
export function course360CatalogPriceLabel(row: Row, hasOptions = false): string {
  return formatCourse360CatalogPrice(row, hasOptions);
}
function toItem(type: CatalogLandingRef["type"], row: Row, scope: Pick<Course360CatalogScope, "orgId" | "baseUrl">, options: Row[]): CatalogLandingItem | null {
  const course = (courseTypes as readonly string[]).includes(type);
  if (row.orgId !== scope.orgId || !Number.isSafeInteger(row.id) || Number(row.id) <= 0 || typeof row.slug !== "string" || !/^[A-Za-z0-9_-]{1,255}$/.test(row.slug)) return null;
  if (course ? row.status !== "public" || row.type !== type : type === "download" ? row.visibility !== "published" : row.status !== "published") return null;
  const title = course360CatalogPlainText(row.title, 255);
  if (!title) return null;
  const description = course360CatalogPlainText(row.description) || "Not specified";
  const priceLabel = type === "download"
    ? options.length === 1 ? course360CatalogPriceLabel({ ...options[0], enrollmentClosed: row.enrollmentClosed, hidePricingOptions: row.hidePricingOptions }) : DETAILS
    : course ? course360CatalogCoursePrice(row, options) : course360CatalogPriceLabel(row, options.length > 0);
  const days = course ? row.accessDurationDays : type === "download" ? row.defaultAccessDays : undefined;
  const features = [
    { label: "Format", value: { course: "Online course", quiz: "Quiz", cohort: "Cohort course", download: "Digital download", product: "Physical product" }[type] },
    { label: "Description", value: description.slice(0, 1000) },
    { label: "Access", value: typeof days === "number" && Number.isSafeInteger(days) && days > 0 ? `${days} days` : "Not specified" },
    { label: "Pricing", value: priceLabel },
  ];
  if (course && typeof row.creditHours === "string" && /^\d+(?:\.\d+)?$/.test(row.creditHours) && Number(row.creditHours) > 0) features.push({ label: "Credit hours", value: row.creditHours });
  for (const [label, value] of [["Subtitle", row.subtitle], ["Product details", type === "product" ? row.details : null]] as const) {
    const text = course360CatalogPlainText(value, 1000); if (text) features.push({ label, value: text });
  }
  const imageUrl = (course ? course360CatalogPublicImageUrl(row.coverImageUrl) : undefined) ?? course360CatalogPublicImageUrl(row.thumbnailUrl);
  return catalogLandingItemSchema.parse({ type, id: row.id, orgId: scope.orgId, title, description, features, priceLabel,
    href: `${scope.baseUrl}/${course ? "courses" : type === "download" ? "downloads" : "product"}/${row.slug}`,
    ...(imageUrl ? { imageUrl } : {}) });
}
function unavailable() { return new TRPCError({ code: "BAD_REQUEST", message: "A selected catalog item is unavailable, not public, or belongs to a different school/type. Remove it and review again." }); }
async function optionsFor(db: Course360CatalogReader, type: CatalogLandingRef["type"], parentIds: number[], orgId: number, lock = false): Promise<Row[]> {
  if (!parentIds.length) return [];
  // Every parent was validated first. Joined ownership and public status remain
  // in the pricing query because pricing tables have no independent orgId.
  const limit = parentIds.length * (MAX_OPTIONS + 1) + 1;
  let query;
  if ((courseTypes as readonly string[]).includes(type)) query = db.select(courseOptionSelection).from(lmsPricingOptions).innerJoin(lmsCourses, eq(lmsPricingOptions.courseId, lmsCourses.id)).where(and(inArray(lmsPricingOptions.courseId, parentIds), eq(lmsPricingOptions.isActive, true), eq(lmsPricingOptions.isTeamPricing, false), eq(lmsCourses.orgId, orgId), eq(lmsCourses.status, "public"), inArray(lmsCourses.type, [...courseTypes]))).orderBy(asc(lmsPricingOptions.id)).limit(limit);
  else if (type === "download") query = db.select(downloadPriceSelection).from(digitalProductPrices).innerJoin(digitalProducts, eq(digitalProductPrices.productId, digitalProducts.id)).where(and(inArray(digitalProductPrices.productId, parentIds), eq(digitalProductPrices.isActive, true), eq(digitalProducts.orgId, orgId), eq(digitalProducts.visibility, "published"))).orderBy(asc(digitalProductPrices.id)).limit(limit);
  else query = db.select(productOptionSelection).from(physicalProductPricingOptions).innerJoin(physicalProducts, eq(physicalProductPricingOptions.productId, physicalProducts.id)).where(and(inArray(physicalProductPricingOptions.productId, parentIds), eq(physicalProductPricingOptions.isActive, true), eq(physicalProducts.orgId, orgId), eq(physicalProducts.status, "published"))).orderBy(asc(physicalProductPricingOptions.id)).limit(limit);
  const options = await (lock ? query.for("update") : query);
  if (options.length === limit || options.some(option => option.ownerOrgId !== orgId || !parentIds.includes(option.parentId))) throw unavailable();
  for (const id of parentIds) if (options.filter(option => option.parentId === id).length > MAX_OPTIONS) throw new TRPCError({ code: "BAD_REQUEST", message: "Too many active pricing options to safely review." });
  return options;
}
export async function listCourse360CatalogItems(db: Course360CatalogReader, scope: Course360CatalogScope, search = ""): Promise<CatalogLandingItem[]> {
  const term = search.trim();
  const filter = (column: typeof lmsCourses.title | typeof digitalProducts.title | typeof physicalProducts.title) => term ? [like(column, `%${term.replace(/[\\%_]/g, value => `\\${value}`)}%`)] : [];
  const courses = await db.select(courseSelection).from(lmsCourses).where(and(eq(lmsCourses.orgId, scope.orgId), eq(lmsCourses.status, "public"), inArray(lmsCourses.type, [...courseTypes]), ...filter(lmsCourses.title))).orderBy(asc(lmsCourses.title), asc(lmsCourses.id)).limit(LIMIT);
  const downloads = await db.select(downloadSelection).from(digitalProducts).where(and(eq(digitalProducts.orgId, scope.orgId), eq(digitalProducts.visibility, "published"), ...filter(digitalProducts.title))).orderBy(asc(digitalProducts.title), asc(digitalProducts.id)).limit(LIMIT);
  const products = await db.select(productSelection).from(physicalProducts).where(and(eq(physicalProducts.orgId, scope.orgId), eq(physicalProducts.status, "published"), ...filter(physicalProducts.title))).orderBy(asc(physicalProducts.title), asc(physicalProducts.id)).limit(LIMIT);
  const all: CatalogLandingItem[] = [];
  for (const [type, rows] of [["course", courses], ["download", downloads], ["product", products]] as const) {
    // Validate parent identity/public state before any parent-owned price lookup.
    const candidates = rows.filter(row => toItem(type === "course" ? (row as Row).type as CatalogLandingRef["type"] : type, row, scope, []) !== null);
    const options = await optionsFor(db, type, candidates.map(row => row.id), scope.orgId);
    for (const row of candidates) { const item = toItem(type === "course" ? (row as Row).type as CatalogLandingRef["type"] : type, row, scope, options.filter(option => option.parentId === row.id)); if (item) all.push(item); }
  }
  assertCatalogLandingSchool(all, scope.orgId, scope.baseUrl);
  return all;
}
/** Re-read exact table/type/id pairs and fingerprint all bounded public facts,
 * full-description hashes, and active pricing. A module needs only two items. */
export async function rehydrateCourse360CatalogSources(db: Course360CatalogReader, scope: Course360CatalogScope, rawRefs: CatalogLandingRef[], lock = false) {
  const refs = course360CatalogRefsSchema.parse(rawRefs);
  const sources: CatalogLandingItem[] = []; const facts: unknown[] = [];
  // Stable lock order prevents opposite selection order from deadlocking.
  const records = new Map<string, { row: Row; options: Row[]; source: CatalogLandingItem }>();
  for (const ref of [...refs].sort((a, b) => catalogLandingKey(a).localeCompare(catalogLandingKey(b)))) {
    let query;
    if ((courseTypes as readonly string[]).includes(ref.type)) query = db.select(courseSelection).from(lmsCourses).where(and(eq(lmsCourses.id, ref.id), eq(lmsCourses.orgId, scope.orgId), eq(lmsCourses.type, ref.type as typeof courseTypes[number]), eq(lmsCourses.status, "public"))).limit(1);
    else if (ref.type === "download") query = db.select(downloadSelection).from(digitalProducts).where(and(eq(digitalProducts.id, ref.id), eq(digitalProducts.orgId, scope.orgId), eq(digitalProducts.visibility, "published"))).limit(1);
    else query = db.select(productSelection).from(physicalProducts).where(and(eq(physicalProducts.id, ref.id), eq(physicalProducts.orgId, scope.orgId), eq(physicalProducts.status, "published"))).limit(1);
    const [row] = await (lock ? query.for("update") : query);
    if (!row || row.id !== ref.id || !toItem(ref.type, row, scope, [])) throw unavailable();
    const options = await optionsFor(db, ref.type, [ref.id], scope.orgId, lock);
    const source = toItem(ref.type, row, scope, options);
    if (!source) throw unavailable();
    records.set(catalogLandingKey(ref), { row, options, source });
  }
  for (const ref of refs) { const record = records.get(catalogLandingKey(ref))!; sources.push(record.source); facts.push({ ref, row: record.row, options: record.options }); }
  assertCatalogLandingRefsMatch(refs, sources); assertCatalogLandingSchool(sources, scope.orgId, scope.baseUrl);
  return { sources, sourceFingerprint: catalogDigest({ kind: "course360_catalog_sources", version: 1, orgId: scope.orgId, baseUrl: scope.baseUrl, facts, sources }) };
}
export function assertCourse360CatalogFingerprint(actual: string, expected: string) {
  if (actual !== expected) throw new TRPCError({ code: "CONFLICT", message: "Catalog metadata or pricing changed. Generate and review the current sources again before applying or creating." });
}
