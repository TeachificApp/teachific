/**
 * lmsRouter — unified LMS tRPC router
 * Exposes all trpc.lms.* procedures consumed by the frontend.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { getDb, getOrgBySlug, getOrgIdForUserWithFallback, createManualUser, addOrgMember, requireOrgAdmin, getOrgMembers, getUserById, getOrgById, getUserByEmail, getOrgMember, updateOrgMemberRole } from "./db";
import { digitalProducts, groupMembers, groups, instructors, lmsCourses, lmsLessons, lmsQuizzes, lmsSections } from "../drizzle/schema";
import { sendEmail, sendOrgEmail, resolveMergeTags, buildUnsubscribeToken } from "./sendgrid";
import { sendEmailViaOrg } from "./_core/email";
import { getOrgBaseUrl } from "./lib/orgUrl";
import { resolvePublicOrganizationScope } from "./lib/publicOrgRequestScope";
import { invokeLLM } from "./_core/llm";
import { storagePut, storagePresignedPut, storagePutStream } from "./storage";
import { scrapeVideoFromUrl, cleanupScrapedVideo } from "./videoScraper";
import { resolveCourseTheme } from "../shared/courseTheme";
import {
  buildFullLessonExpansionPrompt,
  cleanGeneratedLessonContent,
  countGeneratedContentWords,
  fullLessonLengthRequirement,
  requiresFullLessonMinimum,
} from "./lib/aiLessonContent";
import { nanoid } from "nanoid";
import { requireCourse360AppCapability } from "./lib/course360AppCapabilities";
import { isStudioKeyForOrg, inspectStudioRegistration, storeStudioFile } from "./lib/course360StudioStorage";
import { withStudioProcessing, withStudioSource, renderStudioLocal, extractStudioAudio } from "./lib/course360StudioRender";
import { parseStudioTranscript, parseStudioVtt, segmentWords, studioWordSchema, studioSegmentSchema, studioStyleSchema, mergeStudioTranscript, remapStudioTranscript, studioRetainedRanges, serializeStudioCaptions, validateStudioRange } from "./lib/course360StudioTimeline";
import { transcribeStudioSpeech, generateStudioSemanticHighlights } from "./lib/course360StudioIntelligence";

import {
  getCoursesByOrg,
  getCourseById,
  getCourseBySlug,
  createCourse,
  updateCourse,
  deleteCourse,
  reorderCourses,
  getSectionsByCourse,
  getCourseIdBySectionId,
  createSection,
  updateSection,
  deleteSection,
  reorderSections,
  getLessonById,
  createLesson,
  updateLesson,
  deleteLesson,
  reorderLessons,
  getFullCurriculum,
  getPricingByCourse,
  getCourseIdByPricingId,
  createPricing,
  updatePricing,
  deletePricing,
  getEnrollment,
  getEnrollmentIncludingInactive,
  reactivateEnrollment,
  createEnrollment,
  updateEnrollmentProgress,
  getAllLessonProgress,
  upsertLessonProgress,
  getOrgTheme,
  upsertOrgTheme,
  getOrgSubscription,
  getCertificatesByOrg,
  getPagesByOrg,
  getPageById,
  getPageByCourse,
  createPage,
  updatePage,
  deletePage,
  duplicatePage,
  getPublishedPageBySlugForOrg,
  getInstructorsByOrg,
  upsertInstructor,
  updateInstructorById,
  deleteInstructorById,
  getAffiliatesByOrg,
  createAffiliate,
  updateAffiliate,
  deleteAffiliate,
  getCertificatesByUser,
  getCertificateByEnrollment,
  getEnrollmentById,
  createCertificate,
  getWebinarsByOrg,
  getWebinarById,
  getWebinarBySlug,
  getPublishedWebinarBySlugForOrg,
  createWebinar,
  updateWebinar,
  deleteWebinar,
  getWebinarRegistrations,
  getWebinarRegistrationByIdForWebinar,
  createWebinarRegistration,
  updateWebinarRegistration,
  createWebinarSession,
  getWebinarSessionByToken,
  updateWebinarSession,
  getWebinarFunnelSteps,
  upsertWebinarFunnelSteps,
  getWebinarStats,
  getMembersWithEnrollments,
  listEmailCampaigns,
  getEmailCampaignById,
  createEmailCampaign,
  updateEmailCampaign,
  deleteEmailCampaign,
  getEmailCampaignStats,
  getCategoriesByOrg,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  getGroupsByOrg,
  getGroupById,
  createGroup,
  updateGroup,
  deleteGroup,
  getGroupMembers,
  addGroupMember,
  removeGroupMember,
  getDiscussionsByOrg,
  getDiscussionById,
  createDiscussion,
  updateDiscussion,
  deleteDiscussion,
  getRepliesByDiscussion,
  createDiscussionReply,
  getAssignmentsByOrg,
  getAssignmentById,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  getSubmissionsByAssignment,
  getSubmissionById,
  gradeSubmission,
  getCertificateTemplatesByOrg,
  getCertificateTemplateById,
  createCertificateTemplate,
  updateCertificateTemplate,
  deleteCertificateTemplate,
  getLmsCertificateTemplatesByOrg,
  getLmsCertificateTemplateById,
  createLmsCertificateTemplate,
  updateLmsCertificateTemplate,
  deleteLmsCertificateTemplate,
  listIssuedCertificates,
  getRevenuePartnersByOrg,
  getRevenuePartnerById,
  createRevenuePartner,
  updateRevenuePartner,
  deleteRevenuePartner,
  getCouponsByOrg,
  createCoupon,
  updateCoupon,
  getCourseOrdersByOrg,
  getCourseOrderById,
  createCourseOrder,
  updateCourseOrder,
  getCourseOrderStats,
  getMembershipsByOrg,
  getMembershipById,
  getDigitalProduct,
  createMembership,
  updateMembership,
  deleteMembership,
  getMembershipMembers,
  addMembershipMember,
  updateMembershipMember,
  getMembershipIdByMemberRecordId,
  removeMembershipMember,
  getMembershipContentItems,
  addMembershipContent,
  getMembershipIdByContentRecordId,
  removeMembershipContent,
  getMembershipRules,
  addMembershipRule,
  updateMembershipRule,
  getMembershipIdByRuleRecordId,
  removeMembershipRule,
  getBundlesByOrg,
  getBundleById,
  createBundle,
  updateBundle,
  deleteBundle,
  getFlashcardDecksByOrg,
  getFlashcardDeckById,
  createFlashcardDeck,
  updateFlashcardDeck,
  deleteFlashcardDeck,
  getCardsByDeck,
  bulkUpsertCards,
  getNotesByLesson,
  getNotesByCourse,
  createNote,
  updateNote,
  deleteNote,
  getBookmarksByCourse,
  getBookmark,
  createBookmark,
  deleteBookmark,
  getDashboardMetrics,
  getRevenueChartData,
  getRecentActivity,
  getRecentlyEditedCourses,
  getEnrolledCoursesForUser,
  getCourse360LaunchLmsSchoolCourses,
  getLessonsByCourse,
  getLmsAnalyticsByOrg,
  getOrgAnalyticsByGroup,
  getOrgQuizAnalytics,
  getOrgCourseAnalytics,
  insertActivityEvents,
  getActivityEventsByOrg,
  countActivityEventsByOrg,
  getActivityEventsAcrossOrganizations,
  countActivityEventsAcrossOrganizations,
  getActivityMemberList,
  getOrgNotificationSettings,
  updateOrgNotificationSettings,
  getWorkshopsByOrg,
  getWorkshopById,
  getWorkshopBySlug,
  createWorkshop,
  updateWorkshop,
  deleteWorkshop,
  getWorkshopRegistrations,
  getWorkshopRegistrationById,
  createWorkshopRegistration,
  updateWorkshopRegistration,
} from "./lmsDb";
import { getEffectiveSubscriptionPlan } from "../shared/subscriptionEntitlement";
import { downloadsAdminRouter } from "./routers/downloadsRouter";
import { orderBumpsAdminRouter } from "./routers/orderBumpsRouter";
import { emailCampaignsRouter } from "./emailCampaignsRouter";
import { funnelRouter } from "./routers/funnelRouter";
import {
  assertCouponProductTargetsBelongToOrg,
  COUPON_TARGET_CONTENT_TYPES,
  listCouponTargetableProducts,
  parseCouponProductTargets,
  parseCouponTargetContentTypes,
} from "./lib/couponTargeting";

// ─── Helper ──────────────────────────────────────────────────────────────────
async function requireOrgId(userId: number): Promise<number> {
  const user = await getUserById(userId);
  const orgId = await getOrgIdForUserWithFallback(userId, user?.role ?? "member");
  if (!orgId) throw new TRPCError({ code: "FORBIDDEN", message: "No org found for user" });
  return orgId;
}

const ACTIVITY_EVENT_TYPES = [
  "page_view", "page_exit", "session_start", "session_heartbeat", "session_end",
  "video_play", "video_pause", "video_seek", "video_complete", "video_progress",
  "lesson_start", "lesson_complete", "quiz_start", "quiz_submit",
  "download", "link_click", "button_click", "search", "enrollment", "course_complete",
] as const;

const activityEventInput = z.object({
  eventType: z.enum(ACTIVITY_EVENT_TYPES),
  courseId: z.number().int().positive().optional(),
  lessonId: z.number().int().positive().optional(),
  quizId: z.number().int().positive().optional(),
  pageUrl: z.string().max(2048).optional(),
  pageTitle: z.string().max(500).optional(),
  durationMs: z.number().int().min(0).max(86_400_000).optional(),
  videoPositionSec: z.number().min(0).max(86_400).optional(),
  videoDurationSec: z.number().min(0).max(86_400).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  sessionKey: z.string().min(1).max(64).optional(),
  referrer: z.string().max(2048).optional(),
}).strict();

function isPlatformAdministrator(role: string) {
  return role === "site_owner" || role === "site_admin";
}

/**
 * Organization admins are deliberately bound to their selected active
 * organization. Platform administrators may inspect a specific organization,
 * which keeps platform oversight complete without turning an org report into a
 * cross-tenant feed.
 */
async function requireActivityReportOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
) {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (!isPlatformAdministrator(ctx.user.role) && requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Activity reports must use the active organization." });
  }
  const orgId = isPlatformAdministrator(ctx.user.role) && requestedOrgId !== undefined
    ? requestedOrgId
    : activeOrgId;
  await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
  return orgId;
}

/** Resolve only the active organization for browser-originated learner events. */
async function requireActivityWriteOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
) {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Activity events must use the active organization." });
  }
  return activeOrgId;
}

/**
 * Administrative dashboard and analytics views are operational tenant views.
 * Even platform administrators must switch their active organization before
 * reading one school's data; explicit platform-wide reporting uses its own,
 * deliberately labeled procedures.
 */
async function requireLegacyReportingOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before viewing LMS reporting." });
  }
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "LMS reporting must use the active organization." });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

/** Certificate administration is always bound to the caller's active school. */
async function requireLegacyCertificateOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before managing certificates." });
  }
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Certificates must use the active organization." });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

async function assertLegacyCertificateAttributionEntitlement(
  orgId: number,
  showPlatformAttribution?: boolean,
  existingShowPlatformAttribution?: boolean | null,
) {
  // Existing opt-outs stay intact after a downgrade; the gate applies only
  // when an organization attempts to create a new no-attribution template.
  if (showPlatformAttribution !== false || existingShowPlatformAttribution === false) return;
  const subscription = await getOrgSubscription(orgId);
  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status, subscription ?? null);
  if (plan !== "pro" && plan !== "enterprise") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Removing Course360™ platform attribution from certificates is available on Pro and Enterprise plans.",
    });
  }
}

/**
 * Prevent a browser from attaching an activity row to another organization's
 * course, lesson, or quiz. Course context is resolved from trusted rows, not
 * from the browser's claimed tenant identifier.
 */
async function resolveActivityEventContext(
  orgId: number,
  event: z.infer<typeof activityEventInput>,
) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });

  let courseId = event.courseId;
  if (courseId) {
    const [course] = await db.select({ id: lmsCourses.id })
      .from(lmsCourses)
      .where(and(eq(lmsCourses.id, courseId), eq(lmsCourses.orgId, orgId)))
      .limit(1);
    if (!course) throw new TRPCError({ code: "FORBIDDEN", message: "Course activity context is not in the active organization." });
  }

  if (event.lessonId) {
    const [lesson] = await db.select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId })
      .from(lmsLessons)
      .where(eq(lmsLessons.id, event.lessonId))
      .limit(1);
    if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Lesson activity context was not found." });
    const lessonCourseId = lesson.courseId ?? (lesson.sectionId
      ? (await db.select({ courseId: lmsSections.courseId }).from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1))[0]?.courseId
      : undefined);
    if (!lessonCourseId) throw new TRPCError({ code: "FORBIDDEN", message: "Lesson activity context is incomplete." });
    if (courseId && courseId !== lessonCourseId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to the supplied course." });
    }
    const [course] = await db.select({ id: lmsCourses.id })
      .from(lmsCourses)
      .where(and(eq(lmsCourses.id, lessonCourseId), eq(lmsCourses.orgId, orgId)))
      .limit(1);
    if (!course) throw new TRPCError({ code: "FORBIDDEN", message: "Lesson activity context is not in the active organization." });
    courseId = lessonCourseId;
  }

  if (event.quizId) {
    const [quiz] = await db.select({ courseId: lmsQuizzes.courseId })
      .from(lmsQuizzes)
      .where(and(eq(lmsQuizzes.id, event.quizId), eq(lmsQuizzes.orgId, orgId)))
      .limit(1);
    if (!quiz) throw new TRPCError({ code: "FORBIDDEN", message: "Quiz activity context is not in the active organization." });
    if (courseId && courseId !== quiz.courseId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Quiz does not belong to the supplied course." });
    }
    courseId = quiz.courseId;
  }

  return { courseId: courseId ?? null };
}

async function requireActiveBundleOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Switch to the bundle's organization before managing its bundles.",
    });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

async function requireActiveWorkshopOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Switch to the workshop's organization before managing its workshops.",
    });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

async function requireActiveMembershipOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Switch to the membership's organization before managing its memberships.",
    });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

/**
 * Flashcard authoring is an active-school administration surface. A browser may
 * retain an organization id in its query cache while a user switches schools,
 * but that value is only a consistency hint and can never select the tenant.
 */
async function requireActiveFlashcardOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Switch to the flashcard deck's organization before managing its flashcards.",
    });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

/**
 * Categories are an active-school administration surface. The optional orgId
 * retained by older clients is a consistency hint only, never tenant authority.
 */
async function requireActiveLegacyCategoryOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Categories must use the active organization.",
    });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

/**
 * Retained Groups administration follows the same selected-school rule as the
 * modern LMS team tools. A stale browser orgId cannot switch the data tenant.
 */
async function requireActiveLegacyGroupOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const { orgId, isAdmin } = await getActiveLegacyGroupAccess(ctx, requestedOrgId);
  if (!isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You need school administrator access to manage groups.",
    });
  }
  return orgId;
}

async function getActiveLegacyGroupAccess(
  ctx: { user: { id: number; role: string; email?: string } },
  requestedOrgId?: number,
) {
  const orgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== orgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Groups must use the active organization.",
    });
  }
  const membership = await getOrgMember(orgId, ctx.user.id);
  const isAdmin = ["site_owner", "site_admin", "admin"].includes(ctx.user.role)
    || ["org_super_admin", "org_admin", "sub_admin"].includes(membership?.role ?? "");
  const isGroupManager = membership?.role === "group_manager"
    || membership?.memberSubRole === "group_manager";
  if (!isAdmin && !isGroupManager) {
    throw new TRPCError({ code: "FORBIDDEN", message: "You do not have access to this group's organization." });
  }
  return { orgId, isAdmin };
}

async function requireLegacyGroupInActiveOrg(
  ctx: { user: { id: number; role: string; email?: string } },
  groupId: number,
  requestedOrgId?: number,
) {
  const { orgId, isAdmin } = await getActiveLegacyGroupAccess(ctx, requestedOrgId);
  const group = await getGroupById(groupId);
  if (!group || group.orgId !== orgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Group does not belong to the active organization.",
    });
  }
  const managesGroup = group.managerId === ctx.user.id
    || (!!group.managerEmail && group.managerEmail.toLowerCase() === ctx.user.email?.toLowerCase());
  if (!isAdmin && !managesGroup) {
    throw new TRPCError({ code: "FORBIDDEN", message: "You are not assigned to manage this group." });
  }
  return { orgId, group, isAdmin };
}

async function requireLegacyGroupAdminInActiveOrg(
  ctx: { user: { id: number; role: string; email?: string } },
  groupId: number,
  requestedOrgId?: number,
) {
  const orgId = await requireActiveLegacyGroupOrg(ctx, requestedOrgId);
  const group = await getGroupById(groupId);
  if (!group || group.orgId !== orgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Group does not belong to the active organization.",
    });
  }
  return { orgId, group };
}

/**
 * The retained Media Library has older callers that still include orgId in
 * inputs. Treat that value as a stale-cache consistency hint, never as tenant
 * authority. Existing media remain in place; only cross-school access is
 * rejected.
 */
async function requireActiveLegacyMediaOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const { requireActiveMediaOrganization } = await import("./formsRouter");
  const activeOrgId = await requireActiveMediaOrganization(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Switch to the media library's organization before managing media.",
    });
  }
  return activeOrgId;
}

function normalizeLegacyMediaFolder(folder?: string): string {
  const normalized = (folder ?? "media")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return normalized || "media";
}

function isLegacyMediaStorageKeyForOrg(fileKey: string, orgId: number): boolean {
  // `org-<id>/` is the current legacy media prefix. The other two forms retain
  // compatibility for media created by earlier direct-upload and URL-import
  // flows, without accepting another organization's key.
  // Retain every historical prefix while rejecting path traversal/URL-shaped keys.
  return isStudioKeyForOrg(fileKey, orgId);
}

async function requireLegacyMediaItemInActiveOrg(
  ctx: { user: { id: number; role: string } },
  mediaItemId: number,
  requestedOrgId?: number,
) {
  const orgId = await requireActiveLegacyMediaOrg(ctx, requestedOrgId);
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  const { orgMediaLibrary } = await import("../drizzle/schema");
  const [mediaItem] = await db.select().from(orgMediaLibrary).where(and(
    eq(orgMediaLibrary.id, mediaItemId),
    eq(orgMediaLibrary.orgId, orgId),
  )).limit(1);
  if (!mediaItem) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This media item belongs to another organization." });
  }
  return { db, mediaItem, orgId };
}

/** Expensive Studio work is app-gated; main-library readers/managers remain independent. */
async function requireStudioMediaAccess(ctx: { user: { id: number; role: string } }, orgId: number) {
  const access = await requireCourse360AppCapability(ctx.user.id, "studio", "web");
  if (access.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "The active school changed; reload before processing media." });
  return access;
}

async function renderStudioDerivative(ctx: { user: { id: number; role: string } }, mediaItemId: number,
  options: { startSec?: number; endSec?: number; burnCaptions?: boolean; label?: string }, requestedOrgId?: number) {
  const { db, mediaItem, orgId } = await requireLegacyMediaItemInActiveOrg(ctx, mediaItemId, requestedOrgId);
  const access = await requireStudioMediaAccess(ctx, orgId);
  const transcript = parseStudioTranscript(mediaItem.transcriptJson);
  return withStudioProcessing(signal => withStudioSource(mediaItem.fileKey, signal, async (source, _probe, directory) => {
    const result = await renderStudioLocal(source, directory, transcript, { ...options,
      watermark: access.access.isInTrial && !access.isPaid && !access.hasManualGrant }, signal);
    // Re-evaluate current selected school and entitlement immediately before output writes.
    await requireActiveLegacyMediaOrg(ctx, orgId);
    await requireStudioMediaAccess(ctx, orgId);
    const key = `org-${orgId}/studio-derivatives/${mediaItemId}-${nanoid(16)}.mp4`;
    const stored = await storeStudioFile(key, result.output, "video/mp4", signal);
    let captionsUrl: string | null = null;
    if (result.transcript.words.length) {
      const { writeFile } = await import("node:fs/promises");
      const { join } = await import("node:path");
      const vttPath = join(directory, "derivative.vtt");
      await writeFile(vttPath, serializeStudioCaptions(result.transcript, "vtt"), { mode: 0o600 });
      captionsUrl = (await storeStudioFile(`${key}.vtt`, vttPath, "text/vtt", signal)).url;
    }
    const outputTranscript = { ...result.transcript, studio: { ...result.transcript.studio, sourceMediaItemId: mediaItemId,
      sourceKey: mediaItem.fileKey, outputProbe: result.probe, captionsBaked: options.burnCaptions === true,
      watermark: access.access.isInTrial && !access.isPaid && !access.hasManualGrant } };
    const transcriptJson = JSON.stringify(outputTranscript);
    if (Buffer.byteLength(transcriptJson) > 60_000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "The derivative transcript exceeds the current schema limit; no library row was registered." });
    await requireActiveLegacyMediaOrg(ctx, orgId);
    const { orgMediaLibrary } = await import("../drizzle/schema");
    const [created] = await db.insert(orgMediaLibrary).values({ orgId, uploadedBy: ctx.user.id,
      filename: `${options.label ?? mediaItem.filename.replace(/\.[^.]+$/, "")}-edited.mp4`.slice(0, 500),
      mimeType: "video/mp4", fileSize: result.size, fileKey: stored.key, url: stored.url,
      source: "direct", folderId: mediaItem.folderId, durationSeconds: Math.round(result.probe.duration),
      tags: JSON.stringify(["studio", "derivative", `source:${mediaItemId}`]), captionsUrl, transcriptJson,
    }).$returningId();
    return { url: stored.url, mediaItemId: created.id, mimeType: "video/mp4" as const };
  }));
}

