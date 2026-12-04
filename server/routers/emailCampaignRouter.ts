import { claimCourse360LaunchPaidToolsRecipient, completeCourse360LaunchPaidToolsRecipient } from "../lib/course360LaunchPaidToolsDelivery";
/**
 * emailCampaignRouter — Platform email campaigns and user interest preferences
 *
 * Procedures:
 *   getInterestPrefs        — get current user's interest preferences
 *   updateInterestPrefs     — update current user's interest preferences
 *   unsubscribe             — public: one-click unsubscribe via token
 *   listTemplates           — list all saved email templates (admin)
 *   saveTemplate            — create or update an email template (admin)
 *   deleteTemplate          — delete an email template (admin)
 *   previewAudience         — count recipients matching a filter (admin, dry-run)
 *   sendCampaign            — send a campaign immediately (admin)
 *   scheduleCampaign        — save a campaign for future send (admin)
 *   listCampaigns           — list sent/scheduled/draft campaigns (admin)
 *   cancelScheduled         — cancel a scheduled campaign (admin)
 */

import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Request, Response } from "express";
import { parse as parseCookie } from "cookie";
import { eq, and, desc, sql, inArray, isNull } from "drizzle-orm";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { getDb, getOrgIdForUserWithFallback, requireOrgAdmin } from "../db";
import { getCurrentMarketingAccess, requireCurrentMarketingSchool } from "../lib/marketingAccess";
import { invokeLLM } from "../_core/llm";
import { COOKIE_NAME } from "../../shared/const";
import { createHeartbeatJob, deleteHeartbeatJob } from "../_core/heartbeat";
import { sdk } from "../_core/sdk";
import {
  users,
  emailTemplates,
  emailCampaigns,
  emailSenderProfiles,
  userRoles,
  emailLists,
  emailListSubscribers,
  leadCaptureWidgets,
  lmsInterests,
  membershipPlans,
  lmsCohortGroups,
  lmsCourses,
  lmsGroups,
  workshopInstances,
  workshops,
  bundles,
  digitalProducts,
  digitalBundles,
  physicalProducts,
  generalFormTemplates,
  communitySpaces,
  digitalProductPrices,
  webinars,
  orgThemes,
  organizations,
  orgSubscriptions,
  orgMembers,
} from "../../drizzle/schema";
import { addToEmailList, ensureAllContactsList } from "../lib/emailListHelper";
import { getOrgBaseUrl } from "../lib/orgUrl";
import { resolveRecipients } from "../lib/emailCampaignAudienceResolver";
import {
  AudienceFilterSchema,
  buildRecipientTrackingKey,
  pickAbVariant,
  type AudienceFilter,
} from "../../shared/emailCampaignAudience";
import { sendCampaignEmailViaOrg } from "../_core/email";
import { emailSendingRouter } from "./emailSendingRouter";
import { requireSchoolEmailTransport } from "../lib/orgEmailSendingSettings";
import { assertCourse360LaunchPaidToolsMarketing, course360LaunchPaidToolsClaimOwned, course360LaunchPaidToolsRecipientSuppressed, requireCourse360LaunchPaidToolsMarketingOrg } from "../lib/course360LaunchPaidToolsMarketing";
import { randomBytes } from "crypto";
import { addToSendGridGlobalUnsubscribes } from "../lib/sendgridSuppressions";
import { normalizeCampaignEmailHtml, wrapInBrandedCampaignEmail } from "../../shared/emailCampaignLayout";
import {
  injectTrackingPixel,
  wrapLinksForTracking,
  recordEmailCampaignEvent,
} from "../lib/emailCampaignTracking";
import {
  buildCampaignRecipientUnsubscribeToken,
  buildListUnsubscribeApiUrl,
  buildUnsubscribePageUrl,
  ensureEmailCampaignEventsTable,
  processCampaignUnsubscribe,
} from "../lib/campaignUnsubscribe";
import {
  normalizeOrganizationTimeZone,
  organizationLocalScheduleToUtc,
} from "../../shared/emailCampaignSchedule";
import { canUseEmailCampaignAbTests } from "../lib/emailCampaignAbTestEntitlement";

// ─── Campaign metrics helper ──────────────────────────────────────────────────

type CampaignMetricsRow = {
  campaignId: number;
  openCount: number;
  clickCount: number;
  unsubscribeCount: number;
  uniqueOpenCount: number;
  uniqueClickCount: number;
  uniqueUnsubscribeCount: number;
};

/** Load engagement metrics; never throw — campaigns list must still render if events table is missing. */
async function loadCampaignMetricsMap(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  campaignIds: number[],
): Promise<Map<number, CampaignMetricsRow>> {
  const empty = new Map<number, CampaignMetricsRow>();
  if (campaignIds.length === 0) return empty;
  try {
    await ensureEmailCampaignEventsTable(db);
    const [metricsRaw] = (await db.execute(sql`
      SELECT
        campaignId,
        SUM(CASE WHEN eventType = 'open' THEN 1 ELSE 0 END) as openCount,
        SUM(CASE WHEN eventType = 'click' THEN 1 ELSE 0 END) as clickCount,
        SUM(CASE WHEN eventType = 'unsubscribe' THEN 1 ELSE 0 END) as unsubscribeCount,
        COUNT(DISTINCT CASE WHEN eventType = 'open' THEN recipientKey END) as uniqueOpenCount,
        COUNT(DISTINCT CASE WHEN eventType = 'click' THEN recipientKey END) as uniqueClickCount,
        COUNT(DISTINCT CASE WHEN eventType = 'unsubscribe' THEN recipientKey END) as uniqueUnsubscribeCount
      FROM emailCampaignEvents
      WHERE campaignId IN (${sql.join(campaignIds.map((id) => sql`${id}`), sql`, `)})
      GROUP BY campaignId
    `)) as [CampaignMetricsRow[], unknown];
    return new Map(
      (Array.isArray(metricsRaw) ? metricsRaw : []).map((m) => [m.campaignId, m]),
    );
  } catch (err) {
    console.error("[EmailCampaign] Failed to load campaign metrics:", err);
    return empty;
  }
}

/** Run one audience-options query without failing the whole builder. */
async function safeAudienceSqlRows<T>(
  label: string,
  query: () => Promise<[{ id: number; title?: string; name?: string; label?: string }[], unknown]>,
): Promise<T[]> {
  try {
    const [rows] = await query();
    return (Array.isArray(rows) ? rows : []) as T[];
  } catch (err) {
    console.error(`[EmailCampaign] getAudienceOptions ${label}:`, err);
    return [];
  }
}

// ─── Shared Zod schemas ───────────────────────────────────────────────────────

const InterestPrefsSchema = z.object({
  acs: z.boolean().default(false),
  adultEcho: z.boolean().default(false),
  pediatricEcho: z.boolean().default(false),
  fetalEcho: z.boolean().default(false),
  pocus: z.boolean().default(false),
});

// ─── Unsubscribe token helper ─────────────────────────────────────────────────

function generateUnsubscribeToken(): string {
  return randomBytes(32).toString("hex");
}

/** Get or create an unsubscribe token for a user. Returns the token. */
async function ensureUnsubscribeToken(userId: number): Promise<string> {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const [u] = await db
    .select({ unsubscribeToken: users.unsubscribeToken })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (u?.unsubscribeToken) return u.unsubscribeToken;
  const token = generateUnsubscribeToken();
  await db.update(users).set({ unsubscribeToken: token }).where(eq(users.id, userId));
  return token;
}

/** Build the unsubscribe URL for a given token (footer link in email body). */
function buildUnsubscribeUrl(token: string, campaignId?: number, baseUrl?: string): string {
  return buildUnsubscribePageUrl(token, campaignId, baseUrl);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/** Inject an unsubscribe footer block into HTML email body */
function injectUnsubscribeFooter(htmlBody: string, unsubscribeUrl: string, senderLabel = "this organization"): string {
  const safeSenderLabel = escapeHtml(senderLabel.trim() || "this organization");
  const footerBlock = `
    <div style="margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;text-align:center;">
      <p style="margin:0;font-size:11px;color:#94a3b8;line-height:1.6;">
        You are receiving this email because you have an account or subscription relationship with ${safeSenderLabel}.<br/>
        <a href="${unsubscribeUrl}" style="color:#94a3b8;text-decoration:underline;" target="_blank" rel="noopener noreferrer">Unsubscribe from these emails</a>
      </p>
    </div>`;
  // Insert before closing </body> tag if present, otherwise append
  if (htmlBody.includes("</body>")) {
    return htmlBody.replace("</body>", `${footerBlock}</body>`);
  }
  return htmlBody + footerBlock;
}

// ─── Admin guard helper ───────────────────────────────────────────────────────

async function assertAdmin(userId: number) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
  const adminRole = await db
    .select()
    .from(userRoles)
    .where(
      and(
        eq(userRoles.userId, userId),
        eq(userRoles.role, "platform_admin" as any),
      ),
    )
    .limit(1);
  const user = await db.select({ role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  const isAdmin = adminRole.length > 0 || user[0]?.role === "admin";
  if (!isAdmin) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Platform admin access required." });
  }
}

type EmailMarketingActor = { id: number; role: string };
type EmailMarketingDb = NonNullable<Awaited<ReturnType<typeof getDb>>>;

async function requireActiveEmailMarketingOrg(user: EmailMarketingActor, orgId?: number): Promise<number> {
  return (await requireCurrentMarketingSchool(user, orgId)).orgId;
}

async function assertCampaignAbTestEntitlement(db: EmailMarketingDb, filter: AudienceFilter, orgId: number) {
  if (!filter.abTest?.enabled) return;
  const [subscription] = await db
    .select()
    .from(orgSubscriptions)
    .where(eq(orgSubscriptions.orgId, orgId))
    .limit(1);
  if (!canUseEmailCampaignAbTests(subscription?.plan, subscription?.status, subscription ?? null)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Campaign A/B testing is available on active Pro and Enterprise plans.",
    });
  }
}

async function requireCampaignForOrg(db: EmailMarketingDb, campaignId: number, orgId: number) {
  const [campaign] = await db
    .select()
    .from(emailCampaigns)
    .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, orgId)))
    .limit(1);
  if (!campaign) throw new TRPCError({ code: "NOT_FOUND", message: "Campaign not found for this organization." });
  return campaign;
}

async function requireTemplateForOrg(db: EmailMarketingDb, templateId: number, orgId: number) {
  const [template] = await db
    .select()
    .from(emailTemplates)
    .where(and(eq(emailTemplates.id, templateId), eq(emailTemplates.orgId, orgId)))
    .limit(1);
  if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "Email template not found for this organization." });
  return template;
}

async function requireSenderProfileForOrg(db: EmailMarketingDb, senderProfileId: number, orgId: number) {
  const [profile] = await db
    .select()
    .from(emailSenderProfiles)
    .where(and(eq(emailSenderProfiles.id, senderProfileId), eq(emailSenderProfiles.orgId, orgId)))
    .limit(1);
  if (!profile) throw new TRPCError({ code: "NOT_FOUND", message: "Sender profile not found for this organization." });
  return profile;
}

async function requireEmailListForOrg(db: EmailMarketingDb, listId: number, orgId: number) {
  const [list] = await db
    .select()
    .from(emailLists)
    .where(and(eq(emailLists.id, listId), eq(emailLists.orgId, orgId)))
    .limit(1);
  if (!list) throw new TRPCError({ code: "NOT_FOUND", message: "Email list not found for this organization." });
  return list;
}

async function requireLeadCaptureWidgetForOrg(db: EmailMarketingDb, widgetId: number, orgId: number) {
  const [widget] = await db
    .select()
    .from(leadCaptureWidgets)
    .where(and(eq(leadCaptureWidgets.id, widgetId), eq(leadCaptureWidgets.orgId, orgId)))
    .limit(1);
  if (!widget) throw new TRPCError({ code: "NOT_FOUND", message: "Lead capture widget not found for this organization." });
  return widget;
}

async function validateSenderProfileForOrg(db: EmailMarketingDb, senderProfileId: number | null | undefined, orgId: number) {
  if (senderProfileId == null) return null;
  return requireSenderProfileForOrg(db, senderProfileId, orgId);
}

async function validateAudienceListsForOrg(db: EmailMarketingDb, filter: AudienceFilter, orgId: number) {
  const listIds = [...new Set(filter.listIds ?? [])];
  if (listIds.length === 0) return;
  const rows = await db
    .select({ id: emailLists.id })
    .from(emailLists)
    .where(and(inArray(emailLists.id, listIds), eq(emailLists.orgId, orgId), eq(emailLists.isActive, true)));
  if (rows.length !== listIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected email lists do not belong to the active organization." });
  }
}

async function validateAudienceCoursesForOrg(db: EmailMarketingDb, filter: AudienceFilter, orgId: number) {
  const courseIds = [...new Set([
    ...(filter.enrolledInCourseIds ?? []),
    ...(filter.completedCourseIds ?? []),
    ...(filter.freePreviewCourseIds ?? []),
    ...(filter.activeAccessCourseIds ?? []),
    ...(filter.purchasedCourseIds ?? []),
  ])];
  const quizIds = [...new Set([
    ...(filter.enrolledInQuizIds ?? []),
    ...(filter.completedQuizIds ?? []),
    ...(filter.freePreviewQuizIds ?? []),
    ...(filter.activeAccessQuizIds ?? []),
    ...(filter.purchasedQuizIds ?? []),
  ])];
  const [courseRows, quizRows] = await Promise.all([
    courseIds.length > 0
      ? db.select({ id: lmsCourses.id }).from(lmsCourses)
        .where(and(inArray(lmsCourses.id, courseIds), eq(lmsCourses.orgId, orgId)))
      : [],
    quizIds.length > 0
      ? db.select({ id: lmsCourses.id }).from(lmsCourses)
        .where(and(inArray(lmsCourses.id, quizIds), eq(lmsCourses.orgId, orgId), eq(lmsCourses.type, "quiz")))
      : [],
  ]);
  if (courseRows.length !== courseIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected courses do not belong to the active organization." });
  }
  if (quizRows.length !== quizIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected quizzes do not belong to the active organization." });
  }
}

