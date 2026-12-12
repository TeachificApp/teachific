/**
 * Storage for school-wide and per-item checkout terms settings.
 *
 * One additive table holds both: the school row uses scope "school", item rows
 * use "<contentType>:<contentId>". The table installs itself on first use, so
 * no manual migration step is needed on deploy (drizzle/0119 mirrors it).
 */
import { eq, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  bundles, digitalBundles, digitalProducts, lmsCourses, memberships, membershipPlans,
  organizations, orgPaymentSettings, physicalProducts, platformSettings, webinars, workshops,
} from "../../drizzle/schema";
import {
  CHECKOUT_TERMS_REQUIRED_MESSAGE, parseItemCheckoutTerms, parseSchoolCheckoutTerms, resolveCheckoutTerms,
  type ItemCheckoutTermsOverride, type PurchaseTermsFields, type ResolvedCheckoutTerms,
  type SchoolCheckoutTermsSettings,
} from "../../shared/checkoutTerms";

export const CHECKOUT_TERMS_CONTENT_TYPES = [
  "course", "download", "physical_product", "webinar", "membership", "membership_plan", "workshop", "bundle", "digital_bundle",
] as const;
export type CheckoutTermsContentType = typeof CHECKOUT_TERMS_CONTENT_TYPES[number];

const TABLE = "course360_checkout_terms_settings";
const SCHOOL_SCOPE = "school";
const itemScope = (contentType: CheckoutTermsContentType, contentId: number) => `${contentType}:${contentId}`;

let ensured: Promise<void> | null = null;
export async function ensureCheckoutTermsSettingsTable(db: any) {
  if (!ensured) {
    ensured = db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS \`${TABLE}\` (
      \`id\` int AUTO_INCREMENT NOT NULL,
      \`orgId\` int NOT NULL,
      \`scope\` varchar(64) NOT NULL,
      \`settings\` text NOT NULL,
      \`updatedAt\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`${TABLE}_id\` PRIMARY KEY(\`id\`),
      CONSTRAINT \`${TABLE}_org_scope\` UNIQUE(\`orgId\`,\`scope\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)).then(() => undefined);
    ensured!.catch(() => { ensured = null; });
  }
  return ensured;
}

/** mysql2 returns [rows, fields]; some drivers return rows directly. */
function rowsOf(result: any): any[] {
  if (Array.isArray(result) && Array.isArray(result[0])) return result[0];
  if (Array.isArray(result)) return result;
  return result?.rows ?? [];
}

async function readScope(db: any, orgId: number, scope: string): Promise<string | null> {
  await ensureCheckoutTermsSettingsTable(db);
  const result = await db.execute(sql`SELECT \`settings\` FROM \`course360_checkout_terms_settings\` WHERE \`orgId\` = ${orgId} AND \`scope\` = ${scope} LIMIT 1`);
  const row = rowsOf(result)[0];
  return row?.settings ?? null;
}

async function writeScope(db: any, orgId: number, scope: string, settings: unknown) {
  await ensureCheckoutTermsSettingsTable(db);
  const json = JSON.stringify(settings);
  await db.execute(sql`INSERT INTO \`course360_checkout_terms_settings\` (\`orgId\`, \`scope\`, \`settings\`) VALUES (${orgId}, ${scope}, ${json}) ON DUPLICATE KEY UPDATE \`settings\` = VALUES(\`settings\`)`);
}

export async function getSchoolCheckoutTerms(db: any, orgId: number): Promise<SchoolCheckoutTermsSettings> {
  return parseSchoolCheckoutTerms(await readScope(db, orgId, SCHOOL_SCOPE));
}

export async function saveSchoolCheckoutTerms(db: any, orgId: number, settings: SchoolCheckoutTermsSettings) {
  const clean = parseSchoolCheckoutTerms(settings);
  await writeScope(db, orgId, SCHOOL_SCOPE, clean);
  return clean;
}

export async function getItemCheckoutTerms(db: any, orgId: number, contentType: CheckoutTermsContentType, contentId: number): Promise<ItemCheckoutTermsOverride> {
  return parseItemCheckoutTerms(await readScope(db, orgId, itemScope(contentType, contentId)));
}

export async function saveItemCheckoutTerms(db: any, orgId: number, contentType: CheckoutTermsContentType, contentId: number, settings: ItemCheckoutTermsOverride) {
  const clean = parseItemCheckoutTerms(settings);
  await writeScope(db, orgId, itemScope(contentType, contentId), clean);
  return clean;
}