async function generateStudioCaptionsForItem(ctx: { user: { id: number; role: string } }, mediaItemId: number, requestedOrgId?: number) {
  const { db, mediaItem, orgId } = await requireLegacyMediaItemInActiveOrg(ctx, mediaItemId, requestedOrgId);
  await requireStudioMediaAccess(ctx, orgId);
  // Existing persisted transcripts are returned without charging a provider on reopen.
  if (mediaItem.transcriptJson) {
    const transcript = parseStudioTranscript(mediaItem.transcriptJson);
    if (transcript.words.length) return { ok: true, captionsUrl: mediaItem.captionsUrl, ...transcript };
  }
  return withStudioProcessing(signal => withStudioSource(mediaItem.fileKey, signal, async (source, _probe, directory) => {
    const speech = await extractStudioAudio(source, directory, signal);
    const provider = await transcribeStudioSpeech(speech.bytes, speech.duration, signal);
    const original = parseStudioTranscript(mediaItem.transcriptJson);
    const transcript = { ...original, ...provider, studio: { ...original.studio, ...provider.studio, sourceMediaItemId: mediaItemId } };
    const transcriptJson = JSON.stringify(transcript);
    if (Buffer.byteLength(transcriptJson) > 60_000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Transcript exceeds the current schema-safe limit." });
    const { writeFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const path = join(directory, "captions.vtt");
    await writeFile(path, serializeStudioCaptions(transcript, "vtt"), { mode: 0o600 });
    await requireActiveLegacyMediaOrg(ctx, orgId);
    await requireStudioMediaAccess(ctx, orgId);
    const { url: captionsUrl } = await storeStudioFile(`captions/org-${orgId}/${mediaItemId}-${nanoid(8)}.vtt`, path, "text/vtt", signal);
    const { orgMediaLibrary } = await import("../drizzle/schema");
    await db.update(orgMediaLibrary).set({ captionsUrl, transcriptJson }).where(and(eq(orgMediaLibrary.id, mediaItemId), eq(orgMediaLibrary.orgId, orgId)));
    return { ok: true, captionsUrl, ...transcript };
  }));
}

async function requireLegacyMediaFolderInActiveOrg(
  db: any,
  orgId: number,
  folderId?: number | null,
) {
  if (folderId === undefined || folderId === null) return null;
  const { mediaFolders } = await import("../drizzle/schema");
  const [folder] = await db.select().from(mediaFolders).where(and(
    eq(mediaFolders.id, folderId),
    eq(mediaFolders.orgId, orgId),
  )).limit(1);
  if (!folder) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This media folder belongs to another organization." });
  }
  return folder;
}

async function requireLegacyMediaClipInActiveOrg(
  ctx: { user: { id: number; role: string } },
  clipId: number,
  requestedOrgId?: number,
) {
  const orgId = await requireActiveLegacyMediaOrg(ctx, requestedOrgId);
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  const { videoClips } = await import("../drizzle/schema");
  const [clip] = await db.select().from(videoClips).where(and(
    eq(videoClips.id, clipId),
    eq(videoClips.orgId, orgId),
  )).limit(1);
  if (!clip) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This video clip belongs to another organization." });
  }
  return { db, clip, orgId };
}

/** Webinar administration is always bound to the caller's selected school. */
async function requireActiveLegacyWebinarOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Switch to the webinar's organization before managing webinars.",
    });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

async function requireLegacyWebinarInActiveOrg(
  ctx: { user: { id: number; role: string } },
  webinarId: number,
) {
  const orgId = await requireActiveLegacyWebinarOrg(ctx);
  const webinar = await getWebinarById(webinarId);
  if (!webinar) throw new TRPCError({ code: "NOT_FOUND", message: "Webinar not found" });
  if (webinar.orgId !== orgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This webinar belongs to another organization." });
  }
  return { orgId, webinar };
}

const legacyWebinarScheduledAtSchema = z.union([
  z.date(),
  z.number().int().nonnegative(),
  z.string().trim()
    .refine((value) => value === "" || !Number.isNaN(Date.parse(value)), "A valid Webinar date is required.")
    .transform((value) => value === "" ? null : new Date(value)),
]).transform((value) => value instanceof Date || value === null ? value : new Date(value));

const legacyWebinarUpdateDataSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  slug: z.string().trim().min(1).max(255).optional(),
  description: z.string().nullable().optional(),
  type: z.enum(["live", "evergreen"]).optional(),
  videoSource: z.enum(["upload", "youtube", "vimeo", "zoom", "teams", "embed"]).nullable().optional(),
  videoUrl: z.string().max(4096).nullable().optional(),
  videoFileUrl: z.string().max(4096).nullable().optional(),
  videoFileKey: z.string().max(1024).nullable().optional(),
  meetingUrl: z.string().max(4096).nullable().optional(),
  meetingId: z.string().max(128).nullable().optional(),
  scheduledAt: legacyWebinarScheduledAtSchema.nullable().optional(),
  durationMinutes: z.number().int().min(0).max(100_000).optional(),
  timezone: z.string().max(64).nullable().optional(),
  replayDelayMinutes: z.number().int().min(0).max(86_400).optional(),
  aiViewersEnabled: z.boolean().optional(),
  aiViewersMin: z.number().int().min(0).max(1_000_000).optional(),
  aiViewersMax: z.number().int().min(0).max(1_000_000).optional(),
  aiViewersPeakAt: z.number().int().min(0).max(86_400).optional(),
  salesPageBlocksJson: z.unknown().optional(),
  thumbnailUrl: z.string().max(4096).nullable().optional(),
  requireRegistration: z.boolean().optional(),
  registrationFormFields: z.unknown().nullable().optional(),
  postWebinarAction: z.enum(["product", "url", "thankyou", "none"]).optional(),
  postWebinarProductId: z.number().int().positive().nullable().optional(),
  postWebinarUrl: z.string().max(4096).nullable().optional(),
  postWebinarMessage: z.string().nullable().optional(),
  postWebinarDelaySeconds: z.number().int().min(0).max(86_400).optional(),
  linkedCourseId: z.number().int().positive().nullable().optional(),
  // Dollar amounts stay decimal dollars at the application and storage boundary.
  price: z.number().finite().min(0).max(10_000_000).optional(),
  currency: z.string().trim().min(3).max(8).optional(),
  pricingType: z.enum(["free", "one_time", "subscription"]).optional(),
  stripePriceId: z.string().max(255).nullable().optional(),
  stripeProductId: z.string().max(255).nullable().optional(),
  stripePaymentLinkUrl: z.string().max(2048).nullable().optional(),
  isPublished: z.boolean().optional(),
  purchaseTermsAgreement: z.string().max(2048).nullable().optional(),
  purchaseTermsLink1Label: z.string().max(255).nullable().optional(),
  purchaseTermsLink1Url: z.string().max(1024).nullable().optional(),
  purchaseTermsLink2Label: z.string().max(255).nullable().optional(),
  purchaseTermsLink2Url: z.string().max(1024).nullable().optional(),
  enrollmentClosed: z.boolean().optional(),
}).strict();

async function assertLegacyWebinarReferencesBelongToOrg(
  orgId: number,
  data: z.infer<typeof legacyWebinarUpdateDataSchema>,
) {
  if (data.linkedCourseId !== undefined && data.linkedCourseId !== null) {
    const course = await getCourseById(data.linkedCourseId);
    if (!course || course.orgId !== orgId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "The linked course must belong to the active organization." });
    }
  }
  if (data.postWebinarProductId !== undefined && data.postWebinarProductId !== null) {
    const course = await getCourseById(data.postWebinarProductId);
    if (course?.orgId === orgId) return;
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
    const [product] = await db.select({ id: digitalProducts.id }).from(digitalProducts).where(and(
      eq(digitalProducts.id, data.postWebinarProductId),
      eq(digitalProducts.orgId, orgId),
    )).limit(1);
    if (!product) {
      throw new TRPCError({ code: "FORBIDDEN", message: "The post-webinar product must belong to the active organization." });
    }
  }
}

const legacyWebinarUpdateInputSchema = z.union([
  z.object({
    webinarId: z.number().int().positive(),
    data: legacyWebinarUpdateDataSchema,
  }).strict(),
  legacyWebinarUpdateDataSchema.extend({ id: z.number().int().positive() }).strict(),
]).transform((input) => "data" in input
  ? { webinarId: input.webinarId, data: input.data }
  : (() => {
    const { id, ...data } = input;
    return { webinarId: id, data };
  })());

const legacyWebinarDeleteInputSchema = z.union([
  z.object({ webinarId: z.number().int().positive() }).strict(),
  z.object({ id: z.number().int().positive() }).strict(),
]).transform((input) => ({ webinarId: "webinarId" in input ? input.webinarId : input.id }));

const legacyWebinarFunnelStepSchema = z.object({
  stepType: z.enum(["registration", "confirmation", "reminder", "watch", "offer", "thankyou"]),
  title: z.string().max(255).nullable().optional(),
  pageBlocksJson: z.unknown().nullable().optional(),
  emailSubject: z.string().max(255).nullable().optional(),
  emailBody: z.string().nullable().optional(),
  triggerType: z.enum(["immediate", "delay", "scheduled"]).optional(),
  triggerDelayMinutes: z.number().int().min(0).max(525_600).optional(),
  isActive: z.boolean().optional(),
}).strict();

async function requirePublicPublishedLegacyWebinar(
  ctx: { req: any },
  slug: string,
  legacyOrgSlug?: string,
  requestedOrgId?: number,
) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, legacyOrgSlug);
  if (!publicScope) throw new TRPCError({ code: "NOT_FOUND", message: "Webinar not found" });
  if (requestedOrgId !== undefined && requestedOrgId !== publicScope.id) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This webinar must be opened on its organization's website." });
  }
  const webinar = await getPublishedWebinarBySlugForOrg(publicScope.id, slug);
  if (!webinar || webinar.orgId !== publicScope.id) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Webinar not found" });
  }
  return { orgId: publicScope.id, webinar };
}

async function course360LaunchLmsAssertPaidWebinar(db: any, ctx: any, webinar: any) {
  if (Number(webinar.price ?? 0) === 0) return;
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in to the purchasing account to watch this paid webinar." });
  const selectedOrg = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (selectedOrg !== webinar.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select the webinar's school to recover your purchase." });
  const { course360EntitlementSources } = await import("./lib/course360HostedCheckoutTables");
  const sources = await db.select().from(course360EntitlementSources).where(and(eq(course360EntitlementSources.orgId, webinar.orgId), eq(course360EntitlementSources.userId, ctx.user.id), eq(course360EntitlementSources.family, "webinar"), eq(course360EntitlementSources.resourceId, webinar.id), eq(course360EntitlementSources.status, "active")));
  if (!sources.some((source: any) => source.cutoff == null ? !source.subscriptionId : Number.isFinite(new Date(source.cutoff).getTime()) && new Date(source.cutoff).getTime() > Date.now())) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The school owner must verify this existing paid webinar access or complete school Checkout. Registration email alone cannot establish purchase ownership. Your registration is preserved." });
  const { hasCourse360SourceEntitlement } = await import("./lib/course360HostedCheckoutEntitlements");
  if (!await hasCourse360SourceEntitlement(db, { orgId: webinar.orgId, userId: ctx.user.id, family: "webinar", resourceId: webinar.id })) throw new TRPCError({ code: "FORBIDDEN", message: "Verified webinar access is required. Use school Checkout or ask its owner to review your existing registration." });
}
function toPublicLegacyWebinar<T extends Record<string, unknown>>(webinar: T) {
  const {
    videoFileKey: _videoFileKey,
    stripePriceId: _stripePriceId,
    stripeProductId: _stripeProductId,
    stripePaymentLinkUrl: _stripePaymentLinkUrl,
    ...publicWebinar
  } = webinar;
  if (Number(webinar.price ?? 0) > 0) {
    const { videoUrl, videoFileUrl, meetingUrl, meetingId, meetingPassword, embedCode, ...salesOnly } = publicWebinar;
    return { ...salesOnly, requiresPaidAccess: true };
  }
  return publicWebinar;
}

async function requireLegacyMembershipAccess(ctx: { user: { id: number; role: string } }, membershipId: number) {
  const membership = await getMembershipById(membershipId);
  if (!membership) throw new TRPCError({ code: "NOT_FOUND", message: "Membership not found" });
  const activeOrgId = await requireActiveMembershipOrg(ctx);
  if (membership.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This membership belongs to another organization." });
  }
  return membership;
}

const legacyMembershipContentTypeSchema = z.enum(["course", "digital_product", "community", "webinar"]);
const legacyMembershipRuleTriggerSchema = z.enum([
  "course_purchase",
  "product_purchase",
  "webinar_registration",
  "tag_added",
  "manual",
]);
const legacyMembershipActionSchema = z.enum(["add_to_membership", "remove_from_membership"]);
const legacyMembershipMemberStatusSchema = z.enum(["active", "paused", "cancelled", "expired"]);

/**
 * Membership content is a cross-resource reference. Resolve its owner on the
 * server before it can be saved so an administrator cannot grant another
 * school's course, product, or webinar through an otherwise valid membership.
 * Communities predate organization ownership and are intentionally preserved
 * in existing memberships, but cannot be newly linked until their own tenant
 * model is available.
 */
async function assertLegacyMembershipContentTarget(
  orgId: number,
  contentType: z.infer<typeof legacyMembershipContentTypeSchema>,
  contentId: number,
) {
  if (contentType === "community") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Communities cannot be newly added to memberships until they support organization-scoped ownership.",
    });
  }

  const target = contentType === "course"
    ? await getCourseById(contentId)
    : contentType === "digital_product"
      ? await getDigitalProduct(contentId)
      : await getWebinarById(contentId);

  if (!target) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Membership content was not found." });
  }
  if (target.orgId !== orgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Membership content belongs to another organization." });
  }
}

/** Validate a resource-specific membership rule without treating a raw ID as tenant authority. */
async function assertLegacyMembershipRuleTarget(
  orgId: number,
  triggerType: z.infer<typeof legacyMembershipRuleTriggerSchema>,
  triggerEntityId?: number,
) {
  if (triggerType === "tag_added" || triggerType === "manual") {
    if (triggerEntityId !== undefined) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "This membership rule type cannot target a resource." });
    }
    return;
  }
  if (triggerEntityId === undefined) return;

  await assertLegacyMembershipContentTarget(
    orgId,
    triggerType === "course_purchase"
      ? "course"
      : triggerType === "product_purchase"
        ? "digital_product"
        : "webinar",
    triggerEntityId,
  );
}

async function requireLegacyBundleAccess(ctx: { user: { id: number; role: string } }, bundleId: number) {
  const bundle = await getBundleById(bundleId);
  if (!bundle) throw new TRPCError({ code: "NOT_FOUND", message: "Bundle not found" });
  const activeOrgId = await requireActiveBundleOrg(ctx);
  if (bundle.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This bundle belongs to another organization." });
  }
  return bundle;
}

const legacyBundleUpdateSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  description: z.string().max(20_000).nullable().optional(),
  price: z.number().finite().min(0).max(1_000_000).optional(),
  salePrice: z.number().finite().min(0).max(1_000_000).nullable().optional(),
  isActive: z.boolean().optional(),
  enrollmentClosed: z.boolean().optional(),
  thumbnailUrl: z.string().max(4_096).nullable().optional(),
  courseIds: z.array(z.number().int().positive()).max(200).optional(),
}).strict();

/**
 * Legacy Bundle course IDs are content references, never tenant authority. Only
 * validate them when an author intentionally changes the selection so older
 * saved Bundle records remain intact until they are explicitly edited.
 */
async function serializeLegacyBundleCourseIds(orgId: number, courseIds: number[]) {
  const uniqueCourseIds = [...new Set(courseIds)];
  if (uniqueCourseIds.length !== courseIds.length) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "A bundle cannot include the same course more than once." });
  }

  const courses = await Promise.all(uniqueCourseIds.map((courseId) => getCourseById(courseId)));
  if (courses.some((course) => !course || course.orgId !== orgId)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Every selected course must belong to the active organization." });
  }
  return JSON.stringify(uniqueCourseIds);
}

/** Retained Discussion administration stays bound to the selected active school. */
async function requireActiveLegacyDiscussionOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Discussion administration must use the active organization." });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

/** Retained Assignment administration stays bound to the selected active school. */
async function requireActiveLegacyAssignmentOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await requireOrgId(ctx.user.id);
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Assignment administration must use the active organization." });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

async function requireLegacyDiscussionInActiveOrg(
  ctx: { user: { id: number; role: string } },
  discussionId: number,
) {
  const discussion = await getDiscussionById(discussionId);
  if (!discussion) throw new TRPCError({ code: "NOT_FOUND", message: "Discussion not found" });
  const activeOrgId = await requireActiveLegacyDiscussionOrg(ctx);
  if (discussion.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This discussion belongs to another organization." });
  }
  return discussion;
}

async function requireLegacyAssignmentInActiveOrg(
  ctx: { user: { id: number; role: string } },
  assignmentId: number,
) {
  const assignment = await getAssignmentById(assignmentId);
  if (!assignment) throw new TRPCError({ code: "NOT_FOUND", message: "Assignment not found" });
  const activeOrgId = await requireActiveLegacyAssignmentOrg(ctx);
  if (assignment.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This assignment belongs to another organization." });
  }
  return assignment;
}

/**
 * Learner discussion delivery has a deliberately separate access path. It
 * authorizes the server-selected organization plus the course enrollment (or an
 * administrator preview), without turning retained administration endpoints
 * into learner-accessible APIs.
 */
async function requireLegacyLearnerDiscussionCourse(
  ctx: { user: { id: number; role: string } },
  courseId: number,
) {
  return requireLegacyCourseLearnerAccess(ctx, courseId);
}

const legacyDiscussionUpdateSchema = z.object({
  courseId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(500).optional(),
  body: z.string().max(20_000).nullable().optional(),
  isPinned: z.boolean().optional(),
  status: z.enum(["open", "resolved", "closed"]).optional(),
}).strict();

const legacyAssignmentUpdateSchema = z.object({
  courseId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(500).optional(),
  description: z.string().max(20_000).nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  maxScore: z.number().int().min(0).max(1_000_000).nullable().optional(),
  status: z.enum(["draft", "active", "closed"]).optional(),
  allowFileUpload: z.boolean().optional(),
  allowTextSubmission: z.boolean().optional(),
}).strict();

async function assertLegacyDiscussionOrAssignmentCourse(orgId: number, courseId?: number | null) {
  if (courseId === undefined || courseId === null) return;
  const course = await getCourseById(courseId);
  if (!course || course.orgId !== orgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Course must belong to the active organization." });
  }
}

async function requireLegacyFlashcardDeckAccess(ctx: { user: { id: number; role: string } }, deckId: number) {
  const deck = await getFlashcardDeckById(deckId);
  if (!deck) throw new TRPCError({ code: "NOT_FOUND", message: "Flashcard deck not found" });
  const activeOrgId = await requireActiveFlashcardOrg(ctx);
  if (deck.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This flashcard deck belongs to another organization." });
  }
  return deck;
}

/**
 * Legacy course administration callers can retain an organization id in a
 * browser cache. Preserve that input as a consistency hint only: the server's
 * selected active organization is the tenant authority for list and create.
 */
async function requireActiveLegacyCourseAdminOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before managing courses." });
  }
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Course administration must use the active organization." });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

/**
 * Member lists, invitations, imports, and manual enrollments are always bound
 * to the selected school. A supplied orgId is never allowed to choose a tenant.
 */
async function requireActiveLegacyMemberOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before managing members." });
  }
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Member administration must use the active organization." });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

/**
 * Notifications and sales administration are operational school work. Retain
 * optional orgId inputs for existing screens as stale-cache consistency hints,
 * but never allow a browser to select a different organization's data.
 */
async function requireActiveLegacyOperationalOrg(
  ctx: { user: { id: number; role: string } },
  requestedOrgId?: number,
): Promise<number> {
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before managing LMS operational data." });
  }
  if (requestedOrgId !== undefined && requestedOrgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "LMS operational data must use the active organization." });
  }
  await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
  return activeOrgId;
}

const legacyMemberRoleSchema = z.enum(["org_super_admin", "org_admin", "user"]);
const legacyMemberSubRoleSchema = z.enum(["basic_member", "instructor", "group_manager", "group_member"]);

function toOrganizationMemberRole(role: z.infer<typeof legacyMemberRoleSchema>): "org_super_admin" | "org_admin" | "member" {
  return role === "org_super_admin" ? "org_super_admin" : role === "org_admin" ? "org_admin" : "member";
}

function escapeMemberEmailHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[character] ?? character);
}

