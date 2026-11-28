import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { organizations, orgSubscriptions } from "../../drizzle/schema";
import { getDb } from "../db";
import { getEffectiveSchoolSubscriptionPlan, type Course360SchoolSubscription } from "../../shared/subscriptionEntitlement";

export function course360LaunchPaidToolsMarketingEntitled(subscription: Course360SchoolSubscription | null | undefined, now = new Date()) {
  return ["pro", "enterprise"].includes(getEffectiveSchoolSubscriptionPlan(subscription, now));
}
/** Unknown adapter shapes fail closed; a truthy update result is not a claim. */
export function course360LaunchPaidToolsClaimOwned(result: unknown): boolean {
  const header = Array.isArray(result) ? result[0] : result;
  return !!header && typeof header === "object" && Number((header as { affectedRows?: unknown }).affectedRows) === 1;
}
export async function assertCourse360LaunchPaidToolsMarketing(orgId: number, existingDb?: NonNullable<Awaited<ReturnType<typeof getDb>>>) {
  const db = existingDb ?? await getDb();
  if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "School email entitlement service is unavailable." });
  const [[org], [subscription]] = await Promise.all([
    db.select({ isActive: organizations.isActive }).from(organizations).where(eq(organizations.id, orgId)).limit(1),
    db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1),
  ]);
  if (!org?.isActive || !course360LaunchPaidToolsMarketingEntitled(subscription)) throw new TRPCError({ code: "FORBIDDEN", message: "Email campaigns and automations require an active, unexpired Pro or Enterprise plan for this school. Billing and saved content remain available." });
  return db;
}

/** Rechecked immediately before every provider call, independent of audience snapshots. */
export async function course360LaunchPaidToolsRecipientSuppressed(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, orgId: number, email: string) {
  const { emailUnsubscribes, contacts, contactConsents } = await import("../../drizzle/schema");
  const { and, or, isNull } = await import("drizzle-orm");
  const normalized = email.trim().toLowerCase();
  const [unsubscribed, contact] = await Promise.all([
    db.select({ id: emailUnsubscribes.id }).from(emailUnsubscribes).where(and(or(eq(emailUnsubscribes.orgId, orgId), isNull(emailUnsubscribes.orgId)), eq(emailUnsubscribes.email, normalized))).limit(1),
    db.select({ id: contacts.id, deletedAt: contacts.deletedAt }).from(contacts).where(and(eq(contacts.orgId, orgId), eq(contacts.emailNormalized, normalized))).limit(1),
  ]);
  if (unsubscribed.length > 0 || contact[0]?.deletedAt) return true;
  if (!contact[0]) return false;
  const [consent] = await db.select({ status: contactConsents.status }).from(contactConsents).where(and(eq(contactConsents.orgId, orgId), eq(contactConsents.contactId, contact[0].id), eq(contactConsents.consentType, "marketing_email"))).limit(1);
  return consent?.status === "withdrawn";
}

/** An active preference is not authority: recheck persisted identity and exact-school administration. */
export async function requireCourse360LaunchPaidToolsMarketingOrg(actor: { id: number; role: string }, requestedOrgId?: number) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "School email authority is unavailable." });
  const { userActiveOrg, userActivityLogs } = await import("../../drizzle/schema");
  const { getUserById, getOrgMember } = await import("../db");
  const [selected] = await db.select({ orgId: userActiveOrg.orgId }).from(userActiveOrg).where(eq(userActiveOrg.userId, actor.id)).limit(1);
  const orgId = requestedOrgId ?? selected?.orgId;
  if (!orgId || (requestedOrgId === undefined && !selected?.orgId)) throw new TRPCError({ code: "FORBIDDEN", message: "Select an active school before managing campaigns." });
  const [[org], persisted, membership] = await Promise.all([
    db.select({ isActive: organizations.isActive }).from(organizations).where(eq(organizations.id, orgId)).limit(1),
    getUserById(actor.id), getOrgMember(orgId, actor.id),
  ]);
  if (!org?.isActive || !persisted) throw new TRPCError({ code: "FORBIDDEN", message: "Active school access is unavailable." });
  const support = persisted.role === "site_owner" || persisted.role === "site_admin";
  if (!support && !["org_super_admin", "org_admin", "sub_admin"].includes(membership?.role ?? "")) throw new TRPCError({ code: "FORBIDDEN", message: "Administrator membership in this exact school is required. School links and email do not grant campaign authority." });
  if (support) await db.insert(userActivityLogs).values({ userId: actor.id, eventType: "course360_email_support_scope", description: "Persisted platform support used exact-school email administration", metadata: { orgId, permission: "persisted-platform-role" } });
  return orgId;
}