const purchaseTermsColumns = (table: any) => ({
  purchaseTermsAgreement: table.purchaseTermsAgreement,
  purchaseTermsLink1Label: table.purchaseTermsLink1Label,
  purchaseTermsLink1Url: table.purchaseTermsLink1Url,
  purchaseTermsLink2Label: table.purchaseTermsLink2Label,
  purchaseTermsLink2Url: table.purchaseTermsLink2Url,
});

/** The school that owns an item, plus its own agreement sentence/links where that item type has them. */
export async function getCheckoutItemOwner(db: any, contentType: CheckoutTermsContentType, contentId: number): Promise<{ orgId: number; purchaseTerms: PurchaseTermsFields | null } | null> {
  const pick = async (table: any, withTerms: boolean) => {
    const [row] = await db.select({ orgId: table.orgId, ...(withTerms ? purchaseTermsColumns(table) : {}) })
      .from(table).where(eq(table.id, contentId)).limit(1);
    if (!row || row.orgId == null) return null;
    const { orgId, ...terms } = row;
    return { orgId: Number(orgId), purchaseTerms: withTerms ? terms as PurchaseTermsFields : null };
  };
  switch (contentType) {
    case "course": return pick(lmsCourses, true);
    case "download": return pick(digitalProducts, true);
    case "webinar": return pick(webinars, true);
    case "workshop": return pick(workshops, true);
    case "physical_product": return pick(physicalProducts, false);
    case "membership": return pick(memberships, false);
    case "membership_plan": return pick(membershipPlans, false);
    case "bundle": return pick(bundles, false);
    case "digital_bundle": return pick(digitalBundles, false);
  }
  return null;
}

/**
 * Resolve the terms a buyer must accept for one item. Never throws for a
 * missing settings table/row: checkout falls back to the school switch.
 */
export function isCheckoutTermsContentType(value: string): value is CheckoutTermsContentType {
  return (CHECKOUT_TERMS_CONTENT_TYPES as readonly string[]).includes(value);
}

/**
 * Throws the shared "accept the terms" error when the school or item requires
 * terms and the buyer did not tick the box. Unknown item types (e.g. "other")
 * are checked against the school setting only.
 */
export async function assertCheckoutTermsAccepted(db: any, contentType: string, contentId: number | null | undefined, orgId: number, termsAccepted: boolean | undefined) {
  const terms = await resolveCheckoutTermsForItem(db, contentType, contentId ?? null, orgId);
  if (terms.required && termsAccepted !== true) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: CHECKOUT_TERMS_REQUIRED_MESSAGE });
  }
  return terms;
}

export async function resolveCheckoutTermsForItem(db: any, contentType: string, contentId: number | null, orgId: number): Promise<ResolvedCheckoutTerms> {
  const [org] = await db.select({
    requireTermsAgreement: organizations.requireTermsAgreement,
    termsOfService: organizations.termsOfService,
    privacyPolicy: organizations.privacyPolicy,
  }).from(organizations).where(eq(organizations.id, orgId)).limit(1);
  const [platform] = await db.select({ termsUrl: platformSettings.termsUrl, privacyUrl: platformSettings.privacyUrl }).from(platformSettings).limit(1);
  const [orgPay] = await db.select(purchaseTermsColumns(orgPaymentSettings)).from(orgPaymentSettings)
    .where(eq(orgPaymentSettings.orgId, orgId)).limit(1);
  const itemType = isCheckoutTermsContentType(contentType) && contentId ? contentType : null;
  const owner = itemType ? await getCheckoutItemOwner(db, itemType, contentId!) : null;

  let school = parseSchoolCheckoutTerms(null);
  let item = parseItemCheckoutTerms(null);
  try {
    school = await getSchoolCheckoutTerms(db, orgId);
    if (itemType && owner?.orgId === orgId) item = await getItemCheckoutTerms(db, orgId, itemType, contentId!);
  } catch (error) {
    console.warn("[checkoutTerms] settings unavailable, using school defaults", error);
  }

  const hasText = (html: string | null | undefined) => !!html && html.replace(/<[^>]*>/g, "").trim().length > 0;
  return resolveCheckoutTerms({
    contentType,
    schoolShowsTerms: org?.requireTermsAgreement === true,
    schoolHasTermsOfService: hasText(org?.termsOfService),
    schoolHasPrivacyPolicy: hasText(org?.privacyPolicy),
    itemPurchaseTerms: owner?.orgId === orgId ? owner.purchaseTerms : null,
    schoolPurchaseTerms: orgPay ?? null,
    platformTermsUrl: platform?.termsUrl ?? null,
    platformPrivacyUrl: platform?.privacyUrl ?? null,
    school,
    item,
  });
}

export function assertCheckoutItemInSchool(owner: { orgId: number } | null, orgId?: number) {
  if (!owner || (orgId !== undefined && owner.orgId !== orgId)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Item not found in this school" });
  }
}