function buildMemberSetupEmailHtml(memberName: string, organizationName: string, setupUrl: string): string {
  const safeName = escapeMemberEmailHtml(memberName);
  const safeOrganizationName = escapeMemberEmailHtml(organizationName);
  const safeSetupUrl = escapeMemberEmailHtml(setupUrl);
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f0fbfc;font-family:Arial,sans-serif;color:#0e1e2e;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
      <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;width:100%;background:#fff;border-radius:12px;overflow:hidden;">
        <tr><td style="background:#189aa1;padding:28px 32px;color:#fff;"><h1 style="margin:0;font-size:22px;">Welcome to ${safeOrganizationName}</h1></td></tr>
        <tr><td style="padding:32px;"><p style="margin:0 0 16px;font-size:16px;">Hello ${safeName},</p>
          <p style="margin:0 0 24px;line-height:1.6;">An administrator created an account for you. Use the secure link below to choose your password and sign in.</p>
          <p style="margin:0 0 24px;text-align:center;"><a href="${safeSetupUrl}" style="display:inline-block;background:#189aa1;color:#fff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:7px;">Set up your account</a></p>
          <p style="margin:0;color:#64748b;font-size:13px;line-height:1.5;">This link expires in 24 hours. If you were not expecting this invitation, you can safely ignore this email.</p>
        </td></tr>
      </table>
    </td></tr></table>
  </body></html>`;
}

async function requireLegacyCourseInActiveOrg(ctx: { user: { id: number; role: string } }, courseId: number) {
  const course = await getCourseById(courseId);
  if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!activeOrgId || course.orgId !== activeOrgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Switch to this course's organization before accessing it.",
    });
  }
  return course;
}

async function requireLegacyCourseAccess(ctx: { user: { id: number; role: string } }, courseId: number) {
  const course = await requireLegacyCourseInActiveOrg(ctx, courseId);
  await requireOrgAdmin(ctx.user.id, ctx.user.role, course.orgId);
  return course;
}

async function requireLegacyCourseLearnerAccess(ctx: { user: { id: number; role: string } }, courseId: number) {
  const course = await requireLegacyCourseInActiveOrg(ctx, courseId);
  const enrollment = await getEnrollment(courseId, ctx.user.id);
  if (enrollment?.isActive && enrollment.orgId === course.orgId && (!enrollment.expiresAt || enrollment.expiresAt.getTime() > Date.now())) return course;
  await requireOrgAdmin(ctx.user.id, ctx.user.role, course.orgId);
  return course;
}

/** Learner-private legacy notes and bookmarks require the caller's active enrollment. */
async function requireLegacyLearnerPrivateCourseAccess(
  ctx: { user: { id: number; role: string } },
  courseId: number,
  lessonId?: number,
) {
  const course = await requireLegacyCourseInActiveOrg(ctx, courseId);
  const enrollment = await getEnrollment(courseId, ctx.user.id);
  if (!enrollment?.isActive || enrollment.orgId !== course.orgId || (enrollment.expiresAt && enrollment.expiresAt.getTime() <= Date.now())) {
    throw new TRPCError({ code: "FORBIDDEN", message: "An active enrollment is required for learner notes and bookmarks." });
  }
  if (lessonId !== undefined) {
    const lesson = await getLessonById(lessonId);
    if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Course lesson not found" });
    if (lesson.courseId !== course.id) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Lesson does not belong to this course." });
    }
  }
  return { course, enrollment };
}

/**
 * A learner's account can legitimately be enrolled in more than one school.
 * Dashboard delivery therefore starts with the server-selected organization and
 * additionally rejects a tenant host that does not match that selected context.
 */
async function requireLegacyLearnerDashboardOrg(ctx: {
  user: { id: number; role: string };
  req: any;
}, orgSlug?: string): Promise<number> {
  const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
  if (!activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before viewing your courses." });
  }

  const db = await getDb();
  const publicScope = db ? await resolvePublicOrganizationScope(db as any, ctx.req, orgSlug) : null;
  if (publicScope && publicScope.id !== activeOrgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "This learner dashboard belongs to another organization. Sign in at that school's domain or switch organizations.",
    });
  }
  return activeOrgId;
}

async function requireLegacyWorkshopAccess(ctx: { user: { id: number; role: string } }, workshopId: number) {
  const workshop = await getWorkshopById(workshopId);
  if (!workshop) throw new TRPCError({ code: "NOT_FOUND", message: "Workshop not found" });
  const activeOrgId = await requireActiveWorkshopOrg(ctx);
  if (workshop.orgId !== activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This workshop belongs to another organization." });
  }
  return workshop;
}

async function requireLegacySectionAccess(ctx: { user: { id: number; role: string } }, sectionId: number) {
  const courseId = await getCourseIdBySectionId(sectionId);
  if (!courseId) throw new TRPCError({ code: "NOT_FOUND", message: "Course section not found" });
  return requireLegacyCourseAccess(ctx, courseId);
}

async function requireLegacyLessonAccess(ctx: { user: { id: number; role: string } }, lessonId: number) {
  const lesson = await getLessonById(lessonId);
  if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "Course lesson not found" });
  return requireLegacyCourseAccess(ctx, lesson.courseId);
}

async function requireLegacyPricingAccess(ctx: { user: { id: number; role: string } }, pricingId: number) {
  const courseId = await getCourseIdByPricingId(pricingId);
  if (!courseId) throw new TRPCError({ code: "NOT_FOUND", message: "Course pricing option not found" });
  return requireLegacyCourseAccess(ctx, courseId);
}

async function getTeachificOrgId(): Promise<number | null> {
  const teachOrg = await getOrgBySlug("teach");
  return teachOrg?.id ?? null;
}

// ─── Router ───────────────────────────────────────────────────────────────────
const ORG_THEME_FIELDS = [
  "bgMode", "primaryColor", "accentColor", "buttonColor", "buttonTextColor", "sidebarBgColor", "sidebarTextColor",
  "sidebarActiveColor", "pageBgColor", "fontFamily", "schoolName", "adminLogoUrl", "faviconUrl", "customCss",
  "studentPrimaryColor", "studentAccentColor", "studentTheme", "notificationSettings", "emailBranding",
  "watermarkImageUrl", "watermarkOpacity", "watermarkPosition", "watermarkSize",
] as const;

/** Keep only org_themes columns a school may set (never id/orgId/updatedAt). */
export function pickOrgThemeFields(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ORG_THEME_FIELDS) if (input[key] !== undefined) out[key] = input[key];
  return out;
}

/** Editable affiliate columns; anything else in an update is ignored. */
export function pickAffiliateFields(raw: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  if (typeof raw.name === "string" && raw.name.trim()) out.name = raw.name.trim();
  if (typeof raw.email === "string" && raw.email.trim()) out.email = raw.email.trim();
  if (raw.commissionType === "percentage" || raw.commissionType === "fixed") out.commissionType = raw.commissionType;
  if (typeof raw.commissionValue === "number" && Number.isFinite(raw.commissionValue) && raw.commissionValue >= 0) out.commissionValue = raw.commissionValue;
  if (typeof raw.isActive === "boolean") out.isActive = raw.isActive;
  return out;
}

export const lmsRouter = router({

  // ── Courses ────────────────────────────────────────────────────────────────
  courses: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyCourseAdminOrg(ctx, input?.orgId);
        return getCoursesByOrg(orgId);
      }),
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        const course = await requireLegacyCourseLearnerAccess(ctx, input.id);
        const organizationTheme = await getOrgTheme(course.orgId);
        return {
          ...course,
          resolvedCourseTheme: resolveCourseTheme(course, organizationTheme),
        };
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        title: z.string().min(1),
        description: z.string().optional(),
        thumbnailUrl: z.string().optional(),
        status: z.enum(["draft", "published", "hidden", "private", "archived"]).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyCourseAdminOrg(ctx, input.orgId);
        const slug = input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + nanoid(6);
        return createCourse({ ...input, orgId, slug });
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number() }).passthrough())
      .mutation(async ({ ctx, input }) => {
        await requireLegacyCourseAccess(ctx, input.id);
        const { id, ...data } = input;
        return updateCourse(id, data as any);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await requireLegacyCourseAccess(ctx, input.id);
        await deleteCourse(input.id);
        return { ok: true };
      }),
    reorder: protectedProcedure
      .input(z.object({ courseIds: z.array(z.number()) }))
      .mutation(async ({ ctx, input }) => {
        await Promise.all(input.courseIds.map((courseId) => requireLegacyCourseAccess(ctx, courseId)));
        await reorderCourses(input.courseIds);
        return { ok: true };
      }),
    getThankYouPage: protectedProcedure
      .input(z.object({ courseId: z.number().optional(), id: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        const id = input.id ?? input.courseId;
        if (!id) throw new TRPCError({ code: "BAD_REQUEST" });
        const course = await requireLegacyCourseAccess(ctx, id);
        return { blocks: (course as any)?.thankYouPageBlocks ?? null };
      }),
  }),

  // ── Curriculum ─────────────────────────────────────────────────────────────
  curriculum: router({
    get: protectedProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ ctx, input }) => {
        await requireLegacyCourseLearnerAccess(ctx, input.courseId);
        return getFullCurriculum(input.courseId);
      }),
    getLesson: protectedProcedure
      .input(z.object({ id: z.number().optional(), lessonId: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        const id = input.id ?? input.lessonId;
        if (!id) throw new TRPCError({ code: "BAD_REQUEST" });
        await requireLegacyLessonAccess(ctx, id);
        const lesson = await getLessonById(id);
        if (!lesson) throw new TRPCError({ code: "NOT_FOUND" });
        return lesson;
      }),
    createSection: protectedProcedure
      .input(z.object({ courseId: z.number(), title: z.string().min(1), sortOrder: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        await requireLegacyCourseAccess(ctx, input.courseId);
        return createSection({ courseId: input.courseId, title: input.title, sortOrder: input.sortOrder ?? 0 });
      }),
    updateSection: protectedProcedure
      .input(z.object({ id: z.number() }).passthrough())
      .mutation(async ({ ctx, input }) => {
        await requireLegacySectionAccess(ctx, input.id);
        const { id, ...data } = input;
        return updateSection(id, data as any);
      }),
    deleteSection: protectedProcedure
      .input(z.object({ id: z.number().optional(), sectionId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const id = input.id ?? input.sectionId;
        if (!id) throw new TRPCError({ code: "BAD_REQUEST" });
        await requireLegacySectionAccess(ctx, id);
        await deleteSection(id);
        return { ok: true };
      }),
    createLesson: protectedProcedure
      .input(z.object({
        courseId: z.number(),
        sectionId: z.number(),
        title: z.string().min(1),
        type: z.string().optional(),
        sortOrder: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await requireLegacyCourseAccess(ctx, input.courseId);
        await requireLegacySectionAccess(ctx, input.sectionId);
        return createLesson({
          courseId: input.courseId,
          sectionId: input.sectionId,
          title: input.title,
          lessonType: (input.type ?? "text") as any,
          sortOrder: input.sortOrder ?? 0,
        });
      }),
    updateLesson: protectedProcedure
      .input(z.object({ id: z.number() }).passthrough())
      .mutation(async ({ ctx, input }) => {
        await requireLegacyLessonAccess(ctx, input.id);
        const { id, ...data } = input;
        return updateLesson(id, data as any);
      }),
    deleteLesson: protectedProcedure
      .input(z.object({ id: z.number().optional(), lessonId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const id = input.id ?? input.lessonId;
        if (!id) throw new TRPCError({ code: "BAD_REQUEST" });
        await requireLegacyLessonAccess(ctx, id);
        await deleteLesson(id);
        return { ok: true };
      }),
    reorderLessons: protectedProcedure
      .input(z.object({ lessonIds: z.array(z.number()) }))
      .mutation(async ({ ctx, input }) => {
        await Promise.all(input.lessonIds.map((lessonId) => requireLegacyLessonAccess(ctx, lessonId)));
        await reorderLessons(input.lessonIds);
        return { ok: true };
      }),
  }),

  // ── Pricing ────────────────────────────────────────────────────────────────
  pricing: router({
    list: protectedProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ ctx, input }) => {
        await requireLegacyCourseAccess(ctx, input.courseId);
        return getPricingByCourse(input.courseId);
      }),
    create: protectedProcedure
      .input(z.object({ courseId: z.number(), orgId: z.number().optional() }).passthrough())
      .mutation(async ({ ctx, input }) => {
        await requireLegacyCourseAccess(ctx, input.courseId);
        return createPricing(input as any);
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number() }).passthrough())
      .mutation(async ({ ctx, input }) => {
        await requireLegacyPricingAccess(ctx, input.id);
        const { id, ...data } = input;
        return updatePricing(id, data as any);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().optional(), pricingId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const id = input.id ?? input.pricingId;
        if (!id) throw new TRPCError({ code: "BAD_REQUEST" });
        await requireLegacyPricingAccess(ctx, id);
        await deletePricing(id);
        return { ok: true };
      }),
  }),

  // ── Enrollments ────────────────────────────────────────────────────────────
  enrollments: router({
    myEnrollments: protectedProcedure
      .input(z.object({ orgSlug: z.string().trim().min(1).max(120).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyLearnerDashboardOrg(ctx, input?.orgSlug);
        return getEnrolledCoursesForUser(ctx.user.id, orgId);
      }),
    enroll: protectedProcedure
      .input(z.object({ courseId: z.number(), orgId: z.number().optional(), amountPaid: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const course = await requireLegacyCourseInActiveOrg(ctx, input.courseId);
        const orgId = await requireLegacyLearnerDashboardOrg(ctx);
        if (orgId !== course.orgId || (input.orgId !== undefined && input.orgId !== course.orgId)) throw new TRPCError({ code: "FORBIDDEN", message: "Enrollment must use the course's school." });
        if (!["published", "hidden"].includes(course.status) || course.isPrivate) throw new TRPCError({ code: "FORBIDDEN", message: "This course is not open for enrollment." });
        if (input.amountPaid !== undefined && input.amountPaid !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Paid enrollment requires verified Checkout, not a browser-supplied amount." });
        const prices = await getPricingByCourse(course.id);
        const free = prices.find(price => price.isActive && price.pricingType === "free" && Number(price.price) === 0);
        if (!free) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This course requires verified payment. Use the school's Checkout or ask its owner for enrollment help." });
        const existing = await getEnrollment(input.courseId, ctx.user.id);
        if (existing && existing.orgId === course.orgId && (!existing.expiresAt || existing.expiresAt.getTime() > Date.now())) return existing;
        if (existing) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Ask the school owner to review your existing enrollment before retrying." });
        return createEnrollment({ courseId: course.id, userId: ctx.user.id, orgId: course.orgId, pricingId: free.id, amountPaid: 0, isActive: true });
      }),
    progress: protectedProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ ctx, input }) => {
        const enrollment = await getEnrollment(input.courseId, ctx.user.id);
        if (!enrollment) return null;
        const lessonProgress = await getAllLessonProgress(enrollment.id);
        return { enrollment, lessonProgress };
      }),
    updateLessonProgress: protectedProcedure
      .input(z.object({
        courseId: z.number(),
        lessonId: z.number(),
        completed: z.boolean().optional(),
        progressPct: z.number().min(0).max(100).optional(), // retained compatibility hint, never completion authority
        watchedSeconds: z.number().int().min(0).max(86400).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, input.courseId, input.lessonId);
        if (enrollment.expiresAt && enrollment.expiresAt.getTime() <= Date.now()) throw new TRPCError({ code: "FORBIDDEN", message: "This enrollment has expired. Ask the school owner to review access." });
        const lesson = await getLessonById(input.lessonId);
        if (!lesson?.isPublished) throw new TRPCError({ code: "NOT_FOUND", message: "Published lesson not found." });
        const allProgress = await getAllLessonProgress(enrollment.id);
        const previous = allProgress.find(p => p.lessonId === lesson.id);
        if (input.completed && ["quiz", "exam"].includes(lesson.lessonType)) {
          const db = await getDb();
          if (!db || !lesson.quizId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This assessment requires owner-reviewed results before completion." });
          const { quizAttempts, quizzes } = await import("../drizzle/schema");
          const [quiz] = await db.select().from(quizzes).where(and(eq(quizzes.id, lesson.quizId), eq(quizzes.orgId, course.orgId))).limit(1);
          const attempts = await db.select().from(quizAttempts).where(and(eq(quizAttempts.quizId, lesson.quizId), eq(quizAttempts.userId, ctx.user.id), eq(quizAttempts.sourceLessonId, lesson.id), eq(quizAttempts.status, "completed"), eq(quizAttempts.passed, true)));
          const passed = quiz && attempts.some(attempt => {
            const snapshot = attempt.questionSnapshot as any;
            return snapshot?.gradingStatus === "graded" && snapshot.source?.mode === "enrolled" && snapshot.source?.orgId === course.orgId && snapshot.source?.userId === ctx.user.id && snapshot.source?.courseId === course.id && snapshot.source?.lessonId === lesson.id && snapshot.source?.enrollmentId === enrollment.id && snapshot.scoring?.pendingManual === false && Number(attempt.scorePercent) >= Number(lesson.passingScore ?? quiz.legacyPassingScore ?? quiz.passScorePercent ?? 70);
          });
          if (!passed) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Pass the assigned assessment and complete any manual review before marking this lesson complete." });
        }
        const complete = input.completed === true || previous?.status === "completed";
        const lp = await upsertLessonProgress({
          enrollmentId: enrollment.id,
          lessonId: input.lessonId,
          courseId: input.courseId,
          userId: ctx.user.id,
          status: complete ? "completed" : "in_progress",
          completedAt: complete ? previous?.completedAt ?? new Date() : null,
          timeSpentSeconds: input.watchedSeconds,
        });
        const savedProgress = await getAllLessonProgress(enrollment.id);
        const lessons = (await getLessonsByCourse(course.id)).filter(l => l.isPublished && l.requiresCompletion);
        const countableIds = new Set(lessons.map(l => l.id));
        const completedIds = new Set(savedProgress.filter(p => p.status === "completed" && countableIds.has(p.lessonId)).map(p => p.lessonId));
        const pct = countableIds.size ? Math.round(completedIds.size / countableIds.size * 100) : 0;
        await updateEnrollmentProgress(enrollment.id, pct, input.lessonId);
        return lp;
      }),
  }),

  // ── Themes ─────────────────────────────────────────────────────────────────
  themes: router({
    get: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = input?.orgId ?? await requireOrgId(ctx.user.id);
        return getOrgTheme(orgId);
      }),
    /**
     * Save school branding. Accepts the fields either flat (what the Branding,
     * School Settings and Website pages send) or under `data`. Only a school
     * admin of the active school can change it, and only theme columns are written.
     */
    update: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), data: z.record(z.string(), z.unknown()).optional() }).passthrough())
      .mutation(async ({ ctx, input }) => {
        const activeOrgId = await requireOrgId(ctx.user.id);
        if (input.orgId !== undefined && input.orgId !== activeOrgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Switch to this school before changing its branding." });
        }
        await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
        const { orgId: _orgId, data, ...flat } = input as Record<string, unknown> & { data?: Record<string, unknown> };
        return upsertOrgTheme(activeOrgId, pickOrgThemeFields({ ...flat, ...(data ?? {}) }) as any);
      }),
  }),

  // ── Subscription ───────────────────────────────────────────────────────────
  subscription: router({
    get: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = input?.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        const subscription = await getOrgSubscription(orgId);
        if (!subscription) return null;
        return {
          ...subscription,
          effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null),
        };
      }),
  }),

  // ── Pages ──────────────────────────────────────────────────────────────────
  pages: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = input?.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        return getPagesByOrg(orgId);
      }),
    getPublicOrgInfo: protectedProcedure
      .input(z.object({ orgId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);
        const organization = await getOrgById(input.orgId);
        if (!organization) throw new TRPCError({ code: "NOT_FOUND", message: "Organization not found" });
        return {
          slug: organization.slug,
          customDomain: organization.customDomain,
          domainVerificationStatus: organization.domainVerificationStatus,
        };
      }),
    get: protectedProcedure
      .input(z.object({ pageId: z.number() }))
      .query(async ({ input, ctx }) => {
        const page = await getPageById(input.pageId);
        if (!page) throw new TRPCError({ code: "NOT_FOUND" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, page.orgId);
        return page;
      }),
    getByCourse: protectedProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ input, ctx }) => {
        await requireLegacyCourseAccess(ctx, input.courseId);
        return getPageByCourse(input.courseId);
      }),
    getBySlug: publicProcedure
      .input(z.object({ slug: z.string().min(1), orgSlug: z.string().optional() }))
      .query(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, input.orgSlug);
        if (!publicScope) return null;
        return getPublishedPageBySlugForOrg(publicScope.id, input.slug);
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        title: z.string().min(1),
        slug: z.string().optional(),
        courseId: z.number().optional(),
        pageType: z.string().optional(),
        blocks: z.any().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = input.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        if (input.courseId) {
          const course = await getCourseById(input.courseId);
          if (!course || course.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Course does not belong to the requested organization" });
        }
        const slug = input.slug ?? input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + nanoid(6);
        return createPage({
          orgId,
          title: input.title,
          slug,
          courseId: input.courseId ?? null,
          pageType: (input.pageType ?? "landing") as any,
          blocksJson: input.blocks ? JSON.stringify(input.blocks) : "[]",
          isPublished: false,
        });
      }),
    update: protectedProcedure
      .input(z.object({ pageId: z.number(), data: z.record(z.string(), z.unknown()) }))
      .mutation(async ({ input, ctx }) => {
        const { getPageById } = await import("./lmsDb");
        const page = await getPageById(input.pageId);
        if (!page) throw new TRPCError({ code: "NOT_FOUND", message: "Page not found" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, page.orgId);
        // A page stays in its school: never let an update move it or rewrite its keys.
        const { id: _id, orgId: _orgId, createdAt: _createdAt, updatedAt: _updatedAt, ...pageData } = input.data as Record<string, unknown>;
        return updatePage(input.pageId, pageData as any);
      }),
    delete: protectedProcedure
      .input(z.object({ pageId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { getPageById } = await import("./lmsDb");
        const page = await getPageById(input.pageId);
        if (!page) throw new TRPCError({ code: "NOT_FOUND", message: "Page not found" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, page.orgId);
        await deletePage(input.pageId);
        return { ok: true };
      }),
    duplicate: protectedProcedure
      .input(z.object({ pageId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { getPageById } = await import("./lmsDb");
        const page = await getPageById(input.pageId);
        if (!page) throw new TRPCError({ code: "NOT_FOUND", message: "Page not found" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, page.orgId);
        return duplicatePage(input.pageId);
      }),
    aiGenerate: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), prompt: z.string(), context: z.string().optional() }))
      .mutation(async ({ input, ctx }) => {
        const orgId = input.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are an expert landing page copywriter. Generate page builder blocks as a JSON array. Return only valid JSON." },
            { role: "user", content: `Create a landing page for: ${input.prompt}. Context: ${input.context ?? ""}` },
          ],
        });
        const content = (response.choices[0]?.message?.content ?? "[]") as string;
        try { return { blocks: JSON.parse(content) }; }
        catch { return { blocks: [] }; }
      }),
  }),

  // ── Instructors ────────────────────────────────────────────────────────────
  instructors: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = input?.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        return getInstructorsByOrg(orgId);
      }),
    /** Add an instructor profile from School Settings (not tied to a login yet; userId 0). */
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        displayName: z.string().trim().min(1).max(255),
        title: z.string().max(255).optional(),
        bio: z.string().max(10000).optional(),
        avatarUrl: z.string().max(2048).optional(),
        socialLinks: z.union([z.string().max(4000), z.record(z.string(), z.string())]).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireOrgId(ctx.user.id);
        if (input.orgId !== undefined && input.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Switch to this school before adding instructors." });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const socialLinks = input.socialLinks === undefined ? null : typeof input.socialLinks === "string" ? input.socialLinks : JSON.stringify(input.socialLinks);
        const [result] = await db.insert(instructors).values({
          orgId, userId: 0, displayName: input.displayName, title: input.title ?? null, bio: input.bio ?? null,
          avatarUrl: input.avatarUrl ?? null, socialLinks, isActive: true,
        }).$returningId();
        return { id: result.id };
      }),
    upsert: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), userId: z.number(), displayName: z.string().optional(), title: z.string().optional(), bio: z.string().optional(), avatarUrl: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = input.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        return upsertInstructor({ orgId, userId: input.userId, displayName: input.displayName ?? null, title: input.title ?? null, bio: input.bio ?? null, avatarUrl: input.avatarUrl ?? null });
      }),
    update: protectedProcedure
      .input(z.object({ instructorId: z.number(), data: z.record(z.string(), z.unknown()) }))
      .mutation(async ({ input, ctx }) => {
        const { getInstructorById } = await import("./lmsDb");
        const instructor = await getInstructorById(input.instructorId);
        if (!instructor) throw new TRPCError({ code: "NOT_FOUND", message: "Instructor not found" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, instructor.orgId);
        // Only profile fields can change; an instructor can't be moved to another school.
        const allowed = ["displayName", "title", "bio", "avatarUrl", "socialLinks", "isActive"] as const;
        const data: Record<string, unknown> = {};
        for (const key of allowed) if (key in input.data) data[key] = input.data[key];
        if (data.socialLinks && typeof data.socialLinks === "object") data.socialLinks = JSON.stringify(data.socialLinks);
        return updateInstructorById(input.instructorId, data as any);
      }),
    delete: protectedProcedure
      .input(z.object({ instructorId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { getInstructorById } = await import("./lmsDb");
        const instructor = await getInstructorById(input.instructorId);
        if (!instructor) throw new TRPCError({ code: "NOT_FOUND", message: "Instructor not found" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, instructor.orgId);
        return deleteInstructorById(input.instructorId);
      }),
  }),

  // ── Affiliates ─────────────────────────────────────────────────────────────
  affiliates: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = input?.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        return getAffiliatesByOrg(orgId);
      }),
    create: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), userId: z.number().optional(), name: z.string(), email: z.string(), code: z.string().optional(), commissionType: z.enum(["percentage", "fixed"]).optional(), commissionValue: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = input.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        const code = input.code ?? nanoid(8).toUpperCase();
        return createAffiliate({ orgId, userId: input.userId ?? null, name: input.name, email: input.email, code, commissionType: input.commissionType ?? "percentage", commissionValue: input.commissionValue ?? 20 });
      }),
    // Accepts { affiliateId, data } or the flat { id, ...fields } shape the Affiliates page sends.
    // Only the editable columns are written, so a school can't move an affiliate or reset its earnings.
    update: protectedProcedure
      .input(z.object({ affiliateId: z.number().optional(), id: z.number().optional(), data: z.record(z.string(), z.unknown()).optional() }).passthrough())
      .mutation(async ({ input, ctx }) => {
        const affiliateId = input.affiliateId ?? input.id;
        if (!affiliateId) throw new TRPCError({ code: "BAD_REQUEST", message: "affiliateId is required" });
        const { getAffiliateById } = await import("./lmsDb");
        const affiliate = await getAffiliateById(affiliateId);
        if (!affiliate) throw new TRPCError({ code: "NOT_FOUND", message: "Affiliate not found" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, affiliate.orgId);
        const fields = pickAffiliateFields({ ...(input as Record<string, unknown>), ...(input.data ?? {}) });
        if (Object.keys(fields).length === 0) return affiliate;
        return updateAffiliate(affiliateId, fields as any);
      }),
    delete: protectedProcedure
      .input(z.object({ affiliateId: z.number().optional(), id: z.number().optional() }))
      .mutation(async ({ input, ctx }) => {
        const affiliateId = input.affiliateId ?? input.id;
        if (!affiliateId) throw new TRPCError({ code: "BAD_REQUEST", message: "affiliateId is required" });
        const { getAffiliateById } = await import("./lmsDb");
        const affiliate = await getAffiliateById(affiliateId);
        if (!affiliate) throw new TRPCError({ code: "NOT_FOUND", message: "Affiliate not found" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, affiliate.orgId);
        await deleteAffiliate(affiliateId);
        return { ok: true };
      }),
  }),

  // ── Certificates ───────────────────────────────────────────────────────────
  certificates: router({
    getCertificatesByOrg: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyCertificateOrg(ctx, input.orgId);
        return getCertificatesByOrg(orgId);
      }),
    myList: protectedProcedure
      .query(async ({ ctx }) => {
        const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before viewing certificates." });
        return (await getCertificatesByUser(ctx.user.id)).filter(certificate => certificate.orgId === orgId);
      }),
    mine: protectedProcedure
      .query(async ({ ctx }) => {
        const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before viewing certificates." });
        return (await getCertificatesByUser(ctx.user.id)).filter(certificate => certificate.orgId === orgId);
      }),
    download: protectedProcedure
      .input(z.object({ enrollmentId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before downloading a certificate." });
        const certificate = await getCertificateByEnrollment(input.enrollmentId);
        if (!certificate || certificate.userId !== ctx.user.id || certificate.orgId !== orgId) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Certificate not found in the active organization." });
        }
        if (!certificate.certUrl) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Certificate file is not available." });
        }
        return {
          url: certificate.certUrl,
          filename: `course360-certificate-${certificate.id}.pdf`,
        };
      }),
    create: protectedProcedure
      .input(z.object({ userId: z.number(), courseId: z.number(), enrollmentId: z.number(), orgId: z.number().optional(), certUrl: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireLegacyCertificateOrg(ctx, input.orgId);
        const course = await getCourseById(input.courseId);
        if (!course || course.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Course does not belong to the active organization" });
        const enrollment = await getEnrollmentById(input.enrollmentId);
        if (!enrollment || enrollment.orgId !== orgId || enrollment.courseId !== input.courseId || enrollment.userId !== input.userId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Certificate enrollment must belong to the active organization, selected course, and learner." });
        }
        return createCertificate({ userId: input.userId, courseId: input.courseId, enrollmentId: input.enrollmentId, orgId, certUrl: input.certUrl ?? null });
      }),
  }),

  // ── Certificate Templates ──────────────────────────────────────────────────
  certificateTemplates: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyCertificateOrg(ctx, input?.orgId);
        return getLmsCertificateTemplatesByOrg(orgId);
      }),
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const orgId = await requireLegacyCertificateOrg(ctx);
        const template = await getLmsCertificateTemplateById(input.id);
        if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "Certificate template not found" });
        if (template.orgId !== null && template.orgId !== orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Certificate template does not belong to the active organization." });
        }
        return template;
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        name: z.string().min(1),
        description: z.string().optional(),
        logoUrl: z.string().optional(),
        backgroundImageUrl: z.string().optional(),
        backgroundColorHex: z.string().optional(),
        titleText: z.string().optional(),
        subtitleText: z.string().optional(),
        bodyText: z.string().optional(),
        signatureText: z.string().optional(),
        signatureTitleText: z.string().optional(),
        footerText: z.string().optional(),
        fontFamily: z.string().optional(),
        primaryColorHex: z.string().optional(),
        accentColorHex: z.string().optional(),
        textColorHex: z.string().optional(),
        showBorder: z.boolean().optional(),
        borderColorHex: z.string().optional(),
        borderWidth: z.number().int().optional(),
        layout: z.enum(["classic", "modern", "minimal"]).optional(),
        isDefault: z.boolean().optional(),
        showPlatformAttribution: z.boolean().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireLegacyCertificateOrg(ctx, input.orgId);
        await assertLegacyCertificateAttributionEntitlement(orgId, input.showPlatformAttribution);
        const { orgId: _orgId, ...rest } = input;
        return createLmsCertificateTemplate({ orgId, ...rest } as any);
      }),
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        name: z.string().optional(),
        description: z.string().optional(),
        logoUrl: z.string().nullable().optional(),
        backgroundImageUrl: z.string().nullable().optional(),
        backgroundColorHex: z.string().optional(),
        titleText: z.string().optional(),
        subtitleText: z.string().nullable().optional(),
        bodyText: z.string().nullable().optional(),
        signatureText: z.string().nullable().optional(),
        signatureTitleText: z.string().nullable().optional(),
        footerText: z.string().nullable().optional(),
        fontFamily: z.string().optional(),
        primaryColorHex: z.string().optional(),
        accentColorHex: z.string().optional(),
        textColorHex: z.string().optional(),
        showBorder: z.boolean().optional(),
        borderColorHex: z.string().optional(),
        borderWidth: z.number().int().optional(),
        layout: z.enum(["classic", "modern", "minimal"]).optional(),
        isDefault: z.boolean().optional(),
        showPlatformAttribution: z.boolean().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireLegacyCertificateOrg(ctx);
        const template = await getLmsCertificateTemplateById(input.id);
        if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "Certificate template not found" });
        if (template.orgId === null || template.orgId !== orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Certificate template does not belong to the active organization." });
        }
        const { id, ...data } = input;
        await assertLegacyCertificateAttributionEntitlement(orgId, data.showPlatformAttribution, template.showPlatformAttribution);
        return updateLmsCertificateTemplate(id, data as any);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireLegacyCertificateOrg(ctx);
        const template = await getLmsCertificateTemplateById(input.id);
        if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "Certificate template not found" });
        if (template.orgId === null || template.orgId !== orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Certificate template does not belong to the active organization." });
        }
        await deleteLmsCertificateTemplate(input.id);
        return { ok: true };
      }),
    listIssued: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyCertificateOrg(ctx, input?.orgId);
        return listIssuedCertificates(orgId);
      }),
    preview: protectedProcedure
      .input(z.object({ templateId: z.number().optional(), orgId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const { generateCertificatePdf } = await import("./lib/certificateGenerator");
        const orgId = await requireLegacyCertificateOrg(ctx, input.orgId);
        const organization = await getOrgById(orgId);
        let template = null;
        if (input.templateId) {
          template = await getLmsCertificateTemplateById(input.templateId);
          if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "Certificate template not found" });
          if (template.orgId !== null && template.orgId !== orgId) {
            throw new TRPCError({ code: "FORBIDDEN", message: "Certificate template does not belong to the active organization." });
          }
        }
        const pdfBuffer = await generateCertificatePdf({
          learnerName: "Jane Smith",
          courseTitle: "Sample Course Title",
          issuedAt: new Date(),
          credentials: "RVT, RDMS",
          template: template ? {
            primaryColor: template.primaryColorHex,
            accentColor: template.accentColorHex,
            textColor: template.textColorHex,
            fontFamily: template.fontFamily,
            signatureName: template.signatureText,
            signatureTitle: template.signatureTitleText,
            backgroundImageUrl: template.backgroundImageUrl,
            logoUrl: template.logoUrl,
            footerText: template.footerText,
            layout: template.layout as any,
            showPlatformAttribution: template.showPlatformAttribution,
            organizationName: organization?.name ?? null,
          } : { organizationName: organization?.name ?? null },
        });
        const key = `org-${orgId}/certificate-previews/preview-${Date.now()}.pdf`;
        const { url } = await storagePut(key, pdfBuffer, "application/pdf");
        return { url };
      }),
    uploadAsset: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        filename: z.string().min(1).max(255),
        contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireLegacyCertificateOrg(ctx, input.orgId);
        const safeFilename = input.filename.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
        if (!safeFilename) throw new TRPCError({ code: "BAD_REQUEST", message: "A valid certificate asset filename is required." });
        const key = `org-${orgId}/certificate-assets/${Date.now()}-${safeFilename}`;
        const { uploadUrl, fileUrl } = await storagePresignedPut(key, input.contentType);
        const publicUrl = fileUrl;
        return { uploadUrl, publicUrl, key };
      }),
  }),

  // ── Webinars ───────────────────────────────────────────────────────────────
  webinars: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyWebinarOrg(ctx, input?.orgId);
        return getWebinarsByOrg(orgId);
      }),
    get: protectedProcedure
      .input(z.object({ webinarId: z.number() }))
      .query(async ({ ctx, input }) => {
        return (await requireLegacyWebinarInActiveOrg(ctx, input.webinarId)).webinar;
      }),
    getBySlug: publicProcedure
      .input(z.object({
        slug: z.string().trim().min(1).max(255),
        orgId: z.number().optional(),
        orgSlug: z.string().trim().min(1).max(100).optional(),
      }))
      .query(async ({ ctx, input }) => {
        const { webinar } = await requirePublicPublishedLegacyWebinar(ctx, input.slug, input.orgSlug, input.orgId);
        return toPublicLegacyWebinar(webinar as any);
      }),
    getWatchDetails: protectedProcedure
      .input(z.object({ slug: z.string().trim().min(1).max(255), orgSlug: z.string().trim().min(1).max(100).optional() }))
      .query(async ({ ctx, input }) => {
        const { webinar } = await requirePublicPublishedLegacyWebinar(ctx, input.slug, input.orgSlug);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        await course360LaunchLmsAssertPaidWebinar(db, ctx, webinar);
        const { videoFileKey, stripePriceId, stripeProductId, stripePaymentLinkUrl, ...watch } = webinar;
        return watch;
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        title: z.string().trim().min(1).max(255),
        slug: z.string().trim().min(1).max(255).optional(),
        scheduledAt: z.date().optional(),
        type: z.enum(["live", "evergreen"]).optional(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyWebinarOrg(ctx, input.orgId);
        const slug = input.slug ?? input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + nanoid(6);
        return createWebinar({
          orgId,
          title: input.title,
          slug,
          type: input.type ?? "evergreen",
          scheduledAt: input.scheduledAt ?? null,
        });
      }),
    update: protectedProcedure
      .input(legacyWebinarUpdateInputSchema)
      .mutation(async ({ ctx, input }) => {
        const { orgId } = await requireLegacyWebinarInActiveOrg(ctx, input.webinarId);
        await assertLegacyWebinarReferencesBelongToOrg(orgId, input.data);
        return updateWebinar(input.webinarId, orgId, input.data as any);
      }),
    delete: protectedProcedure
      .input(legacyWebinarDeleteInputSchema)
      .mutation(async ({ ctx, input }) => {
        const { orgId } = await requireLegacyWebinarInActiveOrg(ctx, input.webinarId);
        await deleteWebinar(input.webinarId, orgId);
        return { ok: true };
      }),
    register: publicProcedure
      .input(z.object({
        webinarId: z.number().int().positive(),
        orgId: z.number().optional(),
        orgSlug: z.string().trim().min(1).max(100).optional(),
        firstName: z.string().trim().max(128).optional(),
        lastName: z.string().trim().max(128).optional(),
        phone: z.string().trim().max(32).optional(),
        email: z.string().trim().email().max(320),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const webinar = await getWebinarById(input.webinarId);
        if (!webinar) throw new TRPCError({ code: "NOT_FOUND", message: "Webinar not found" });
        if (!webinar.isPublished || webinar.enrollmentClosed) throw new TRPCError({ code: "NOT_FOUND", message: "Webinar registration is unavailable" });
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
        const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, input.orgSlug);
        if (!publicScope || webinar.orgId !== publicScope.id || (input.orgId !== undefined && input.orgId !== publicScope.id)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This webinar must be opened on its organization's website." });
        }
        await course360LaunchLmsAssertPaidWebinar(db, ctx, webinar);
        if (Number(webinar.price ?? 0) > 0 && input.email.toLowerCase() !== ctx.user?.email?.toLowerCase()) throw new TRPCError({ code: "FORBIDDEN", message: "Use the authenticated purchasing account email for this webinar registration." });
        const registration = await createWebinarRegistration({
          webinarId: webinar.id,
          orgId: publicScope.id,
          firstName: input.firstName ?? null,
          lastName: input.lastName ?? null,
          phone: input.phone ?? null,
          email: input.email.toLowerCase(),
        } as any);
        return { ...registration, registration };
      }),
    getRegistrations: protectedProcedure
      .input(z.object({ webinarId: z.number() }))
      .query(async ({ input, ctx }) => {
        const { orgId } = await requireLegacyWebinarInActiveOrg(ctx, input.webinarId);
        return getWebinarRegistrations(input.webinarId, orgId);
      }),
    startSession: publicProcedure
      .input(z.object({
        webinarId: z.number().int().positive(),
        registrationId: z.number().int().positive().optional(),
        orgSlug: z.string().trim().min(1).max(100).optional(),
      }).strict())
      .mutation(async ({ input, ctx }) => {
        const webinar = await getWebinarById(input.webinarId);
        if (!webinar || !webinar.isPublished) throw new TRPCError({ code: "NOT_FOUND", message: "Webinar not found" });
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
        const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, input.orgSlug);
        if (!publicScope || webinar.orgId !== publicScope.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This webinar must be opened on its organization's website." });
        }
        await course360LaunchLmsAssertPaidWebinar(db, ctx, webinar);
        if (webinar.requireRegistration && !input.registrationId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Registration is required to watch this webinar." });
        }
        if (input.registrationId) {
          const registration = await getWebinarRegistrationByIdForWebinar(input.registrationId, webinar.id, publicScope.id);
          if (!registration) throw new TRPCError({ code: "FORBIDDEN", message: "This registration does not belong to the webinar." });
          if (Number(webinar.price ?? 0) > 0 && registration.email.toLowerCase() !== ctx.user?.email?.toLowerCase()) throw new TRPCError({ code: "FORBIDDEN", message: "Use your own purchasing account registration." });
        }
        const token = nanoid(32);
        return createWebinarSession({
          webinarId: webinar.id,
          registrationId: input.registrationId ?? null,
          sessionToken: token,
          startedAt: new Date(),
        });
      }),
    heartbeat: publicProcedure
      .input(z.object({
        token: z.string().min(1).max(128).optional(),
        sessionToken: z.string().min(1).max(128).optional(),
        watchedSeconds: z.number().int().min(0).max(86_400).optional(),
        currentViewerCount: z.number().int().min(0).max(1_000_000).optional(),
        orgSlug: z.string().trim().min(1).max(100).optional(),
      }).strict().refine((input) => Boolean(input.token || input.sessionToken), {
        message: "A webinar session token is required.",
      }))
      .mutation(async ({ ctx, input }) => {
        const session = await getWebinarSessionByToken(input.token ?? input.sessionToken!);
        if (!session) throw new TRPCError({ code: "NOT_FOUND" });
        const webinar = await getWebinarById(session.webinarId);
        if (!webinar || !webinar.isPublished) throw new TRPCError({ code: "NOT_FOUND" });
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
        const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req, input.orgSlug);
        if (!publicScope || webinar.orgId !== publicScope.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This webinar session belongs to another organization." });
        }
        await course360LaunchLmsAssertPaidWebinar(db, ctx, webinar);
        await updateWebinarSession(session.id, webinar.id, publicScope.id, {
          watchedSeconds: input.watchedSeconds ?? 0,
          peakViewerCount: input.currentViewerCount,
          lastHeartbeatAt: new Date(),
        });
        return { ok: true };
      }),
    getFunnelSteps: protectedProcedure
      .input(z.object({ webinarId: z.number() }))
      .query(async ({ input, ctx }) => {
        const { orgId } = await requireLegacyWebinarInActiveOrg(ctx, input.webinarId);
        return getWebinarFunnelSteps(input.webinarId, orgId);
      }),
    saveFunnelSteps: protectedProcedure
      .input(z.object({ webinarId: z.number().int().positive(), steps: z.array(legacyWebinarFunnelStepSchema).max(100) }).strict())
      .mutation(async ({ input, ctx }) => {
        const { orgId } = await requireLegacyWebinarInActiveOrg(ctx, input.webinarId);
        await upsertWebinarFunnelSteps(input.webinarId, orgId, input.steps as any);
        return { ok: true };
      }),
    getStats: protectedProcedure
      .input(z.object({ webinarId: z.number() }))
      .query(async ({ input, ctx }) => {
        const { orgId } = await requireLegacyWebinarInActiveOrg(ctx, input.webinarId);
        return getWebinarStats(input.webinarId, orgId);
      }),
  }),

  // ── Members ────────────────────────────────────────────────────────────────
  members: router({
    listWithEnrollments: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMemberOrg(ctx, input?.orgId);
        return getMembersWithEnrollments(orgId);
      }),
    manualEnroll: protectedProcedure
      .input(z.object({
        userId: z.number().int().positive().optional(),
        email: z.string().email().optional(),
        courseId: z.number().int().positive(),
        orgId: z.number().optional(),
      }).refine((input) => Boolean(input.userId || input.email), {
        message: "A member email or user id is required.",
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMemberOrg(ctx, input.orgId);
        const course = await getCourseById(input.courseId);
        if (!course || course.orgId !== orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Course does not belong to the active organization." });
        }
        const learner = input.userId ? await getUserById(input.userId) : await getUserByEmail(input.email!);
        if (!learner || !(await getOrgMember(orgId, learner.id))) {
          throw new TRPCError({ code: "NOT_FOUND", message: "That learner is not a member of the active organization." });
        }
        const existing = await getEnrollmentIncludingInactive(input.courseId, learner.id);
        if (existing) {
          if (!existing.isActive) await reactivateEnrollment(existing.id);
          return { success: true, enrollmentId: existing.id, alreadyEnrolled: true };
        }
        const enrollment = await createEnrollment({
          courseId: input.courseId,
          userId: learner.id,
          orgId,
          amountPaid: 0,
          isActive: true,
          progressPct: 0,
          certificateIssued: false,
        });
        return { success: true, enrollmentId: enrollment?.id ?? null, alreadyEnrolled: false };
      }),
    createAndAdd: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        name: z.string().trim().min(1).max(255),
        email: z.string().email(),
        password: z.string().min(6, "Password must be at least 6 characters"),
        role: legacyMemberRoleSchema.default("user"),
        memberSubRole: legacyMemberSubRoleSchema.default("basic_member"),
        courseIds: z.array(z.number().int().positive()).max(100).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMemberOrg(ctx, input.orgId);
        const requestedRole = toOrganizationMemberRole(input.role);
        const callerMembership = await getOrgMember(orgId, ctx.user.id);
        const mayManageSuperAdmins = ["site_owner", "site_admin"].includes(ctx.user.role)
          || callerMembership?.role === "org_super_admin";
        if (requestedRole === "org_super_admin" && !mayManageSuperAdmins) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only a super administrator can grant super administrator access." });
        }

        let member = await getUserByEmail(input.email);
        if (member) {
          const existingMembership = await getOrgMember(orgId, member.id);
          if (!existingMembership) {
            await addOrgMember(orgId, member.id, requestedRole, ctx.user.id, input.memberSubRole);
          } else if (existingMembership.role === "org_super_admin" && !mayManageSuperAdmins) {
            throw new TRPCError({ code: "FORBIDDEN", message: "Only a super administrator can change this member's access." });
          } else {
            await updateOrgMemberRole(orgId, member.id, requestedRole, input.memberSubRole);
          }
        } else {
          const bcrypt = await import("bcryptjs");
          const passwordHash = await bcrypt.default.hash(input.password, 10);
          const openId = `manual_${nanoid(20)}`;
          await createManualUser({
            openId,
            name: input.name,
            email: input.email,
            passwordHash,
            role: "user",
            loginMethod: "email",
            emailVerified: true,
          });
          member = await getUserByEmail(input.email);
          if (!member) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The member account could not be created." });
          await addOrgMember(orgId, member.id, requestedRole, ctx.user.id, input.memberSubRole);
        }

        for (const courseId of [...new Set(input.courseIds ?? [])]) {
          const course = await getCourseById(courseId);
          if (!course || course.orgId !== orgId) {
            throw new TRPCError({ code: "FORBIDDEN", message: "Each selected course must belong to the active organization." });
          }
          const existing = await getEnrollmentIncludingInactive(courseId, member.id);
          if (existing && !existing.isActive) {
            await reactivateEnrollment(existing.id);
          } else if (!existing) {
            await createEnrollment({
              courseId,
              userId: member.id,
              orgId,
              amountPaid: 0,
              isActive: true,
              progressPct: 0,
              certificateIssued: false,
            });
          }
        }
        return { success: true, userId: member.id };
      }),
    bulkImport: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        users: z.array(z.object({
          name: z.string().trim().min(1).max(255),
          email: z.string().email(),
          password: z.string().min(6).optional(),
          role: legacyMemberRoleSchema.default("user"),
          memberSubRole: legacyMemberSubRoleSchema.default("basic_member"),
        })).min(1).max(500),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMemberOrg(ctx, input.orgId);
        const organization = await getOrgById(orgId);
        if (!organization) throw new TRPCError({ code: "NOT_FOUND", message: "Active organization not found." });
        const callerMembership = await getOrgMember(orgId, ctx.user.id);
        const mayManageSuperAdmins = ["site_owner", "site_admin"].includes(ctx.user.role)
          || callerMembership?.role === "org_super_admin";
        const organizationBaseUrl = getOrgBaseUrl(
          organization.slug,
          organization.customDomain,
          organization.domainVerificationStatus,
        );
        const bcrypt = await import("bcryptjs");
        let created = 0;
        let updated = 0;
        let failed = 0;
        let setupEmailsSent = 0;
        let setupEmailsFailed = 0;
        const errors: string[] = [];
        const importedMembers: Array<{ name: string; email: string; role: string; memberSubRole: string | null; status: "created" | "updated" }> = [];
        for (const candidate of input.users) {
          try {
            const requestedRole = toOrganizationMemberRole(candidate.role);
            if (requestedRole === "org_super_admin" && !mayManageSuperAdmins) {
              throw new Error("Only a super administrator can grant super administrator access");
            }
            const existingUser = await getUserByEmail(candidate.email);
            if (existingUser) {
              const existingMembership = await getOrgMember(orgId, existingUser.id);
              if (!existingMembership) {
                await addOrgMember(orgId, existingUser.id, requestedRole, ctx.user.id, candidate.memberSubRole);
              } else if (existingMembership.role === "org_super_admin" && !mayManageSuperAdmins) {
                throw new Error("Only a super administrator can change this member's access");
              } else {
                await updateOrgMemberRole(orgId, existingUser.id, requestedRole, candidate.memberSubRole);
              }
              updated++;
              importedMembers.push({
                name: candidate.name,
                email: candidate.email,
                role: requestedRole,
                memberSubRole: candidate.memberSubRole,
                status: "updated",
              });
              continue;
            }
            const requiresPasswordSetup = !candidate.password;
            const resetToken = requiresPasswordSetup ? nanoid(48) : undefined;
            const passwordHash = await bcrypt.default.hash(candidate.password ?? nanoid(48), 10);
            await createManualUser({
              openId: `manual_${nanoid(20)}`,
              name: candidate.name,
              email: candidate.email,
              passwordHash,
              role: "user",
              loginMethod: "email",
              emailVerified: !requiresPasswordSetup,
              resetToken,
              resetTokenExpiry: requiresPasswordSetup ? new Date(Date.now() + 24 * 60 * 60 * 1000) : undefined,
            });
            const newUser = await getUserByEmail(candidate.email);
            if (!newUser) throw new Error("The member account could not be created");
            await addOrgMember(orgId, newUser.id, requestedRole, ctx.user.id, candidate.memberSubRole);
            if (requiresPasswordSetup && resetToken) {
              const setupUrl = `${organizationBaseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;
              const wasSent = await sendEmailViaOrg({
                to: { name: candidate.name, email: candidate.email },
                subject: `Set up your ${organization.name} account`,
                htmlBody: buildMemberSetupEmailHtml(candidate.name, organization.name, setupUrl),
                previewText: `Choose your password to access ${organization.name}.`,
              }, orgId);
              if (wasSent) setupEmailsSent++;
              else {
                setupEmailsFailed++;
                errors.push(`${candidate.email}: the account was created, but its setup email could not be sent`);
              }
            }
            created++;
            importedMembers.push({
              name: candidate.name,
              email: candidate.email,
              role: requestedRole,
              memberSubRole: candidate.memberSubRole,
              status: "created",
            });
          } catch (error: any) {
            failed++;
            errors.push(`${candidate.email}: ${error?.message ?? "import failed"}`);
          }
        }
        return { total: input.users.length, created, updated, failed, errors, importedMembers, setupEmailsSent, setupEmailsFailed };
      }),
    updateMemberRole: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        userId: z.number().int().positive(),
        role: legacyMemberRoleSchema,
        memberSubRole: legacyMemberSubRoleSchema.default("basic_member"),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMemberOrg(ctx, input.orgId);
        const targetMembership = await getOrgMember(orgId, input.userId);
        if (!targetMembership) throw new TRPCError({ code: "NOT_FOUND", message: "Member not found in the active organization." });
        const callerMembership = await getOrgMember(orgId, ctx.user.id);
        const mayManageSuperAdmins = ["site_owner", "site_admin"].includes(ctx.user.role)
          || callerMembership?.role === "org_super_admin";
        if ((targetMembership.role === "org_super_admin" || input.role === "org_super_admin") && !mayManageSuperAdmins) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only a super administrator can change super administrator access." });
        }
        await updateOrgMemberRole(orgId, input.userId, toOrganizationMemberRole(input.role), input.memberSubRole);
        return { success: true };
      }),
    resetPassword: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        userId: z.number().int().positive(),
        newPassword: z.string().min(6, "Password must be at least 6 characters"),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMemberOrg(ctx, input.orgId);
        if (!(await getOrgMember(orgId, input.userId))) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Member not found in the active organization." });
        }
        const targetUser = await getUserById(input.userId);
        if (!targetUser) throw new TRPCError({ code: "NOT_FOUND", message: "Member account not found." });
        const callerIsPlatformAdmin = ["site_owner", "site_admin"].includes(ctx.user.role);
        if (["site_owner", "site_admin"].includes(targetUser.role) && !callerIsPlatformAdmin) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only a platform administrator can reset a platform administrator password." });
        }
        const bcrypt = await import("bcryptjs");
        const passwordHash = await bcrypt.default.hash(input.newPassword, 10);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable." });
        const { users } = await import("../drizzle/schema");
        await db.update(users).set({
          passwordHash,
          emailVerified: true,
          resetToken: null,
          resetTokenExpiry: null,
        }).where(eq(users.id, input.userId));
        return { success: true };
      }),
  }),

  // ── Email Marketing ────────────────────────────────────────────────────────
  emailMarketing: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input, ctx }) => {
        const { requireCurrentMarketingSchool } = await import("./lib/marketingAccess");
        await requireCurrentMarketingSchool(ctx.user, input.orgId);
        return listEmailCampaigns(input.orgId);
      }),
    stats: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input, ctx }) => {
        const { requireCurrentMarketingSchool } = await import("./lib/marketingAccess");
        await requireCurrentMarketingSchool(ctx.user, input.orgId);
        return getEmailCampaignStats(input.orgId);
      }),
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const { requireLegacyMarketingCampaign } = await import("./lib/course360LegacyEmailMarketing");
        return (await requireLegacyMarketingCampaign(ctx.user, input.id)).campaign;
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number(),
        name: z.string().min(1),
        subject: z.string().min(1),
        htmlBody: z.string().default(""),
        textBody: z.string().optional(),
        status: z.enum(["draft", "scheduled", "sending", "sent", "failed"]).optional(),
        scheduledAt: z.date().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { createLegacyMarketingDraft } = await import("./lib/course360LegacyEmailMarketing");
        return createLegacyMarketingDraft(ctx.user, input);
      }),
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        name: z.string().optional(),
        subject: z.string().optional(),
        htmlBody: z.string().optional(),
        textBody: z.string().optional(),
        status: z.enum(["draft", "scheduled", "sending", "sent", "failed"]).optional(),
        scheduledAt: z.date().optional().nullable(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { changeLegacyMarketingDraft } = await import("./lib/course360LegacyEmailMarketing");
        const { id, ...data } = input;
        return changeLegacyMarketingDraft(ctx.user, id, data);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { changeLegacyMarketingDraft } = await import("./lib/course360LegacyEmailMarketing");
        await changeLegacyMarketingDraft(ctx.user, input.id, null);
        return { ok: true };
      }),
    send: protectedProcedure
      .input(z.object({
        id: z.number(),
        audience: z.enum(["all_members", "enrolled_students", "custom"]).default("all_members"),
        courseId: z.number().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { requireLegacyMarketingCampaign } = await import("./lib/course360LegacyEmailMarketing");
        const { orgId } = await requireLegacyMarketingCampaign(ctx.user, input.id);
        // These compatibility fields historically did not filter recipients. Keep the same
        // exact-school member audience; do not introduce cross-school course/list expansion.
        const result = await emailCampaignsRouter.createCaller(ctx).campaigns.send({ campaignId: input.id, orgId });
        const { campaign } = await requireLegacyMarketingCampaign(ctx.user, input.id);
        return { sentCount: result.sentCount, failedCount: result.failedCount, total: campaign.recipientCount ?? result.sentCount + result.failedCount };
      }),
    analytics: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const { requireLegacyMarketingCampaign } = await import("./lib/course360LegacyEmailMarketing");
        const { campaign: c, db } = await requireLegacyMarketingCampaign(ctx.user, input.id);
        const { emailCampaignRecipients } = await import("../drizzle/schema");
        const { eq: eqDrizzle, desc: descDrizzle } = await import("drizzle-orm");
        const recipientRows = await db
          .select()
          .from(emailCampaignRecipients)
          .where(eqDrizzle(emailCampaignRecipients.campaignId, input.id))
          .orderBy(descDrizzle(emailCampaignRecipients.sentAt));
        const totalSent = recipientRows.filter((r: any) => r.status === "sent").length;
        const totalFailed = recipientRows.filter((r: any) => r.status === "failed").length;
        const totalOpened = recipientRows.filter((r: any) => r.openedAt != null).length;
        const totalClicked = recipientRows.filter((r: any) => r.clickedAt != null).length;
        const totalBounced = recipientRows.filter((r: any) => r.status === "bounced").length;
        return {
          campaign: c,
          summary: {
            totalRecipients: c.recipientCount ?? 0,
            totalSent,
            totalFailed,
            totalBounced,
            totalOpened,
            totalClicked,
            openRate: totalSent > 0 ? Math.round((totalOpened / totalSent) * 1000) / 10 : 0,
            clickRate: totalSent > 0 ? Math.round((totalClicked / totalSent) * 1000) / 10 : 0,
            clickToOpenRate: totalOpened > 0 ? Math.round((totalClicked / totalOpened) * 1000) / 10 : 0,
          },
          recipients: recipientRows,
        };
      }),
    duplicate: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { requireLegacyMarketingCampaign, createLegacyMarketingDraft } = await import("./lib/course360LegacyEmailMarketing");
        const { campaign: c, orgId } = await requireLegacyMarketingCampaign(ctx.user, input.id);
        return createLegacyMarketingDraft(ctx.user, {
          orgId,
          name: `${c.name} (Copy)`,
          templateId: c.templateId ?? undefined,
          subject: c.subject,
          htmlBody: c.htmlBody,
          textBody: c.textBody ?? undefined,
          status: "draft",
        });
      }),
  }),

  // ── Categories ─────────────────────────────────────────────────────────────
  categories: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyCategoryOrg(ctx, input?.orgId);
        return getCategoriesByOrg(orgId);
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        name: z.string().trim().min(1).max(255),
        slug: z.string().trim().min(1).max(255).optional(),
        description: z.string().max(5_000).optional(),
        color: z.string().max(32).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyCategoryOrg(ctx, input.orgId);
        const slug = input.slug ?? input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        return createCategory({
          orgId,
          name: input.name,
          slug,
          description: input.description ?? null,
          color: input.color ?? "#0ea5e9",
        });
      }),
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        data: z.object({
          name: z.string().trim().min(1).max(255).optional(),
          slug: z.string().trim().min(1).max(255).optional(),
          description: z.string().max(5_000).nullable().optional(),
          color: z.string().max(32).nullable().optional(),
          sortOrder: z.number().int().min(0).optional(),
        }).strict(),
      }))
      .mutation(async ({ input, ctx }) => {
        const category = await getCategoryById(input.id);
        if (!category) throw new TRPCError({ code: "NOT_FOUND", message: "Category not found" });
        const orgId = await requireActiveLegacyCategoryOrg(ctx);
        if (category.orgId !== orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Category does not belong to the active organization." });
        }
        return updateCategory(input.id, input.data);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const category = await getCategoryById(input.id);
        if (!category) throw new TRPCError({ code: "NOT_FOUND", message: "Category not found" });
        const orgId = await requireActiveLegacyCategoryOrg(ctx);
        if (category.orgId !== orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Category does not belong to the active organization." });
        }
        await deleteCategory(input.id);
        return { ok: true };
      }),
  }),

  // ── Groups ─────────────────────────────────────────────────────────────────
  groups: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyGroupOrg(ctx, input?.orgId);
        const groups = await getGroupsByOrg(orgId);
        return Promise.all(groups.map(async (group) => ({
          ...group,
          members: await getGroupMembers(group.id),
        })));
      }),
    listManaged: protectedProcedure
      .query(async ({ ctx }) => {
        const { orgId, isAdmin } = await getActiveLegacyGroupAccess(ctx);
        const groups = await getGroupsByOrg(orgId);
        const managedGroups = isAdmin
          ? groups
          : groups.filter((group) => group.managerId === ctx.user.id
            || (!!group.managerEmail && group.managerEmail.toLowerCase() === ctx.user.email.toLowerCase()));
        return Promise.all(managedGroups.map(async (group) => ({
          ...group,
          members: await getGroupMembers(group.id),
        })));
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        name: z.string().trim().min(1).max(255),
        managerName: z.string().max(255).optional(),
        managerTitle: z.string().max(255).optional(),
        managerEmail: z.string().email().max(320).optional(),
        managerPhone: z.string().max(50).optional(),
        productIds: z.array(z.number().int().positive()).max(100).optional(),
        seats: z.number().int().min(1).max(100_000).optional(),
        notes: z.string().max(10_000).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyGroupOrg(ctx, input.orgId);
        if (input.productIds?.length) {
          for (const courseId of input.productIds) {
            const course = await getCourseById(courseId);
            if (!course || course.orgId !== orgId) {
              throw new TRPCError({ code: "FORBIDDEN", message: "Group courses must belong to the active organization." });
            }
          }
        }
        return createGroup({
          orgId,
          name: input.name,
          managerName: input.managerName ?? null,
          managerTitle: input.managerTitle ?? null,
          managerEmail: input.managerEmail ?? null,
          managerPhone: input.managerPhone ?? null,
          productIds: input.productIds?.length ? JSON.stringify(input.productIds) : null,
          seats: input.seats ?? 10,
          notes: input.notes ?? null,
        });
      }),
    update: protectedProcedure
      .input(z.object({
        groupId: z.number(),
        data: z.object({
          name: z.string().trim().min(1).max(255).optional(),
          managerName: z.string().max(255).nullable().optional(),
          managerTitle: z.string().max(255).nullable().optional(),
          managerEmail: z.string().email().max(320).nullable().optional(),
          managerPhone: z.string().max(50).nullable().optional(),
          productIds: z.array(z.number().int().positive()).max(100).nullable().optional(),
          seats: z.number().int().min(1).max(100_000).optional(),
          notes: z.string().max(10_000).nullable().optional(),
        }).strict(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { orgId } = await requireLegacyGroupAdminInActiveOrg(ctx, input.groupId);
        if (input.data.productIds?.length) {
          for (const courseId of input.data.productIds) {
            const course = await getCourseById(courseId);
            if (!course || course.orgId !== orgId) {
              throw new TRPCError({ code: "FORBIDDEN", message: "Group courses must belong to the active organization." });
            }
          }
        }
        const { productIds, ...groupData } = input.data;
        return updateGroup(input.groupId, {
          ...groupData,
          ...(productIds === undefined ? {} : { productIds: productIds?.length ? JSON.stringify(productIds) : null }),
        });
      }),
    delete: protectedProcedure
      .input(z.object({ groupId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        await requireLegacyGroupAdminInActiveOrg(ctx, input.groupId);
        await deleteGroup(input.groupId);
        return { ok: true };
      }),
    addMember: protectedProcedure
      .input(z.object({ groupId: z.number(), email: z.string().email(), name: z.string().optional(), userId: z.number().optional() }))
      .mutation(async ({ input, ctx }) => {
        const { orgId, group } = await requireLegacyGroupInActiveOrg(ctx, input.groupId);
        if (input.userId && !await getOrgMember(orgId, input.userId)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Group members must belong to the active organization." });
        }
        const activeMembers = (await getGroupMembers(input.groupId)).filter((member) => member.status === "active");
        if (activeMembers.length >= group.seats) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This group is full." });
        }
        const duplicate = activeMembers.find((member) => member.email.toLowerCase() === input.email.toLowerCase());
        if (duplicate) return duplicate;
        return addGroupMember({ groupId: input.groupId, email: input.email, name: input.name ?? null, userId: input.userId ?? null });
      }),
    removeMember: protectedProcedure
      .input(z.object({ memberId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { getGroupMemberById } = await import("./lmsDb");
        const member = await getGroupMemberById(input.memberId);
        if (!member) throw new TRPCError({ code: "NOT_FOUND", message: "Group member not found" });
        await requireLegacyGroupInActiveOrg(ctx, member.groupId);
        await removeGroupMember(input.memberId);
        return { ok: true };
      }),
    assignSeat: protectedProcedure
      .input(z.object({
        groupId: z.number(),
        userId: z.number().optional(),
        email: z.string().email().optional(),
        name: z.string().max(255).optional(),
        orgId: z.number().optional(),
      }).refine((input) => input.userId !== undefined || input.email !== undefined, {
        message: "A learner identifier is required.",
      }))
      .mutation(async ({ ctx, input }) => {
        const { orgId, group } = await requireLegacyGroupInActiveOrg(ctx, input.groupId, input.orgId);
        const matchedUser = input.userId
          ? await getUserById(input.userId)
          : await getUserByEmail(input.email!);
        if (matchedUser && !await getOrgMember(orgId, matchedUser.id)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Group members must belong to the active organization." });
        }
        const email = matchedUser?.email ?? input.email!;
        const activeMembers = (await getGroupMembers(input.groupId)).filter((member) => member.status === "active");
        const existing = activeMembers.find((member) => member.email.toLowerCase() === email.toLowerCase());
        if (existing) return { ok: true, memberId: existing.id, alreadyAssigned: true };
        if (activeMembers.length >= group.seats) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This group is full." });
        }
        const member = await addGroupMember({
          groupId: input.groupId,
          userId: matchedUser?.id ?? null,
          email,
          name: input.name ?? matchedUser?.name ?? null,
          status: "active",
        });
        return { ok: true, memberId: member?.id ?? null, alreadyAssigned: false };
      }),
    revokeSeat: protectedProcedure
      .input(z.object({ memberId: z.number().optional(), seatId: z.number().optional() }).refine(
        (input) => input.memberId !== undefined || input.seatId !== undefined,
        { message: "A group member is required." },
      ))
      .mutation(async ({ input, ctx }) => {
        const { getGroupMemberById } = await import("./lmsDb");
        const member = await getGroupMemberById(input.memberId ?? input.seatId!);
        if (!member) throw new TRPCError({ code: "NOT_FOUND", message: "Group member not found" });
        await requireLegacyGroupInActiveOrg(ctx, member.groupId);
        await removeGroupMember(member.id);
        return { ok: true };
      }),
    bulkEnroll: protectedProcedure
      .input(z.object({ groupId: z.number(), courseId: z.number(), orgId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const { orgId, group } = await requireLegacyGroupInActiveOrg(ctx, input.groupId, input.orgId);
        const course = await getCourseById(input.courseId);
        if (!course || course.orgId !== orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Group and course must belong to the active organization." });
        }
        const members = await getGroupMembers(input.groupId);
        let enrolled = 0;
        let skipped = 0;
        for (const m of members) {
          if (m.status !== "active" || !m.userId || !await getOrgMember(orgId, m.userId)) {
            skipped++;
            continue;
          }
          const existing = await getEnrollment(input.courseId, m.userId);
          if (!existing) {
            await createEnrollment({ courseId: input.courseId, userId: m.userId, orgId, amountPaid: 0, isActive: true });
            enrolled++;
          } else {
            skipped++;
          }
        }
        return { enrolled, skipped, groupId: group.id };
      }),
    generateInviteLink: protectedProcedure
      .input(z.object({ groupId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { orgId, group } = await requireLegacyGroupInActiveOrg(ctx, input.groupId);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const token = nanoid(48);
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        await db.update(groups).set({ inviteToken: token, inviteExpiresAt: expiresAt }).where(and(
          eq(groups.id, group.id),
          eq(groups.orgId, orgId),
        ));
        const organization = await getOrgById(orgId);
        if (!organization?.slug) throw new TRPCError({ code: "NOT_FOUND", message: "Organization not found" });
        const inviteUrl = `${getOrgBaseUrl(organization.slug, organization.customDomain, organization.domainVerificationStatus)}/join-group?token=${encodeURIComponent(token)}`;
        return { token, inviteUrl, expiresAt };
      }),
    joinByInvite: publicProcedure
      .input(z.object({ token: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [group] = await db.select().from(groups).where(eq(groups.inviteToken, input.token)).limit(1);
        if (!group) throw new TRPCError({ code: "NOT_FOUND", message: "Invalid invite link" });
        if (!group.inviteExpiresAt || group.inviteExpiresAt.getTime() <= Date.now()) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "This invite link has expired" });
        }
        const publicScope = await resolvePublicOrganizationScope(db, ctx.req);
        if (!publicScope || publicScope.id !== group.orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Open this invitation on the inviting school's website." });
        }
        const userId = ctx.user?.id;
        if (!userId) throw new TRPCError({ code: "UNAUTHORIZED" });
        const memberIdentity = await getUserById(userId);
        const email = (ctx.user?.email ?? memberIdentity?.email)?.trim().toLowerCase();
        if (!email) throw new TRPCError({ code: "BAD_REQUEST", message: "An email address is required to accept this invitation" });
        const members = await getGroupMembers(group.id);
        const existing = members.find((member) => member.userId === userId || member.email.toLowerCase() === email);
        if (existing?.status === "active") return { ok: true, groupId: group.id, groupName: group.name, alreadyMember: true };
        const usedSeats = members.filter((member) => member.status === "active").length;
        if (group.seats && usedSeats >= group.seats) throw new TRPCError({ code: "FORBIDDEN", message: "This group is full" });
        if (!await getOrgMember(group.orgId, userId)) {
          await addOrgMember(group.orgId, userId, "member", undefined, "group_member");
        }
        const memberValues = {
          userId,
          email,
          name: memberIdentity?.name ?? null,
          status: "active" as const,
        };
        if (existing) {
          await db.update(groupMembers).set(memberValues).where(eq(groupMembers.id, existing.id));
        } else {
          await db.insert(groupMembers).values({ groupId: group.id, ...memberValues });
        }
        return { ok: true, groupId: group.id, groupName: group.name, alreadyMember: false };
      }),
    bulkImportCSV: protectedProcedure
      .input(z.object({
        groupId: z.number(),
        rows: z.array(z.object({ email: z.string().email(), name: z.string().max(255).optional() })).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { orgId, group } = await requireLegacyGroupInActiveOrg(ctx, input.groupId);
        const rows = input.rows ?? [];
        const existingMembers = await getGroupMembers(input.groupId);
        const existingEmails = new Set(existingMembers.filter((member) => member.status !== "removed").map((member) => member.email.toLowerCase()));
        let usedSeats = existingMembers.filter((member) => member.status === "active").length;
        let added = 0; let skipped = 0;
        for (const row of rows) {
          const email = row.email.toLowerCase();
          if (existingEmails.has(email)) { skipped++; continue; }
          if (usedSeats >= group.seats) { skipped++; continue; }
          const user = await getUserByEmail(email);
          if (user && !await getOrgMember(orgId, user.id)) { skipped++; continue; }
          await addGroupMember({
            groupId: input.groupId,
            userId: user?.id ?? null,
            email,
            name: row.name ?? user?.name ?? null,
            status: "active",
          });
          existingEmails.add(email);
          usedSeats++;
          added++;
        }
        return { added, skipped };
      }),
  }),

  // ── Discussions ────────────────────────────────────────────────────────────
  discussions: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), courseId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyDiscussionOrg(ctx, input?.orgId);
        await assertLegacyDiscussionOrAssignmentCourse(orgId, input?.courseId);
        return getDiscussionsByOrg(orgId, input?.courseId);
      }),
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const discussion = await requireLegacyDiscussionInActiveOrg(ctx, input.id);
        const replies = await getRepliesByDiscussion(input.id, discussion.orgId);
        return { ...discussion, replies };
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        courseId: z.number().int().positive().optional(),
        title: z.string().trim().min(1).max(500),
        body: z.string().max(20_000).optional(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyDiscussionOrg(ctx, input.orgId);
        await assertLegacyDiscussionOrAssignmentCourse(orgId, input.courseId);
        return createDiscussion({
          orgId,
          courseId: input.courseId ?? null,
          title: input.title,
          body: input.body ?? null,
          authorId: ctx.user.id,
          authorName: (ctx.user as any).name ?? null,
        });
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), data: legacyDiscussionUpdateSchema }).strict())
      .mutation(async ({ input, ctx }) => {
        const discussion = await requireLegacyDiscussionInActiveOrg(ctx, input.id);
        await assertLegacyDiscussionOrAssignmentCourse(discussion.orgId, input.data.courseId);
        return updateDiscussion(input.id, discussion.orgId, input.data);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }).strict())
      .mutation(async ({ input, ctx }) => {
        const discussion = await requireLegacyDiscussionInActiveOrg(ctx, input.id);
        await deleteDiscussion(input.id, discussion.orgId);
        return { ok: true };
      }),
    reply: protectedProcedure
      .input(z.object({ discussionId: z.number().int().positive(), body: z.string().trim().min(1).max(20_000) }).strict())
      .mutation(async ({ ctx, input }) => {
        const discussion = await requireLegacyDiscussionInActiveOrg(ctx, input.discussionId);
        return createDiscussionReply({
          discussionId: input.discussionId,
          body: input.body,
          authorId: ctx.user.id,
          authorName: (ctx.user as any).name ?? null,
          isInstructorReply: true,
        }, discussion.orgId);
      }),
    learnerList: protectedProcedure
      .input(z.object({ courseId: z.number().int().positive() }).strict())
      .query(async ({ ctx, input }) => {
        const course = await requireLegacyLearnerDiscussionCourse(ctx, input.courseId);
        return getDiscussionsByOrg(course.orgId, input.courseId);
      }),
    learnerCreate: protectedProcedure
      .input(z.object({
        courseId: z.number().int().positive(),
        title: z.string().trim().min(1).max(500),
        body: z.string().trim().min(1).max(20_000).optional(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const course = await requireLegacyLearnerDiscussionCourse(ctx, input.courseId);
        return createDiscussion({
          orgId: course.orgId,
          courseId: course.id,
          title: input.title,
          body: input.body ?? null,
          authorId: ctx.user.id,
          authorName: (ctx.user as any).name ?? null,
        });
      }),
  }),

  // ── Assignments ────────────────────────────────────────────────────────────
  assignments: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyAssignmentOrg(ctx, input?.orgId);
        return getAssignmentsByOrg(orgId);
      }),
    get: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }).strict())
      .query(async ({ input, ctx }) => {
        const assignment = await requireLegacyAssignmentInActiveOrg(ctx, input.id);
        const submissions = await getSubmissionsByAssignment(input.id, assignment.orgId);
        return {
          ...assignment,
          submissions: submissions.map((submission) => ({
            ...submission,
            studentName: submission.userName,
            studentEmail: submission.userEmail,
          })),
        };
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        courseId: z.number().int().positive().optional(),
        title: z.string().trim().min(1).max(500),
        description: z.string().max(20_000).optional(),
        dueDate: z.coerce.date().optional(),
        maxScore: z.number().int().min(0).max(1_000_000).optional(),
        status: z.enum(["draft", "active", "closed"]).optional(),
        allowFileUpload: z.boolean().optional(),
        allowTextSubmission: z.boolean().optional(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyAssignmentOrg(ctx, input.orgId);
        await assertLegacyDiscussionOrAssignmentCourse(orgId, input.courseId);
        return createAssignment({
          orgId,
          courseId: input.courseId ?? null,
          title: input.title,
          description: input.description ?? null,
          dueDate: input.dueDate ?? null,
          maxScore: input.maxScore,
          status: input.status,
          allowFileUpload: input.allowFileUpload,
          allowTextSubmission: input.allowTextSubmission,
        });
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), data: legacyAssignmentUpdateSchema }).strict())
      .mutation(async ({ input, ctx }) => {
        const assignment = await requireLegacyAssignmentInActiveOrg(ctx, input.id);
        await assertLegacyDiscussionOrAssignmentCourse(assignment.orgId, input.data.courseId);
        return updateAssignment(input.id, assignment.orgId, input.data);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }).strict())
      .mutation(async ({ input, ctx }) => {
        const assignment = await requireLegacyAssignmentInActiveOrg(ctx, input.id);
        await deleteAssignment(input.id, assignment.orgId);
        return { ok: true };
      }),
    submissions: protectedProcedure
      .input(z.object({ assignmentId: z.number().int().positive() }).strict())
      .query(async ({ input, ctx }) => {
        const assignment = await requireLegacyAssignmentInActiveOrg(ctx, input.assignmentId);
        return getSubmissionsByAssignment(input.assignmentId, assignment.orgId);
      }),
    grade: protectedProcedure
      .input(z.object({
        submissionId: z.number().int().positive(),
        grade: z.string().trim().min(1).max(32),
        score: z.number().int().min(0).nullable(),
        feedback: z.string().max(20_000).nullable(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const submission = await getSubmissionById(input.submissionId);
        if (!submission) throw new TRPCError({ code: "NOT_FOUND", message: "Assignment submission not found" });
        const assignment = await requireLegacyAssignmentInActiveOrg(ctx, submission.assignmentId);
        if (input.score !== null && assignment.maxScore !== null && input.score > assignment.maxScore) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Score cannot exceed the assignment maximum." });
        }
        return gradeSubmission(input.submissionId, assignment.id, assignment.orgId, input.grade, input.score, input.feedback);
      }),
  }),

  // ── Notes ──────────────────────────────────────────────────────────────────
  notes: router({
    byLesson: protectedProcedure
      .input(z.object({ courseId: z.number().int().positive(), lessonId: z.number().int().positive() }).strict())
      .query(async ({ ctx, input }) => {
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, input.courseId, input.lessonId);
        return getNotesByLesson(ctx.user.id, course.id, input.lessonId, enrollment.id);
      }),
    byCourse: protectedProcedure
      .input(z.object({ courseId: z.number().int().positive() }).strict())
      .query(async ({ ctx, input }) => {
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, input.courseId);
        return getNotesByCourse(ctx.user.id, course.id, enrollment.id);
      }),
    create: protectedProcedure
      .input(z.object({
        lessonId: z.number().int().positive(),
        courseId: z.number().int().positive(),
        content: z.string().trim().min(1).max(20_000),
        videoTimestamp: z.number().min(0).max(86_400).optional(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, input.courseId, input.lessonId);
        return createNote({ userId: ctx.user.id, lessonId: input.lessonId, courseId: course.id, enrollmentId: enrollment.id, content: input.content, videoTimestamp: input.videoTimestamp });
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), content: z.string().trim().min(1).max(20_000) }).strict())
      .mutation(async ({ input, ctx }) => {
        const { getNoteById } = await import("./lmsDb");
        const note = await getNoteById(input.id);
        if (!note || note.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "You can only update your own notes" });
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, note.courseId, note.lessonId);
        if (note.enrollmentId !== enrollment.id) throw new TRPCError({ code: "FORBIDDEN", message: "This note belongs to another enrollment." });
        return updateNote(input.id, ctx.user.id, course.id, enrollment.id, input.content);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }).strict())
      .mutation(async ({ input, ctx }) => {
        const { getNoteById } = await import("./lmsDb");
        const note = await getNoteById(input.id);
        if (!note || note.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "You can only delete your own notes" });
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, note.courseId, note.lessonId);
        if (note.enrollmentId !== enrollment.id) throw new TRPCError({ code: "FORBIDDEN", message: "This note belongs to another enrollment." });
        await deleteNote(input.id, ctx.user.id, course.id, enrollment.id);
        return { ok: true };
      }),
  }),

  // ── Bookmarks ──────────────────────────────────────────────────────────────
  bookmarks: router({
    byCourse: protectedProcedure
      .input(z.object({ courseId: z.number().int().positive() }).strict())
      .query(async ({ ctx, input }) => {
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, input.courseId);
        return getBookmarksByCourse(ctx.user.id, course.id, enrollment.id);
      }),
    create: protectedProcedure
      .input(z.object({ lessonId: z.number().int().positive(), courseId: z.number().int().positive(), label: z.string().trim().min(1).max(255).optional() }).strict())
      .mutation(async ({ ctx, input }) => {
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, input.courseId, input.lessonId);
        const existing = await getBookmark(ctx.user.id, course.id, input.lessonId, enrollment.id);
        if (existing) return existing;
        return createBookmark({ userId: ctx.user.id, lessonId: input.lessonId, courseId: course.id, enrollmentId: enrollment.id, label: input.label });
      }),
    toggle: protectedProcedure
      .input(z.object({ courseId: z.number().int().positive(), lessonId: z.number().int().positive() }).strict())
      .mutation(async ({ ctx, input }) => {
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, input.courseId, input.lessonId);
        const existing = await getBookmark(ctx.user.id, course.id, input.lessonId, enrollment.id);
        if (existing) {
          await deleteBookmark(existing.id, ctx.user.id, course.id, enrollment.id);
          return { bookmarked: false };
        }
        await createBookmark({ userId: ctx.user.id, lessonId: input.lessonId, courseId: course.id, enrollmentId: enrollment.id });
        return { bookmarked: true };
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }).strict())
      .mutation(async ({ input, ctx }) => {
        const { getBookmarkById } = await import("./lmsDb");
        const bookmark = await getBookmarkById(input.id);
        if (!bookmark || bookmark.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "You can only delete your own bookmarks" });
        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, bookmark.courseId, bookmark.lessonId);
        if (bookmark.enrollmentId !== enrollment.id) throw new TRPCError({ code: "FORBIDDEN", message: "This bookmark belongs to another enrollment." });
        await deleteBookmark(input.id, ctx.user.id, course.id, enrollment.id);
        return { ok: true };
      }),
  }),

  // ── Dashboard ──────────────────────────────────────────────────────────────
  dashboard: router({
    metrics: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), days: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getDashboardMetrics(orgId, input?.days ?? 30);
      }),
    chartData: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), days: z.number().optional(), groupBy: z.enum(["day", "week", "month"]).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getRevenueChartData(orgId, input?.days ?? 30, input?.groupBy ?? "day");
      }),
    recentActivity: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), limit: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getRecentActivity(orgId, input?.limit ?? 20);
      }),
    recentCourses: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), limit: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getRecentlyEditedCourses(orgId, input?.limit ?? 6);
      }),
    schoolCourses: protectedProcedure
      .input(z.object({ orgSlug: z.string().trim().min(1).max(120).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyLearnerDashboardOrg(ctx, input?.orgSlug);
        return getCourse360LaunchLmsSchoolCourses(ctx.user.id, orgId);
      }),
    enrolledCourses: protectedProcedure
      .input(z.object({ orgSlug: z.string().trim().min(1).max(120).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyLearnerDashboardOrg(ctx, input?.orgSlug);
        return getEnrolledCoursesForUser(ctx.user.id, orgId);
      }),
  }),

  // ── Analytics ──────────────────────────────────────────────────────────────
  analytics: router({
    overview: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getLmsAnalyticsByOrg(orgId);
      }),
    byGroup: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), groupId: z.number().optional(), dateFrom: z.date().optional(), dateTo: z.date().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getOrgAnalyticsByGroup(orgId, { groupId: input?.groupId, dateFrom: input?.dateFrom, dateTo: input?.dateTo });
      }),
    courses: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), dateFrom: z.date().optional(), dateTo: z.date().optional(), groupBy: z.enum(["day", "week", "month"]).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getOrgCourseAnalytics(orgId, { dateFrom: input?.dateFrom, dateTo: input?.dateTo, groupBy: input?.groupBy });
      }),
    /** Totals for the Engagement Analytics page (same numbers as overview). */
    summary: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getLmsAnalyticsByOrg(orgId);
      }),
    /** Course enrollments over time, for the Org Analytics page. */
    courseAnalytics: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), dateFrom: z.date().optional(), dateTo: z.date().optional(), groupBy: z.enum(["day", "week", "month"]).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getOrgCourseAnalytics(orgId, { dateFrom: input?.dateFrom, dateTo: input?.dateTo, groupBy: input?.groupBy });
      }),
    /** Quiz attempts over time, for the Org Analytics page. */
    quizAnalytics: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), dateFrom: z.date().optional(), dateTo: z.date().optional(), groupBy: z.enum(["day", "week", "month"]).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireLegacyReportingOrg(ctx, input?.orgId);
        return getOrgQuizAnalytics(orgId, { dateFrom: input?.dateFrom, dateTo: input?.dateTo, groupBy: input?.groupBy });
      }),
  }),

  // ── Activity ───────────────────────────────────────────────────────────────
  activity: router({
    log: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        events: z.array(activityEventInput).min(1).max(50),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActivityWriteOrg(ctx, input.orgId);
        const resolvedEvents = await Promise.all(input.events.map(async (event) => ({
          event,
          context: await resolveActivityEventContext(orgId, event),
        })));
        await insertActivityEvents(resolvedEvents.map(({ event, context }) => ({
          orgId,
          userId: ctx.user.id,
          eventType: event.eventType,
          courseId: context.courseId,
          lessonId: event.lessonId ?? null,
          quizId: event.quizId ?? null,
          pageUrl: event.pageUrl ?? null,
          pageTitle: event.pageTitle ?? null,
          durationMs: event.durationMs ?? null,
          videoPositionSec: event.videoPositionSec ?? null,
          videoDurationSec: event.videoDurationSec ?? null,
          metadata: event.metadata ? JSON.stringify(event.metadata) : null,
          sessionKey: event.sessionKey ?? null,
          referrer: event.referrer ?? null,
        })));
        return { ok: true, accepted: resolvedEvents.length };
      }),
    list: protectedProcedure
      .input(z.object({
        orgId: z.number().int().positive().optional(),
        allOrganizations: z.boolean().optional(),
        userId: z.number().int().positive().optional(),
        courseId: z.number().int().positive().optional(),
        eventType: z.enum(ACTIVITY_EVENT_TYPES).optional(),
        dateFrom: z.string().date().optional(),
        dateTo: z.string().date().optional(),
        limit: z.number().int().min(1).max(100).default(50),
        offset: z.number().int().min(0).default(0),
      }).optional())
      .query(async ({ ctx, input }) => {
        if (input?.allOrganizations && input.orgId !== undefined) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Choose one organization or all organizations, not both." });
        }
        if (input?.allOrganizations && !isPlatformAdministrator(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Platform administrator access is required for an all-organization activity report." });
        }
        const dateFrom = input?.dateFrom ? new Date(`${input.dateFrom}T00:00:00.000Z`) : undefined;
        const dateTo = input?.dateTo ? new Date(`${input.dateTo}T23:59:59.999Z`) : undefined;
        if (dateFrom && dateTo && dateFrom > dateTo) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "End date must be on or after start date." });
        }
        const options = {
          userId: input?.userId,
          courseId: input?.courseId,
          eventType: input?.eventType,
          dateFrom,
          dateTo,
          limit: input?.limit ?? 50,
          offset: input?.offset ?? 0,
        };
        if (input?.allOrganizations) {
          const [events, total] = await Promise.all([
            getActivityEventsAcrossOrganizations(options),
            countActivityEventsAcrossOrganizations(options),
          ]);
          return { events, total, orgId: null, scope: "platform" as const };
        }
        const orgId = await requireActivityReportOrg(ctx, input?.orgId);
        const [events, total] = await Promise.all([
          getActivityEventsByOrg(orgId, options),
          countActivityEventsByOrg(orgId, options),
        ]);
        return { events, total, orgId, scope: "organization" as const };
      }),
    memberList: protectedProcedure
      .input(z.object({ orgId: z.number().int().positive().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActivityReportOrg(ctx, input?.orgId);
        return getActivityMemberList(orgId);
      }),
    courseList: protectedProcedure
      .input(z.object({ orgId: z.number().int().positive().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActivityReportOrg(ctx, input?.orgId);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
        return db.select({ id: lmsCourses.id, title: lmsCourses.title })
          .from(lmsCourses)
          .where(eq(lmsCourses.orgId, orgId))
          .orderBy(asc(lmsCourses.title));
      }),
  }),

  // ── Coupons ────────────────────────────────────────────────────────────────
  coupons: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), includeInactive: z.boolean().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireOrgId(ctx.user.id);
        if (input?.orgId && input.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Coupon administration must use the active organization." });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        return getCouponsByOrg(orgId, input?.includeInactive ?? false);
      }),
    listTargetableProducts: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireOrgId(ctx.user.id);
        if (input?.orgId && input.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Coupon targets must use the active organization." });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        return listCouponTargetableProducts(db, orgId);
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        code: z.string().min(1).max(64),
        discountType: z.enum(["percentage", "fixed"]),
        discountValue: z.number().positive(),
        maxUses: z.number().int().positive().nullable().optional(),
        expiresAt: z.date().nullable().optional(),
        targetScope: z.enum(["all", "content_types", "products"]).default("all"),
        targetContentTypes: z.array(z.enum(COUPON_TARGET_CONTENT_TYPES)).default([]),
        targetProducts: z.array(z.object({
          contentType: z.enum(COUPON_TARGET_CONTENT_TYPES),
          productId: z.number().int().positive(),
        })).default([]),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireOrgId(ctx.user.id);
        if (input.orgId && input.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Coupon administration must use the active organization." });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        const contentTypes = parseCouponTargetContentTypes(input.targetContentTypes);
        const productTargets = parseCouponProductTargets(input.targetProducts);
        if (input.targetScope === "content_types" && contentTypes.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Choose at least one content type for this discount code." });
        }
        if (input.targetScope === "products" && productTargets.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Choose at least one product for this discount code." });
        }
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        if (input.targetScope === "products") {
          await assertCouponProductTargetsBelongToOrg(db, orgId, productTargets);
        }
        return createCoupon({
          orgId,
          code: input.code.trim().toUpperCase(),
          discountType: input.discountType,
          discountValue: input.discountValue,
          maxUses: input.maxUses ?? null,
          expiresAt: input.expiresAt ?? null,
          targetScope: input.targetScope,
          targetContentTypes: input.targetScope === "content_types" ? JSON.stringify(contentTypes) : null,
          targetProducts: input.targetScope === "products" ? JSON.stringify(productTargets) : null,
          isActive: true,
        });
      }),
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        orgId: z.number().optional(),
        code: z.string().min(1).max(64).optional(),
        discountType: z.enum(["percentage", "fixed"]).optional(),
        discountValue: z.number().positive().optional(),
        maxUses: z.number().int().positive().nullable().optional(),
        expiresAt: z.date().nullable().optional(),
        isActive: z.boolean().optional(),
        targetScope: z.enum(["all", "content_types", "products"]).optional(),
        targetContentTypes: z.array(z.enum(COUPON_TARGET_CONTENT_TYPES)).optional(),
        targetProducts: z.array(z.object({
          contentType: z.enum(COUPON_TARGET_CONTENT_TYPES),
          productId: z.number().int().positive(),
        })).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const { getCouponById } = await import("./lmsDb");
        const coupon = await getCouponById(input.id);
        if (!coupon) throw new TRPCError({ code: "NOT_FOUND", message: "Coupon not found" });
        const orgId = await requireOrgId(ctx.user.id);
        if (input.orgId && input.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Coupon administration must use the active organization." });
        if (coupon.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Coupon does not belong to the active organization" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        if ((input.targetContentTypes || input.targetProducts) && !input.targetScope) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Specify a target scope when updating discount targets." });
        }
        const contentTypes = parseCouponTargetContentTypes(input.targetContentTypes ?? []);
        const productTargets = parseCouponProductTargets(input.targetProducts ?? []);
        if (input.targetScope === "content_types" && contentTypes.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Choose at least one content type for this discount code." });
        }
        if (input.targetScope === "products") {
          if (productTargets.length === 0) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Choose at least one product for this discount code." });
          }
          const { getDb } = await import("./db");
          const db = await getDb();
          if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
          await assertCouponProductTargetsBelongToOrg(db, coupon.orgId, productTargets);
        }
        const { id, orgId: _orgId, ...data } = input;
        const updateData = {
          ...data,
          code: data.code ? data.code.trim().toUpperCase() : undefined,
          targetContentTypes: input.targetScope === undefined ? undefined : input.targetScope === "content_types" ? JSON.stringify(contentTypes) : null,
          targetProducts: input.targetScope === undefined ? undefined : input.targetScope === "products" ? JSON.stringify(productTargets) : null,
        };
        return updateCoupon(id, updateData);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number(), orgId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const { getCouponById } = await import("./lmsDb");
        const coupon = await getCouponById(input.id);
        if (!coupon) throw new TRPCError({ code: "NOT_FOUND", message: "Coupon not found" });
        const orgId = await requireOrgId(ctx.user.id);
        if (input.orgId && input.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Coupon administration must use the active organization." });
        if (coupon.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Coupon does not belong to the active organization" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        await updateCoupon(input.id, { isActive: false });
        return { success: true };
      }),
  }),

  // ── Notifications ──────────────────────────────────────────────────────────
  notifications: router({
    getOrgSettings: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx, input?.orgId);
        return getOrgNotificationSettings(orgId);
      }),
    updateOrgSettings: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        settings: z.object({
          enrollment: z.boolean().optional(),
          completion: z.boolean().optional(),
          quizResult: z.boolean().optional(),
          reminder: z.boolean().optional(),
          announcement: z.boolean().optional(),
          weeklyDigest: z.boolean().optional(),
        }),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx, input.orgId);
        return updateOrgNotificationSettings(orgId, input.settings);
      }),
  }),

  // ── Revenue Partners ───────────────────────────────────────────────────────
  revenuePartners: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx, input?.orgId);
        return getRevenuePartnersByOrg(orgId);
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        name: z.string(),
        email: z.string(),
        shareType: z.enum(["percentage", "fixed"]).optional(),
        shareValue: z.number().optional(),
        appliesTo: z.enum(["all", "specific"]).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx, input.orgId);
        return createRevenuePartner({
          orgId,
          name: input.name,
          email: input.email,
          shareType: input.shareType ?? "percentage",
          shareValue: input.shareValue ?? 10,
          appliesTo: input.appliesTo ?? "all",
        });
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number(), data: z.record(z.string(), z.unknown()) }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx);
        const partner = await getRevenuePartnerById(input.id);
        if (!partner) throw new TRPCError({ code: "NOT_FOUND", message: "Revenue partner not found" });
        if (partner.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Revenue partner does not belong to the active organization." });
        const data = { ...input.data } as Record<string, unknown>;
        delete data.orgId;
        return updateRevenuePartner(input.id, data as any);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx);
        const partner = await getRevenuePartnerById(input.id);
        if (!partner) throw new TRPCError({ code: "NOT_FOUND", message: "Revenue partner not found" });
        if (partner.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Revenue partner does not belong to the active organization." });
        await deleteRevenuePartner(input.id);
        return { ok: true };
      }),
  }),

  // ── Course Orders ──────────────────────────────────────────────────────────
  courseOrders: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx, input?.orgId);
        return getCourseOrdersByOrg(orgId);
      }),
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx);
        const order = await getCourseOrderById(input.id);
        if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "Course order not found" });
        if (order.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Course order does not belong to the active organization." });
        return order;
      }),
    create: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), userId: z.number().optional(), courseId: z.number().optional(), customerEmail: z.string(), amount: z.number().optional(), status: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx, input.orgId);
        if (input.courseId) {
          const course = await getCourseById(input.courseId);
          if (!course || course.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Course does not belong to the active organization" });
        }
        return createCourseOrder({ orgId, userId: input.userId ?? null, courseId: input.courseId ?? null, customerEmail: input.customerEmail, amount: input.amount ?? 0, status: (input.status ?? "pending") as any });
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number(), data: z.record(z.string(), z.unknown()) }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx);
        const order = await getCourseOrderById(input.id);
        if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "Course order not found" });
        if (order.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Course order does not belong to the active organization." });
        const data = { ...input.data } as Record<string, unknown>;
        delete data.orgId;
        return updateCourseOrder(input.id, data as any);
      }),
    stats: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyOperationalOrg(ctx, input?.orgId);
        return getCourseOrderStats(orgId);
      }),
  }),

  // ── Memberships ────────────────────────────────────────────────────────────
  memberships: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveMembershipOrg(ctx, input?.orgId);
        return getMembershipsByOrg(orgId);
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        name: z.string().trim().min(1).max(255),
        description: z.string().max(20_000).optional(),
        price: z.number().finite().min(0).optional(),
        billingInterval: z.enum(["monthly", "yearly", "one_time"]).optional(),
        trialDays: z.number().int().min(0).max(365).optional(),
        enrollmentClosed: z.boolean().optional(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveMembershipOrg(ctx, input.orgId);
        return createMembership({
          orgId,
          name: input.name,
          description: input.description ?? null,
          price: input.price ?? 0,
          billingInterval: input.billingInterval ?? "monthly",
          trialDays: input.trialDays ?? 0,
          enrollmentClosed: input.enrollmentClosed ?? false,
          courseIds: "[]",
        });
      }),
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        name: z.string().trim().min(1).max(255).optional(),
        description: z.string().max(20_000).optional(),
        price: z.number().finite().min(0).optional(),
        billingInterval: z.enum(["monthly", "yearly", "one_time"]).optional(),
        trialDays: z.number().int().min(0).max(365).optional(),
        isActive: z.boolean().optional(),
        enrollmentClosed: z.boolean().optional(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const membership = await requireLegacyMembershipAccess(ctx, input.id);
        const { id, ...data } = input;
        return updateMembership(id, membership.orgId, data);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const membership = await requireLegacyMembershipAccess(ctx, input.id);
        await deleteMembership(input.id, membership.orgId);
        return { ok: true };
      }),
    getMembers: protectedProcedure
      .input(z.object({ membershipId: z.number() }))
      .query(async ({ ctx, input }) => {
        await requireLegacyMembershipAccess(ctx, input.membershipId);
        return getMembershipMembers(input.membershipId);
      }),
    addMember: protectedProcedure
      .input(z.object({ membershipId: z.number(), userId: z.number(), status: legacyMembershipMemberStatusSchema.optional() }))
      .mutation(async ({ ctx, input }) => {
        const membership = await requireLegacyMembershipAccess(ctx, input.membershipId);
        const organizationMember = await getOrgMember(membership.orgId, input.userId);
        if (!organizationMember) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Membership members must belong to the active organization." });
        }
        return addMembershipMember({ membershipId: input.membershipId, userId: input.userId, status: input.status ?? "active" });
      }),
    updateMember: protectedProcedure
      .input(z.object({
        id: z.number(),
        status: legacyMembershipMemberStatusSchema.optional(),
        expiresAt: z.coerce.date().nullable().optional(),
        cancelledAt: z.coerce.date().nullable().optional(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const membershipId = await getMembershipIdByMemberRecordId(input.id);
        if (!membershipId) throw new TRPCError({ code: "NOT_FOUND", message: "Membership member not found" });
        await requireLegacyMembershipAccess(ctx, membershipId);
        const { id, ...data } = input;
        await updateMembershipMember(id, membershipId, data);
        return { ok: true };
      }),
    removeMember: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const membershipId = await getMembershipIdByMemberRecordId(input.id);
        if (!membershipId) throw new TRPCError({ code: "NOT_FOUND", message: "Membership member not found" });
        await requireLegacyMembershipAccess(ctx, membershipId);
        await removeMembershipMember(input.id, membershipId);
        return { ok: true };
      }),
    getContent: protectedProcedure
      .input(z.object({ membershipId: z.number() }))
      .query(async ({ ctx, input }) => {
        await requireLegacyMembershipAccess(ctx, input.membershipId);
        return getMembershipContentItems(input.membershipId);
      }),
    addContent: protectedProcedure
      .input(z.object({ membershipId: z.number(), contentType: legacyMembershipContentTypeSchema, contentId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const membership = await requireLegacyMembershipAccess(ctx, input.membershipId);
        await assertLegacyMembershipContentTarget(membership.orgId, input.contentType, input.contentId);
        return addMembershipContent(input);
      }),
    removeContent: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const membershipId = await getMembershipIdByContentRecordId(input.id);
        if (!membershipId) throw new TRPCError({ code: "NOT_FOUND", message: "Membership content item not found" });
        await requireLegacyMembershipAccess(ctx, membershipId);
        await removeMembershipContent(input.id, membershipId);
        return { ok: true };
      }),
    getRules: protectedProcedure
      .input(z.object({ membershipId: z.number() }))
      .query(async ({ ctx, input }) => {
        await requireLegacyMembershipAccess(ctx, input.membershipId);
        return getMembershipRules(input.membershipId);
      }),
    addRule: protectedProcedure
      .input(z.object({
        membershipId: z.number(),
        triggerType: legacyMembershipRuleTriggerSchema,
        triggerEntityId: z.number().optional(),
        triggerTag: z.string().trim().min(1).max(255).optional(),
        action: legacyMembershipActionSchema.optional(),
      }).strict())
      .mutation(async ({ ctx, input }) => {
        const membership = await requireLegacyMembershipAccess(ctx, input.membershipId);
        if (input.triggerType === "tag_added" && !input.triggerTag) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Tag-triggered rules require a tag." });
        }
        await assertLegacyMembershipRuleTarget(membership.orgId, input.triggerType, input.triggerEntityId);
        return addMembershipRule({ ...input, action: input.action ?? "add_to_membership" });
      }),
    updateRule: protectedProcedure
      .input(z.object({ id: z.number(), isActive: z.boolean() }).strict())
      .mutation(async ({ ctx, input }) => {
        const membershipId = await getMembershipIdByRuleRecordId(input.id);
        if (!membershipId) throw new TRPCError({ code: "NOT_FOUND", message: "Membership rule not found" });
        await requireLegacyMembershipAccess(ctx, membershipId);
        await updateMembershipRule(input.id, membershipId, { isActive: input.isActive });
        return { ok: true };
      }),
    removeRule: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const membershipId = await getMembershipIdByRuleRecordId(input.id);
        if (!membershipId) throw new TRPCError({ code: "NOT_FOUND", message: "Membership rule not found" });
        await requireLegacyMembershipAccess(ctx, membershipId);
        await removeMembershipRule(input.id, membershipId);
        return { ok: true };
      }),
  }),

  // ── Bundles ────────────────────────────────────────────────────────────────
  bundles: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveBundleOrg(ctx, input?.orgId);
        return getBundlesByOrg(orgId);
      }),
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        const bundle = await requireLegacyBundleAccess(ctx, input.id);
        return bundle;
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        name: z.string().trim().min(1).max(255),
        description: z.string().max(20_000).optional(),
        price: z.number().finite().min(0).max(1_000_000).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveBundleOrg(ctx, input.orgId);
        return createBundle({ orgId, name: input.name, description: input.description ?? null, price: input.price ?? 0, courseIds: "[]" });
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), data: legacyBundleUpdateSchema }))
      .mutation(async ({ ctx, input }) => {
        const bundle = await requireLegacyBundleAccess(ctx, input.id);
        const { courseIds, ...bundleFields } = input.data;
        const data = {
          ...bundleFields,
          ...(courseIds !== undefined ? { courseIds: await serializeLegacyBundleCourseIds(bundle.orgId, courseIds) } : {}),
        };
        return updateBundle(input.id, bundle.orgId, data);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const bundle = await requireLegacyBundleAccess(ctx, input.id);
        await deleteBundle(input.id, bundle.orgId);
        return { ok: true };
      }),
  }),

  // ── Flashcards ─────────────────────────────────────────────────────────────
  flashcards: router({
    listDecks: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveFlashcardOrg(ctx, input?.orgId);
        return getFlashcardDecksByOrg(orgId);
      }),
    createDeck: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), title: z.string(), description: z.string().optional(), category: z.string().optional(), isPublic: z.boolean().optional() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveFlashcardOrg(ctx, input.orgId);
        return createFlashcardDeck({ orgId, title: input.title, description: input.description, category: input.category, isPublic: input.isPublic, createdBy: ctx.user.id });
      }),
    deleteDeck: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await requireLegacyFlashcardDeckAccess(ctx, input.id);
        await deleteFlashcardDeck(input.id);
        return { ok: true };
      }),
    getCards: protectedProcedure
      .input(z.object({ deckId: z.number() }))
      .query(async ({ ctx, input }) => {
        await requireLegacyFlashcardDeckAccess(ctx, input.deckId);
        return getCardsByDeck(input.deckId);
      }),
    saveCards: protectedProcedure
      .input(z.object({ deckId: z.number(), cards: z.array(z.object({ front: z.string(), back: z.string(), frontImageUrl: z.string().optional(), backImageUrl: z.string().optional(), sortOrder: z.number() })) }))
      .mutation(async ({ ctx, input }) => {
        await requireLegacyFlashcardDeckAccess(ctx, input.deckId);
        await bulkUpsertCards(input.deckId, input.cards);
        return { ok: true };
      }),
    generateAI: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        topic: z.string().trim().min(1).max(1_000),
        count: z.number().int().min(1).max(50).optional(),
        context: z.string().trim().max(12_000).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        await requireActiveFlashcardOrg(ctx, input.orgId);
        const authorContext = input.context ? `\n\nAdditional author context:\n${input.context}` : "";
        const response = await invokeLLM({
          messages: [
            { role: "system", content: "Generate flashcards as a JSON array of {front, back} objects. Return only valid JSON." },
            { role: "user", content: `Create ${input.count ?? 10} flashcards about: ${input.topic}${authorContext}` },
          ],
        });
        const content = (response.choices[0]?.message?.content ?? "[]") as string;
        try { return { cards: JSON.parse(content) }; }
        catch { return { cards: [] }; }
      }),
  }),

  // ── Media ──────────────────────────────────────────────────────────────────
  media: router({
    getUploadUrl: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), fileName: z.string(), mimeType: z.string().optional(), contentType: z.string().optional(), folder: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx, input.orgId);
        const mimeType = input.mimeType ?? input.contentType ?? "application/octet-stream";
        const folder = normalizeLegacyMediaFolder(input.folder);
        const ext = (input.fileName.split(".").pop() ?? "bin").replace(/[^a-z0-9]/gi, "").slice(0, 10) || "bin";
        const key = `org-${orgId}/${folder}/${nanoid(12)}.${ext}`;
        const result = await storagePresignedPut(key, mimeType);
        return { ...result, fileUrl: result.fileUrl || result.uploadUrl, orgId, folder };
      }),
    listOrgMedia: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), folderId: z.number().optional(), mimeType: z.string().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx, input?.orgId);
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) return [];
        const { orgMediaLibrary } = await import("../drizzle/schema");
        const { eq, and } = await import("drizzle-orm");
        await requireLegacyMediaFolderInActiveOrg(db, orgId, input?.folderId);
        const conditions: any[] = [eq(orgMediaLibrary.orgId, orgId)];
        if (input?.folderId !== undefined) conditions.push(eq(orgMediaLibrary.folderId, input.folderId));
        return db.select().from(orgMediaLibrary).where(and(...conditions));
      }),
    saveMediaItem: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        // Accept both casing variants from different callers
        filename: z.string().optional(),
        fileName: z.string().optional(),
        mimeType: z.string(),
        fileSize: z.number(),
        fileKey: z.string(),
        url: z.string(),
        folderId: z.number().optional(),
        altText: z.string().optional(),
        source: z.enum(["form", "course", "direct", "other"]).optional(),
        durationSeconds: z.number().optional(),
        tags: z.array(z.string()).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx, input.orgId);
        const resolvedFilename = input.filename ?? input.fileName ?? "untitled";
        if (!isLegacyMediaStorageKeyForOrg(input.fileKey, orgId)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Media storage key does not belong to the active organization." });
        }
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { orgMediaLibrary } = await import("../drizzle/schema");
        await requireLegacyMediaFolderInActiveOrg(db, orgId, input.folderId);
        const uploaded = await inspectStudioRegistration(input.fileKey, input.url);
        const [result] = await db.insert(orgMediaLibrary).values({
          orgId,
          uploadedBy: ctx.user.id,
          filename: resolvedFilename,
          mimeType: uploaded.mimeType,
          fileSize: uploaded.size,
          fileKey: uploaded.key,
          url: uploaded.url,
          folderId: input.folderId ?? null,
          altText: input.altText ?? null,
          source: input.source ?? "direct",
          durationSeconds: input.durationSeconds ?? null,
          tags: input.tags ? JSON.stringify(input.tags) : null,
        }).$returningId();
        return { ok: true, id: result.id };
      }),
    // Import a video from an external URL (YouTube, Facebook, LinkedIn, direct .mp4)
    importFromUrl: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        url: z.string().url(),
        folderId: z.number().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx, input.orgId);
        const db = await (await import("./db")).getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
        await requireLegacyMediaFolderInActiveOrg(db, orgId, input.folderId);

        // Main-library authority is school-owned, never tied to Studio entitlement.
        // The legacy scraper's unchecked ytdl/fetch requests cannot be used here.
        const { withStudioUrlImport, storeStudioImportFile, assertStudioImportQuota } = await import("./lib/course360StudioUrlImport");
        const { getOrgStorageUsage } = await import("./db");
        const { orgMediaLibrary } = await import("../drizzle/schema");
        const { eq, and, sql } = await import("drizzle-orm");
        const authorizeSource = async (url: string) => {
          const [foreignSource] = await db.select({ orgId: orgMediaLibrary.orgId }).from(orgMediaLibrary)
            .where(and(eq(orgMediaLibrary.url, url), sql`${orgMediaLibrary.orgId} <> ${orgId}`)).limit(1);
          if (foreignSource) throw new TRPCError({ code: "FORBIDDEN", message: "The source media belongs to another school." });
        };
        await authorizeSource(input.url);
        const initialUsage = await getOrgStorageUsage(orgId);
        assertStudioImportQuota(initialUsage, 1);
        return withStudioUrlImport(input.url, orgId, async (media, signal) => {
          await requireActiveLegacyMediaOrg(ctx, orgId);
          await requireLegacyMediaFolderInActiveOrg(db, orgId, input.folderId);
          assertStudioImportQuota(await getOrgStorageUsage(orgId), media.size);
          signal.throwIfAborted();
          const fileKey = `org-${orgId}/media/url-imports/${nanoid(24)}.${media.extension}`;
          const stored = await storeStudioImportFile(fileKey, media.path, media.mimeType, signal);
          // Re-check persisted school selection/author authority after I/O, before saving.
          await requireActiveLegacyMediaOrg(ctx, orgId);
          await requireLegacyMediaFolderInActiveOrg(db, orgId, input.folderId);
          assertStudioImportQuota(await getOrgStorageUsage(orgId), media.size);
          signal.throwIfAborted();
          const [created] = await db.insert(orgMediaLibrary).values({
            orgId, uploadedBy: ctx.user.id, filename: media.filename,
            mimeType: media.mimeType, fileSize: media.size, fileKey: stored.key, url: stored.url,
            durationSeconds: Math.round(media.probe.duration), source: "direct",
            tags: JSON.stringify(["import", "url-import"]), folderId: input.folderId ?? null,
            // INT duration remains compatible; exact trusted probe metadata is additive.
            transcriptJson: JSON.stringify({ words: [], segments: [], duration: media.probe.duration,
              studio: { importProbe: media.probe, importVersion: 1 } }),
          }).$returningId();
          const [saved] = await db.select().from(orgMediaLibrary).where(and(
            eq(orgMediaLibrary.id, created.id), eq(orgMediaLibrary.orgId, orgId),
          )).limit(1);
          if (!saved || saved.orgId !== orgId || saved.uploadedBy !== ctx.user.id || saved.fileKey !== stored.key || saved.url !== stored.url
            || saved.fileSize !== media.size || saved.mimeType !== media.mimeType) {
            throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The saved import receipt is inconsistent; no successful import was reported." });
          }
          return saved;
        }, authorizeSource);
      }),
    deleteOrgMedia: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { orgMediaLibrary } = await import("../drizzle/schema");
        const { db, orgId } = await requireLegacyMediaItemInActiveOrg(ctx, input.id);
        await db.delete(orgMediaLibrary).where(and(eq(orgMediaLibrary.id, input.id), eq(orgMediaLibrary.orgId, orgId)));
        return { ok: true };
      }),
    renameOrgMedia: protectedProcedure
      .input(z.object({ id: z.number(), filename: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const { orgMediaLibrary } = await import("../drizzle/schema");
        const { db, orgId } = await requireLegacyMediaItemInActiveOrg(ctx, input.id);
        await db.update(orgMediaLibrary).set({ filename: input.filename }).where(and(eq(orgMediaLibrary.id, input.id), eq(orgMediaLibrary.orgId, orgId)));
        return { ok: true };
      }),
    bulkDelete: protectedProcedure
      .input(z.object({ ids: z.array(z.number()) }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx);
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { orgMediaLibrary } = await import("../drizzle/schema");
        const { inArray } = await import("drizzle-orm");
        const mediaItems = await db.select().from(orgMediaLibrary).where(and(
          inArray(orgMediaLibrary.id, input.ids),
          eq(orgMediaLibrary.orgId, orgId),
        ));
        if (mediaItems.length !== input.ids.length) throw new TRPCError({ code: "FORBIDDEN", message: "One or more media items belong to another organization." });
        await db.delete(orgMediaLibrary).where(and(inArray(orgMediaLibrary.id, input.ids), eq(orgMediaLibrary.orgId, orgId)));
        return { ok: true };
      }),
    bulkMoveToFolder: protectedProcedure
      .input(z.object({ ids: z.array(z.number()), folderId: z.number().nullable() }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx);
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { orgMediaLibrary } = await import("../drizzle/schema");
        const { inArray } = await import("drizzle-orm");
        await requireLegacyMediaFolderInActiveOrg(db, orgId, input.folderId);
        const mediaItems = await db.select().from(orgMediaLibrary).where(and(
          inArray(orgMediaLibrary.id, input.ids),
          eq(orgMediaLibrary.orgId, orgId),
        ));
        if (mediaItems.length !== input.ids.length) throw new TRPCError({ code: "FORBIDDEN", message: "One or more media items belong to another organization." });
        await db.update(orgMediaLibrary).set({ folderId: input.folderId }).where(and(
          inArray(orgMediaLibrary.id, input.ids),
          eq(orgMediaLibrary.orgId, orgId),
        ));
        return { ok: true };
      }),
    listFolders: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx, input?.orgId);
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) return [];
        const { mediaFolders } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        return db.select().from(mediaFolders).where(eq(mediaFolders.orgId, orgId));
      }),
    createFolder: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), name: z.string(), parentFolderId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx, input.orgId);
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { mediaFolders } = await import("../drizzle/schema");
        await requireLegacyMediaFolderInActiveOrg(db, orgId, input.parentFolderId);
        await db.insert(mediaFolders).values({ orgId, name: input.name, parentFolderId: input.parentFolderId ?? null });
        return { ok: true };
      }),
    deleteFolder: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx);
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { mediaFolders } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        const folder = await requireLegacyMediaFolderInActiveOrg(db, orgId, input.id);
        if (!folder) throw new TRPCError({ code: "NOT_FOUND", message: "Media folder not found" });
        await db.delete(mediaFolders).where(and(eq(mediaFolders.id, input.id), eq(mediaFolders.orgId, orgId)));
        return { ok: true };
      }),
    renameFolder: protectedProcedure
      .input(z.object({ id: z.number(), name: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx);
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { mediaFolders } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        const folder = await requireLegacyMediaFolderInActiveOrg(db, orgId, input.id);
        if (!folder) throw new TRPCError({ code: "NOT_FOUND", message: "Media folder not found" });
        await db.update(mediaFolders).set({ name: input.name }).where(and(eq(mediaFolders.id, input.id), eq(mediaFolders.orgId, orgId)));
        return { ok: true };
      }),
    listClips: protectedProcedure
      .input(z.object({ mediaItemId: z.number(), orgId: z.number().optional() }))
      .query(async ({ input, ctx }) => {
        const { db, orgId } = await requireLegacyMediaItemInActiveOrg(ctx, input.mediaItemId, input.orgId);
        const { videoClips } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        return db.select().from(videoClips).where(and(
          eq(videoClips.mediaItemId, input.mediaItemId),
          eq(videoClips.orgId, orgId),
        ));
      }),
    saveClip: protectedProcedure
      .input(z.object({
        mediaItemId: z.number(),
        orgId: z.number().optional(),
        label: z.string(),
        // Accept both naming conventions from frontend
        startSec: z.number().optional(),
        endSec: z.number().optional(),
        startSeconds: z.number().optional(),
        endSeconds: z.number().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const startSec = input.startSec ?? input.startSeconds ?? 0;
        const endSec = input.endSec ?? input.endSeconds ?? 0;
        const { db, orgId, mediaItem } = await requireLegacyMediaItemInActiveOrg(ctx, input.mediaItemId, input.orgId);
        await requireStudioMediaAccess(ctx, orgId);
        await withStudioProcessing(signal => withStudioSource(mediaItem.fileKey, signal, async (_source, probe) => {
          validateStudioRange(startSec, endSec, probe.duration);
        }));
        await requireActiveLegacyMediaOrg(ctx, orgId);
        await requireStudioMediaAccess(ctx, orgId);
        const { videoClips } = await import("../drizzle/schema");
        const [result] = await db.insert(videoClips).values({
          mediaItemId: input.mediaItemId,
          label: input.label,
          startSec,
          endSec,
          orgId,
          createdBy: ctx.user.id,
        }).$returningId();
        return { ok: true, id: result.id };
      }),
    extractClip: protectedProcedure
      .input(z.object({
        mediaItemId: z.number(),
        orgId: z.number().optional(),
        clipId: z.number().optional(),
        label: z.string().optional(),
        startSec: z.number().optional(),
        endSec: z.number().optional(),
        startSeconds: z.number().optional(),
        endSeconds: z.number().optional(),
        sourceUrl: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { mediaItem, orgId } = await requireLegacyMediaItemInActiveOrg(ctx, input.mediaItemId, input.orgId);
        let startSec = input.startSec ?? input.startSeconds;
        let endSec = input.endSec ?? input.endSeconds;
        let label = input.label;
        if (input.clipId !== undefined) {
          const { clip } = await requireLegacyMediaClipInActiveOrg(ctx, input.clipId, input.orgId);
          if (clip.mediaItemId !== mediaItem.id || clip.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "This video clip does not belong to the selected media item." });
          if ((startSec !== undefined && startSec !== clip.startSec) || (endSec !== undefined && endSec !== clip.endSec)) throw new TRPCError({ code: "BAD_REQUEST", message: "Clip boundaries do not match the saved descriptor." });
          startSec = clip.startSec; endSec = clip.endSec; label ??= clip.label;
        }
        // sourceUrl is a retained deprecated input hint only; never fetched or used.
        if (startSec === undefined || endSec === undefined) throw new TRPCError({ code: "BAD_REQUEST", message: "An explicit clip range is required." });
        const result = await renderStudioDerivative(ctx, input.mediaItemId, { startSec, endSec, label }, input.orgId);
        return { ok: true, ...result };
      }),
    renderEditedVideo: protectedProcedure
      .input(z.object({ mediaItemId: z.number().int().positive(), startSec: z.number().finite().nonnegative().optional(), endSec: z.number().finite().positive().optional(), burnCaptions: z.boolean().optional() }))
      .mutation(async ({ ctx, input }) => renderStudioDerivative(ctx, input.mediaItemId, input)),
    generateHighlights: protectedProcedure
      .input(z.object({ mediaItemId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const { mediaItem, orgId } = await requireLegacyMediaItemInActiveOrg(ctx, input.mediaItemId);
        await requireStudioMediaAccess(ctx, orgId);
        const transcript = parseStudioTranscript(mediaItem.transcriptJson);
        return withStudioProcessing(signal => withStudioSource(mediaItem.fileKey, signal, async (_source, probe) => {
          return generateStudioSemanticHighlights(transcript, probe.duration, signal);
        }));
      }),
    exportCaptions: protectedProcedure
      .input(z.object({ mediaItemId: z.number().int().positive(), format: z.enum(["srt", "vtt"]), startSec: z.number().finite().nonnegative().optional(), endSec: z.number().finite().positive().optional() }))
      .mutation(async ({ ctx, input }) => {
        const { mediaItem, orgId } = await requireLegacyMediaItemInActiveOrg(ctx, input.mediaItemId);
        await requireStudioMediaAccess(ctx, orgId);
        const transcript = parseStudioTranscript(mediaItem.transcriptJson);
        return withStudioProcessing(signal => withStudioSource(mediaItem.fileKey, signal, async (_source, probe) => {
          const ranges = studioRetainedRanges(transcript, input.startSec ?? 0, input.endSec ?? probe.duration, probe.duration);
          const edited = remapStudioTranscript(transcript, ranges);
          return { content: serializeStudioCaptions(edited, input.format), mimeType: input.format === "vtt" ? "text/vtt" : "application/x-subrip", filename: `${mediaItem.filename}.${input.format}` };
        }));
      }),
    deleteClip: protectedProcedure
      .input(z.object({ id: z.number(), orgId: z.number().optional() }))
      .mutation(async ({ input, ctx }) => {
        const { videoClips } = await import("../drizzle/schema");
        const { db, orgId } = await requireLegacyMediaClipInActiveOrg(ctx, input.id, input.orgId);
        await db.delete(videoClips).where(and(eq(videoClips.id, input.id), eq(videoClips.orgId, orgId)));
        return { ok: true };
      }),
    generateCaptions: protectedProcedure
      .input(z.object({ mediaItemId: z.number(), orgId: z.number().optional(), fileUrl: z.string().optional() }))
      .mutation(async ({ input, ctx }) => generateStudioCaptionsForItem(ctx, input.mediaItemId, input.orgId)),
    updateCaptions: protectedProcedure
      .input(z.object({
        mediaItemId: z.number().int().positive(), orgId: z.number().optional(),
        captionsVtt: z.string().max(60_000).optional(), transcriptJson: z.string().max(60_000).optional(),
        segments: z.array(studioSegmentSchema).max(2000).optional(), words: z.array(studioWordSchema).max(4000).optional(),
        language: z.string().max(50).optional(), duration: z.number().finite().positive().optional(),
        style: studioStyleSchema.optional(), expectedRevision: z.number().int().nonnegative().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { db, orgId, mediaItem } = await requireLegacyMediaItemInActiveOrg(ctx, input.mediaItemId, input.orgId);
        await requireStudioMediaAccess(ctx, orgId);
        const original = parseStudioTranscript(mediaItem.transcriptJson);
        const incoming = input.transcriptJson ? parseStudioTranscript(input.transcriptJson) :
          input.captionsVtt && !input.words && !input.segments ? (() => {
            const segments = parseStudioVtt(input.captionsVtt);
            return { ...original, segments, words: segmentWords(segments) };
          })() : undefined;
        if (incoming?.studioEdit && (incoming.studioEdit.version !== 1 || incoming.studioEdit.sourceMediaItemId !== input.mediaItemId || !Number.isInteger(incoming.studioEdit.revision) || incoming.studioEdit.revision < 0)) throw new TRPCError({ code: "BAD_REQUEST", message: "The edit envelope does not identify this owned source." });
        if (incoming?.studioEdit?.captionStyle) studioStyleSchema.parse(incoming.studioEdit.captionStyle);
        if (incoming?.studioEdit?.presetId) studioStyleSchema.parse({ preset: incoming.studioEdit.presetId });
        if (incoming?.studioEdit?.showCaptions !== undefined && typeof incoming.studioEdit.showCaptions !== "boolean") throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid caption visibility." });
        if (original.studioEdit && incoming?.studioEdit && incoming.studioEdit.revision <= original.studioEdit.revision) throw new TRPCError({ code: "CONFLICT", message: "This transcript changed; reload before saving edits." });
        return withStudioProcessing(signal => withStudioSource(mediaItem.fileKey, signal, async (_source, probe, directory) => {
          const transcript = mergeStudioTranscript(original, { ...incoming,
            words: input.words ?? incoming?.words ?? original.words, segments: input.segments ?? incoming?.segments ?? original.segments,
            language: input.language ?? incoming?.language ?? original.language, style: input.style,
          }, probe.duration, input.expectedRevision);
          if (incoming?.studioEdit) transcript.studioEdit = { ...original.studioEdit, ...incoming.studioEdit };
          const ranges = studioRetainedRanges(transcript, 0, probe.duration, probe.duration);
          const captionTranscript = remapStudioTranscript(transcript, ranges);
          if (!captionTranscript.words.length) throw new TRPCError({ code: "BAD_REQUEST", message: "No timed captions content was provided." });
          const transcriptJson = JSON.stringify(transcript);
          if (Buffer.byteLength(transcriptJson) > 60_000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Edit exceeds the current transcript schema limit." });
          const { writeFile } = await import("node:fs/promises");
          const { join } = await import("node:path");
          const path = join(directory, "edited.vtt");
          // Saved source captions remain on the source timeline; derivative captions are compressed/rebased.
          const sourceCaptionTranscript = remapStudioTranscript(transcript, [{ startSec: 0, endSec: probe.duration }]);
          await writeFile(path, serializeStudioCaptions(sourceCaptionTranscript, "vtt"), { mode: 0o600 });
          await requireActiveLegacyMediaOrg(ctx, orgId);
          await requireStudioMediaAccess(ctx, orgId);
          const { url } = await storeStudioFile(`captions/org-${orgId}/${input.mediaItemId}-${nanoid(8)}.vtt`, path, "text/vtt", signal);
          const { orgMediaLibrary } = await import("../drizzle/schema");
          // Optimistic compare protects simultaneous edits without DDL or a new revision column.
          const { sql } = await import("drizzle-orm");
          const [updated] = await db.update(orgMediaLibrary).set({ captionsUrl: url, transcriptJson }).where(and(
            eq(orgMediaLibrary.id, input.mediaItemId), eq(orgMediaLibrary.orgId, orgId),
            sql`${orgMediaLibrary.transcriptJson} <=> ${mediaItem.transcriptJson}`,
          ));
          if (updated && typeof updated.affectedRows === "number" && updated.affectedRows === 0) throw new TRPCError({ code: "CONFLICT", message: "This transcript changed; reload before saving edits." });
          return { ok: true, captionsUrl: url, revision: transcript.studio.revision, transcriptJson };
        }));
      }),
    transcribe: protectedProcedure
      .input(z.object({
        mediaItemId: z.number().optional(),
        orgId: z.number().optional(),
        fileUrl: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        await requireActiveLegacyMediaOrg(ctx, input.orgId);
        if (!input.mediaItemId) throw new TRPCError({ code: "BAD_REQUEST", message: "Save the recording to the main library and provide its media item ID before transcription. Arbitrary file URLs are not accepted." });
        const result = await generateStudioCaptionsForItem(ctx, input.mediaItemId, input.orgId);
        return { ok: true, transcript: result.segments.map(s => ({ start: s.start, end: s.end, text: s.text })),
          text: result.segments.map(s => s.text).join(" "), words: result.words, language: result.language, duration: result.duration, captionsUrl: result.captionsUrl };
      }),
    saveRecording: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), url: z.string(), filename: z.string(), mimeType: z.string().optional(), fileSize: z.number().optional(), fileKey: z.string().optional(), durationSeconds: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveLegacyMediaOrg(ctx, input.orgId);
        if (input.fileKey && !isLegacyMediaStorageKeyForOrg(input.fileKey, orgId)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Recording file key does not belong to the active organization." });
        }
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { orgMediaLibrary } = await import("../drizzle/schema");
        if (!input.fileKey) throw new TRPCError({ code: "BAD_REQUEST", message: "Upload the recording first and provide its server-issued storage key. URL-only registration is not a download." });
        const uploaded = await inspectStudioRegistration(input.fileKey, input.url);
        await db.insert(orgMediaLibrary).values({ orgId, uploadedBy: ctx.user.id, filename: input.filename, mimeType: uploaded.mimeType, fileSize: uploaded.size, fileKey: uploaded.key, url: uploaded.url, source: "direct", durationSeconds: input.durationSeconds });
        return { ok: true };
      }),
  }),

  // ── AI Generation ──────────────────────────────────────────────────────────
  ai: router({
    generateCourseOutline: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), topic: z.string(), targetAudience: z.string().optional(), numSections: z.number().optional() }))
      .mutation(async ({ input, ctx }) => {
        const orgId = input.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are a curriculum designer. Generate a course outline as JSON with sections and lessons. Return only valid JSON." },
            { role: "user", content: `Create a course outline for: ${input.topic}. Target audience: ${input.targetAudience ?? "general"}. Number of sections: ${input.numSections ?? 5}` },
          ],
        });
        const content = (response.choices[0]?.message?.content ?? "{}") as string;
        try { return JSON.parse(content); }
        catch { return { sections: [] }; }
      }),
    generateLessonContent: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), lessonTitle: z.string(), courseTitle: z.string().optional(), format: z.enum(["text", "outline", "summary", "quiz_questions"]).default("text") }))
      .mutation(async ({ input, ctx }) => {
        const orgId = input.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are an expert educator. Generate clear, engaging lesson content in United States English. Return well-formatted HTML using headings, paragraphs, lists, and emphasis as appropriate. Return only inner HTML, without markdown code fences or outer HTML tags." },
            { role: "user", content: `Write lesson content for: "${input.lessonTitle}" in course "${input.courseTitle ?? ""}". Format: ${input.format}.${requiresFullLessonMinimum(input.format) ? ` ${fullLessonLengthRequirement()}` : ""}` },
          ],
        });
        const initialContent = response.choices[0]?.message?.content;
        let content = cleanGeneratedLessonContent(typeof initialContent === "string" ? initialContent : "");
        let wordCount = countGeneratedContentWords(content);
        const isFullLesson = requiresFullLessonMinimum(input.format);

        if (isFullLesson && wordCount < 1500) {
          const expanded = await invokeLLM({
            messages: [
              { role: "system", content: "You are an expert educator. Return well-formatted inner HTML only, with no markdown code fences or outer HTML tags." },
              { role: "user", content: buildFullLessonExpansionPrompt({ content, wordCount }) },
            ],
          });
          const expandedContent = expanded.choices[0]?.message?.content;
          content = cleanGeneratedLessonContent(typeof expandedContent === "string" ? expandedContent : "");
          wordCount = countGeneratedContentWords(content);
        }

        if (isFullLesson && wordCount < 1500) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: `AI could not complete the required 1,500-word full lesson. It returned ${wordCount} words; please try again.`,
          });
        }

        return { content, wordCount, minimumWordCount: isFullLesson ? 1500 : null };
      }),
  }),

  // ── Copy Course ────────────────────────────────────────────────────────────
  copy: router({
    course: protectedProcedure
      .input(z.object({ courseId: z.number(), orgId: z.number().optional(), newTitle: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const orgId = input.orgId ?? await requireOrgId(ctx.user.id);
        await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
        const original = await getCourseById(input.courseId);
        if (!original) throw new TRPCError({ code: "NOT_FOUND" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, original.orgId!);
        const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = original as any;
        const newTitle = input.newTitle ?? `${original.title} (Copy)`;
        const newSlug = (original as any).slug + "-copy-" + nanoid(6);
        const newCourse = await createCourse({ ...rest, orgId, title: newTitle, slug: newSlug, status: "draft" });
        if (!newCourse) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const sections = await getSectionsByCourse(input.courseId);
        for (const section of sections) {
          const { id: _sid, ...sRest } = section as any;
          const newSection = await createSection({ ...sRest, courseId: newCourse.id });
          if (!newSection) continue;
          const { getDb } = await import("./db");
          const db = await getDb();
          if (!db) continue;
          const { courseLessons } = await import("../drizzle/schema");
          const { eq } = await import("drizzle-orm");
          const sectionLessons = await db.select().from(courseLessons).where(eq(courseLessons.sectionId, section.id));
          for (const lesson of sectionLessons) {
            const { id: _lid, ...lRest } = lesson as any;
            await createLesson({ ...lRest, courseId: newCourse.id, sectionId: newSection.id });
          }
        }
        return newCourse;
      }),
  }),

  // ── Public School ──────────────────────────────────────────────────────────
  publicSchool: router({
    themeBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const org = await getOrgBySlug(input.slug);
        if (!org) throw new TRPCError({ code: "NOT_FOUND" });
        const theme = await getOrgTheme(org.id);
        return {
          ...theme,
          orgName: org.name,
          seoTitle: (org as any).seoTitle ?? null,
          seoDescription: (org as any).seoDescription ?? null,
          seoKeywords: (org as any).seoKeywords ?? null,
          seoOgImage: (org as any).seoOgImage ?? null,
          customCss: (org as any).customCss ?? null,
        };
      }),
    homePageBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const org = await getOrgBySlug(input.slug);
        if (!org) throw new TRPCError({ code: "NOT_FOUND" });
        const pages = await getPagesByOrg(org.id);
        const homePage = (pages as any[]).find((p: any) => p.pageType === "home" || p.slug === "home") ?? (pages as any[])[0] ?? null;
        return homePage;
      }),
    coursesBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const org = await getOrgBySlug(input.slug);
        if (!org) throw new TRPCError({ code: "NOT_FOUND" });
        const allCourses = await getCoursesByOrg(org.id);
        return (allCourses as any[]).filter((c: any) => c.status === "published");
      }),
  }),

  // ── Register Free Preview ──────────────────────────────────────────────────
  registerFreePreview: protectedProcedure
    .input(z.object({ courseId: z.number(), orgId: z.number().optional() }))
    .mutation(async ({ ctx, input }) => {
      const orgId = input.orgId ?? await requireOrgId(ctx.user.id);
      const course = await getCourseById(input.courseId);
      if (!course || course.orgId !== orgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Course does not belong to the requested organization" });
      }
      const existing = await getEnrollment(input.courseId, ctx.user.id);
      if (existing) return existing;
      return createEnrollment({ courseId: input.courseId, userId: ctx.user.id, orgId, amountPaid: 0, isActive: true });
    }),

  // ── Upgrade Prompt Checkout ────────────────────────────────────────────────
  upgradePromptCheckout: protectedProcedure
    .input(z.object({ plan: z.string(), orgId: z.number().optional() }))
    .mutation(async () => {
      return { checkoutUrl: null, message: "Please upgrade via the billing page." };
    }),

  // ── Top-level convenience procedures (legacy compat) ────────────────────
  getCourse: publicProcedure
    .input(z.object({ slug: z.string(), orgId: z.number().optional(), preview: z.boolean().optional() }))
    .query(async ({ input, ctx }) => {
      const orgId = input.orgId ?? await getTeachificOrgId();
      if (!orgId) {
        return null;
      }
      const course = await getCourseBySlug(orgId, input.slug);
      if (!course || course.status === "published") {
        return course;
      }
      const user = (ctx as any).user;
      if (!user) {
        return null;
      }
      await requireOrgAdmin(user.id, user.role, course.orgId);
      return course;
    }),
  listCourses: protectedProcedure
    .input(z.object({ orgId: z.number().optional(), pageSize: z.number().optional() }).optional())
    .query(async ({ ctx, input }) => {
      // Always scope to the user's own org; platform admins fall back to the primary org
      const orgId = input?.orgId ?? await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!orgId) return { courses: [], total: 0 };
      await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
      const all = await getCoursesByOrg(orgId);
      return { courses: all, total: (all as any[]).length };
    }),
  listInstructors: protectedProcedure
    .input(z.object({ orgId: z.number().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId) return [];
      if (input?.orgId !== undefined && input.orgId !== activeOrgId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Instructor records must be loaded from the active organization." });
      }
      const orgId = activeOrgId;
      await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);
      return getInstructorsByOrg(orgId);
    }),
  // ── Workshops ─────────────────────────────────────────────────────────────
  workshops: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const orgId = await requireActiveWorkshopOrg(ctx, input?.orgId);
        return getWorkshopsByOrg(orgId);
      }),
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        return requireLegacyWorkshopAccess(ctx, input.id);
      }),
    create: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        title: z.string().min(1),
        description: z.string().optional(),
        shortDescription: z.string().optional(),
        format: z.enum(["in_person", "virtual", "hybrid"]).optional(),
        location: z.string().optional(),
        virtualUrl: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        timezone: z.string().optional(),
        maxAttendees: z.number().optional(),
        price: z.string().optional(),
        isFree: z.boolean().optional(),
        instructorName: z.string().optional(),
        instructorBio: z.string().optional(),
        instructorImageUrl: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const orgId = await requireActiveWorkshopOrg(ctx, input.orgId);
        const slug = input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + nanoid(6);
        return createWorkshop({
          orgId,
          title: input.title,
          slug,
          description: input.description,
          shortDescription: input.shortDescription,
          format: (input.format ?? "in_person") as any,
          location: input.location,
          virtualUrl: input.virtualUrl,
          startDate: input.startDate ? new Date(input.startDate) : undefined,
          endDate: input.endDate ? new Date(input.endDate) : undefined,
          timezone: input.timezone ?? "UTC",
          maxAttendees: input.maxAttendees,
          price: input.price ?? "0.00",
          isFree: input.isFree ?? false,
          instructorName: input.instructorName,
          instructorBio: input.instructorBio,
          instructorImageUrl: input.instructorImageUrl,
          status: "draft",
        });
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number() }).passthrough())
      .mutation(async ({ input, ctx }) => {
        await requireLegacyWorkshopAccess(ctx, input.id);
        // A workshop can't be moved to another school or re-dated by id fields.
        const { id, orgId: _orgId, createdAt: _createdAt, updatedAt: _updatedAt, ...data } = input as any;
        const payload: any = { ...data };
        if (payload.startDate) payload.startDate = new Date(payload.startDate);
        if (payload.endDate) payload.endDate = new Date(payload.endDate);
        return updateWorkshop(id, payload);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        await requireLegacyWorkshopAccess(ctx, input.id);
        await deleteWorkshop(input.id);
        return { ok: true };
      }),
    getRegistrations: protectedProcedure
      .input(z.object({ workshopId: z.number() }))
      .query(async ({ input, ctx }) => {
        await requireLegacyWorkshopAccess(ctx, input.workshopId);
        return getWorkshopRegistrations(input.workshopId);
      }),
    updateRegistration: protectedProcedure
      .input(z.object({ id: z.number() }).passthrough())
      .mutation(async ({ input, ctx }) => {
        const registration = await getWorkshopRegistrationById(input.id);
        if (!registration) throw new TRPCError({ code: "NOT_FOUND", message: "Workshop registration not found" });
        await requireLegacyWorkshopAccess(ctx, registration.workshopId);
        const { id, workshopId: _workshopId, userId: _userId, ...data } = input as any;
        await updateWorkshopRegistration(id, data as any);
        return { ok: true };
      }),
    getBySlug: publicProcedure
      .input(z.object({ orgId: z.number(), slug: z.string() }))
      .query(async ({ input }) => {
        return getWorkshopBySlug(input.orgId, input.slug);
      }),
  }),

  // ── Course Announcements ────────────────────────────────────────────────────
  announcements: router({
    list: protectedProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ input, ctx }) => {
        await requireLegacyCourseLearnerAccess(ctx, input.courseId);
        const { getAnnouncementsByCourse } = await import("./lmsDb");
        return getAnnouncementsByCourse(input.courseId);
      }),
    create: protectedProcedure
      .input(z.object({ orgId: z.number(), courseId: z.number(), title: z.string(), body: z.string().optional(), isPinned: z.boolean().optional(), sendEmail: z.boolean().optional() }))
      .mutation(async ({ input, ctx }) => {
        const { createAnnouncement } = await import("./lmsDb");
        const course = await requireLegacyCourseAccess(ctx, input.courseId);
        if (course.orgId !== input.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Course does not belong to the requested organization" });
        return createAnnouncement({ ...input, authorId: ctx.user.id });
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number(), title: z.string().optional(), body: z.string().optional(), isPinned: z.boolean().optional() }))
      .mutation(async ({ input, ctx }) => {
        const { getAnnouncementById, updateAnnouncement } = await import("./lmsDb");
        const announcement = await getAnnouncementById(input.id);
        if (!announcement) throw new TRPCError({ code: "NOT_FOUND", message: "Course announcement not found" });
        await requireLegacyCourseAccess(ctx, announcement.courseId);
        const { id, ...data } = input;
        return updateAnnouncement(id, data);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { getAnnouncementById, deleteAnnouncement } = await import("./lmsDb");
        const announcement = await getAnnouncementById(input.id);
        if (!announcement) throw new TRPCError({ code: "NOT_FOUND", message: "Course announcement not found" });
        await requireLegacyCourseAccess(ctx, announcement.courseId);
        await deleteAnnouncement(input.id);
        return { ok: true };
      }),
  }),

  // ── Course Resources ────────────────────────────────────────────────────────
  resources: router({
    list: protectedProcedure
      .input(z.object({ courseId: z.number(), lessonId: z.number().optional() }))
      .query(async ({ input, ctx }) => {
        await requireLegacyCourseLearnerAccess(ctx, input.courseId);
        const { getResourcesByCourse } = await import("./lmsDb");
        return getResourcesByCourse(input.courseId, input.lessonId);
      }),
    create: protectedProcedure
      .input(z.object({ orgId: z.number(), courseId: z.number(), lessonId: z.number().optional(), title: z.string(), description: z.string().optional(), fileUrl: z.string().optional(), fileKey: z.string().optional(), fileName: z.string().optional(), fileSize: z.number().optional(), mimeType: z.string().optional(), externalUrl: z.string().optional(), resourceType: z.string().optional() }))
      .mutation(async ({ input, ctx }) => {
        const { createResource } = await import("./lmsDb");
        const course = await requireLegacyCourseAccess(ctx, input.courseId);
        if (course.orgId !== input.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Course does not belong to the requested organization" });
        return createResource(input as any);
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number() }).passthrough())
      .mutation(async ({ input, ctx }) => {
        const { getResourceById, updateResource } = await import("./lmsDb");
        const resource = await getResourceById(input.id);
        if (!resource) throw new TRPCError({ code: "NOT_FOUND", message: "Course resource not found" });
        await requireLegacyCourseAccess(ctx, resource.courseId);
        const { id, ...data } = input;
        return updateResource(id, data as any);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const { getResourceById, deleteResource } = await import("./lmsDb");
        const resource = await getResourceById(input.id);
        if (!resource) throw new TRPCError({ code: "NOT_FOUND", message: "Course resource not found" });
        await requireLegacyCourseAccess(ctx, resource.courseId);
        await deleteResource(input.id);
        return { ok: true };
      }),
  }),

  // ── Aliased sub-routers ────────────────────────────────────────────────────
  funnels: funnelRouter,
  downloads: downloadsAdminRouter,
  orderBumps: orderBumpsAdminRouter,
  emailCampaigns: emailCampaignsRouter,
});