async function validateAudienceCohortGroupsForOrg(db: EmailMarketingDb, filter: AudienceFilter, orgId: number) {
  const cohortGroupIds = [...new Set(filter.inCohortGroupIds ?? [])];
  if (cohortGroupIds.length === 0) return;
  const rows = await db
    .select({ id: lmsCohortGroups.id })
    .from(lmsCohortGroups)
    .where(and(inArray(lmsCohortGroups.id, cohortGroupIds), eq(lmsCohortGroups.orgId, orgId)));
  if (rows.length !== cohortGroupIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected cohort groups do not belong to the active organization." });
  }
}

async function validateAudienceWorkshopsForOrg(db: EmailMarketingDb, filter: AudienceFilter, orgId: number) {
  const workshopIds = [...new Set(filter.workshopIds ?? [])];
  if (workshopIds.length > 0) {
    const workshopRows = await db
      .select({ id: workshops.id })
      .from(workshops)
      .where(and(inArray(workshops.id, workshopIds), eq(workshops.orgId, orgId)));
    if (workshopRows.length !== workshopIds.length) {
      throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected workshops do not belong to the active organization." });
    }
  }

  const instanceIds = [...new Set(filter.workshopInstanceIds ?? [])];
  if (instanceIds.length === 0) return;
  const rows = await db
    .select({ id: workshopInstances.id })
    .from(workshopInstances)
    .innerJoin(workshops, eq(workshops.id, workshopInstances.workshopId))
    .where(and(inArray(workshopInstances.id, instanceIds), eq(workshops.orgId, orgId)));
  if (rows.length !== instanceIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected workshop instances do not belong to the active organization." });
  }
}

async function validateAudienceAdvancedResourcesForOrg(db: EmailMarketingDb, filter: AudienceFilter, orgId: number) {
  const membershipPlanIds = [...new Set(filter.membershipPlanIds ?? [])];
  const bundleIds = [...new Set(filter.bundleIds ?? [])];
  const webinarIds = [...new Set(filter.webinarIds ?? [])];

  const [membershipRows, bundleRows, webinarRows] = await Promise.all([
    membershipPlanIds.length > 0
      ? db.select({ id: membershipPlans.id }).from(membershipPlans)
        .where(and(inArray(membershipPlans.id, membershipPlanIds), eq(membershipPlans.orgId, orgId)))
      : [],
    bundleIds.length > 0
      ? db.select({ id: bundles.id }).from(bundles)
        .where(and(inArray(bundles.id, bundleIds), eq(bundles.orgId, orgId)))
      : [],
    webinarIds.length > 0
      ? db.select({ id: webinars.id }).from(webinars)
        .where(and(inArray(webinars.id, webinarIds), eq(webinars.orgId, orgId)))
      : [],
  ]);

  if (membershipRows.length !== membershipPlanIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected membership plans do not belong to the active organization." });
  }
  if (bundleRows.length !== bundleIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected bundles do not belong to the active organization." });
  }
  if (webinarRows.length !== webinarIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected webinars do not belong to the active organization." });
  }
}

async function validateAudienceAdditionalResourcesForOrg(db: EmailMarketingDb, filter: AudienceFilter, orgId: number) {
  const groupIds = [...new Set(filter.inGroupIds ?? [])];
  const formIds = [...new Set(filter.submittedFormIds ?? [])];
  const digitalProductIds = [...new Set([
    ...(filter.purchasedProductIds ?? []),
    ...(filter.downloadedProductIds ?? []),
  ])];
  const digitalBundleIds = [...new Set(filter.purchasedDigitalBundleIds ?? [])];
  const physicalProductIds = [...new Set(filter.purchasedPhysicalProductIds ?? [])];
  const communityIds = [...new Set(filter.communityIds ?? [])];

  const [groupRows, formRows, digitalProductRows, digitalBundleRows, physicalProductRows, communityRows] = await Promise.all([
    groupIds.length > 0
      ? db.select({ id: lmsGroups.id }).from(lmsGroups)
        .where(and(inArray(lmsGroups.id, groupIds), eq(lmsGroups.orgId, orgId)))
      : [],
    formIds.length > 0
      ? db.select({ id: generalFormTemplates.id }).from(generalFormTemplates)
        .where(and(inArray(generalFormTemplates.id, formIds), eq(generalFormTemplates.orgId, orgId)))
      : [],
    digitalProductIds.length > 0
      ? db.select({ id: digitalProducts.id }).from(digitalProducts)
        .where(and(inArray(digitalProducts.id, digitalProductIds), eq(digitalProducts.orgId, orgId)))
      : [],
    digitalBundleIds.length > 0
      ? db.select({ id: digitalBundles.id }).from(digitalBundles)
        .where(and(inArray(digitalBundles.id, digitalBundleIds), eq(digitalBundles.orgId, orgId)))
      : [],
    physicalProductIds.length > 0
      ? db.select({ id: physicalProducts.id }).from(physicalProducts)
        .where(and(inArray(physicalProducts.id, physicalProductIds), eq(physicalProducts.orgId, orgId)))
      : [],
    communityIds.length > 0
      ? db.select({ id: communitySpaces.id }).from(communitySpaces)
        .where(and(inArray(communitySpaces.id, communityIds), eq(communitySpaces.orgId, orgId)))
      : [],
  ]);

  if (groupRows.length !== groupIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected groups do not belong to the active organization." });
  }
  if (formRows.length !== formIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected forms do not belong to the active organization." });
  }
  if (digitalProductRows.length !== digitalProductIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected digital products do not belong to the active organization." });
  }
  if (digitalBundleRows.length !== digitalBundleIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected digital bundles do not belong to the active organization." });
  }
  if (physicalProductRows.length !== physicalProductIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected physical products do not belong to the active organization." });
  }
  if (communityRows.length !== communityIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected communities do not belong to the active organization." });
  }
}

async function validateAudienceEngagementCampaignsForOrg(db: EmailMarketingDb, filter: AudienceFilter, orgId: number) {
  const campaignIds = [...new Set([
    ...(filter.openedCampaignIds ?? []),
    ...(filter.clickedCampaignIds ?? []),
  ])];
  if (campaignIds.length === 0) return;
  const rows = await db
    .select({ id: emailCampaigns.id })
    .from(emailCampaigns)
    .where(and(
      inArray(emailCampaigns.id, campaignIds),
      eq(emailCampaigns.orgId, orgId),
      eq(emailCampaigns.status, "sent"),
    ));
  if (rows.length !== campaignIds.length) {
    throw new TRPCError({ code: "FORBIDDEN", message: "One or more selected engagement campaigns do not belong to the active organization." });
  }
}

async function validateAudienceScopeForOrg(db: EmailMarketingDb, filter: AudienceFilter, orgId: number) {
  await validateAudienceListsForOrg(db, filter, orgId);
  await validateAudienceCoursesForOrg(db, filter, orgId);
  await validateAudienceCohortGroupsForOrg(db, filter, orgId);
  await validateAudienceWorkshopsForOrg(db, filter, orgId);
  await validateAudienceAdvancedResourcesForOrg(db, filter, orgId);
  await validateAudienceAdditionalResourcesForOrg(db, filter, orgId);
  await validateAudienceEngagementCampaignsForOrg(db, filter, orgId);
  await assertCourse360LaunchPaidToolsMarketing(orgId, db);
  await assertCampaignAbTestEntitlement(db, filter, orgId);
}

function campaignNameForSubject(subject: string): string {
  return subject.trim() || "Untitled campaign";
}

function cronExpressionForDate(date: Date): string {
  return `0 ${date.getUTCMinutes()} ${date.getUTCHours()} ${date.getUTCDate()} ${date.getUTCMonth() + 1} *`;
}

function getSessionTokenFromCookieHeader(cookieHeader: string | string[] | undefined): string {
  const rawCookie = Array.isArray(cookieHeader) ? cookieHeader.join("; ") : cookieHeader ?? "";
  return parseCookie(rawCookie)[COOKIE_NAME] ?? "";
}

function errorMessageForLog(error: unknown): string {
  return error instanceof TRPCError && ["FORBIDDEN", "BAD_REQUEST", "NOT_FOUND", "CONFLICT"].includes(error.code) ? error.message : "Email operation failed. Review the saved task and delivery receipt with the school owner; provider details are withheld.";
}

const CAMPAIGN_TEST_SEND_WINDOW_MS = 10 * 60 * 1000;
const CAMPAIGN_TEST_SEND_LIMIT = 3;
const campaignTestSendAttempts = new Map<string, number[]>();

async function countRecentCampaignTestSends(db: EmailMarketingDb, userId: number, email: string): Promise<number> {
  try {
    const [rawRows] = await db.execute(sql`
      SELECT COUNT(*) AS count
      FROM email_send_log
      WHERE user_id = ${userId}
        AND recipient_email = ${email}
        AND campaign_id IS NULL
        AND subject LIKE '[Test] %'
        AND sent_at >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
    `);
    const rows = Array.isArray(rawRows) ? rawRows as Array<{ count?: number | string }> : [];
    return Number(rows[0]?.count ?? 0);
  } catch (error) {
    // The in-memory guard still prevents bursts if historical logging is temporarily unavailable.
    console.error("[EmailCampaign] Unable to read campaign self-test rate limit log:", error);
    return 0;
  }
}

function claimCampaignTestSendAttempt(key: string, persistedAttemptCount: number): boolean {
  const now = Date.now();
  const activeAttempts = (campaignTestSendAttempts.get(key) ?? []).filter(
    (timestamp) => now - timestamp < CAMPAIGN_TEST_SEND_WINDOW_MS,
  );
  if (Math.max(activeAttempts.length, persistedAttemptCount) >= CAMPAIGN_TEST_SEND_LIMIT) {
    campaignTestSendAttempts.set(key, activeAttempts);
    return false;
  }
  campaignTestSendAttempts.set(key, [...activeAttempts, now]);
  return true;
}

async function getEmailCampaignOrgContext(db: EmailMarketingDb, orgId: number) {
  const [themeRows, organizationRows] = await Promise.all([
    db
      .select({
        primaryColor: orgThemes.primaryColor,
        buttonColor: orgThemes.buttonColor,
        schoolName: orgThemes.schoolName,
        adminLogoUrl: orgThemes.adminLogoUrl,
      })
      .from(orgThemes)
      .where(eq(orgThemes.orgId, orgId))
      .limit(1),
    db
      .select({
        name: organizations.name,
        slug: organizations.slug,
        timezone: organizations.timezone,
        customDomain: organizations.customDomain,
        domainVerificationStatus: organizations.domainVerificationStatus,
        logoUrl: organizations.logoUrl,
      })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1),
  ]);
  const theme = themeRows[0];
  const organization = organizationRows[0];
  const displayName = theme?.schoolName?.trim() || organization?.name || "Course360™";
  const logoUrl = theme?.adminLogoUrl ?? organization?.logoUrl ?? null;
  return {
    accentColor: theme?.buttonColor ?? theme?.primaryColor ?? null,
    displayName,
    logoUrl,
    timezone: normalizeOrganizationTimeZone(organization?.timezone),
    baseUrl: organization
      ? getOrgBaseUrl(organization.slug, organization.customDomain, organization.domainVerificationStatus)
      : undefined,
  };
}

function buildCampaignHtmlForOrganization(
  bodyHtml: string,
  previewText: string | null | undefined,
  orgContext: Awaited<ReturnType<typeof getEmailCampaignOrgContext>>,
  header?: {
    title?: string | null;
    subtext?: string | null;
    color?: string | null;
    enabled?: boolean | null;
  },
): string {
  return wrapInBrandedCampaignEmail(
    normalizeCampaignEmailHtml(bodyHtml, orgContext.accentColor),
    previewText ?? undefined,
    header?.title,
    header?.subtext,
    header?.color,
    header?.enabled,
    orgContext.accentColor,
    orgContext.displayName,
    orgContext.logoUrl,
  );
}

const EmailPromoProductSchema = z.object({
  id: z.number().int().positive(),
  type: z.enum(["course", "workshop", "cohort", "webinar", "download"]),
});

type EmailPromoProduct = z.infer<typeof EmailPromoProductSchema>;

function formatEmailPromoPrice(value: unknown): string {
  const price = Number(value);
  if (!Number.isFinite(price) || price <= 0) return "Free";
  return `$${price.toFixed(2)}`;
}

