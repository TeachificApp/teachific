import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { getDb, getOrgById, getOrgMember, requireOrgAdmin } from "../db";
import { organizations, orgMembers, users, orgThemes } from "../../drizzle/schema";
import type { Organization, User } from "../../drizzle/schema";

export type Course360LaunchTenantActor = { id: number; role: string };
export const course360LaunchTenantAdminRoles = ["org_super_admin", "org_admin"];
export function course360LaunchTenantPlatform(role: string) {
  return role === "site_owner" || role === "site_admin";
}

/** Explicit allowlists: newly added database credentials cannot silently enter a response. */
export function course360LaunchTenantOrgDto(org: Organization & Partial<Pick<typeof orgThemes.$inferSelect, "primaryColor" | "accentColor" | "buttonColor" | "buttonTextColor" | "fontFamily" | "adminLogoUrl">>, role = "member") {
  const branding = {
    id: org.id, name: org.name, slug: org.slug, description: org.description,
    logoUrl: org.logoUrl, customDomain: org.customDomain, customSubdomain: org.customSubdomain,
    primaryColor: org.primaryColor, accentColor: org.accentColor, buttonColor: org.buttonColor,
    buttonTextColor: org.buttonTextColor, fontFamily: org.fontFamily, adminLogoUrl: org.adminLogoUrl,
    domainVerificationStatus: org.domainVerificationStatus,
    subdomainEnabled: org.subdomainEnabled, timezone: org.timezone, isActive: org.isActive,
    isPrimary: org.isPrimary, customSenderEmail: org.customSenderEmail, customSenderName: org.customSenderName,
    termsOfService: org.termsOfService, privacyPolicy: org.privacyPolicy,
    requireTermsAgreement: org.requireTermsAgreement, footerLinks: org.footerLinks,
    seoTitle: org.seoTitle, seoDescription: org.seoDescription, seoKeywords: org.seoKeywords,
    seoOgImageUrl: org.seoOgImageUrl, seoRobotsIndex: org.seoRobotsIndex, customCss: org.customCss,
    cmeEnabled: org.cmeEnabled, cmeOrgName: org.cmeOrgName, cmeContactEmail: org.cmeContactEmail,
    createdAt: org.createdAt, updatedAt: org.updatedAt,
  };
  const admin = course360LaunchTenantPlatform(role) || course360LaunchTenantAdminRoles.includes(role);
  if (!admin) return branding;
  return {
    ...branding, ownerId: org.ownerId, maxStorageBytes: org.maxStorageBytes, usedStorageBytes: org.usedStorageBytes,
    senderDomainVerified: org.senderDomainVerified, senderDomainVerifiedAt: org.senderDomainVerifiedAt,
    domainVerificationStatus: org.domainVerificationStatus, domainVerifiedAt: org.domainVerifiedAt,
    domainVerificationError: org.domainVerificationError, paymentGateway: org.paymentGateway,
    stripeConnectStatus: org.stripeConnectStatus, ownStripePublishableKey: org.ownStripePublishableKey,
    embedAllowedDomains: org.embedAllowedDomains, embedDefaultTheme: org.embedDefaultTheme,
    embedAnalyticsEnabled: org.embedAnalyticsEnabled, embedHideTeachificBranding: org.embedHideTeachificBranding,
    cmeDriveEnabled: org.cmeDriveEnabled, cmeDriveFolderId: org.cmeDriveFolderId, cmeDriveFolderName: org.cmeDriveFolderName,
    // Configuration controls remain usable without echoing stored API credentials.
    hasOwnStripeKey: Boolean(org.ownStripeSecretKeyEncrypted), hasOwnSendGridKey: Boolean(org.ownSendGridKeyEncrypted),
    hasPrintifyKey: Boolean(org.printifyApiKey), hasPrintfulKey: Boolean(org.printfulApiKey), hasBookvaultKey: Boolean(org.bookvaultApiKey),
    hasCmeDriveCredentials: Boolean(org.cmeDriveClientSecret || org.cmeDriveRefreshToken),
  };
}

function course360LaunchTenantUserData(user: User) {
  return {
    id: user.id, name: user.name, email: user.email, displayName: user.displayName,
    firstName: user.firstName, lastName: user.lastName, avatarUrl: user.avatarUrl,
    bio: user.bio, specialty: user.specialty, credentials: user.credentials, location: user.location,
    website: user.website, timezone: user.timezone, role: user.role, emailVerified: user.emailVerified,
    loginMethod: user.loginMethod, createdAt: user.createdAt, updatedAt: user.updatedAt, lastSignedIn: user.lastSignedIn,
    isPremium: user.isPremium, isDemo: user.isDemo,
    quizCreatorAccess: user.quizCreatorAccess, quizCreatorTrialEndsAt: user.quizCreatorTrialEndsAt,
    studioAccess: user.studioAccess, studioTrialEndsAt: user.studioTrialEndsAt,
    creatorAccess: user.creatorAccess, creatorTrialEndsAt: user.creatorTrialEndsAt,
  };
}