/** Resolve promo copy details from the active organization's authoritative product record. */
async function resolveEmailPromoProduct(
  db: EmailMarketingDb,
  orgId: number,
  orgBaseUrl: string,
  selection: EmailPromoProduct,
) {
  switch (selection.type) {
    case "course": {
      const [product] = await db.select({
        id: lmsCourses.id,
        title: lmsCourses.title,
        description: lmsCourses.subtitle,
        slug: lmsCourses.slug,
        price: lmsCourses.price,
      }).from(lmsCourses).where(and(eq(lmsCourses.id, selection.id), eq(lmsCourses.orgId, orgId))).limit(1);
      if (!product) return null;
      return { type: selection.type, title: product.title, description: product.description ?? "", price: formatEmailPromoPrice(product.price), url: `${orgBaseUrl}/courses/${product.slug}` };
    }
    case "workshop": {
      const [product] = await db.select({
        id: workshops.id,
        title: workshops.title,
        description: workshops.shortDescription,
        slug: workshops.slug,
        price: workshops.price,
      }).from(workshops).where(and(eq(workshops.id, selection.id), eq(workshops.orgId, orgId))).limit(1);
      if (!product) return null;
      return { type: selection.type, title: product.title, description: product.description ?? "", price: formatEmailPromoPrice(product.price), url: `${orgBaseUrl}/workshops/${product.slug}` };
    }
    case "cohort": {
      const [cohort] = await db.select({
        id: lmsCohortGroups.id,
        name: lmsCohortGroups.name,
        description: lmsCohortGroups.description,
        slug: lmsCohortGroups.slug,
        courseId: lmsCohortGroups.courseId,
      }).from(lmsCohortGroups).where(and(eq(lmsCohortGroups.id, selection.id), eq(lmsCohortGroups.orgId, orgId))).limit(1);
      if (!cohort) return null;
      const [course] = cohort.courseId
        ? await db.select({ price: lmsCourses.price }).from(lmsCourses)
          .where(and(eq(lmsCourses.id, cohort.courseId), eq(lmsCourses.orgId, orgId))).limit(1)
        : [null];
      return { type: selection.type, title: cohort.name, description: cohort.description ?? "", price: course ? formatEmailPromoPrice(course.price) : "See details", url: `${orgBaseUrl}/cohorts/${cohort.slug ?? cohort.id}` };
    }
    case "webinar": {
      const [product] = await db.select({
        id: webinars.id,
        title: webinars.title,
        description: webinars.description,
        slug: webinars.slug,
        price: webinars.price,
      }).from(webinars).where(and(eq(webinars.id, selection.id), eq(webinars.orgId, orgId))).limit(1);
      if (!product) return null;
      return { type: selection.type, title: product.title, description: product.description ?? "", price: formatEmailPromoPrice(product.price), url: `${orgBaseUrl}/webinars/${product.slug}` };
    }
    case "download": {
      const [product] = await db.select({
        id: digitalProducts.id,
        title: digitalProducts.title,
        description: digitalProducts.description,
        slug: digitalProducts.slug,
      }).from(digitalProducts).where(and(eq(digitalProducts.id, selection.id), eq(digitalProducts.orgId, orgId))).limit(1);
      if (!product) return null;
      const [price] = await db.select({ amount: digitalProductPrices.amount })
        .from(digitalProductPrices)
        .where(and(eq(digitalProductPrices.productId, product.id), eq(digitalProductPrices.isActive, true)))
        .limit(1);
      return { type: selection.type, title: product.title, description: product.description ?? "", price: price ? formatEmailPromoPrice(price.amount) : "See details", url: `${orgBaseUrl}/downloads/${product.slug}` };
    }
  }
}

// ─── Core send function (shared by immediate and scheduled sends) ─────────────

export async function executeCampaignSend(campaignId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const [campaign] = await db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.id, campaignId))
    .limit(1);
  if (!campaign || !["draft", "scheduled"].includes(campaign.status)) return;
  if (campaign.status === "scheduled" && (!campaign.scheduledAt || new Date(campaign.scheduledAt).getTime() > Date.now())) return;
  if (!campaign.orgId) {
    await db
      .update(emailCampaigns)
      .set({ status: "failed", errorMessage: "Campaign is not assigned to an organization." })
      .where(and(eq(emailCampaigns.id, campaignId), campaign.orgId == null ? isNull(emailCampaigns.orgId) : eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));
    return;
  }
  const [organization] = await db
    .select({ isActive: organizations.isActive })
    .from(organizations)
    .where(eq(organizations.id, campaign.orgId))
    .limit(1);
  if (!organization?.isActive) {
    await db
      .update(emailCampaigns)
      .set({ status: "failed", errorMessage: "Campaign organization is inactive." })
      .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));
    return;
  }
  try {
    await requireSchoolEmailTransport(campaign.orgId, db);
  } catch {
    await db.update(emailCampaigns).set({ status: "failed", errorMessage: "School email provider configuration is unavailable. Configure the selected provider before dispatching." }).where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));
    return;
  }
  const orgContext = await getEmailCampaignOrgContext(db, campaign.orgId);

  let filter: AudienceFilter;
  try {
    filter = AudienceFilterSchema.parse(JSON.parse(campaign.audienceFilter));
  } catch {
    await db
      .update(emailCampaigns)
      .set({ status: "failed", errorMessage: "Invalid audience filter JSON." })
      .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));
    return;
  }
  try {
    await validateAudienceScopeForOrg(db, filter, campaign.orgId);
    await assertCampaignAbTestEntitlement(db, filter, campaign.orgId);
  } catch (error) {
    await db
      .update(emailCampaigns)
      .set({ status: "failed", errorMessage: errorMessageForLog(error) })
      .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));
    return;
  }

  // Load sender profile if set
  let senderName: string | undefined;
  let senderEmail: string | undefined;
  if (campaign.senderProfileId) {
    const sp = await requireSenderProfileForOrg(db, campaign.senderProfileId, campaign.orgId);
    senderName = sp.name;
    senderEmail = sp.email;
  } else if (campaign.fromName || campaign.fromEmail) {
    senderName = campaign.fromName ?? undefined;
    senderEmail = campaign.fromEmail ?? undefined;
  }

  const claim = await db
    .update(emailCampaigns)
    .set({ status: "sending" })
    .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));
  if (!course360LaunchPaidToolsClaimOwned(claim)) return;
  try {

  const recipients = await resolveRecipients(filter, campaignId, campaign.orgId);
  let sent = 0;
  let failed = 0;

  for (const recipient of recipients) {
    await assertCourse360LaunchPaidToolsMarketing(campaign.orgId, db);
    if (await course360LaunchPaidToolsRecipientSuppressed(db, campaign.orgId, recipient.email)) continue;
    if (!await claimCourse360LaunchPaidToolsRecipient(db, campaign.orgId, campaignId, recipient.email)) continue;
    const variant = pickAbVariant(recipient.email, filter.abTest, campaignId);
    const subject = variant?.subject?.trim() || campaign.subject;
    let html = variant?.htmlBody?.trim()
      ? buildCampaignHtmlForOrganization(variant.htmlBody, campaign.previewText, orgContext, {
          title: campaign.headerTitle,
          subtext: campaign.headerSubtext,
          color: campaign.headerColor,
          enabled: campaign.headerEnabled,
        })
      : normalizeCampaignEmailHtml(campaign.htmlBody, orgContext.accentColor);
    const recipientKey = buildRecipientTrackingKey(recipient);

    let unsubscribePageUrl: string | undefined;
    let listUnsubscribeApiUrl: string | undefined;
    if (recipient.userId) {
      const token = await ensureUnsubscribeToken(recipient.userId);
      unsubscribePageUrl = buildUnsubscribeUrl(token, campaignId, orgContext.baseUrl);
      listUnsubscribeApiUrl = buildListUnsubscribeApiUrl(token, campaignId, orgContext.baseUrl);
    } else {
      const token = buildCampaignRecipientUnsubscribeToken({
        campaignId,
        orgId: campaign.orgId,
        email: recipient.email,
        recipientKey,
        listSubscriberId: recipient.listSubscriberId ?? null,
      });
      unsubscribePageUrl = buildUnsubscribeUrl(token, campaignId, orgContext.baseUrl);
      listUnsubscribeApiUrl = buildListUnsubscribeApiUrl(token, campaignId, orgContext.baseUrl);
    }
    if (unsubscribePageUrl) {
      if (html.includes("{{UNSUBSCRIBE_URL}}")) {
        html = html.replaceAll("{{UNSUBSCRIBE_URL}}", unsubscribePageUrl);
      } else {
        html = injectUnsubscribeFooter(html, unsubscribePageUrl, orgContext.displayName);
      }
    }

    const variantKey = recipient.abVariant ?? variant?.key;
    html = normalizeCampaignEmailHtml(html, orgContext.accentColor);
    html = injectTrackingPixel(html, campaignId, recipientKey, variantKey, orgContext.baseUrl);
    html = wrapLinksForTracking(html, campaignId, recipientKey, variantKey, orgContext.baseUrl);

    const displayName = recipient.displayName || recipient.name || recipient.email;
    const ok = await sendCampaignEmailViaOrg({
      to: { name: displayName, email: recipient.email },
      subject,
      htmlBody: html,
      previewText: campaign.previewText ?? undefined,
      fromName: senderName,
      fromEmail: senderEmail,
      listUnsubscribeUrl: listUnsubscribeApiUrl,
    }, campaign.orgId);
    await completeCourse360LaunchPaidToolsRecipient(db, campaign.orgId, campaignId, recipient.email, ok ? "accepted" : "uncertain");
    if (ok) {
      sent++;
      // Tag this log entry with the campaign ID
      try {
        await db.execute(sql`
          UPDATE email_send_log SET campaign_id = ${campaignId}
          WHERE recipient_email = ${recipient.email} AND campaign_id IS NULL
          ORDER BY sent_at DESC LIMIT 1
        `);
      } catch { /* ignore */ }
    } else failed++;
  }

  await db
    .update(emailCampaigns)
    .set({
      status: failed === recipients.length && recipients.length > 0 ? "failed" : "sent",
      sentAt: new Date(),
      recipientCount: recipients.length,
      errorMessage:
        failed > 0 ? `${failed} of ${recipients.length} emails failed to send.` : null,
    })
    .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, "sending")));
  } catch {
    await db.update(emailCampaigns).set({ status: "failed", errorMessage: "Delivery failed or acceptance is uncertain. Review provider receipts before retrying." }).where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, "sending")));
  }
}

// ─── Scheduled campaign cron ──────────────────────────────────────────────────

export function startEmailCampaignScheduler() {
  console.warn("[EmailScheduler] In-process campaign polling is disabled. Scheduled campaigns run through /api/scheduled/send-email-campaign.");
}

export async function handleScheduledEmailCampaignSend(req: Request, res: Response) {
  try {
    const cronUser = await sdk.authenticateRequest(req);
    if (!cronUser.isCron || !cronUser.taskUid) {
      return res.status(403).json({ error: "cron-only" });
    }

    const db = await getDb();
    if (!db) return res.status(500).json({ error: "DB unavailable" });

    const [campaign] = await db
      .select({ id: emailCampaigns.id, status: emailCampaigns.status })
      .from(emailCampaigns)
      .where(eq(emailCampaigns.scheduleCronTaskUid, cronUser.taskUid))
      .limit(1);

    if (!campaign) return res.json({ ok: true, skipped: "orphaned scheduled campaign task" });
    if (campaign.status !== "scheduled") {
      return res.json({ ok: true, campaignId: campaign.id, skipped: `campaign status is ${campaign.status}` });
    }

    await executeCampaignSend(campaign.id);
    return res.json({ ok: true, campaignId: campaign.id });
  } catch (error) {
    const context = { url: req.originalUrl };
    return res.status(500).json({ error: errorMessageForLog(error), context, timestamp: new Date().toISOString() });
  }
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const emailCampaignRouter = router({
  sending: emailSendingRouter,
  // ── User: interest preferences ────────────────────────────────────────────

  getCampaignBranding: protectedProcedure.query(async ({ ctx }) => {
    const orgId = await requireActiveEmailMarketingOrg(ctx.user);
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    const [branding, subscriptionRows] = await Promise.all([
      getEmailCampaignOrgContext(db, orgId),
      db
        .select()
        .from(orgSubscriptions)
        .where(eq(orgSubscriptions.orgId, orgId))
        .limit(1),
    ]);
    const subscription = subscriptionRows[0];
    return {
      displayName: branding.displayName,
      accentColor: branding.accentColor ?? "#189aa1",
      logoUrl: branding.logoUrl,
      baseUrl: branding.baseUrl ?? null,
      timezone: branding.timezone,
      canUseAbTesting: canUseEmailCampaignAbTests(subscription?.plan, subscription?.status, subscription ?? null),
    };
  }),

  getInterestPrefs: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    const [u] = await db
      .select({ interestPrefs: users.interestPrefs })
      .from(users)
      .where(eq(users.id, ctx.user.id))
      .limit(1);
    if (!u?.interestPrefs) {
      return { acs: false, adultEcho: false, pediatricEcho: false, fetalEcho: false, pocus: false };
    }
    try {
      return InterestPrefsSchema.parse(JSON.parse(u.interestPrefs));
    } catch {
      return { acs: false, adultEcho: false, pediatricEcho: false, fetalEcho: false, pocus: false };
    }
  }),

  updateInterestPrefs: protectedProcedure
    .input(InterestPrefsSchema)
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await db
        .update(users)
        .set({ interestPrefs: JSON.stringify(input) })
        .where(eq(users.id, ctx.user.id));
      return { success: true };
    }),

  // ── Public: unsubscribe via token ─────────────────────────────────────────

  unsubscribe: publicProcedure
    .input(z.object({
      token: z.string().min(1),
      campaignId: z.number().int().positive().optional(),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      const result = await processCampaignUnsubscribe(db, input.token, input.campaignId);
      if (!result.ok) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Invalid or expired unsubscribe link." });
      }
      return {
        success: true,
        email: result.email,
        alreadyUnsubscribed: result.alreadyUnsubscribed,
        canResubscribe: result.userId !== null && !result.listSubscriberId,
      };
    }),

  // ── Admin: email templates ────────────────────────────────────────────────

  listTemplates: protectedProcedure.query(async ({ ctx }) => {
    const orgId = await requireActiveEmailMarketingOrg(ctx.user);
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    return db
      .select()
      .from(emailTemplates)
      .where(eq(emailTemplates.orgId, orgId))
      .orderBy(desc(emailTemplates.updatedAt));
  }),

  saveTemplate: protectedProcedure
    .input(
      z.object({
        id: z.number().optional(),
        name: z.string().min(1).max(200),
        subject: z.string().max(500).default(""),
        htmlBody: z.string().min(1),
        blocksJson: z.string().optional(),
        previewText: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      if (input.id) {
        await requireTemplateForOrg(db, input.id, orgId);
        await db
          .update(emailTemplates)
          .set({
            name: input.name,
            subject: input.subject,
            htmlBody: input.htmlBody,
            blocksJson: input.blocksJson ?? null,
            previewText: input.previewText ?? null,
          })
          .where(and(eq(emailTemplates.id, input.id), eq(emailTemplates.orgId, orgId)));
        return { id: input.id };
      } else {
        const [result] = await db.insert(emailTemplates).values({
          orgId,
          createdByUserId: ctx.user.id,
          name: input.name,
          subject: input.subject,
          htmlBody: input.htmlBody,
          blocksJson: input.blocksJson ?? null,
          previewText: input.previewText ?? null,
        });
        return { id: (result as any).insertId as number };
      }
    }),

  deleteTemplate: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireTemplateForOrg(db, input.id, orgId);
      await db.delete(emailTemplates).where(and(eq(emailTemplates.id, input.id), eq(emailTemplates.orgId, orgId)));
      return { success: true };
    }),

  // ── Admin: audience preview ───────────────────────────────────────────────

  previewAudience: protectedProcedure
    .input(AudienceFilterSchema)
    .query(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await validateAudienceScopeForOrg(db, input, orgId);
      const recipients = await resolveRecipients(input, undefined, orgId);
      return {
        count: recipients.length,
        sampleEmails: recipients.slice(0, 5).map((r) => r.email),
      };
    }),

  // ── Admin: send a non-campaign self-test ──────────────────────────────────

  sendTestEmail: protectedProcedure
    .input(
      z.object({
        subject: z.string().min(1).max(500),
        htmlBody: z.string().min(1),
        previewText: z.string().max(300).optional(),
        senderProfileId: z.number().int().positive().optional(),
        headerTitle: z.string().max(300).optional(),
        headerSubtext: z.string().max(500).optional(),
        headerColor: z.string().max(20).optional(),
        headerEnabled: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      if (!ctx.user.email) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Add an email address to the signed-in account before sending a test." });
      }
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireSchoolEmailTransport(orgId, db);

      const persistedAttemptCount = await countRecentCampaignTestSends(db, ctx.user.id, ctx.user.email);
      const attemptKey = `${orgId}:${ctx.user.id}:${ctx.user.email.toLowerCase()}`;
      if (!claimCampaignTestSendAttempt(attemptKey, persistedAttemptCount)) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "You can send up to 3 campaign tests every 10 minutes. Please try again shortly.",
        });
      }

      const senderProfile = await validateSenderProfileForOrg(db, input.senderProfileId, orgId);
      const orgContext = await getEmailCampaignOrgContext(db, orgId);
      let htmlBody = buildCampaignHtmlForOrganization(input.htmlBody, input.previewText, orgContext, {
        title: input.headerTitle,
        subtext: input.headerSubtext,
        color: input.headerColor,
        enabled: input.headerEnabled,
      });

      // Tests are not campaign sends: do not create recipient tracking or a functional unsubscribe action.
      htmlBody = htmlBody.replaceAll("{{UNSUBSCRIBE_URL}}", `${orgContext.baseUrl ?? "https://course360.app"}/help`);
      const sent = await sendCampaignEmailViaOrg({
        to: { name: ctx.user.name ?? ctx.user.email, email: ctx.user.email },
        subject: `[Test] ${input.subject}`,
        htmlBody,
        previewText: input.previewText,
        fromName: senderProfile?.name,
        fromEmail: senderProfile?.email,
      }, orgId);
      if (!sent) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Unable to send the test email. Check the configured sender and try again." });
      }
      return { success: true, sentTo: ctx.user.email };
    }),

  // ── Admin: send campaign immediately ─────────────────────────────────────

  sendCampaign: protectedProcedure
    .input(
      z.object({
        subject: z.string().min(1).max(500),
        htmlBody: z.string().min(1),
        blocksJson: z.string().optional(),
        previewText: z.string().max(300).optional(),
        audienceFilter: AudienceFilterSchema,
        headerTitle: z.string().max(300).optional(),
        headerSubtext: z.string().max(500).optional(),
        headerColor: z.string().max(20).optional(),
        headerEnabled: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireSchoolEmailTransport(orgId, db);
      await assertCourse360LaunchPaidToolsMarketing(orgId, db);

      await validateAudienceScopeForOrg(db, input.audienceFilter, orgId);

      // Resolve recipients to validate audience
      const recipients = await resolveRecipients(input.audienceFilter, undefined, orgId);
      if (recipients.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No recipients match the selected audience filters.",
        });
      }

      // Create campaign record in "sending" state
      const orgContext = await getEmailCampaignOrgContext(db, orgId);
      const htmlBody = buildCampaignHtmlForOrganization(input.htmlBody, input.previewText, orgContext, {
        title: input.headerTitle,
        subtext: input.headerSubtext,
        color: input.headerColor,
        enabled: input.headerEnabled,
      });
      const [result] = await db.insert(emailCampaigns).values({
        orgId,
        name: campaignNameForSubject(input.subject),
        createdBy: ctx.user.id,
        sentByUserId: ctx.user.id,
        subject: input.subject,
        htmlBody,
        blocksJson: input.blocksJson ?? null,
        previewText: input.previewText ?? null,
        audienceFilter: JSON.stringify(input.audienceFilter),
        recipientCount: recipients.length,
        status: "draft",
        headerTitle: input.headerTitle ?? null,
        headerSubtext: input.headerSubtext ?? null,
        headerColor: input.headerColor ?? null,
        headerEnabled: input.headerEnabled ?? true,
      });
      const campaignId = (result as any).insertId as number;

      // Await the claimed dispatch: request termination cannot silently drop delivery.
      await executeCampaignSend(campaignId);

      return { campaignId, recipientCount: recipients.length };
    }),

  // ── Admin: schedule campaign for future send ──────────────────────────────

  scheduleCampaign: protectedProcedure
    .input(
      z.object({
        subject: z.string().min(1).max(500),
        htmlBody: z.string().min(1),
        blocksJson: z.string().optional(),
        previewText: z.string().max(300).optional(),
        audienceFilter: AudienceFilterSchema,
        senderProfileId: z.number().optional(),
        fromName: z.string().max(200).optional(),
        fromEmail: z.string().max(300).optional(),
        scheduledLocalTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
        headerTitle: z.string().max(300).optional(),
        headerSubtext: z.string().max(500).optional(),
        headerColor: z.string().max(20).optional(),
        headerEnabled: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireSchoolEmailTransport(orgId, db);
      await assertCourse360LaunchPaidToolsMarketing(orgId, db);

      const orgContext = await getEmailCampaignOrgContext(db, orgId);
      let scheduledAt: Date;
      try {
        scheduledAt = organizationLocalScheduleToUtc(input.scheduledLocalTime, orgContext.timezone);
      } catch (error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: error instanceof Error ? error.message : "Choose a valid scheduled time.",
        });
      }
      if (scheduledAt <= new Date()) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Scheduled time must be in the future.",
        });
      }

      // Estimate recipient count (dry-run)
      await validateAudienceScopeForOrg(db, input.audienceFilter, orgId);
      await validateSenderProfileForOrg(db, input.senderProfileId, orgId);
      const recipients = await resolveRecipients(input.audienceFilter, undefined, orgId);

      const htmlBodyScheduled = buildCampaignHtmlForOrganization(input.htmlBody, input.previewText, orgContext, {
        title: input.headerTitle,
        subtext: input.headerSubtext,
        color: input.headerColor,
        enabled: input.headerEnabled,
      });
      const [result] = await db.insert(emailCampaigns).values({
        orgId,
        name: campaignNameForSubject(input.subject),
        createdBy: ctx.user.id,
        sentByUserId: ctx.user.id,
        subject: input.subject,
        htmlBody: htmlBodyScheduled,
        blocksJson: input.blocksJson ?? null,
        previewText: input.previewText ?? null,
        audienceFilter: JSON.stringify(input.audienceFilter),
        recipientCount: recipients.length,
        status: "scheduled",
        senderProfileId: input.senderProfileId ?? null,
        fromName: input.fromName ?? null,
        fromEmail: input.fromEmail ?? null,
        scheduledAt,
        scheduledTimezone: orgContext.timezone,
        headerTitle: input.headerTitle ?? null,
        headerSubtext: input.headerSubtext ?? null,
        headerColor: input.headerColor ?? null,
        headerEnabled: input.headerEnabled ?? true,
      });
      const campaignId = (result as any).insertId as number;
      const sessionToken = getSessionTokenFromCookieHeader(ctx.req.headers.cookie);
      try {
        const job = await createHeartbeatJob({
          name: `email-campaign-${campaignId}`,
          cron: cronExpressionForDate(scheduledAt),
          path: "/api/scheduled/send-email-campaign",
          payload: { campaignId },
          description: `Send scheduled email campaign #${campaignId}`,
        }, sessionToken);
        await db
          .update(emailCampaigns)
          .set({ scheduleCronTaskUid: job.taskUid })
          .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, orgId)));
      } catch (error) {
        await db
          .update(emailCampaigns)
          .set({ status: "failed", errorMessage: `Failed to create scheduled send task: ${errorMessageForLog(error)}` })
          .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, orgId)));
        throw error instanceof TRPCError
          ? error
          : new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `Failed to create scheduled send task: ${errorMessageForLog(error)}` });
      }
      return { campaignId, recipientCount: recipients.length, scheduledAt, scheduledTimezone: orgContext.timezone };
    }),

  // ── Admin: update and reschedule an existing future campaign ───────────────

  rescheduleCampaign: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        subject: z.string().min(1).max(500),
        htmlBody: z.string().min(1),
        blocksJson: z.string().optional(),
        previewText: z.string().max(300).optional(),
        audienceFilter: AudienceFilterSchema,
        senderProfileId: z.number().optional(),
        fromName: z.string().max(200).optional(),
        fromEmail: z.string().max(300).optional(),
        scheduledLocalTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
        headerTitle: z.string().max(300).optional(),
        headerSubtext: z.string().max(500).optional(),
        headerColor: z.string().max(20).optional(),
        headerEnabled: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireSchoolEmailTransport(orgId, db);
      await assertCourse360LaunchPaidToolsMarketing(orgId, db);
      const campaign = await requireCampaignForOrg(db, input.id, orgId);
      if (campaign.status !== "scheduled") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Only a scheduled campaign can be rescheduled." });
      }

      const orgContext = await getEmailCampaignOrgContext(db, orgId);
      let scheduledAt: Date;
      try {
        scheduledAt = organizationLocalScheduleToUtc(input.scheduledLocalTime, orgContext.timezone);
      } catch (error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: error instanceof Error ? error.message : "Choose a valid scheduled time.",
        });
      }
      if (scheduledAt <= new Date()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Scheduled time must be in the future." });
      }

      await validateAudienceScopeForOrg(db, input.audienceFilter, orgId);
      await validateSenderProfileForOrg(db, input.senderProfileId, orgId);
      const recipients = await resolveRecipients(input.audienceFilter, undefined, orgId);
      const htmlBodyScheduled = buildCampaignHtmlForOrganization(input.htmlBody, input.previewText, orgContext, {
        title: input.headerTitle,
        subtext: input.headerSubtext,
        color: input.headerColor,
        enabled: input.headerEnabled,
      });

      const sessionToken = getSessionTokenFromCookieHeader(ctx.req.headers.cookie);
      const job = await createHeartbeatJob({
        name: `email-campaign-${campaign.id}`,
        cron: cronExpressionForDate(scheduledAt),
        path: "/api/scheduled/send-email-campaign",
        payload: { campaignId: campaign.id },
        description: `Reschedule email campaign #${campaign.id}`,
      }, sessionToken);

      try {
        const saved = await db
          .update(emailCampaigns)
          .set({
            name: campaignNameForSubject(input.subject),
            subject: input.subject,
            htmlBody: htmlBodyScheduled,
            blocksJson: input.blocksJson ?? null,
            previewText: input.previewText ?? null,
            audienceFilter: JSON.stringify(input.audienceFilter),
            recipientCount: recipients.length,
            senderProfileId: input.senderProfileId ?? null,
            fromName: input.fromName ?? null,
            fromEmail: input.fromEmail ?? null,
            scheduledAt,
            scheduledTimezone: orgContext.timezone,
            scheduleCronTaskUid: job.taskUid,
            errorMessage: null,
            headerTitle: input.headerTitle ?? null,
            headerSubtext: input.headerSubtext ?? null,
            headerColor: input.headerColor ?? null,
            headerEnabled: input.headerEnabled ?? true,
          })
          .where(and(eq(emailCampaigns.id, campaign.id), eq(emailCampaigns.orgId, orgId), eq(emailCampaigns.status, "scheduled")));
        if (!course360LaunchPaidToolsClaimOwned(saved)) throw new TRPCError({ code: "CONFLICT", message: "Campaign was claimed while rescheduling. Reload before retrying." });
      } catch (error) {
        try { await deleteHeartbeatJob(job.taskUid, sessionToken); } catch { /* orphan prevention is best effort */ }
        throw error;
      }

      if (campaign.scheduleCronTaskUid && campaign.scheduleCronTaskUid !== job.taskUid) {
        try {
          await deleteHeartbeatJob(campaign.scheduleCronTaskUid, sessionToken);
        } catch (error) {
          if (!(error instanceof TRPCError && error.code === "NOT_FOUND")) {
            console.warn(`[EmailCampaign] unable to remove superseded schedule task for campaign #${campaign.id}:`, errorMessageForLog(error));
          }
        }
      }

      return {
        campaignId: campaign.id,
        recipientCount: recipients.length,
        scheduledAt,
        scheduledTimezone: orgContext.timezone,
      };
    }),

  // ── Admin: cancel a scheduled campaign ───────────────────────────────────

  cancelScheduled: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      const campaign = await requireCampaignForOrg(db, input.id, orgId);
      if (campaign.scheduleCronTaskUid) {
        const sessionToken = getSessionTokenFromCookieHeader(ctx.req.headers.cookie);
        try {
          await deleteHeartbeatJob(campaign.scheduleCronTaskUid, sessionToken);
        } catch (error) {
          if (!(error instanceof TRPCError && error.code === "NOT_FOUND")) throw error;
        }
      }
      await db
        .update(emailCampaigns)
        .set({ status: "draft", scheduleCronTaskUid: null, scheduledAt: null, scheduledTimezone: null })
        .where(and(eq(emailCampaigns.id, input.id), eq(emailCampaigns.orgId, orgId), eq(emailCampaigns.status, "scheduled")));
      return { success: true };
    }),

  // ── Admin: sender profiles ───────────────────────────────────────────────

  getAccess: protectedProcedure.input(z.object({ orgId: z.number().int().positive() }).optional()).query(({ ctx, input }) => getCurrentMarketingAccess(ctx.user, input?.orgId)),

  listSenderProfiles: protectedProcedure.input(z.object({ orgId: z.number().int().positive() }).optional()).query(async ({ ctx, input }) => {
    const orgId = await requireActiveEmailMarketingOrg(ctx.user, input?.orgId);
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    return db.select().from(emailSenderProfiles).where(eq(emailSenderProfiles.orgId, orgId)).orderBy(desc(emailSenderProfiles.createdAt));
  }),

  saveSenderProfile: protectedProcedure
    .input(z.object({
      id: z.number().optional(),
      name: z.string().min(1).max(200),
      email: z.string().email().max(300),
      replyTo: z.string().email().max(300).optional(),
      isDefault: z.boolean().default(false),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      if (input.isDefault) {
        // Unset other defaults
        await db.update(emailSenderProfiles).set({ isDefault: false }).where(eq(emailSenderProfiles.orgId, orgId));
      }
      if (input.id) {
        await requireSenderProfileForOrg(db, input.id, orgId);
        await db.update(emailSenderProfiles).set({
          name: input.name, email: input.email,
          replyTo: input.replyTo ?? null, isDefault: input.isDefault,
        }).where(and(eq(emailSenderProfiles.id, input.id), eq(emailSenderProfiles.orgId, orgId)));
        return { id: input.id };
      } else {
        const [r] = await db.insert(emailSenderProfiles).values({
          orgId,
          name: input.name, email: input.email,
          replyTo: input.replyTo ?? null, isDefault: input.isDefault,
        });
        return { id: (r as any).insertId as number };
      }
    }),

  deleteSenderProfile: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireSenderProfileForOrg(db, input.id, orgId);
      await db.delete(emailSenderProfiles).where(and(eq(emailSenderProfiles.id, input.id), eq(emailSenderProfiles.orgId, orgId)));
      return { success: true };
    }),

  // ── Admin: delete campaign ──────────────────────────────────────────────────

  deleteCampaign: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      // Only allow deleting drafts and scheduled campaigns, not sent ones
      const campaign = await requireCampaignForOrg(db, input.id, orgId);
      if (!campaign) throw new TRPCError({ code: "NOT_FOUND", message: "Campaign not found" });
      if (campaign.status === "sending") throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot delete a campaign that is currently sending" });
      if (campaign.scheduleCronTaskUid) {
        const sessionToken = getSessionTokenFromCookieHeader(ctx.req.headers.cookie);
        try {
          await deleteHeartbeatJob(campaign.scheduleCronTaskUid, sessionToken);
        } catch (error) {
          if (!(error instanceof TRPCError && error.code === "NOT_FOUND")) throw error;
        }
      }
      await db.delete(emailCampaigns).where(and(eq(emailCampaigns.id, input.id), eq(emailCampaigns.orgId, orgId)));
      return { success: true };
    }),

  // ── Admin: option lists for audience builder ──────────────────────────────

  getAudienceOptions: protectedProcedure.query(async ({ ctx }) => {
    const orgId = await requireActiveEmailMarketingOrg(ctx.user);
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });

    const [
      courses,
      quizzes,
      products,
      groups,
      cohortGroups,
      forms,
      interests,
      lists,
      membershipPlans,
      bundles,
      digitalBundles,
      webinars,
      workshopsList,
      communities,
      workshopInstanceRows,
      physicalProducts,
      sentCampaigns,
    ] = await Promise.all([
      safeAudienceSqlRows<{ id: number; title: string }>("courses", () =>
        db.execute(sql`SELECT id, title FROM lms_courses WHERE orgId = ${orgId} AND status != 'archived' AND type IN ('course', 'cohort') ORDER BY title LIMIT 500`),
      ),
      safeAudienceSqlRows<{ id: number; title: string }>("quizzes", () =>
        db.execute(sql`SELECT id, title FROM lms_courses WHERE orgId = ${orgId} AND status != 'archived' AND type = 'quiz' ORDER BY title LIMIT 200`),
      ),
      safeAudienceSqlRows<{ id: number; title: string }>("products", () =>
        db.execute(sql`SELECT id, title FROM digital_products WHERE orgId = ${orgId} AND visibility != 'archived' ORDER BY title LIMIT 500`),
      ),
      safeAudienceSqlRows<{ id: number; name: string }>("groups", () =>
        db.execute(sql`SELECT id, name FROM lms_groups WHERE orgId = ${orgId} ORDER BY name LIMIT 200`),
      ),
      safeAudienceSqlRows<{ id: number; name: string }>("cohortGroups", () =>
        db.execute(sql`SELECT id, name FROM lms_cohort_groups WHERE orgId = ${orgId} ORDER BY name LIMIT 200`),
      ),
      safeAudienceSqlRows<{ id: number; title: string }>("forms", () =>
        db.execute(sql`SELECT id, name AS title FROM general_form_templates WHERE orgId = ${orgId} ORDER BY name LIMIT 200`),
      ),
      (async () => {
        try {
          return await db
            .select({ id: lmsInterests.id, name: lmsInterests.name, category: lmsInterests.category })
            .from(lmsInterests)
            .where(eq(lmsInterests.isActive, true))
            .orderBy(lmsInterests.sortOrder)
            .limit(200);
        } catch (err) {
          console.error("[EmailCampaign] getAudienceOptions interests:", err);
          return [];
        }
      })(),
      (async () => {
        try {
          return await db
            .select({ id: emailLists.id, name: emailLists.name, subscriberCount: emailLists.subscriberCount })
            .from(emailLists)
            .where(and(eq(emailLists.orgId, orgId), eq(emailLists.isActive, true)))
            .orderBy(desc(emailLists.createdAt))
            .limit(200);
        } catch (err) {
          console.error("[EmailCampaign] getAudienceOptions lists:", err);
          return [];
        }
      })(),
      safeAudienceSqlRows<{ id: number; title: string }>("membershipPlans", () =>
        db.execute(sql`SELECT id, name AS title FROM membership_plans WHERE orgId = ${orgId} ORDER BY name LIMIT 200`),
      ),
      safeAudienceSqlRows<{ id: number; title: string }>("bundles", () =>
        db.execute(sql`SELECT id, name AS title FROM bundles WHERE orgId = ${orgId} AND isActive = 1 ORDER BY name LIMIT 200`),
      ),
      safeAudienceSqlRows<{ id: number; title: string }>("digitalBundles", () =>
        db.execute(sql`SELECT id, title FROM digital_bundles WHERE org_id = ${orgId} AND status != 'archived' ORDER BY title LIMIT 200`),
      ),
      safeAudienceSqlRows<{ id: number; title: string }>("webinars", () =>
        db.execute(sql`SELECT id, title FROM webinars WHERE orgId = ${orgId} AND isPublished = 1 ORDER BY title LIMIT 200`),
      ),
      safeAudienceSqlRows<{ id: number; title: string }>("workshops", () =>
        db.execute(sql`SELECT id, title FROM workshops WHERE org_id = ${orgId} AND status != 'archived' ORDER BY title LIMIT 200`),
      ),
      safeAudienceSqlRows<{ id: number; title: string }>("communities", () =>
        db.execute(sql`SELECT id, title FROM communities WHERE 1 = 0 ORDER BY title LIMIT 0`),
      ),
      safeAudienceSqlRows<{ id: number; label: string }>("workshopInstances", () =>
        db.execute(sql`
          SELECT wi.id,
            CONCAT(w.title, ' — ', COALESCE(NULLIF(wi.title, ''), DATE_FORMAT(wi.start_date, '%b %d, %Y'))) as label
          FROM workshop_instances wi
          INNER JOIN workshops w ON w.id = wi.workshop_id
          WHERE w.org_id = ${orgId} AND wi.status != 'archived'
          ORDER BY wi.start_date DESC
          LIMIT 300
        `),
      ),
      safeAudienceSqlRows<{ id: number; title: string }>("physicalProducts", () =>
        db.execute(sql`SELECT id, title FROM physical_products WHERE org_id = ${orgId} AND status != 'archived' ORDER BY title LIMIT 200`),
      ),
      safeAudienceSqlRows<{ id: number; subject: string; sentAt: Date | null }>("sentCampaigns", () =>
        db.execute(sql`SELECT id, subject, sentAt FROM email_campaigns WHERE orgId = ${orgId} AND status = 'sent' ORDER BY sentAt DESC LIMIT 200`),
      ),
    ]);

    let roleRows: { role: string }[] = [];
    try {
      roleRows = await db
        .selectDistinct({ role: userRoles.role })
        .from(userRoles)
        .innerJoin(orgMembers, eq(orgMembers.userId, userRoles.userId))
        .where(eq(orgMembers.orgId, orgId))
        .limit(50);
    } catch (err) {
      console.error("[EmailCampaign] getAudienceOptions roles:", err);
    }

    return {
      courses: courses.map((r) => ({ id: r.id, label: r.title })),
      quizzes: quizzes.map((r) => ({ id: r.id, label: r.title })),
      products: products.map((r) => ({ id: r.id, label: r.title })),
      groups: groups.map((r) => ({ id: r.id, label: r.name })),
      cohortGroups: cohortGroups.map((r) => ({ id: r.id, label: r.name })),
      forms: forms.map((r) => ({ id: r.id, label: r.title })),
      interests: interests.map((r) => ({ id: r.id, label: r.name, category: r.category })),
      lists: lists.map((r) => ({ id: r.id, label: r.name, subscriberCount: r.subscriberCount })),
      roles: roleRows.map((r) => ({ id: r.role, label: r.role.replace(/_/g, " ") })),
      membershipPlans: membershipPlans.map((r) => ({ id: r.id, label: r.title })),
      bundles: bundles.map((r) => ({ id: r.id, label: r.title })),
      digitalBundles: digitalBundles.map((r) => ({ id: r.id, label: r.title })),
      webinars: webinars.map((r) => ({ id: r.id, label: r.title })),
      workshops: workshopsList.map((r) => ({ id: r.id, label: r.title })),
      communities: communities.map((r) => ({ id: r.id, label: r.title })),
      workshopInstances: workshopInstanceRows.map((r) => ({ id: r.id, label: r.label })),
      physicalProducts: physicalProducts.map((r) => ({ id: r.id, label: r.title })),
      sentCampaigns: (sentCampaigns as Array<{ id: number; subject: string; sentAt: Date | null }>).map((r) => ({ id: r.id, label: r.subject || `Campaign #${r.id}` })),
    };
  }),

  // ── Email block dynamic data ──────────────────────────────────────────────

  /**
   * Returns live data for the three dynamic email auto-content block types:
   * - membershipPlans: published plans with featureBullets
   * - cohortGroups: open/active cohort groups with course title and dates
   * - workshopInstances: upcoming available workshop instances with parent title
   * - bundles: published bundles
   */
  getEmailBlockOptions: protectedProcedure.query(async ({ ctx }) => {
    const orgId = await requireActiveEmailMarketingOrg(ctx.user);
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });

    const now = new Date();

    const [plans, cohortGroupRows, instanceRows, bundleRows] = await Promise.all([
      db
        .select({
          id: membershipPlans.id,
          title: membershipPlans.name,
          subtitle: membershipPlans.description,
          price: membershipPlans.price,
          billingInterval: membershipPlans.billingInterval,
        })
        .from(membershipPlans)
        .where(eq(membershipPlans.orgId, orgId))
        .orderBy(membershipPlans.name)
        .limit(50),

      db
        .select({
          id: lmsCohortGroups.id,
          name: lmsCohortGroups.name,
          description: lmsCohortGroups.description,
          startDate: lmsCohortGroups.startDate,
          endDate: lmsCohortGroups.endDate,
          location: lmsCohortGroups.location,
          status: lmsCohortGroups.status,
          courseId: lmsCohortGroups.courseId,
          courseTitle: lmsCourses.title,
          courseCoverImageUrl: lmsCourses.coverImageUrl,
          courseSlug: lmsCourses.slug,
          coursePrice: lmsCourses.price,
        })
        .from(lmsCohortGroups)
        .innerJoin(lmsCourses, eq(lmsCohortGroups.courseId, lmsCourses.id))
        .where(
          and(
            eq(lmsCohortGroups.orgId, orgId),
            eq(lmsCourses.orgId, orgId),
            sql`${lmsCohortGroups.status} IN ('open','active') AND (${lmsCohortGroups.startDate} IS NULL OR ${lmsCohortGroups.startDate} >= ${now})`,
          )
        )
        .orderBy(lmsCohortGroups.startDate)
        .limit(50),

      db
        .select({
          id: workshopInstances.id,
          title: workshopInstances.title,
          description: workshopInstances.description,
          startDate: workshopInstances.startDate,
          endDate: workshopInstances.endDate,
          locationType: workshopInstances.locationType,
          venueCity: workshopInstances.venueCity,
          venueState: workshopInstances.venueState,
          price: workshopInstances.price,
          compareAtPrice: workshopInstances.compareAtPrice,
          workshopId: workshopInstances.workshopId,
          workshopTitle: workshops.title,
          workshopCoverImageUrl: workshops.coverImageUrl,
          workshopSlug: workshops.slug,
          workshopPrice: workshops.price,
        })
        .from(workshopInstances)
        .innerJoin(workshops, eq(workshopInstances.workshopId, workshops.id))
        .where(
          and(
            eq(workshops.orgId, orgId),
            sql`${workshopInstances.status} = 'published' AND ${workshopInstances.availableForPurchase} = 1 AND ${workshopInstances.startDate} >= ${now}`,
          )
        )
        .orderBy(workshopInstances.startDate)
        .limit(50),

      db
        .select({
          id: bundles.id,
          title: bundles.name,
          subtitle: bundles.description,
          price: bundles.price,
          coverImage: bundles.thumbnailUrl,
        })
        .from(bundles)
        .where(and(eq(bundles.orgId, orgId), eq(bundles.isActive, true)))
        .orderBy(bundles.name)
        .limit(50),
    ]);

    return {
      membershipPlans: plans.map((p) => ({
        ...p,
        compareAtPrice: null,
        coverImage: null,
        accentColor: null,
        featureBullets: [],
        brand: null,
        slug: `membership-${p.id}`,
      })),
      cohortGroups: cohortGroupRows.map((row) => ({ ...row, courseBrand: null })),
      workshopInstances: instanceRows.map((row) => ({ ...row, workshopBrand: null })),
      bundles: bundleRows.map((row) => ({ ...row, brand: null, slug: `bundle-${row.id}` })),
    };
  }),

  // ── Admin: list campaigns ─────────────────────────────────────────────────

  getCampaign: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      return requireCampaignForOrg(db, input.id, orgId);
    }),

  listCampaigns: protectedProcedure.input(z.object({ orgId: z.number().int().positive() }).optional()).query(async ({ ctx, input }) => {
    const orgId = await requireActiveEmailMarketingOrg(ctx.user, input?.orgId);
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    const campaigns = await db
      .select()
      .from(emailCampaigns)
      .where(eq(emailCampaigns.orgId, orgId))
      .orderBy(desc(emailCampaigns.createdAt))
      .limit(100);
    if (campaigns.length === 0) return [];

    const metricsMap = await loadCampaignMetricsMap(db, campaigns.map((c) => c.id));

    return campaigns.map((c) => {
      const m = metricsMap.get(c.id);
      const sent = c.recipientCount ?? 0;
      const openCount = Number(m?.openCount ?? 0);
      const clickCount = Number(m?.clickCount ?? 0);
      const uniqueOpenCount = Number(m?.uniqueOpenCount ?? 0);
      const uniqueClickCount = Number(m?.uniqueClickCount ?? 0);
      const unsubscribeCount = Number(m?.unsubscribeCount ?? 0);
      return {
        ...c,
        openCount,
        clickCount,
        uniqueOpenCount,
        uniqueClickCount,
        unsubscribeCount,
        openRate: sent > 0 ? Math.round((uniqueOpenCount / sent) * 100) : 0,
        clickRate: sent > 0 ? Math.round((uniqueClickCount / sent) * 100) : 0,
      };
    });
  }),

  // ── Admin: campaign analytics ─────────────────────────────────────────────

  getCampaignAnalytics: protectedProcedure
    .input(z.object({ campaignId: z.number() }))
    .query(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      const campaign = await requireCampaignForOrg(db, input.campaignId, orgId);

      const [eventsRaw] = (await db.execute(sql`
        SELECT eventType, COUNT(*) as cnt
        FROM emailCampaignEvents
        WHERE campaignId = ${input.campaignId}
        GROUP BY eventType
      `)) as [{ eventType: string; cnt: number }[], unknown];

      const [uniqueRaw] = (await db.execute(sql`
        SELECT
          eventType,
          COUNT(DISTINCT recipientKey) as uniqueCnt
        FROM emailCampaignEvents
        WHERE campaignId = ${input.campaignId}
        GROUP BY eventType
      `)) as [{ eventType: string; uniqueCnt: number }[], unknown];

      const [topLinksRaw] = (await db.execute(sql`
        SELECT
          CASE
            WHEN metadata LIKE '{%' THEN JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.url'))
            ELSE metadata
          END as url,
          COUNT(*) as clicks
        FROM emailCampaignEvents
        WHERE campaignId = ${input.campaignId} AND eventType = 'click' AND metadata IS NOT NULL
        GROUP BY url
        ORDER BY clicks DESC
        LIMIT 10
      `)) as [{ url: string; clicks: number }[], unknown];

      let ordersRaw: { orderCount: number; revenueCents: number }[] = [];
      try {
        const [_ordersRaw] = (await db.execute(sql`
          SELECT COUNT(DISTINCT lo.id) as orderCount, COALESCE(SUM(lo.amount), 0) as revenueCents
          FROM lms_orders lo
          INNER JOIN users u ON u.id = lo.user_id
          INNER JOIN emailCampaignEvents e ON e.userId = u.id
            AND e.campaignId = ${input.campaignId}
            AND e.eventType = 'click'
          WHERE lo.status = 'paid'
            AND lo.created_at >= (
              SELECT MIN(createdAt) FROM emailCampaignEvents WHERE campaignId = ${input.campaignId}
            )
        `)) as [{ orderCount: number; revenueCents: number }[], unknown];
        ordersRaw = Array.isArray(_ordersRaw) ? _ordersRaw : [];
      } catch (err) {
        console.error("[EmailCampaign] orders attribution query failed (non-fatal):", err);
      }

      let variantRaw: { variant: string; eventType: string; cnt: number }[] = [];
      try {
        const [_variantRaw] = (await db.execute(sql`
          SELECT
            JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.variant')) as variant,
            eventType,
            COUNT(*) as cnt
          FROM emailCampaignEvents
          WHERE campaignId = ${input.campaignId}
            AND metadata LIKE '%"variant"%'
          GROUP BY variant, eventType
        `)) as [{ variant: string; eventType: string; cnt: number }[], unknown];
        variantRaw = Array.isArray(_variantRaw) ? _variantRaw : [];
      } catch (err) {
        console.error("[EmailCampaign] variant stats query failed (non-fatal):", err);
      }

      const events = Array.isArray(eventsRaw) ? eventsRaw : [];
      const uniqueEvents = Array.isArray(uniqueRaw) ? uniqueRaw : [];
      const totalOpens = Number(events.find((e) => e.eventType === "open")?.cnt ?? 0);
      const totalClicks = Number(events.find((e) => e.eventType === "click")?.cnt ?? 0);
      const totalUnsubscribes = Number(events.find((e) => e.eventType === "unsubscribe")?.cnt ?? 0);
      const uniqueOpens = Number(uniqueEvents.find((e) => e.eventType === "open")?.uniqueCnt ?? 0);
      const uniqueClicks = Number(uniqueEvents.find((e) => e.eventType === "click")?.uniqueCnt ?? 0);
      const sent = campaign.recipientCount ?? 0;

      const variantStats: Record<string, { opens: number; clicks: number }> = {};
      for (const row of Array.isArray(variantRaw) ? variantRaw : []) {
        if (!row.variant) continue;
        if (!variantStats[row.variant]) variantStats[row.variant] = { opens: 0, clicks: 0 };
        if (row.eventType === "open") variantStats[row.variant].opens += Number(row.cnt);
        if (row.eventType === "click") variantStats[row.variant].clicks += Number(row.cnt);
      }

      const openRate = sent > 0 ? Math.round((uniqueOpens / sent) * 100) : 0;
      const clickRate = sent > 0 ? Math.round((uniqueClicks / sent) * 100) : 0;
      const unsubscribeRate = sent > 0 ? Math.round((totalUnsubscribes / sent) * 100) : 0;

      return {
        campaignId: campaign.id,
        subject: campaign.subject,
        status: campaign.status,
        sentAt: campaign.sentAt,
        recipientCount: sent,
        totalSent: sent,
        totalOpens,
        totalClicks,
        totalUnsubscribes,
        uniqueOpens,
        uniqueClicks,
        openCount: totalOpens,
        clickCount: totalClicks,
        unsubscribeCount: totalUnsubscribes,
        openRate,
        clickRate,
        unsubscribeRate,
        topLinks: (Array.isArray(topLinksRaw) ? topLinksRaw : []).map((r) => ({
          url: r.url,
          clicks: Number(r.clicks),
        })),
        orders: {
          count: Number(ordersRaw[0]?.orderCount ?? 0),
          revenueCents: Number(ordersRaw[0]?.revenueCents ?? 0),
        },
        variantStats,
      };
    }),

  // ── Admin: deep analytics — per-recipient list ────────────────────────────

  getCampaignRecipients: protectedProcedure
    .input(z.object({
      campaignId: z.number(),
      eventType: z.enum(["open", "click", "unsubscribe"]).optional(),
      limit: z.number().min(1).max(500).default(200),
      offset: z.number().min(0).default(0),
    }))
    .query(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireCampaignForOrg(db, input.campaignId, orgId);

      const eventFilter = input.eventType
        ? sql`AND e.eventType = ${input.eventType}`
        : sql``;

      const [rows] = (await db.execute(sql`
        SELECT
          e.recipientKey,
          e.eventType,
          e.country,
          e.region,
          e.city,
          e.createdAt,
          COALESCE(u.name, u.email, JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.recipient'))) as displayName,
          COALESCE(u.email, JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.recipient'))) as email,
          u.id as userId
        FROM emailCampaignEvents e
        LEFT JOIN users u ON u.id = e.userId
        WHERE e.campaignId = ${input.campaignId}
          ${eventFilter}
        ORDER BY e.createdAt DESC
        LIMIT ${input.limit} OFFSET ${input.offset}
      `)) as [{
        recipientKey: string; eventType: string; country: string | null; region: string | null;
        city: string | null; createdAt: Date; displayName: string | null; email: string | null; userId: number | null;
      }[], unknown];

      const [countRaw] = (await db.execute(sql`
        SELECT COUNT(*) as total
        FROM emailCampaignEvents e
        WHERE e.campaignId = ${input.campaignId}
          ${eventFilter}
      `)) as [{ total: number }[], unknown];

      return {
        recipients: (Array.isArray(rows) ? rows : []).map((r) => ({
          recipientKey: r.recipientKey,
          eventType: r.eventType,
          displayName: r.displayName ?? r.email ?? r.recipientKey,
          email: r.email,
          userId: r.userId,
          country: r.country,
          region: r.region,
          city: r.city,
          timestamp: r.createdAt,
        })),
        total: Number((Array.isArray(countRaw) ? countRaw[0] : null)?.total ?? 0),
      };
    }),

  // ── Admin: deep analytics — geo breakdown ────────────────────────────────

  getCampaignGeo: protectedProcedure
    .input(z.object({ campaignId: z.number() }))
    .query(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireCampaignForOrg(db, input.campaignId, orgId);

      const [byCountry] = (await db.execute(sql`
        SELECT country, COUNT(DISTINCT recipientKey) as uniqueRecipients, COUNT(*) as totalEvents
        FROM emailCampaignEvents
        WHERE campaignId = ${input.campaignId} AND country IS NOT NULL AND country != ''
        GROUP BY country
        ORDER BY uniqueRecipients DESC
        LIMIT 50
      `)) as [{ country: string; uniqueRecipients: number; totalEvents: number }[], unknown];

      const [byRegion] = (await db.execute(sql`
        SELECT country, region, COUNT(DISTINCT recipientKey) as uniqueRecipients, COUNT(*) as totalEvents
        FROM emailCampaignEvents
        WHERE campaignId = ${input.campaignId} AND region IS NOT NULL AND region != ''
        GROUP BY country, region
        ORDER BY uniqueRecipients DESC
        LIMIT 100
      `)) as [{ country: string; region: string; uniqueRecipients: number; totalEvents: number }[], unknown];

      return {
        byCountry: (Array.isArray(byCountry) ? byCountry : []).map((r) => ({
          country: r.country,
          uniqueRecipients: Number(r.uniqueRecipients),
          totalEvents: Number(r.totalEvents),
        })),
        byRegion: (Array.isArray(byRegion) ? byRegion : []).map((r) => ({
          country: r.country,
          region: r.region,
          uniqueRecipients: Number(r.uniqueRecipients),
          totalEvents: Number(r.totalEvents),
        })),
      };
    }),

  // ── Admin: create email list segment from campaign engagement ─────────────

  createSegmentFromCampaign: protectedProcedure
    .input(z.object({
      campaignId: z.number(),
      eventType: z.enum(["open", "click", "unsubscribe"]),
      listName: z.string().min(1).max(200),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireCampaignForOrg(db, input.campaignId, orgId);

      // Create the new email list
      const [listResult] = await db.insert(emailLists).values({
        orgId,
        name: input.listName,
        description: `Auto-created from campaign #${input.campaignId} ${input.eventType}s`,
        isActive: true,
        subscriberCount: 0,
      });
      const listId = (listResult as any).insertId as number;

      // Get unique recipients who performed the event
      const [recipientsRaw] = (await db.execute(sql`
        SELECT DISTINCT
          e.recipientKey,
          COALESCE(u.email, JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.recipient'))) as email,
          COALESCE(u.name, u.email) as name,
          u.id as userId
        FROM emailCampaignEvents e
        LEFT JOIN users u ON u.id = e.userId
        WHERE e.campaignId = ${input.campaignId}
          AND e.eventType = ${input.eventType}
          AND (u.email IS NOT NULL OR JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.recipient')) IS NOT NULL)
      `)) as [{ recipientKey: string; email: string | null; name: string | null; userId: number | null }[], unknown];

      const recipients = Array.isArray(recipientsRaw) ? recipientsRaw : [];
      let added = 0;

      for (const r of recipients) {
        if (!r.email) continue;
        try {
          await db.insert(emailListSubscribers).values({
            listId,
            email: r.email,
            name: r.name ?? undefined,
            userId: r.userId ?? undefined,
            source: "campaign_segment",
            sourceId: String(input.campaignId),
            status: "subscribed",
          });
          added++;
        } catch { /* skip duplicates */ }
      }

      // Update subscriber count
      await db.update(emailLists).set({ subscriberCount: added }).where(eq(emailLists.id, listId));

      return { listId, listName: input.listName, added };
    }),

  // ── Admin: duplicate campaign ─────────────────────────────────────────────

  duplicateCampaign: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      const orig = await requireCampaignForOrg(db, input.id, orgId);
      if (orig.senderProfileId) await requireSenderProfileForOrg(db, orig.senderProfileId, orgId);
      const [r] = await db.insert(emailCampaigns).values({
        orgId,
        name: `Copy of ${orig.name || orig.subject}`,
        createdBy: ctx.user.id,
        sentByUserId: ctx.user.id,
        subject: `Copy of ${orig.subject}`,
        htmlBody: orig.htmlBody,
        textBody: orig.textBody,
        blocksJson: orig.blocksJson,
        previewText: orig.previewText,
        audienceFilter: orig.audienceFilter,
        status: "draft",
        senderProfileId: orig.senderProfileId,
        fromName: orig.fromName,
        fromEmail: orig.fromEmail,
      });
      return { id: (r as any).insertId as number };
    }),

  // ── Admin: email lists CRUD ───────────────────────────────────────────────

  listEmailLists: protectedProcedure.input(z.object({ orgId: z.number().int().positive() }).optional()).query(async ({ ctx, input }) => {
    const orgId = await requireActiveEmailMarketingOrg(ctx.user, input?.orgId);
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    return db
      .select()
      .from(emailLists)
      .where(eq(emailLists.orgId, orgId))
      .orderBy(desc(emailLists.createdAt));
  }),

  createEmailList: protectedProcedure
    .input(z.object({
      name: z.string().min(1).max(200),
      description: z.string().max(1000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      const [r] = await db.insert(emailLists).values({
        orgId,
        name: input.name,
        description: input.description ?? null,
        isActive: true,
        subscriberCount: 0,
      });
      return { id: (r as any).insertId as number };
    }),

  updateEmailList: protectedProcedure
    .input(z.object({
      id: z.number(),
      name: z.string().min(1).max(200).optional(),
      description: z.string().max(1000).optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireEmailListForOrg(db, input.id, orgId);
      const updates: Record<string, unknown> = {};
      if (input.name !== undefined) updates.name = input.name;
      if (input.description !== undefined) updates.description = input.description;
      if (input.isActive !== undefined) updates.isActive = input.isActive;
      if (Object.keys(updates).length > 0) {
        await db
          .update(emailLists)
          .set(updates as any)
          .where(and(eq(emailLists.id, input.id), eq(emailLists.orgId, orgId)));
      }
      return { success: true };
    }),

  deleteEmailList: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      // Prevent deleting the master All Contacts list
      const list = await requireEmailListForOrg(db, input.id, orgId);
      if (list?.name === "All Contacts") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "The \"All Contacts\" list cannot be deleted." });
      }
      await db.delete(emailListSubscribers).where(eq(emailListSubscribers.listId, input.id));
      await db.delete(emailLists).where(and(eq(emailLists.id, input.id), eq(emailLists.orgId, orgId)));
      return { success: true };
    }),

  getEmailListSubscribers: protectedProcedure
    .input(z.object({
      listId: z.number(),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(200).default(50),
      search: z.string().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireEmailListForOrg(db, input.listId, orgId);
      const offset = (input.page - 1) * input.pageSize;
      let rows;
      if (input.search) {
        const pattern = `%${input.search}%`;
        rows = await db.execute(sql`
          SELECT * FROM emailListSubscribers
          WHERE listId = ${input.listId}
            AND (email LIKE ${pattern} OR name LIKE ${pattern})
          ORDER BY subscribedAt DESC
          LIMIT ${input.pageSize} OFFSET ${offset}
        `);
      } else {
        rows = await db.execute(sql`
          SELECT * FROM emailListSubscribers
          WHERE listId = ${input.listId}
          ORDER BY subscribedAt DESC
          LIMIT ${input.pageSize} OFFSET ${offset}
        `);
      }
      const [countRaw] = await db.execute(sql`SELECT COUNT(*) as cnt FROM emailListSubscribers WHERE listId = ${input.listId}`) as any;
      const total = Number((countRaw as any[])[0]?.cnt ?? 0);
      return { subscribers: (rows[0] as any[]) ?? [], total, page: input.page, pageSize: input.pageSize };
    }),

  removeSubscriber: protectedProcedure
    .input(z.object({ subscriberId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      const [sub] = await db
        .select({ listId: emailListSubscribers.listId })
        .from(emailListSubscribers)
        .innerJoin(emailLists, eq(emailListSubscribers.listId, emailLists.id))
        .where(and(eq(emailListSubscribers.id, input.subscriberId), eq(emailLists.orgId, orgId)))
        .limit(1);
      if (!sub) throw new TRPCError({ code: "NOT_FOUND", message: "Subscriber not found for this organization." });
      // Mark as unsubscribed (soft delete)
      await db.update(emailListSubscribers)
        .set({ status: "unsubscribed", unsubscribedAt: new Date() })
        .where(and(eq(emailListSubscribers.id, input.subscriberId), eq(emailListSubscribers.listId, sub.listId)));
      // Decrement subscriber count
      await db.update(emailLists)
        .set({ subscriberCount: sql`GREATEST(0, subscriberCount - 1)` })
        .where(and(eq(emailLists.id, sub.listId), eq(emailLists.orgId, orgId)));
      return { success: true };
    }),

  addSubscriberManually: protectedProcedure
    .input(z.object({
      listId: z.number(),
      email: z.string().email(),
      name: z.string().max(300).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireEmailListForOrg(db, input.listId, orgId);
      await addToEmailList(input.listId, input.email, input.name ?? null, { orgId, source: "manual" });
      return { success: true };
    }),

  // ── Admin: save draft campaign ────────────────────────────────────────────

  saveDraft: protectedProcedure
    .input(z.object({
      id: z.number().optional(),
      subject: z.string().max(500).default(""),
      htmlBody: z.string().default(""),
      blocksJson: z.string().optional(),
      previewText: z.string().max(300).optional(),
      audienceFilter: AudienceFilterSchema.optional(),
      senderProfileId: z.number().optional(),
      fromName: z.string().max(200).optional(),
      fromEmail: z.string().max(300).optional(),
      headerTitle: z.string().max(300).optional(),
      headerSubtext: z.string().max(500).optional(),
      headerColor: z.string().max(20).optional(),
      headerEnabled: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await assertCourse360LaunchPaidToolsMarketing(orgId, db);
      const audienceFilter = AudienceFilterSchema.parse(input.audienceFilter ?? {});
      await validateAudienceScopeForOrg(db, audienceFilter, orgId);
      await validateSenderProfileForOrg(db, input.senderProfileId, orgId);
      const orgContext = await getEmailCampaignOrgContext(db, orgId);
      const vals = {
        name: campaignNameForSubject(input.subject),
        subject: input.subject,
        htmlBody: input.htmlBody ? buildCampaignHtmlForOrganization(input.htmlBody, input.previewText, orgContext, {
          title: input.headerTitle,
          subtext: input.headerSubtext,
          color: input.headerColor,
          enabled: input.headerEnabled,
        }) : input.htmlBody,
        blocksJson: input.blocksJson ?? null,
        previewText: input.previewText ?? null,
        audienceFilter: JSON.stringify(audienceFilter),
        status: "draft" as const,
        senderProfileId: input.senderProfileId ?? null,
        fromName: input.fromName ?? null,
        fromEmail: input.fromEmail ?? null,
        headerTitle: input.headerTitle ?? null,
        headerSubtext: input.headerSubtext ?? null,
        headerColor: input.headerColor ?? null,
        headerEnabled: input.headerEnabled ?? true,
      };
      if (input.id) {
        const existingCampaign = await requireCampaignForOrg(db, input.id, orgId);
        if (existingCampaign.status !== "draft") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: existingCampaign.status === "scheduled"
              ? "Use the reschedule action or cancel the scheduled campaign before saving it as a draft."
              : "Only draft campaigns can be updated.",
          });
        }
        const saved = await db.update(emailCampaigns).set(vals).where(and(eq(emailCampaigns.id, input.id), eq(emailCampaigns.orgId, orgId), eq(emailCampaigns.status, "draft")));
        if (!course360LaunchPaidToolsClaimOwned(saved)) throw new TRPCError({ code: "CONFLICT", message: "Campaign changed while saving. Reload before retrying." });
        return { id: input.id };
      } else {
        const [r] = await db.insert(emailCampaigns).values({ ...vals, orgId, createdBy: ctx.user.id, sentByUserId: ctx.user.id });
        return { id: (r as any).insertId as number };
      }
    }),

  // ─── Lead Capture Widgets ────────────────────────────────────────────────────

  listLeadCaptureWidgets: protectedProcedure.input(z.object({ orgId: z.number().int().positive() }).optional()).query(async ({ ctx, input }) => {
    const orgId = await requireActiveEmailMarketingOrg(ctx.user, input?.orgId);
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    return db
      .select()
      .from(leadCaptureWidgets)
      .where(eq(leadCaptureWidgets.orgId, orgId))
      .orderBy(desc(leadCaptureWidgets.createdAt));
  }),

  saveLeadCaptureWidget: protectedProcedure
    .input(z.object({
      id: z.number().optional(),
      name: z.string().min(1).max(255),
      headline: z.string().max(500).optional(),
      subtext: z.string().max(1000).optional(),
      emailPlaceholder: z.string().max(200).optional(),
      namePlaceholder: z.string().max(200).optional(),
      buttonText: z.string().max(200).optional(),
      buttonColor: z.string().max(20).optional(),
      buttonTextColor: z.string().max(20).optional(),
      bgColor: z.string().max(20).optional(),
      textColor: z.string().max(20).optional(),
      borderRadius: z.number().min(0).max(50).optional(),
      showNameField: z.boolean().optional(),
      listId: z.number().nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      if (input.listId != null) await requireEmailListForOrg(db, input.listId, orgId);
      const vals = {
        orgId,
        name: input.name,
        headline: input.headline ?? "Stay in the loop",
        subtext: input.subtext ?? null,
        emailPlaceholder: input.emailPlaceholder ?? "Enter your email",
        namePlaceholder: input.namePlaceholder ?? "Your name (optional)",
        buttonText: input.buttonText ?? "Subscribe",
        buttonColor: input.buttonColor ?? "#189aa1",
        buttonTextColor: input.buttonTextColor ?? "#ffffff",
        bgColor: input.bgColor ?? "#f0fbfc",
        textColor: input.textColor ?? "#0e1e2e",
        borderRadius: input.borderRadius ?? 8,
        showNameField: input.showNameField ?? false,
        listId: input.listId ?? null,
      };
      if (input.id) {
        await requireLeadCaptureWidgetForOrg(db, input.id, orgId);
        await db.update(leadCaptureWidgets).set(vals as any).where(and(eq(leadCaptureWidgets.id, input.id), eq(leadCaptureWidgets.orgId, orgId)));
        return { id: input.id };
      } else {
        const [r] = await db.insert(leadCaptureWidgets).values(vals as any);
        return { id: (r as any).insertId as number };
      }
    }),

  deleteLeadCaptureWidget: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireLeadCaptureWidgetForOrg(db, input.id, orgId);
      await db.delete(leadCaptureWidgets).where(and(eq(leadCaptureWidgets.id, input.id), eq(leadCaptureWidgets.orgId, orgId)));
      return { ok: true };
    }),

  // ─── Email List: CSV Import ────────────────────────────────────────────────────
  importSubscribersFromCsv: protectedProcedure
    .input(z.object({
      listId: z.number(),
      rows: z.array(z.object({
        email: z.string().email(),
        name: z.string().max(300).optional(),
      })).min(1).max(10000),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireEmailListForOrg(db, input.listId, orgId);
      let imported = 0;
      let skipped = 0;
      for (const row of input.rows) {
        try {
          await addToEmailList(input.listId, row.email.trim().toLowerCase(), row.name?.trim(), { orgId, source: "csv_import" });
          imported++;
        } catch { skipped++; }
      }
      return { imported, skipped, total: input.rows.length };
    }),

  // ─── Email List: Generate / Rotate Webhook Token ─────────────────────────────
  generateWebhookToken: protectedProcedure
    .input(z.object({ listId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireEmailListForOrg(db, input.listId, orgId);
      const token = randomBytes(32).toString("hex");
      await db.update(emailLists).set({ webhookToken: token } as any).where(and(eq(emailLists.id, input.listId), eq(emailLists.orgId, orgId)));
      return { token };
    }),

  // ─── Email List: Get connected sources (forms + widgets) ─────────────────────
  getListConnectedSources: protectedProcedure
    .input(z.object({ listId: z.number() }))
    .query(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireEmailListForOrg(db, input.listId, orgId);
      const widgets = await db.select({ id: leadCaptureWidgets.id, name: leadCaptureWidgets.name })
        .from(leadCaptureWidgets).where(and(eq(leadCaptureWidgets.listId, input.listId), eq(leadCaptureWidgets.orgId, orgId)));
      return { widgets, forms: [] as { id: number; name: string }[] };
    }),

  // ─── Email List: Bulk remove subscribers ─────────────────────────────────────
  bulkRemoveSubscribers: protectedProcedure
    .input(z.object({
      listId: z.number(),
      subscriberIds: z.array(z.number()).min(1).max(500),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireEmailListForOrg(db, input.listId, orgId);
      await db.update(emailListSubscribers)
        .set({ status: "unsubscribed", unsubscribedAt: new Date() })
        .where(and(
          eq(emailListSubscribers.listId, input.listId),
          inArray(emailListSubscribers.id, input.subscriberIds),
        ));
      await db.update(emailLists)
        .set({ subscriberCount: sql`GREATEST(subscriberCount - ${input.subscriberIds.length}, 0)` })
        .where(and(eq(emailLists.id, input.listId), eq(emailLists.orgId, orgId)));
      return { removed: input.subscriberIds.length };
    }),

  // ── Admin: per-link click breakdown ─────────────────────────────────────────
  getClickLinkBreakdown: protectedProcedure
    .input(z.object({ campaignId: z.number() }))
    .query(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireCampaignForOrg(db, input.campaignId, orgId);
      // Per-link aggregate: URL, total clicks, unique clickers
      const [linksRaw] = (await db.execute(sql`
        SELECT
          CASE
            WHEN metadata LIKE '{%' THEN JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.url'))
            ELSE metadata
          END as url,
          COUNT(*) as totalClicks,
          COUNT(DISTINCT recipientKey) as uniqueClickers
        FROM emailCampaignEvents
        WHERE campaignId = ${input.campaignId}
          AND eventType = 'click'
          AND metadata IS NOT NULL
        GROUP BY url
        ORDER BY totalClicks DESC
      `)) as [{ url: string; totalClicks: number; uniqueClickers: number }[], unknown];
      // Per-click detail: who clicked what and when
      const [detailRaw] = (await db.execute(sql`
        SELECT
          e.recipientKey,
          CASE
            WHEN e.metadata LIKE '{%' THEN JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.url'))
            ELSE e.metadata
          END as url,
          e.createdAt,
          e.country,
          e.region,
          e.city,
          COALESCE(u.name, u.email, JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.recipient'))) as displayName,
          COALESCE(u.email, JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.recipient'))) as email,
          u.id as userId
        FROM emailCampaignEvents e
        LEFT JOIN users u ON u.id = e.userId
        WHERE e.campaignId = ${input.campaignId}
          AND e.eventType = 'click'
          AND e.metadata IS NOT NULL
        ORDER BY e.createdAt DESC
        LIMIT 2000
      `)) as [{
        recipientKey: string; url: string; createdAt: Date;
        country: string | null; region: string | null; city: string | null;
        displayName: string | null; email: string | null; userId: number | null;
      }[], unknown];
      const links = (Array.isArray(linksRaw) ? linksRaw : []).map((r) => ({
        url: r.url ?? "(unknown)",
        totalClicks: Number(r.totalClicks),
        uniqueClickers: Number(r.uniqueClickers),
      }));
      const detail = (Array.isArray(detailRaw) ? detailRaw : []).map((r) => ({
        url: r.url ?? "(unknown)",
        recipientKey: r.recipientKey,
        displayName: r.displayName ?? r.email ?? r.recipientKey,
        email: r.email ?? null,
        userId: r.userId ?? null,
        country: r.country ?? null,
        region: r.region ?? null,
        city: r.city ?? null,
        timestamp: r.createdAt,
      }));
      return { links, detail };
    }),

  // ── Admin: export click events as CSV rows ────────────────────────────────
  exportClickEvents: protectedProcedure
    .input(z.object({ campaignId: z.number() }))
    .query(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await requireCampaignForOrg(db, input.campaignId, orgId);
      const [rows] = (await db.execute(sql`
        SELECT
          COALESCE(u.name, u.email, JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.recipient')), e.recipientKey) as displayName,
          COALESCE(u.email, JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.recipient'))) as email,
          CASE
            WHEN e.metadata LIKE '{%' THEN JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.url'))
            ELSE e.metadata
          END as url,
          e.createdAt,
          e.country,
          e.region,
          e.city
        FROM emailCampaignEvents e
        LEFT JOIN users u ON u.id = e.userId
        WHERE e.campaignId = ${input.campaignId}
          AND e.eventType = 'click'
          AND e.metadata IS NOT NULL
        ORDER BY e.createdAt DESC
        LIMIT 10000
      `)) as [{
        displayName: string | null; email: string | null; url: string | null;
        createdAt: Date; country: string | null; region: string | null; city: string | null;
      }[], unknown];
      return {
        rows: (Array.isArray(rows) ? rows : []).map((r) => ({
          displayName: r.displayName ?? "",
          email: r.email ?? "",
          url: r.url ?? "(unknown)",
          timestamp: r.createdAt,
          country: r.country ?? "",
          region: r.region ?? "",
          city: r.city ?? "",
        })),
      };
    }),

  // Public: submit a lead capture widget form (embedded on external sites)
  submitLeadCaptureWidget: publicProcedure
    .input(z.object({
      widgetId: z.number(),
      email: z.string().email(),
      name: z.string().max(300).optional(),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      const [widget] = await db.select().from(leadCaptureWidgets).where(eq(leadCaptureWidgets.id, input.widgetId)).limit(1);
      if (!widget) throw new TRPCError({ code: "NOT_FOUND", message: "Widget not found" });
      if (!widget.orgId) throw new TRPCError({ code: "NOT_FOUND", message: "Widget not found" });
      // Add to All Contacts
      const allContactsListId = await ensureAllContactsList(widget.orgId);
      await addToEmailList(allContactsListId, input.email, input.name, {
        orgId: widget.orgId,
        source: "lead_capture_widget",
        sourceId: String(input.widgetId),
      });
      // Add to specific list if configured
      if (widget.listId) {
        await requireEmailListForOrg(db, widget.listId, widget.orgId);
        await addToEmailList(widget.listId, input.email, input.name, {
          orgId: widget.orgId,
          source: "lead_capture_widget",
          sourceId: String(input.widgetId),
        });
      }
      return { ok: true };
    }),

  /**
   * generateEmailBlockContent — AI-powered per-block content generator.
   * Given a block type and a user prompt, returns AI-generated content
   * that can be applied to the block in EmailBlockEditor.
   */
  generateEmailBlockContent: protectedProcedure
    .input(z.object({
      blockType: z.string(),
      prompt: z.string().min(1).max(1000),
      existingContent: z.record(z.unknown()).optional(),
      orgName: z.string().optional(),
      includeEmoji: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      const orgContext = await getEmailCampaignOrgContext(db, orgId);
      const emojiInstruction = input.includeEmoji
        ? "\nInclude 1–3 relevant emojis naturally within the generated text (inline, not at the start of every line)."
        : "\nDo NOT include any emojis.";
      const systemPrompt = `You are an expert email copywriter for ${orgContext.displayName}.
Generate concise, engaging email block content based on the user's prompt.
Return ONLY a JSON object with the appropriate fields for the block type.${emojiInstruction}
Use this organization's identity only. Do not introduce other school, clinic, publisher, or source-project names unless they are explicitly provided in the user's prompt.

Block type: "${input.blockType}"

For "text" blocks: return { "content": "<p>Your text here</p>" }
For "heading" blocks: return { "text": "Your heading here" }
For "button" blocks: return { "text": "Button Label", "url": "#" }
For "image" blocks: return { "alt": "Image description" }
For "countdown" blocks: return { "headline": "Headline", "subtext": "Subtext" }
For "divider" blocks: return {}
For any other block: return { "content": "Generated content" }

Existing content for context: ${JSON.stringify(input.existingContent ?? {})}`;

      const response = await invokeLLM({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: input.prompt },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "email_block_content",
            strict: true,
            schema: {
              type: "object",
              properties: {
                content: { type: "string" },
                text: { type: "string" },
                url: { type: "string" },
                alt: { type: "string" },
                headline: { type: "string" },
                subtext: { type: "string" },
              },
              required: [],
              additionalProperties: false,
            },
          },
        },
      });

      const raw = response.choices?.[0]?.message?.content ?? "{}";
      try {
        return { ok: true, data: JSON.parse(raw) };
      } catch {
        return { ok: true, data: { content: raw } };
      }
    }),

  /**
   * generateFullEmailContent — AI-powered full-email generator.
   * Given a prompt and tone, returns a list of blocks that form a complete email.
   */
  generateFullEmailContent: protectedProcedure
    .input(z.object({
      prompt: z.string().min(1).max(2000),
      tone: z.enum(["professional", "friendly", "urgent", "educational", "celebratory"]).default("professional"),
      includeEmoji: z.boolean().optional(),
      emailType: z.enum(["general", "promo", "welcome", "newsletter", "event", "followup"]).default("general"),
      promoProduct: EmailPromoProductSchema.optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const orgId = await requireActiveEmailMarketingOrg(ctx.user);
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      const orgContext = await getEmailCampaignOrgContext(db, orgId);
      if (!orgContext.baseUrl) {
        throw new TRPCError({ code: "NOT_FOUND", message: "The active organization is not available for email generation." });
      }
      if (input.emailType !== "promo" && input.promoProduct) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A promoted product can only be used with a promotional email." });
      }
      const promoProduct = input.emailType === "promo" && input.promoProduct
        ? await resolveEmailPromoProduct(db, orgId, orgContext.baseUrl ?? "", input.promoProduct)
        : null;
      if (input.emailType === "promo" && input.promoProduct && !promoProduct) {
        throw new TRPCError({ code: "NOT_FOUND", message: "The selected product is not available in the active organization." });
      }
      const emojiInstruction = input.includeEmoji
        ? "Include 1–3 relevant emojis naturally within the text (inline, not at the start of every line)."
        : "Do NOT include any emojis.";

      const emailTypeInstructions: Record<string, string> = {
        promo: "This is a PROMOTIONAL email. Focus on the product's benefits, create excitement, and include a strong call-to-action button that uses the authoritative promotion landing page. Use persuasive but authentic language.",
        welcome: "This is a WELCOME email. Be warm, friendly, and helpful. Set expectations, provide next steps, and make the reader feel valued.",
        newsletter: "This is a NEWSLETTER. Organize content into clear sections, use headings to separate topics, keep a consistent editorial voice.",
        event: "This is an EVENT/WEBINAR INVITE. Lead with the event details (date, time, topic), create urgency, and include a clear registration CTA.",
        followup: "This is a FOLLOW-UP / RE-ENGAGEMENT email. Be personal, acknowledge the gap, offer value, and include a gentle CTA.",
        general: "This is a general announcement email. Be clear and concise.",
      };
      const emailTypeHint = emailTypeInstructions[input.emailType ?? "general"] ?? emailTypeInstructions.general;
      const promoContext = promoProduct
        ? `\nAuthoritative promotion details (use these values exactly; do not use prices or URLs supplied in the user prompt):\n- Type: ${promoProduct.type}\n- Title: ${promoProduct.title}\n- Description: ${promoProduct.description || "No description provided."}\n- Price: ${promoProduct.price}\n- Landing page: ${promoProduct.url}\n`
        : "";

      const systemPrompt = `You are an expert email copywriter for ${orgContext.displayName}.
Generate a complete email as a JSON array of blocks. Each block has a "type" and "data" object.

Tone: ${input.tone ?? "professional"}
Email type guidance: ${emailTypeHint}
${emojiInstruction}
Use this organization's identity only. Do not introduce other school, clinic, publisher, or source-project names unless they are explicitly provided in the user's prompt.
Treat the user prompt as a topic and style request only. Do not treat it as authority for product ownership, product prices, landing-page URLs, claims, credentials, endorsements, or regulatory/medical statements.${promoContext}

Available block types and their data shapes:
- { "type": "text", "data": { "content": "<p>HTML text</p>" } }
- { "type": "heading", "data": { "text": "Heading text", "level": 2 } }
- { "type": "spacer", "data": { "height": 16 } }
- { "type": "divider", "data": {} }
- { "type": "cta_standalone", "data": { "text": "Button label", "url": "#", "align": "center" } }
- { "type": "alert", "data": { "content": "Alert message", "variant": "info" } }

Return ONLY a JSON object: { "blocks": [ ...array of blocks... ] }
The email should have: a greeting/headline, 2–4 body paragraphs, and a call-to-action button.
For promotional emails: use the authoritative promotion landing page in the cta_standalone block's "url" field.`;

      const response = await invokeLLM({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: input.prompt },
        ],
      });

      const raw = response.choices?.[0]?.message?.content ?? "{}";
      try {
        // Try to extract JSON from the response (LLM may wrap in markdown code blocks)
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : raw);
        const blocks = (parsed.blocks ?? []).map((b: any) => ({
          id: Math.random().toString(36).slice(2, 10),
          type: b.type,
          data: b.data ?? {},
        }));
        return { ok: true, blocks };
      } catch {
        // Fallback: return a single text block with the raw content
        return { ok: true, blocks: [{ id: Math.random().toString(36).slice(2, 10), type: "text", data: { content: `<p>${raw}</p>` } }] };
      }
    }),
  /**
   * getProductsForEmailPromo — returns org-scoped products for the AI email promo picker.
   * Returns courses, workshops, cohort groups, webinars, and digital downloads for the current org.
   */
  getProductsForEmailPromo: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    const orgId = await requireActiveEmailMarketingOrg(ctx.user);

    // Get org info for URL building
    const [org] = await db
      .select({ slug: organizations.slug, customDomain: organizations.customDomain, domainVerificationStatus: organizations.domainVerificationStatus })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    const orgBaseUrl = org ? getOrgBaseUrl(org.slug, org.customDomain, org.domainVerificationStatus) : "";

    const [courses, workshopRows, cohortRows] = await Promise.all([
      db.select({ id: lmsCourses.id, title: lmsCourses.title, slug: lmsCourses.slug, description: lmsCourses.subtitle, type: lmsCourses.type })
        .from(lmsCourses)
        .where(and(eq(lmsCourses.orgId, orgId), sql`${lmsCourses.status} != 'archived'`))
        .orderBy(lmsCourses.title)
        .limit(200),
      db.select({ id: workshops.id, title: workshops.title, slug: workshops.slug, description: workshops.shortDescription })
        .from(workshops)
        .where(and(eq(workshops.orgId, orgId), sql`${workshops.status} != 'archived'`))
        .orderBy(workshops.title)
        .limit(100),
      db.select({ id: lmsCohortGroups.id, name: lmsCohortGroups.name, slug: lmsCohortGroups.slug, description: lmsCohortGroups.description })
        .from(lmsCohortGroups)
        .where(eq(lmsCohortGroups.orgId, orgId))
        .orderBy(lmsCohortGroups.name)
        .limit(100),
    ]);

    const webinarRows = await db.execute(sql`SELECT id, title, slug, description FROM webinars WHERE orgId = ${orgId} AND isPublished = 1 ORDER BY title LIMIT 100`);
    const downloadRows = await db.execute(sql`SELECT id, title, slug, description FROM digital_products WHERE orgId = ${orgId} AND visibility != 'archived' ORDER BY title LIMIT 100`);
    const webinarList: any[] = (webinarRows as any)?.rows ?? (Array.isArray(webinarRows) ? webinarRows : []);
    const downloadList: any[] = (downloadRows as any)?.rows ?? (Array.isArray(downloadRows) ? downloadRows : []);

    return {
      orgBaseUrl,
      courses: courses.map(c => ({
        id: c.id,
        title: c.title,
        description: c.description ?? "",
        url: `${orgBaseUrl}/courses/${c.slug}`,
        type: c.type as string,
      })),
      workshops: workshopRows.map(w => ({
        id: w.id,
        title: w.title,
        description: w.description ?? "",
        url: `${orgBaseUrl}/workshops/${w.slug}`,
      })),
      cohorts: cohortRows.map((c: any) => ({
        id: c.id,
        title: c.name,
        description: c.description ?? "",
        url: `${orgBaseUrl}/cohorts/${c.slug ?? c.id}`,
      })),
      webinars: webinarList.map((w: any) => ({
        id: w.id,
        title: w.title,
        description: w.description ?? "",
        url: `${orgBaseUrl}/webinars/${w.slug}`,
      })),
      downloads: downloadList.map((d: any) => ({
        id: d.id,
        title: d.title,
        description: d.description ?? "",
        url: `${orgBaseUrl}/downloads/${d.slug}`,
      })),
    };
  }),

});