export function course360LaunchTenantUserDto<T extends User | undefined | null>(user: T): T extends User ? ReturnType<typeof course360LaunchTenantUserData> : null;
export function course360LaunchTenantUserDto(user: User | undefined | null) {
  return user ? course360LaunchTenantUserData(user) : null;
}

export function course360LaunchTenantSubscriptionDto(subscription: any) {
  if (!subscription) return null;
  return {
    id: subscription.id, orgId: subscription.orgId, plan: subscription.plan, status: subscription.status,
    trialStartedAt: subscription.trialStartedAt, trialEndsAt: subscription.trialEndsAt,
    currentPeriodStart: subscription.currentPeriodStart, currentPeriodEnd: subscription.currentPeriodEnd,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd, customPriceUsd: subscription.customPriceUsd,
    customPriceLabel: subscription.customPriceLabel, createdAt: subscription.createdAt, updatedAt: subscription.updatedAt,
  };
}

export async function course360LaunchTenantReadOrg(actor: Course360LaunchTenantActor, org: Organization | undefined) {
  if (!org) throw new TRPCError({ code: "NOT_FOUND", message: "Organization not found" });
  if (course360LaunchTenantPlatform(actor.role)) return course360LaunchTenantOrgDto(org, actor.role);
  const membership = await getOrgMember(org.id, actor.id);
  if (!membership || !org.isActive) throw new TRPCError({ code: "FORBIDDEN", message: "You are not a member of this organization." });
  return course360LaunchTenantOrgDto(org, membership.role);
}

export async function course360LaunchTenantExactAdmin(actor: Course360LaunchTenantActor, orgId: number) {
  const org = await getOrgById(orgId);
  if (!org || !org.isActive) throw new TRPCError({ code: "NOT_FOUND", message: "Active organization not found" });
  await requireOrgAdmin(actor.id, actor.role, orgId);
  return org;
}

/** Owner protection also applies when a caller is changing non-role fields on an owner. */
export function course360LaunchTenantOwnerGuard(actor: Course360LaunchTenantActor, targetRole: string, nextRole?: string) {
  if (actor.role !== "site_owner" && (targetRole === "site_owner" || nextRole === "site_owner")) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Only the site owner can modify a site owner or assign the site_owner role." });
  }
}

export function course360LaunchTenantIdentityPolicy(actor: Course360LaunchTenantActor, target: { role: string }, orgId: number, memberships: Array<{ orgId: number; role: string; memberSubRole?: string | null }>, ownsSchool: boolean, operation: "password" | "profile" | "email") {
  course360LaunchTenantOwnerGuard(actor, target.role);
  if (course360LaunchTenantPlatform(actor.role)) return;
  const isolated = memberships.length === 1 && memberships[0].orgId === orgId && ["member", "user"].includes(memberships[0].role) && (!memberships[0].memberSubRole || ["basic_member", "group_member"].includes(memberships[0].memberSubRole));
  const ordinary = ["member", "user"].includes(target.role);
  if (!isolated || !ordinary || ownsSchool || operation === "email") {
    throw new TRPCError({ code: "FORBIDDEN", message: "This identity is protected. Keep its current email and password; use Send password reset to let the identity owner recover access, or ask a platform administrator to assist. School administrators may manually reset only isolated, nonprivileged school members." });
  }
}

export async function course360LaunchTenantIdentityGuard(actor: Course360LaunchTenantActor, userId: number, orgId: number, operation: "password" | "profile" | "email") {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
  const [target] = await db.select({ id: users.id, role: users.role, email: users.email, emailVerified: users.emailVerified }).from(users).where(eq(users.id, userId)).limit(1);
  if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  const memberships = await db.select({ orgId: orgMembers.orgId, role: orgMembers.role, memberSubRole: orgMembers.memberSubRole }).from(orgMembers).where(eq(orgMembers.userId, userId));
  const owned = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.ownerId, userId)).limit(1);
  course360LaunchTenantIdentityPolicy(actor, target, orgId, memberships, owned.length > 0, operation);
  return target;
}

/** New tokens bind recipient in their stored digest; legacy raw tokens remain readable. */
export function course360LaunchTenantLinkToken(raw: string) {
  const match = /^([A-Za-z0-9_-]{48})\.r([1-9][0-9]*)$/.exec(raw);
  return match ? `sha256:r${match[2]}:${createHash("sha256").update(raw).digest("hex")}` : raw;
}
export function course360LaunchTenantLinkRecipient(stored: string): number | null {
  const match = /^sha256:r([1-9][0-9]*):[a-f0-9]{64}$/.exec(stored);
  return match ? Number(match[1]) : null;
}

/** Global role never proves the named recipient administers a specific target school. */
export async function course360LaunchTenantRecipientAdmin(userId: number, orgId: number) {
  const org = await getOrgById(orgId);
  const membership = await getOrgMember(orgId, userId);
  if (!org || !org.isActive || (org.ownerId !== userId && !course360LaunchTenantAdminRoles.includes(membership?.role ?? ""))) {
    throw new TRPCError({ code: "FORBIDDEN", message: "The invitation recipient must own or administer the exact target organization." });
  }
  return org;
}
