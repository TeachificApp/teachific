import { COOKIE_NAME, IMPERSONATION_ORIGINAL_COOKIE } from "@shared/const";
import { cmePlanAllowed } from "./lib/cmeEntitlement";
import dns from "node:dns";
import { sendEmail } from "./sendgrid";
import { getOrgLinkInvitationUrl } from "./lib/orgLinkInvitationUrl";
import { sendEmailViaOrg } from "./_core/email";
import { orgAccountsRouter } from "./routers/orgAccountsRouter";
import { resetPasswordHtml } from "./emailTemplates";
import { getOrgBaseUrl } from "./lib/orgUrl";
import { isValidOrganizationTimeZone } from "../shared/emailCampaignSchedule";
import { getEffectiveSubscriptionPlan } from "../shared/subscriptionEntitlement";
import { getLimits } from "../shared/tierLimits";
import { schoolShowsCourse360Branding } from "./lib/course360BrandingEntitlement";
import https from "node:https";
import { TRPCError } from "@trpc/server";
import { requireCourse360AppCapability, requireCourse360AppOrganization, getCourse360AppCapabilityStatus } from "./lib/course360AppCapabilities";
import { setCourse360PaymentManualRole } from "./lib/course360PaymentLedger";
import { nanoid } from "nanoid";
import { z } from "zod";
import {
  addOrgMember,
  createOrg,
  createPackage,
  createPermissions,
  createPlaySession,
  createVersion,
  deletePackage,
  getAllOrgs,
  getAllPackages,
  getAllUsers,
  getAnalyticsByOrg,
  getAnalyticsByPackage,
  getAnalyticsSummary,
  getEntryPointAsset,
  getFileAssetsByVersion,
  getOrgById,
  getOrgBySlug,
  getOrgMember,
  getOrgMembers,
  getOrgsByUserId,
  getPackageById,
  getPackagesByOrg,
  getPermissions,
  getPlaySession,
  getPlaySessionsByPackage,
  getUserByEmail,
  getUserById,
  getUserPlayCount,
  getVersionById,
  getVersionsByPackage,
  incrementDownloadCount,
  incrementPlayCount,
  logAnalyticsEvent,
  removeOrgMember,
  updateOrgMemberRole,
  updatePackage,
  updatePermissions,
  updatePlaySession,
  updateUserRole,
  upsertScormData,
  getScormData,
  getLatestVersionNumber,
  getFoldersByOrg,
  getFolderById,
  createFolder,
  updateFolder,
  deleteFolder,
  movePackageToFolder,
  setVersionReplacedAt,
  deleteVersionAssets,
  getOrgIdForUser,
  getOrgIdForUserWithFallback,
  requireOrgAdmin,
  getPlatformSettings,
  updatePlatformSettings,
  updateUser,
  deleteUser,
  updateOrg,
  deleteOrg,
  upsertUser,
  createManualUser,
  getDb,
  getPlanLimits,
  upsertPlanLimit,
  getOrgLimitOverrides,
  upsertOrgLimitOverride,
  deleteOrgLimitOverride,
  deleteOrgCascade,
  getOrgLimitsEnriched,
  getOrgStorageUsage,
  createSupportTicket,
  getSupportTickets,
  updateSupportTicketStatus,
  searchUsersByQuery,
} from "./db";
import { courseEnrollments, organizations, orgMembers, orgLandingPages, users, orgLinks, userActiveOrg } from "../drizzle/schema";
import { eq, sql, and, or, ne, gt } from "drizzle-orm";
import {
  getOrgSubscription,
  upsertOrgSubscription,
  getEnrollmentsByUser,
  createEnrollment,
  getCoursesByOrg,
  getOrgTheme,
} from "./lmsDb";
import {
  getQuizById,
  getQuizQuestionById,
  getQuizzesByOrg,
  createQuiz,
  updateQuiz,
  deleteQuiz,
  getQuestionsByQuiz,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  getChoicesByQuestion,
  upsertChoices,
  createAttempt,
  getAttemptById,
  submitAttempt,
  getAttemptsByQuiz,
  saveResponse,
  getResponsesByAttempt,
  getQuizAnalytics,
} from "./quizDb";
import { invokeLLM } from "./_core/llm";
import { storagePut } from "./storage";
import { getSessionCookieOptions, clearCourse360SessionCookies } from "./_core/cookies";
import { revokeCourse360UserSessionsInTransaction, issueCourse360AuthToken, issueCourse360AuthTokenInTransaction, lockCourse360AuthUser } from "./lib/course360LaunchAuth";
import { course360LaunchPaidToolsQuizLicenseProcedures } from "./lib/course360LaunchPaidToolsLicense";
import { sdk } from "./_core/sdk";
import { systemRouter } from "./_core/systemRouter";
import { lmsRouter } from "./lmsRouter";
import { emailCampaignsRouter } from "./emailCampaignsRouter";
import { formsRouter } from "./formsRouter";
import { customAuthRouter } from "./customAuthRouter";
import { communityRouter } from "./communityRouter";
import { stripeRouter } from "./stripeRouter";
import { authoringRouter } from "./authoringRouter";
import { quizMakerRouter } from "./quizMakerRouter";
import { questionBankRouter } from "./questionBankRouter";
import { teachificPayRouter } from "./teachificPayRouter";
import { zapierRouter } from "./zapierRouter";
import { schoolIntegrationsRouter } from "./routers/schoolIntegrationsRouter";
import { embeddedCheckoutRouter } from "./embeddedCheckoutRouter";
import { funnelRouter, funnelPublicRouter, funnelAdminRouter } from "./routers/funnelRouter";
import { funnelAiRouter } from "./routers/funnelAiRouter";
import { catalogComparisonRouter } from "./routers/catalogComparisonRouter";
import { funnel360NativeRouter } from "./routers/funnel360NativeRouter";
import { funnel360PublicRouter } from "./routers/funnel360PublicRouter";
import { lmsAdminRouter } from "./routers/lmsAdminRouter";
import { lmsPublicRouter, lmsLearnerRouter, lmsGroupRouter } from "./routers/lmsRouter";
import { lmsEnrollmentAdminRouter } from "./routers/lmsEnrollmentAdminRouter";
import { lmsCheckoutPublicRouter, lmsCheckoutLearnerRouter, lmsCheckoutAdminRouter } from "./routers/lmsCheckoutRouter";
import { checkoutTermsRouter } from "./routers/checkoutTermsRouter";
import { mediaRepoRouter } from "./routers/mediaRepoRouter";
import { platformImportRouter } from "./routers/platformImportRouter";
import { blockTemplatesRouter } from "./routers/blockTemplatesRouter";
import { pageScraperRouter } from "./routers/pageScraperRouter";
import { generalFormRouter } from "./routers/generalFormRouter";
import { orderBumpsAdminRouter, orderBumpsPublicRouter } from "./routers/orderBumpsRouter";
import { downloadsPublicRouter, downloadsLearnerRouter, downloadsAdminRouter } from "./routers/downloadsRouter";
import { productsAdminRouter } from "./routers/productsRouter";
import { quizBankRouter } from "./routers/quizBankRouter";
import { quizRouter } from "./routers/quizRouter";
import { lessonCommentsRouter } from "./routers/lessonCommentsRouter";
import { invoiceRouter } from "./routers/invoiceRouter";
import { blueprintRouter } from "./routers/blueprintRouter";
import { blueprintReferralRouter } from "./routers/blueprintReferralRouter";
import { blueprintPurchaseRouter } from "./routers/blueprintPurchaseRouter";
import { orgMergeRouter } from "./routers/orgMergeRouter";
import { ipSharingRouter } from "./routers/ipSharingRouter";
import { printfulAdminRouter, printfulPublicRouter } from "./routers/printfulRouter";
import { printifyAdminRouter } from "./routers/printifyRouter";
import { bookvaultAdminRouter } from "./routers/bookvaultAdminRouter";
import { analyticsTrackRouter, analyticsAdminRouter } from "./routers/analyticsRouter";
import { emailCampaignRouter } from "./routers/emailCampaignRouter";
import { emailWorkflowRouter } from "./routers/emailWorkflowRouter";
import { platformEmailWorkflowRouter } from "./routers/platformEmailWorkflowRouter";
import { formBuilderRouter } from "./routers/formBuilderRouter";
import { sitePagesAdminRouter, sitePagesPublicRouter } from "./routers/sitePagesRouter";
import { siteSettingsRouter } from "./routers/siteSettingsRouter";
import { adminNotificationsRouter } from "./routers/adminNotificationsRouter";
import { quizAiRouter } from "./routers/quizAiRouter";
import { workshopPagesRouter } from "./routers/workshopPagesRouter";
import { membershipExtrasRouter } from "./routers/membershipExtrasRouter";
import { widgetAdminRouter } from "./routers/widgetAdminRouter";
import { adminUserRouter } from "./routers/adminUserRouter";
import { cmeActivityFormRouter } from "./routers/cmeActivityFormRouter";
import { newsletterRouter } from "./routers/newsletterRouter";
import { contactsRouter } from "./routers/contactsRouter";
import { cmeDisclosureRouter } from "./routers/cmeDisclosureRouter";
import { webinarAdminRouter } from "./routers/webinarAdminRouter";
import { contentAvailabilityRouter } from "./routers/contentAvailabilityRouter";
import { teachGamesRouter } from "./routers/teachGamesRouter";
import { socialContentRouter } from "./routers/socialContentRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { ENV } from "./_core/env";
import { issueEmbedToken, verifyEmbedToken } from "./embedToken";

import { course360LaunchTenantOrgDto, course360LaunchTenantUserDto, course360LaunchTenantSubscriptionDto, course360LaunchTenantReadOrg, course360LaunchTenantPlatform, course360LaunchTenantExactAdmin, course360LaunchTenantIdentityGuard, course360LaunchTenantOwnerGuard, course360LaunchTenantLinkToken, course360LaunchTenantLinkRecipient, course360LaunchTenantRecipientAdmin } from "./lib/course360LaunchTenantSecurity";
import { course360LaunchCorrectiveLockUsers, course360LaunchCorrectivePlatformTarget, course360LaunchCorrectiveIdentityGuard, course360LaunchCorrectiveSchoolAuthority, course360LaunchCorrectiveAcceptLink } from "./lib/course360LaunchCorrectiveSecurity";
import { course360LaunchTenantInviteExisting, course360LaunchTenantAcceptInvitation, course360LaunchTenantReviewInvitation } from "./lib/course360LaunchTenantInvitations";

// ─── SSL check helper ────────────────────────────────────────────────────────
// Attempts an HTTPS HEAD request to the custom domain and returns 'active' if
// the TLS handshake succeeds, 'error' on cert/connection failure, or 'pending'
// if the domain is not yet reachable.
function checkSsl(domain: string): Promise<"active" | "pending" | "error"> {
  return new Promise((resolve) => {
    const req = https.request(
      { hostname: domain, port: 443, method: "HEAD", path: "/", timeout: 8000 },
      () => { req.destroy(); resolve("active"); }
    );
    req.on("error", (err: any) => {
      // ECONNREFUSED / ENOTFOUND = domain not pointing here yet
      if (err.code === "ECONNREFUSED" || err.code === "ENOTFOUND" || err.code === "ETIMEDOUT") {
        resolve("pending");
      } else {
        // cert errors (DEPTH_ZERO_SELF_SIGNED_CERT, CERT_HAS_EXPIRED, etc.) = reachable but SSL issue
        resolve("error");
      }
    });
    req.on("timeout", () => { req.destroy(); resolve("pending"); });
    req.end();
  });
}

// ─── Auth helpers ─────────────────────────────────────────────────────────────
// site_owner + site_admin have site-wide access
const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "site_admin" && ctx.user.role !== "site_owner") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin access required" });
  }
  return next({ ctx });
});

// org_admin / org_super_admin can manage their own org; site_admin + site_owner can manage any org
const orgAdminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  // Persisted membership, not a globally promoted user role, grants school authority.
  await requireOrgAdmin(ctx.user.id, ctx.user.role);
  return next({ ctx });
});

const ownerProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "site_owner") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Site owner access required" });
  }
  return next({ ctx });
});

async function grantTeachificSchoolAccess(userId: number) {
  try {
    const teachOrg = await getOrgBySlug("teach");
    if (teachOrg) {
      await addOrgMember(teachOrg.id, userId, "org_admin");
    }
  } catch (_e) {
    // Non-fatal: the Teachific training org may not exist in every environment yet.
  }
}

async function requireActivePackageAdmin(userId: number, userRole: string, packageId: number) {
  const packageRecord = await getPackageById(packageId);
  if (!packageRecord) throw new TRPCError({ code: "NOT_FOUND" });
  const activeOrgId = await getOrgIdForUserWithFallback(userId, userRole);
  if (!activeOrgId || activeOrgId !== packageRecord.orgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This content package does not belong to the active organization." });
  }
  await requireOrgAdmin(userId, userRole, packageRecord.orgId);
  return packageRecord;
}

async function requireActiveAnalyticsAdmin(userId: number, userRole: string) {
  const activeOrgId = await getOrgIdForUserWithFallback(userId, userRole);
  if (!activeOrgId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Select an active organization before managing product analytics." });
  }
  await requireOrgAdmin(userId, userRole, activeOrgId);
  return activeOrgId;
}

// ─── App Router ────────────────────────────────────────────────────────────

// ─── Standalone quiz access (quizzes.* router) ───────────────────────────────
type QuizCtx = { user: { id: number; role: string } };

/** The quiz's school admins (and platform admins) may edit it and see its answers. */
async function requireQuizAdmin(ctx: QuizCtx, quizId: number) {
  const quiz = await getQuizById(quizId);
  if (!quiz) throw new TRPCError({ code: "NOT_FOUND" });
  await requireOrgAdmin(ctx.user.id, ctx.user.role, quiz.orgId);
  return quiz;
}

/** Admins, or members of the quiz's school taking a published quiz. */
async function requireQuizReader(ctx: QuizCtx, quizId: number) {
  const quiz = await getQuizById(quizId);
  if (!quiz) throw new TRPCError({ code: "NOT_FOUND" });
  try {
    await requireOrgAdmin(ctx.user.id, ctx.user.role, quiz.orgId);
    return { quiz, isAdmin: true };
  } catch {
    const member = await getOrgMember(quiz.orgId, ctx.user.id);
    if (!member || !quiz.isPublished) throw new TRPCError({ code: "NOT_FOUND" });
    return { quiz, isAdmin: false };
  }
}

/** A learner can only write to their own attempt. */
async function requireOwnAttempt(ctx: QuizCtx, attemptId: number) {
  const attempt = await getAttemptById(attemptId);
  if (!attempt || attempt.userId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND" });
  return attempt;
}

export const appRouter = router({
  system: systemRouter,
  lms: lmsRouter,
  lmsPublic: lmsPublicRouter,
  emailCampaigns: emailCampaignsRouter,
  forms: formsRouter,
  customAuth: customAuthRouter,
  community: communityRouter,
  stripe: stripeRouter,
  billing: stripeRouter, // alias — trpc.billing.* resolves to the same stripe procedures
  authoring: authoringRouter,
  quizMaker: quizMakerRouter,
  questionBank: questionBankRouter,
  teachificPay: teachificPayRouter,
  zapier: zapierRouter,
  schoolIntegrations: schoolIntegrationsRouter,
  embeddedCheckout: embeddedCheckoutRouter,
  funnel: funnelRouter,
  funnelPublic: funnelPublicRouter,
  funnelAdmin: funnelAdminRouter,
  funnelAi: funnelAiRouter,
  catalogComparison: catalogComparisonRouter,
  funnel360: funnel360NativeRouter,
  funnel360Public: funnel360PublicRouter,
  lmsAdmin: lmsAdminRouter,
  lmsGroup: lmsGroupRouter,
  lmsLearner: lmsLearnerRouter,
  lmsEnrollmentAdmin: lmsEnrollmentAdminRouter,
  lmsCheckout: lmsCheckoutPublicRouter,
  lmsCheckoutLearner: lmsCheckoutLearnerRouter,
  lmsCheckoutAdmin: lmsCheckoutAdminRouter,
  checkoutTerms: checkoutTermsRouter,
  mediaRepo: mediaRepoRouter,
  platformImport: platformImportRouter,
  blockTemplates: blockTemplatesRouter,
  pageScraper: pageScraperRouter,
  generalForm: generalFormRouter,
  orderBumpsAdmin: orderBumpsAdminRouter,
  orderBumpsPublic: orderBumpsPublicRouter,
  downloadsAdmin: downloadsAdminRouter,
  downloadsLearner: downloadsLearnerRouter,
  downloadsPublic: downloadsPublicRouter,
  lessonComments: lessonCommentsRouter,
  adminUser: adminUserRouter,
  cme: cmeActivityFormRouter,
  newsletter: newsletterRouter,
  contacts: contactsRouter,
  cmeDisclosure: cmeDisclosureRouter,
  webinarAdmin: webinarAdminRouter,
  contentAvailability: contentAvailabilityRouter,
  teachGames: teachGamesRouter,
  socialContent: socialContentRouter,
  emailWorkflow: emailWorkflowRouter,
  platformEmailWorkflow: platformEmailWorkflowRouter,
  productAnalytics: router({
    getProductPurchasers: protectedProcedure
      .input(z.object({ productId: z.number(), productType: z.string(), page: z.number().optional(), pageSize: z.number().optional(), search: z.string().optional() }))
      .query(async ({ ctx, input }) => {
        // Returns purchasers for a specific product
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) return { purchasers: [], total: 0 };
        const orgId = await requireActiveAnalyticsAdmin(ctx.user.id, ctx.user.role);
        const { lmsEnrollments, lmsCourses, users: usersTable } = await import("../drizzle/schema");
        const { eq, and, like, or, desc, sql } = await import("drizzle-orm");
        const [product] = await db
          .select({ id: lmsCourses.id })
          .from(lmsCourses)
          .where(and(eq(lmsCourses.id, input.productId), eq(lmsCourses.orgId, orgId)))
          .limit(1);
        if (!product) throw new TRPCError({ code: "NOT_FOUND", message: "Product does not belong to the active organization." });
        const page = input.page ?? 1;
        const pageSize = input.pageSize ?? 25;
        const offset = (page - 1) * pageSize;
        const conditions: any[] = [eq(lmsEnrollments.courseId, input.productId), eq(lmsEnrollments.orgId, orgId)];
        if (input.search?.trim()) {
          const term = `%${input.search.trim()}%`;
          conditions.push(or(like(usersTable.name, term), like(usersTable.displayName, term), like(usersTable.email, term)));
        }
        const rows = await db
          .select({ id: lmsEnrollments.id, userId: lmsEnrollments.userId, enrolledAt: lmsEnrollments.enrolledAt, status: lmsEnrollments.status, progressPercent: lmsEnrollments.progressPercent, completedAt: lmsEnrollments.completedAt, userName: usersTable.name, userEmail: usersTable.email, userDisplayName: usersTable.displayName })
          .from(lmsEnrollments)
          .leftJoin(usersTable, eq(lmsEnrollments.userId, usersTable.id))
          .where(and(...conditions))
          .orderBy(desc(lmsEnrollments.enrolledAt))
          .limit(pageSize)
          .offset(offset);
        const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(lmsEnrollments).where(and(...conditions));
        return { purchasers: rows, total: Number(count) };
      }),
    getUserTransactions: protectedProcedure
      .input(z.object({ userId: z.number(), page: z.number().default(1), pageSize: z.number().default(50) }))
      .query(async ({ ctx, input }) => {
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) return { transactions: [], total: 0, totalSpent: 0 };
        const orgId = await requireActiveAnalyticsAdmin(ctx.user.id, ctx.user.role);
        const { lmsOrders, lmsCourses, orgInvoices } = await import("../drizzle/schema");
        const { eq, and, desc } = await import("drizzle-orm");
        const offset = (input.page - 1) * input.pageSize;
        // LMS orders
        const orderConditions: any[] = [eq(lmsOrders.userId, input.userId), eq(lmsOrders.orgId, orgId)];
        const orders = await db
          .select({ id: lmsOrders.id, courseId: lmsOrders.courseId, amount: lmsOrders.amount, currency: lmsOrders.currency, status: lmsOrders.status, stripePaymentIntentId: lmsOrders.stripePaymentIntentId, stripeSubscriptionId: lmsOrders.stripeSubscriptionId, createdAt: lmsOrders.createdAt, courseTitle: lmsCourses.title })
          .from(lmsOrders)
          .leftJoin(lmsCourses, eq(lmsOrders.courseId, lmsCourses.id))
          .where(and(...orderConditions))
          .orderBy(desc(lmsOrders.createdAt));
        // Manual invoices
        const invoiceConditions: any[] = [eq(orgInvoices.userId, input.userId), eq(orgInvoices.orgId, orgId)];
        const invoices = await db
          .select()
          .from(orgInvoices)
          .where(and(...invoiceConditions))
          .orderBy(desc(orgInvoices.createdAt));
        // Merge and sort
        const transactions: any[] = [
          ...orders.map(o => ({ transactionId: o.id, sourceTable: 'course', productName: o.courseTitle ?? 'Course', productType: 'course', amountPaid: Number(o.amount), currency: o.currency, status: o.status, stripePaymentIntentId: o.stripePaymentIntentId, orderType: o.stripeSubscriptionId ? 'subscription' : 'one_time', purchasedAt: o.createdAt })),
          ...invoices.map(i => ({ transactionId: i.id, sourceTable: 'manual_invoice', productName: i.productTitle, productType: i.productType, amountPaid: Number(i.amountPaid), currency: i.currency, status: i.status, stripePaymentIntentId: i.stripePaymentIntentId, orderType: 'manual', purchasedAt: i.createdAt, invoiceNumber: i.invoiceNumber })),
        ].sort((a, b) => new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime());
        const paginated = transactions.slice(offset, offset + input.pageSize);
        const totalSpent = transactions.filter(t => t.status !== 'refunded' && t.status !== 'failed').reduce((s, t) => s + t.amountPaid, 0);
        return { transactions: paginated, total: transactions.length, totalSpent };
      }),
    createManualInvoice: protectedProcedure
      .input(z.object({
        userId: z.number(),
        description: z.string().optional(),
        lineItems: z.array(z.object({ name: z.string(), amount: z.number(), qty: z.number() })),
        amountPaid: z.number(),
        currency: z.string().default('usd'),
        paidAt: z.string().optional(),
        paymentSource: z.string().optional(),
        notes: z.string().optional(),
        sendEmail: z.boolean().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const { getDb } = await import("./db");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        const orgId = await requireActiveAnalyticsAdmin(ctx.user.id, ctx.user.role);
        const { orgInvoices, users: usersTable } = await import('../drizzle/schema');
        const { eq } = await import('drizzle-orm');
        const [user] = await db.select({ name: usersTable.name, email: usersTable.email, displayName: usersTable.displayName }).from(usersTable).where(eq(usersTable.id, input.userId)).limit(1);
        const invoiceNumber = `INV-${Date.now()}-${input.userId}`;
        const description = input.description || input.lineItems.map(li => li.name).join(', ');
        const [inserted] = await db.insert(orgInvoices).values({
          orgId,
          userId: input.userId,
          invoiceNumber,
          productType: 'manual',
          productTitle: description,
          buyerName: user?.displayName || user?.name || undefined,
          buyerEmail: user?.email || undefined,
          amountPaid: String(input.amountPaid),
          currency: input.currency,
          status: 'paid',
          notes: input.notes,
          isManual: true,
        }).$returningId();
        return { success: true, invoiceNumber, invoiceId: inserted.id };
      }),
    grantProductAccess: protectedProcedure
      .input(z.object({ productId: z.number(), productType: z.enum(['course', 'download', 'bundle']), userEmail: z.string().email() }))
      .mutation(async ({ ctx, input }) => {
        const { getDb } = await import('./db');
        const db = await getDb();
        if (!db) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        const orgId = await requireActiveAnalyticsAdmin(ctx.user.id, ctx.user.role);
        const { users: usersTable, lmsEnrollments, lmsCourses, digitalProducts, digitalBundles, digitalPurchases, digitalBundlePurchases, digitalBundleItems } = await import('../drizzle/schema');
        const { eq, and } = await import('drizzle-orm');
        const [user] = await db.select({ id: usersTable.id, email: usersTable.email }).from(usersTable).where(eq(usersTable.email, input.userEmail)).limit(1);
        if (!user) throw new TRPCError({ code: 'NOT_FOUND', message: `No user found with email ${input.userEmail}` });
        if (input.productType === 'course') {
          const [course] = await db.select({ id: lmsCourses.id }).from(lmsCourses).where(and(eq(lmsCourses.id, input.productId), eq(lmsCourses.orgId, orgId))).limit(1);
          if (!course) throw new TRPCError({ code: 'NOT_FOUND', message: 'Course does not belong to the active organization.' });
          const [existing] = await db.select({ id: lmsEnrollments.id }).from(lmsEnrollments).where(and(eq(lmsEnrollments.userId, user.id), eq(lmsEnrollments.courseId, input.productId), eq(lmsEnrollments.orgId, orgId))).limit(1);
          if (!existing) {
            await db.insert(lmsEnrollments).values({ orgId, userId: user.id, courseId: input.productId, status: 'active', source: 'manual' });
          }
          return { success: true, message: `Access granted to ${input.userEmail}` };
        }
        if (input.productType === 'download') {
          const [download] = await db.select({ id: digitalProducts.id }).from(digitalProducts).where(and(eq(digitalProducts.id, input.productId), eq(digitalProducts.orgId, orgId))).limit(1);
          if (!download) throw new TRPCError({ code: 'NOT_FOUND', message: 'Download does not belong to the active organization.' });
          const [existing] = await db.select({ id: digitalPurchases.id }).from(digitalPurchases).where(and(eq(digitalPurchases.userId, user.id), eq(digitalPurchases.productId, input.productId))).limit(1);
          if (!existing) await db.insert(digitalPurchases).values({ userId: user.id, productId: input.productId });
          return { success: true, message: `Access granted to ${input.userEmail}` };
        }
        const [bundle] = await db.select({ id: digitalBundles.id }).from(digitalBundles).where(and(eq(digitalBundles.id, input.productId), eq(digitalBundles.orgId, orgId))).limit(1);
        if (!bundle) throw new TRPCError({ code: 'NOT_FOUND', message: 'Bundle does not belong to the active organization.' });
        const [existingBundle] = await db.select({ id: digitalBundlePurchases.id }).from(digitalBundlePurchases).where(and(eq(digitalBundlePurchases.userId, user.id), eq(digitalBundlePurchases.bundleId, input.productId))).limit(1);
        if (!existingBundle) await db.insert(digitalBundlePurchases).values({ userId: user.id, bundleId: input.productId });
        const bundleItems = await db.select({ productId: digitalBundleItems.productId }).from(digitalBundleItems).where(eq(digitalBundleItems.bundleId, input.productId));
        for (const item of bundleItems) {
          const [download] = await db.select({ id: digitalProducts.id }).from(digitalProducts).where(and(eq(digitalProducts.id, item.productId), eq(digitalProducts.orgId, orgId))).limit(1);
          if (!download) throw new TRPCError({ code: 'FORBIDDEN', message: 'Bundle includes a download outside the active organization.' });
          const [existingDownload] = await db.select({ id: digitalPurchases.id }).from(digitalPurchases).where(and(eq(digitalPurchases.userId, user.id), eq(digitalPurchases.productId, item.productId))).limit(1);
          if (!existingDownload) await db.insert(digitalPurchases).values({ userId: user.id, productId: item.productId });
        }
        return { success: true, message: `Access granted to ${input.userEmail}` };
      }),
    listAllProductsWithStats: protectedProcedure
      .input(z.object({ type: z.string().optional(), search: z.string().optional() }))
      .query(async ({ ctx, input }) => {
        const { getDb } = await import('./db');
        const db = await getDb();
        if (!db) return { products: [] };
        const orgId = await requireActiveAnalyticsAdmin(ctx.user.id, ctx.user.role);
        const { lmsCourses, lmsEnrollments } = await import('../drizzle/schema');
        const { eq, and, like, sql, desc } = await import('drizzle-orm');
        const conditions: any[] = [eq(lmsCourses.orgId, orgId)];
        if (input.search) conditions.push(like(lmsCourses.title, `%${input.search}%`));
        const courses = await db.select({ id: lmsCourses.id, title: lmsCourses.title, type: lmsCourses.type, status: lmsCourses.status, thumbnailUrl: lmsCourses.thumbnailUrl, pricingType: lmsCourses.pricingType }).from(lmsCourses).where(conditions.length ? and(...conditions) : undefined).orderBy(desc(lmsCourses.id));
        const products = await Promise.all(courses.map(async (c) => {
          const [{ count: enrollCount }] = await db.select({ count: sql<number>`count(*)` }).from(lmsEnrollments).where(and(eq(lmsEnrollments.courseId, c.id), eq(lmsEnrollments.orgId, orgId), eq(lmsEnrollments.status, 'active')));
          return { ...c, enrollCount: Number(enrollCount), revenue: 0 };
        }));
        return { products };
      }),
  }),
  productsAdmin: productsAdminRouter,
  orgAccounts: orgAccountsRouter,
  invoices: invoiceRouter,
  blueprints: blueprintRouter,
  blueprintReferrals: blueprintReferralRouter,
  blueprintPurchases: blueprintPurchaseRouter,
  orgMerge: orgMergeRouter,
  ipSharing: ipSharingRouter,
  printfulAdmin: printfulAdminRouter,
  printfulPublic: printfulPublicRouter,
  printifyAdmin: printifyAdminRouter,
  bookvaultAdmin: bookvaultAdminRouter,
  analyticsTrack: analyticsTrackRouter,
  analyticsAdmin: analyticsAdminRouter,
  emailCampaign: emailCampaignRouter,
  formBuilder: formBuilderRouter,
  sitePagesAdmin: sitePagesAdminRouter,
  sitePagesPublic: sitePagesPublicRouter,
  siteSettings: siteSettingsRouter,
  adminNotifications: adminNotificationsRouter,
  membershipExtras: membershipExtrasRouter,
  workshopPages: workshopPagesRouter,
  quizAi: quizAiRouter,
  widgetAdmin: widgetAdminRouter,
  quizBank: quizBankRouter,
  quiz: quizRouter,

  // ─── Embed Token (cookie-free iframe auth) ─────────────────────────────────
  embed: router({
    /**
     * Issue a short-lived embed token for a package.
     * Called from the parent page (where the session cookie IS available),
     * then passed as ?t=<token> into the iframe src so the iframe can make
     * tRPC calls without needing a session cookie.
     */
    getToken: publicProcedure
      .input(z.object({
        packageId: z.number(),
        orgId: z.number().optional(),
        learnerName: z.string().max(255).optional(),
        learnerEmail: z.string().max(320).optional(),
        learnerId: z.string().max(128).optional(),
        learnerGroup: z.string().max(128).optional(),
        customData: z.string().optional(),
        utmSource: z.string().max(128).optional(),
        utmMedium: z.string().max(128).optional(),
        utmCampaign: z.string().max(128).optional(),
        referrer: z.string().max(512).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const token = await issueEmbedToken({
          packageId: input.packageId,
          userId: ctx.user?.id,
          orgId: input.orgId,
          learnerName: input.learnerName,
          learnerEmail: input.learnerEmail,
          learnerId: input.learnerId,
          learnerGroup: input.learnerGroup,
          customData: input.customData,
          utmSource: input.utmSource,
          utmMedium: input.utmMedium,
          utmCampaign: input.utmCampaign,
          referrer: input.referrer,
        });
        return { token };
      }),

    /**
     * Start a play session using an embed token instead of a session cookie.
     * Used by EmbedPage/PlayerPage when running inside an iframe.
     */
    startSession: publicProcedure
      .input(z.object({ embedToken: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const payload = await verifyEmbedToken(input.embedToken);
        if (!payload) throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid or expired embed token" });
        const pkg = await getPackageById(payload.packageId);
        if (!pkg) throw new TRPCError({ code: "NOT_FOUND" });
        if (!pkg.isPublic && !payload.userId) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "This content is private." });
        }
        const perms = await getPermissions(payload.packageId);
        if (perms?.maxTotalPlays && pkg.totalPlayCount >= perms.maxTotalPlays) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Maximum total plays reached" });
        }
        if (perms?.playExpiresAt && new Date() > perms.playExpiresAt) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This content has expired" });
        }
        const token = nanoid(32);
        await createPlaySession({
          packageId: payload.packageId,
          userId: payload.userId,
          orgId: payload.orgId,
          sessionToken: token,
          ipAddress: ctx.req.headers["x-forwarded-for"] as string ?? ctx.req.socket?.remoteAddress,
          userAgent: ctx.req.headers["user-agent"],
          referrer: payload.referrer,
          learnerName: payload.learnerName,
          learnerEmail: payload.learnerEmail,
          learnerId: payload.learnerId,
          learnerGroup: payload.learnerGroup,
          customData: payload.customData,
          utmSource: payload.utmSource,
          utmMedium: payload.utmMedium,
          utmCampaign: payload.utmCampaign,
        });
        await incrementPlayCount(payload.packageId);
        await logAnalyticsEvent({
          packageId: payload.packageId,
          userId: payload.userId,
          orgId: payload.orgId,
          eventType: "play_start",
          eventData: JSON.stringify({}),
        });
        return { sessionToken: token };
      }),

    /**
     * End a play session (token-based, no cookie required).
     */
    endSession: publicProcedure
      .input(z.object({
        sessionToken: z.string(),
        completionStatus: z.enum(["not_attempted", "incomplete", "completed", "passed", "failed", "unknown"]).optional(),
        scoreRaw: z.number().optional(),
        scoreMax: z.number().optional(),
        scoreMin: z.number().optional(),
        scoreScaled: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const session = await getPlaySession(input.sessionToken);
        if (!session) throw new TRPCError({ code: "NOT_FOUND" });
        const isCompleted = input.completionStatus === "completed" || input.completionStatus === "passed";
        await updatePlaySession(input.sessionToken, {
          endedAt: new Date(),
          completionStatus: input.completionStatus,
          scoreRaw: input.scoreRaw,
          scoreMax: input.scoreMax,
          scoreMin: input.scoreMin,
          scoreScaled: input.scoreScaled,
          isCompleted,
        });
        if (isCompleted) {
          await logAnalyticsEvent({
            packageId: session.packageId,
            sessionId: session.id,
            userId: session.userId ?? undefined,
            orgId: session.orgId ?? undefined,
            eventType: "scorm_complete",
            eventData: JSON.stringify({ score: input.scoreRaw }),
          });
        }
        return { success: true };
      }),
  }),

  // ── Auth ──────────────────────────────────────────────────────────────────
  auth: router({
    me: publicProcedure.query((opts) => course360LaunchTenantUserDto(opts.ctx.user ?? undefined)),
    logout: publicProcedure.mutation(async ({ ctx }) => {
      await clearCourse360SessionCookies(ctx.req, ctx.res);
      return { success: true } as const;
    }),
    // Upload a media file (image/video) from a base64 data URI for use in page builders
    uploadPageMedia: protectedProcedure
      .input(z.object({
        dataUri: z.string().min(1),
        mimeType: z.string().min(1),
        fileName: z.string().optional(),
        context: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const matches = input.dataUri.match(/^data:([^;]+);base64,(.+)$/);
        if (!matches) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid data URI" });
        const [, mime, b64] = matches;
        const buffer = Buffer.from(b64, "base64");
        if (buffer.length > 50 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "File too large (max 50 MB)" });
        const ext = mime.split("/")[1]?.replace("jpeg", "jpg") ?? "bin";
        const suffix = Math.random().toString(36).slice(2, 8);
        const key = `page-media/user-${ctx.user.id}/${Date.now()}-${suffix}.${ext}`;
        const { url } = await storagePut(key, buffer, mime);
        return { url };
      }),
    // Self-service profile update
    updateMe: protectedProcedure
      .input(z.object({
        name: z.string().min(1).max(255).optional(),
        displayName: z.string().max(255).optional(),
        firstName: z.string().max(128).optional(),
        lastName: z.string().max(128).optional(),
        bio: z.string().max(2000).optional(),
        avatarUrl: z.string().optional(),
        timezone: z.string().max(64).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const db2 = await getDb();
        if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        const { users: usersTable } = await import("../drizzle/schema");
        const updateData: Record<string, unknown> = {};
        if (input.name !== undefined) updateData.name = input.name;
        if (input.displayName !== undefined) updateData.displayName = input.displayName || null;
        if (input.firstName !== undefined) updateData.firstName = input.firstName || null;
        if (input.lastName !== undefined) updateData.lastName = input.lastName || null;
        if (input.bio !== undefined) updateData.bio = input.bio || null;
        if (input.avatarUrl !== undefined) updateData.avatarUrl = input.avatarUrl || null;
        if (input.timezone !== undefined) updateData.timezone = input.timezone || null;
        await db2.update(usersTable).set(updateData).where(eq(usersTable.id, ctx.user.id));
        const updated = await db2.select().from(usersTable).where(eq(usersTable.id, ctx.user.id)).limit(1);
        return course360LaunchTenantUserDto(updated[0]);
      }),
  }),

  // ── Resolved Branding (public) ─────────────────────────────────────────────
  // Returns platform branding for site admins/owners, or org branding for org members
  resolvedBranding: publicProcedure.query(async ({ ctx }) => {
    const db2 = await getDb();
    if (!db2) return null;
    const { platformSettings: psTable, orgThemes, orgMembers: omTable, organizations } = await import("../drizzle/schema");
    // If user is logged in and belongs to an org, return org branding
    if (ctx.user) {
      const membership = await db2
        .select({ orgId: omTable.orgId })
        .from(omTable)
        .where(eq(omTable.userId, ctx.user.id))
        .limit(1);
      if (membership.length) {
        const orgId = membership[0].orgId;
        const orgTheme = await db2.select().from(orgThemes).where(eq(orgThemes.orgId, orgId)).limit(1);
        if (orgTheme.length) {
          const t = orgTheme[0];
          return {
            source: "org" as const,
            primaryColor: t.primaryColor,
            accentColor: t.accentColor,
            buttonColor: t.buttonColor,
            buttonTextColor: t.buttonTextColor,
            sidebarBgColor: t.sidebarBgColor,
            sidebarTextColor: t.sidebarTextColor,
            sidebarActiveColor: t.sidebarActiveColor,
            pageBgColor: t.pageBgColor,
            logoUrl: t.adminLogoUrl,
            faviconUrl: t.faviconUrl,
            platformName: null,
            headingFont: t.fontFamily,
            bodyFont: t.fontFamily,
          };
        }
      }
    }
    // Fall back to platform branding
    const rows = await db2.select().from(psTable).limit(1);
    if (!rows.length) return null;
    const p = rows[0];
    return {
      source: "platform" as const,
      primaryColor: p.primaryColor,
      accentColor: p.accentColor,
      buttonColor: p.buttonColor,
      buttonTextColor: p.buttonTextColor,
      sidebarBgColor: p.sidebarBgColor,
      sidebarTextColor: p.sidebarTextColor,
      sidebarActiveColor: p.sidebarActiveColor,
      pageBgColor: p.pageBgColor,
      logoUrl: p.logoUrl,
      faviconUrl: p.faviconUrl,
      platformName: p.platformName,
      headingFont: p.headingFont,
      bodyFont: p.bodyFont,
    };
  }),

  // ── Subdomain Resolution (public) ──────────────────────────────────────────
  // Resolves org info from a subdomain slug (e.g. "myorg" from myorg.course360.app)
  resolveBySubdomain: publicProcedure
    .input(z.object({ subdomain: z.string().min(1) }))
    .query(async ({ input }) => {
      const db2 = await getDb();
      if (!db2) return null;
      const { organizations: orgsTable, orgThemes } = await import("../drizzle/schema");
      // Match by customSubdomain first, then by slug
      const orgs = await db2
        .select()
        .from(orgsTable)
        .where(eq(orgsTable.isActive, true))
        .limit(100);
      const org = orgs.find(o =>
        (o.customSubdomain && o.customSubdomain.toLowerCase() === input.subdomain.toLowerCase()) ||
        o.slug.toLowerCase() === input.subdomain.toLowerCase()
      );
      if (!org) return null;
      // Get org theme
      const theme = await db2.select().from(orgThemes).where(eq(orgThemes.orgId, org.id)).limit(1);
      const t = theme[0];
      return {
        orgId: org.id,
        orgName: org.name,
        orgSlug: org.slug,
        logoUrl: t?.adminLogoUrl ?? org.logoUrl,
        primaryColor: t?.primaryColor,
        accentColor: t?.accentColor,
        buttonColor: t?.buttonColor,
        buttonTextColor: t?.buttonTextColor,
        sidebarBgColor: t?.sidebarBgColor,
        sidebarTextColor: t?.sidebarTextColor,
        sidebarActiveColor: t?.sidebarActiveColor,
        pageBgColor: t?.pageBgColor,
        headingFont: t?.fontFamily,
        bodyFont: t?.fontFamily,
      };
    }),

  // ── Users (admin) ─────────────────────────────────────────────────────────
  users: router({
    list: adminProcedure.query(async () => (await getAllUsers()).map(course360LaunchTenantUserDto)),
    // Returns users with their primary org name — for platform admin search/filter
    listWithOrg: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) return [];
      const allUsers = await getAllUsers();
      const memberships = await db
        .select({ userId: orgMembers.userId, orgName: organizations.name, orgId: organizations.id })
        .from(orgMembers)
        .innerJoin(organizations, eq(orgMembers.orgId, organizations.id));
      const orgByUser = new Map<number, { orgName: string; orgId: number }>();
      for (const m of memberships) {
        if (!orgByUser.has(m.userId)) orgByUser.set(m.userId, { orgName: m.orgName, orgId: m.orgId });
      }
      return allUsers.map((u) => ({
        ...course360LaunchTenantUserDto(u),
        orgName: orgByUser.get(u.id)?.orgName ?? null,
        orgId: orgByUser.get(u.id)?.orgId ?? null,
      }));
    }),
    get: adminProcedure.input(z.object({ id: z.number() })).query(async ({ input }) => course360LaunchTenantUserDto(await getUserById(input.id))),
    // Create a new user manually (platform admin)
    create: adminProcedure
      .input(z.object({
        name: z.string().min(1),
        email: z.string().email(),
        password: z.string().min(6),
        role: z.enum(["site_admin", "org_super_admin", "org_admin", "member"]).default("member"),
        orgId: z.number().optional(),
        memberSubRole: z.enum(["basic_member", "instructor", "group_manager", "group_member"]).optional(),
        groupId: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const existing = await getUserByEmail(input.email);
        if (existing) throw new TRPCError({ code: "CONFLICT", message: "A user with that email already exists" });
        const bcrypt = await import("bcryptjs");
        const passwordHash = await bcrypt.default.hash(input.password, 10);
        const openId = `manual_${nanoid(20)}`;
        await createManualUser({ openId, name: input.name, email: input.email, loginMethod: "email", role: input.role, passwordHash });
        const newUser = await getUserByEmail(input.email);
        if (!newUser) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to create user" });
        if (input.orgId) {
          const orgRole = (input.role === "org_admin" || input.role === "org_super_admin") ? input.role : "member";
          await addOrgMember(input.orgId, newUser.id, orgRole, undefined, input.memberSubRole);
          if (orgRole === "org_admin" || orgRole === "org_super_admin") {
            await grantTeachificSchoolAccess(newUser.id);
          }
          // If group assignment requested, add to group_members
          if (input.groupId) {
            const db2 = await getDb();
            if (db2) {
              const { groupMembers: gmTable } = await import("../drizzle/schema");
              await db2.insert(gmTable).values({ groupId: input.groupId, userId: newUser.id, email: input.email, name: input.name, status: "active" }).onDuplicateKeyUpdate({ set: { status: "active" } });
            }
          }
        }
        return course360LaunchTenantUserDto(newUser);
      }),
    // Assign a user to an org (platform admin only)
    assignToOrg: adminProcedure
      .input(z.object({
        userId: z.number(),
        orgId: z.number(),
        orgRole: z.enum(["org_super_admin", "org_admin", "member"]).default("member"),
        memberSubRole: z.enum(["basic_member", "instructor", "group_manager", "group_member"]).optional(),
        groupId: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const existing = await getOrgMember(input.orgId, input.userId);
        if (existing) {
          await updateOrgMemberRole(input.orgId, input.userId, input.orgRole, input.memberSubRole);
        } else {
          await addOrgMember(input.orgId, input.userId, input.orgRole, undefined, input.memberSubRole);
        }
        if (input.orgRole === "org_admin" || input.orgRole === "org_super_admin") {
          await grantTeachificSchoolAccess(input.userId);
        }
        if (input.groupId) {
          const db2 = await getDb();
          if (db2) {
            const user = await getUserById(input.userId);
            const { groupMembers: gmTable } = await import("../drizzle/schema");
            await db2.insert(gmTable).values({ groupId: input.groupId, userId: input.userId, email: user?.email ?? "", name: user?.name ?? "", status: "active" }).onDuplicateKeyUpdate({ set: { status: "active" } });
          }
        }
        return { success: true };
      }),
    updateRole: ownerProcedure
      .input(z.object({ userId: z.number(), role: z.enum(["site_owner", "site_admin", "org_super_admin", "org_admin", "member"]) }))
      .mutation(({ input, ctx }) => updateUserRole(input.userId, input.role, async tx => {
        const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);
        const actor = locked.get(ctx.user.id)!;
        if (actor.role !== "site_owner") throw new TRPCError({ code: "FORBIDDEN", message: "Only the site owner can change this role." });
        course360LaunchCorrectivePlatformTarget(actor, locked.get(input.userId)!, input.role);
      })),
    update: adminProcedure
      .input(z.object({
        userId: z.number(),
        name: z.string().min(1).optional(),
        email: z.string().email().optional(),
        role: z.enum(["site_owner", "site_admin", "org_super_admin", "org_admin", "member"]).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const target = await getUserById(input.userId);
        if (!target) throw new TRPCError({ code: "NOT_FOUND" });
        course360LaunchTenantOwnerGuard(ctx.user, target.role, input.role);
        const { userId, ...data } = input;
        return updateUser(userId, data, async tx => {
          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, userId]);
          course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(userId)!, data.role);
        });
      }),
    delete: ownerProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(({ input, ctx }) => deleteUser(input.userId, async tx => {
        const locked = await course360LaunchCorrectiveLockUsers(tx,[ctx.user.id,input.userId]);
        const actor=locked.get(ctx.user.id)!;
        if(actor.role!=="site_owner")throw new TRPCError({code:"FORBIDDEN",message:"Current site owner authority required."});
        course360LaunchTenantOwnerGuard(actor,locked.get(input.userId)!.role);
      })),
    getEnrollments: adminProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getEnrollmentsByUser(input.userId)),
    enrollInCourse: adminProcedure
      .input(z.object({ userId: z.number(), courseId: z.number(), orgId: z.number() }))
      .mutation(({ input }) => createEnrollment({ userId: input.userId, courseId: input.courseId, orgId: input.orgId, isActive: true, progressPct: 0, certificateIssued: false })),
    revokeEnrollment: adminProcedure
      .input(z.object({ enrollmentId: z.number() }))
      .mutation(async ({ input }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        await db.update(courseEnrollments).set({ isActive: false }).where(eq(courseEnrollments.id, input.enrollmentId));
        return { success: true };
      }),
    // Reset a user's password (admin sets a new password on their behalf)
    resetPassword: adminProcedure
      .input(z.object({
        userId: z.number(),
        newPassword: z.string().min(6, "Password must be at least 6 characters"),
      }))
      .mutation(async ({ input, ctx }) => {
        const target = await getUserById(input.userId);
        if (!target) throw new TRPCError({ code: "NOT_FOUND" });
        course360LaunchTenantOwnerGuard(ctx.user, target.role);
        const bcrypt = await import("bcryptjs");
        const passwordHash = await bcrypt.default.hash(input.newPassword, 10);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        const { users: usersTable } = await import("../drizzle/schema");
        await db.transaction(async tx => {
            const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);
            course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(input.userId)!);
            await revokeCourse360UserSessionsInTransaction(tx, input.userId);
            await tx.update(usersTable).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(usersTable.id, input.userId));
          });
        return { success: true };
      }),
    // Get the org subscription for a specific user (via their org membership)
    getUserOrgSubscription: adminProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return null;
        const { orgMembers: orgMembersTable, orgSubscriptions: orgSubTable } = await import("../drizzle/schema");
        const row = await db
          .select({
            orgId: orgMembersTable.orgId,
            plan: orgSubTable.plan,
            status: orgSubTable.status,
            customPriceUsd: orgSubTable.customPriceUsd,
            customPriceLabel: orgSubTable.customPriceLabel,
            adminNotes: orgSubTable.adminNotes,
            currentPeriodEnd: orgSubTable.currentPeriodEnd,
            cancelAtPeriodEnd: orgSubTable.cancelAtPeriodEnd,
          })
          .from(orgMembersTable)
          .leftJoin(orgSubTable, eq(orgSubTable.orgId, orgMembersTable.orgId))
          .where(eq(orgMembersTable.userId, input.userId))
          .limit(1)
          .then((r) => r[0] ?? null);
        return row;
      }),
    // Update the org subscription for the org a user belongs to
    updateUserOrgSubscription: adminProcedure
      .input(z.object({
        userId: z.number(),
        plan: z.enum(["free", "starter", "builder", "pro", "enterprise"]),
        status: z.enum(["active", "trialing", "past_due", "cancelled", "unpaid"]).optional(),
        customPriceUsd: z.number().optional(),
        customPriceLabel: z.string().optional(),
        adminNotes: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        const { orgMembers: orgMembersTable } = await import("../drizzle/schema");
        const membership = await db.select({ orgId: orgMembersTable.orgId }).from(orgMembersTable).where(eq(orgMembersTable.userId, input.userId)).limit(1).then((r) => r[0] ?? null);
        if (!membership) throw new TRPCError({ code: "NOT_FOUND", message: "User is not a member of any organization" });
        const { plan, status, customPriceUsd, customPriceLabel, adminNotes } = input;
        await upsertOrgSubscription(membership.orgId, { plan, status: status ?? "active", customPriceUsd, customPriceLabel, adminNotes, assignedByUserId: ctx.user.id });
        return { success: true };
      }),
    // Bulk update role and/or org assignment for multiple users
    bulkUpdate: adminProcedure
      .input(z.object({
        userIds: z.array(z.number()).min(1).max(200),
        role: z.enum(["site_admin", "org_super_admin", "org_admin", "member", "user"]).optional(),
        orgId: z.number().optional(),
        orgRole: z.enum(["org_super_admin", "org_admin", "member"]).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        const addedMembers: number[] = [];
        await db.transaction(async tx => {
          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, ...input.userIds]);
          const actor = locked.get(ctx.user.id)!;
          // Validate the whole exact-target batch before any credential write.
          for (const userId of input.userIds) course360LaunchCorrectivePlatformTarget(actor, locked.get(userId)!, input.role);
          if (input.orgId) await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, input.orgId)).limit(1).for("update");
          for (const userId of [...new Set(input.userIds)].sort((a, b) => a - b)) {
            const target = locked.get(userId)!;
            if (input.orgId) {
              const orgRole = input.orgRole ?? "member";
              const existing = await tx.select({ id: orgMembers.id }).from(orgMembers).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, userId))).for("update");
              if (existing.length) await tx.update(orgMembers).set({ role: orgRole }).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, userId)));
              else {
                await tx.insert(orgMembers).values({ orgId: input.orgId, userId, role: orgRole, memberSubRole: "basic_member" });
                addedMembers.push(userId);
              }
            }
            if (input.role && target.role !== input.role) {
              await revokeCourse360UserSessionsInTransaction(tx, userId);
              await tx.update(users).set({ role: input.role }).where(eq(users.id, userId));
            }
          }
        });
        if (input.orgId && addedMembers.length) {
          const orgId = input.orgId;
          import("./zapierRouter").then(({ dispatchZapierEvent }) => {
            for (const userId of addedMembers) dispatchZapierEvent(orgId, "new_member", { user_id: userId, org_id: orgId, role: input.orgRole ?? "member", member_sub_role: "basic_member", joined_at: new Date().toISOString() });
          }).catch(() => {});
        }
        const updated = input.userIds.length;
        return { updated };
      }),
    // Bulk enroll multiple users in a course
    bulkEnroll: adminProcedure
      .input(z.object({
        userIds: z.array(z.number()).min(1).max(200),
        courseId: z.number(),
        orgId: z.number(),
      }))
      .mutation(async ({ input }) => {
        let enrolled = 0;
        for (const userId of input.userIds) {
          try {
            await createEnrollment({ userId, courseId: input.courseId, orgId: input.orgId, isActive: true, progressPct: 0, certificateIssued: false });
            enrolled++;
          } catch { /* skip already enrolled */ }
        }
        return { enrolled };
      }),
  }),
  // ── Organizationss ─────────────────────────────────────────────────────────
  orgs: router({
    list: adminProcedure.query(() => getAllOrgs()),
    myOrgs: protectedProcedure.query(async ({ ctx }) => Promise.all((await getOrgsByUserId(ctx.user.id)).filter(org => org.isActive).map(org => course360LaunchTenantReadOrg(ctx.user, org)))),
    // Returns the user's primary org + their role in it (auto-detected, no manual selection needed)
    // Priority: highest role first (org_super_admin > org_admin > member), then isPrimary as tiebreaker
    myContext: protectedProcedure
      .input(z.object({ subdomain: z.string().optional() }).optional())
      .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return null;
      // Support identity is platform-scoped; a school membership is not required.
      // Resolve exactly one active school, never a different membership fallback.
      if (ctx.user.role === "site_owner" || ctx.user.role === "site_admin") {
        const selectedId = input?.subdomain ? null : await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        const org = input?.subdomain ? await getOrgBySlug(input.subdomain) : selectedId ? await getOrgById(selectedId) : null;
        if (!org?.isActive) return null;
        const subscription = await getOrgSubscription(org.id);
        return {
          org: course360LaunchTenantOrgDto(org, ctx.user.role),
          cmeEnabled: Boolean(org.cmeEnabled) && cmePlanAllowed(subscription ?? null),
          role: ctx.user.role,
          subscription: subscription
            ? { ...course360LaunchTenantSubscriptionDto(subscription), effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) }
            : null,
        };
      }
      const rows = await db
        .select({ org: organizations, role: orgMembers.role })
        .from(orgMembers)
        .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
        .where(and(eq(orgMembers.userId, ctx.user.id), eq(organizations.isActive, true)));
      if (rows.length === 0) return null;
      // If a subdomain is provided (user is on an org subdomain), scope to that org
      const subdomain = input?.subdomain;
      if (subdomain) {
        const match = rows.find(r => r.org.slug?.toLowerCase() === subdomain.toLowerCase());
        if (match) {
          const subscription = await getOrgSubscription(match.org.id);
          return {
            org: course360LaunchTenantOrgDto(match.org, match.role),
            cmeEnabled: Boolean(match.org.cmeEnabled) && cmePlanAllowed(subscription ?? null),
            role: match.role as "org_super_admin" | "org_admin" | "site_owner" | "site_admin" | "sub_admin" | "instructor" | "member" | "user",
            subscription: subscription
              ? { ...course360LaunchTenantSubscriptionDto(subscription), effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) }
              : null,
          };
        }
        // Not a direct member — check if the user's org has an accepted link to this subdomain org
        const subdomainOrgData = await getOrgBySlug(subdomain);
        if (subdomainOrgData) {
          const userOrgIds = rows.map(r => r.org.id);
          if (userOrgIds.length > 0) {
            const linkedRow = await db
              .select()
              .from(orgLinks)
              .where(
                and(
                  eq(orgLinks.status, "accepted"),
                  or(
                    and(
                      eq(orgLinks.linkedOrgId, subdomainOrgData.id),
                      sql`${orgLinks.primaryOrgId} IN (${sql.raw(userOrgIds.join(","))})`
                    ),
                    and(
                      eq(orgLinks.primaryOrgId, subdomainOrgData.id),
                      sql`${orgLinks.linkedOrgId} IN (${sql.raw(userOrgIds.join(","))})`
                    )
                  )
                )
              )
              .limit(1);
            if (linkedRow.length > 0) {
              // A link is a relationship, not foreign membership, paid access, or an admin grant.
              return {
                org: course360LaunchTenantOrgDto(subdomainOrgData, "member"),
                role: "member" as const,
                subscription: null,
                linkedContext: true,
                permissions: { branding: true, administer: false, contentAccess: false },
              };
            }
          }
        }
        return null; // Never fall back to a different school for an explicit foreign slug.
      }
      // Role priority: org_super_admin > org_admin > sub_admin > instructor > member/user
      const ROLE_PRIORITY: Record<string, number> = {
        org_super_admin: 100, org_admin: 90, sub_admin: 70,
        instructor: 60, group_manager: 50, group_member: 40, member: 20, user: 10,
      };
      const sorted = [...rows].sort((a, b) => {
        const pa = ROLE_PRIORITY[a.role] ?? 0;
        const pb = ROLE_PRIORITY[b.role] ?? 0;
        if (pb !== pa) return pb - pa;
        // Tiebreak: non-primary org first (personal workspaces rank lower)
        const aIsPrimary = a.org.isPrimary ? 1 : 0;
        const bIsPrimary = b.org.isPrimary ? 1 : 0;
        return aIsPrimary - bIsPrimary;
      });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      const best = rows.find(r => r.org.id === activeOrgId) ?? sorted[0];
      const subscription = await getOrgSubscription(best.org.id);
      return {
        org: course360LaunchTenantOrgDto(best.org, best.role),
        // CME is on only when a platform admin enabled it and the school is on Pro or above.
        cmeEnabled: Boolean(best.org.cmeEnabled) && cmePlanAllowed(subscription ?? null),
        role: best.role as "org_super_admin" | "org_admin" | "site_owner" | "site_admin" | "sub_admin" | "instructor" | "member" | "user",
        subscription: subscription
          ? { ...course360LaunchTenantSubscriptionDto(subscription), effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) }
          : null,
      };
    }),
    // Org admin can update their own org settings
    updateSettings: protectedProcedure
      .input(z.object({
        name: z.string().min(1).optional(),
        slug: z.string().min(1).optional(),
        logoUrl: z.string().optional().nullable(),
        timezone: z.string().refine(isValidOrganizationTimeZone, "Select a valid IANA timezone.").optional(),
        customDomain: z.string().optional().nullable(),
        customSenderEmail: z.string().email().optional().nullable(),
        customSenderName: z.string().optional().nullable(),
      }))
      .mutation(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId) throw new TRPCError({ code: "NOT_FOUND", message: "No active organization found" });
        await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);
        const rows = await db
          .select({ org: organizations, role: orgMembers.role })
          .from(orgMembers)
          .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))
          .limit(1);
        if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "No organization found" });
        if (rows[0].role !== "org_admin" && rows[0].role !== "org_super_admin" && ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin" && ctx.user.role !== "org_super_admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        // Validate slug uniqueness if changing it
        if (input.slug && input.slug !== rows[0].org.slug) {
          const slugTaken = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.slug, input.slug)).limit(1);
          if (slugTaken.length) throw new TRPCError({ code: "CONFLICT", message: "This subdomain is already taken. Please choose another." });
        }
        const prevDomain = rows[0].org.customDomain;
        const newDomain = input.customDomain;
        // Reset verification status when domain changes or is removed
        const domainChanged = newDomain !== undefined && newDomain !== prevDomain;
        if (domainChanged) {
          await updateOrg(rows[0].org.id, {
            ...input,
            domainVerificationStatus: newDomain ? "pending" : "unverified",
            domainVerifiedAt: null,
            domainVerificationError: null,
          });
          // Fire-and-forget background DNS check when a new domain is saved
          if (newDomain) {
            const orgId = rows[0].org.id;
            const slug = rows[0].org.slug;
            const expectedTarget = `${slug}.course360.app`;
            setImmediate(async () => {
              try {
                const db2 = await getDb();
                if (!db2) return;
                const cnames = await dns.promises.resolveCname(newDomain);
                const matched = cnames.some((c) =>
                  c.toLowerCase().replace(/\.$/, "") === expectedTarget.toLowerCase()
                );
                if (matched) {
                  await db2.update(organizations).set({
                    domainVerificationStatus: "verified",
                    domainVerifiedAt: new Date(),
                    domainVerificationError: null,
                  }).where(eq(organizations.id, orgId));
                } else {
                  await db2.update(organizations).set({
                    domainVerificationStatus: "failed",
                    domainVerificationError: `CNAME resolves to [${cnames.join(", ")}] but expected ${expectedTarget}`,
                  }).where(eq(organizations.id, orgId));
                }
              } catch (err: any) {
                const db2 = await getDb();
                if (!db2) return;
                const errorMsg = err.code === "ENOTFOUND" || err.code === "ENODATA"
                  ? `No CNAME record found for ${newDomain}. Make sure you've added the CNAME record and DNS has propagated.`
                  : `DNS lookup failed: ${err.message}`;
                await db2.update(organizations).set({
                  domainVerificationStatus: "failed",
                  domainVerificationError: errorMsg,
                }).where(eq(organizations.id, orgId));
              }
            });
          }
        } else {
          await updateOrg(rows[0].org.id, input);
        }
        return { success: true };
      }),
    // Auto-provision a default org for users who have none (e.g. existing users pre-dating auto-creation)
    ensureDefault: protectedProcedure.mutation(async ({ ctx }) => {
      const existing = await getOrgsByUserId(ctx.user.id);
      if (existing.length > 0) return course360LaunchTenantReadOrg(ctx.user, existing[0]);
      const base = (ctx.user.name || ctx.user.email || "personal")
        .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
      const slug = `${base}-workspace`;
      const taken = await getOrgBySlug(slug);
      const finalSlug = taken ? `${slug}-${ctx.user.id}` : slug;
      const orgName = ctx.user.name ? `${ctx.user.name}'s Workspace` : "My Workspace";
      await createOrg({ name: orgName, slug: finalSlug, description: "Default personal workspace", ownerId: ctx.user.id });
      const newOrg = await getOrgBySlug(finalSlug);
      if (newOrg) {
        await addOrgMember(newOrg.id, ctx.user.id, "org_super_admin");
        await grantTeachificSchoolAccess(ctx.user.id);
      }
      return newOrg ? course360LaunchTenantReadOrg(ctx.user, newOrg) : null;
    }),
    // Upload org logo to S3 and save URL
    uploadLogo: protectedProcedure
      .input(z.object({ fileName: z.string(), contentType: z.string(), fileUrl: z.string().optional() }))
      .mutation(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select an authorized school." });
        await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);
        const rows = await db
          .select({ org: organizations, role: orgMembers.role })
          .from(orgMembers)
          .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))
          .limit(1);
        if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "No organization found" });
        if (rows[0].role !== "org_admin" && rows[0].role !== "org_super_admin" && ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin" && ctx.user.role !== "org_super_admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        // If fileUrl is provided (uploaded via /api/media-upload), just save it
        const fileUrl = input.fileUrl ?? (() => { throw new TRPCError({ code: "BAD_REQUEST", message: "fileUrl is required" }); })();
        // Save the logo URL to the org
        await updateOrg(rows[0].org.id, { logoUrl: fileUrl });
        return { fileUrl };
      }),
     // Upload org favicon to S3 and save URL in orgThemes
    uploadFavicon: orgAdminProcedure
      .input(z.object({ fileName: z.string(), contentType: z.string(), fileUrl: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select an authorized school." });
        await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);
        const rows = await db
          .select({ org: organizations, role: orgMembers.role })
          .from(orgMembers)
          .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))
          .limit(1);
        if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND" });
        const fileUrl = input.fileUrl;
        // Upsert orgTheme with faviconUrl
        const { orgThemes } = await import("../drizzle/schema");
        const existing = await db.select({ id: orgThemes.id }).from(orgThemes).where(eq(orgThemes.orgId, rows[0].org.id)).limit(1);
        if (existing.length) {
          await db.update(orgThemes).set({ faviconUrl: fileUrl }).where(eq(orgThemes.orgId, rows[0].org.id));
        } else {
          await db.insert(orgThemes).values({ orgId: rows[0].org.id, faviconUrl: fileUrl });
        }
        return { fileUrl };
      }),
    // Upload site logo (student-facing) to S3 and save URL in orgThemes
    uploadSiteLogo: orgAdminProcedure
      .input(z.object({ fileName: z.string(), contentType: z.string(), fileUrl: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select an authorized school." });
        await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);
        const rows = await db
          .select({ org: organizations, role: orgMembers.role })
          .from(orgMembers)
          .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))
          .limit(1);
        if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND" });
        const fileUrl = input.fileUrl;
        // Upsert orgTheme with adminLogoUrl (student-facing logo)
        const { orgThemes } = await import("../drizzle/schema");
        const existing = await db.select({ id: orgThemes.id }).from(orgThemes).where(eq(orgThemes.orgId, rows[0].org.id)).limit(1);
        if (existing.length) {
          await db.update(orgThemes).set({ adminLogoUrl: fileUrl }).where(eq(orgThemes.orgId, rows[0].org.id));
        } else {
          await db.insert(orgThemes).values({ orgId: rows[0].org.id, adminLogoUrl: fileUrl });
        }
        return { fileUrl };
      }),
    get: protectedProcedure.input(z.object({ id: z.number() })).query(async ({ input, ctx }) => course360LaunchTenantReadOrg(ctx.user, await getOrgById(input.id))),
    getBySlug: protectedProcedure.input(z.object({ slug: z.string() })).query(async ({ input, ctx }) => course360LaunchTenantReadOrg(ctx.user, await getOrgBySlug(input.slug))),
    // Real-time subdomain availability check (public so it works on registration too)
    checkSubdomain: publicProcedure
      .input(z.object({ subdomain: z.string().min(1), currentOrgId: z.number().optional() }))
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return { available: false };
        const existing = await db
          .select({ id: organizations.id })
          .from(organizations)
          .where(eq(organizations.slug, input.subdomain.toLowerCase()))
          .limit(1);
        if (!existing.length) return { available: true };
        // If the match is the current org itself, it's still "available" (no change)
        if (input.currentOrgId && existing[0].id === input.currentOrgId) return { available: true };
        return { available: false };
      }),

    // ── Domain Verification ────────────────────────────────────────────────────
    // Get the current domain verification status for the user's org
    getDomainStatus: orgAdminProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select an authorized school." });
      await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);
      const rows = await db
        .select({
          org: organizations,
          role: orgMembers.role,
        })
        .from(orgMembers)
        .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
        .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))
        .limit(1);
      if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND" });
      const org = rows[0].org;
       // Check SSL only if domain is verified
      let sslStatus: "active" | "pending" | "error" = "pending";
      if (org.customDomain && org.domainVerificationStatus === "verified") {
        sslStatus = await checkSsl(org.customDomain);
      } else if (!org.customDomain || org.domainVerificationStatus === "unverified") {
        sslStatus = "pending";
      }
      return {
        customDomain: org.customDomain ?? null,
        domainVerificationStatus: org.domainVerificationStatus,
        domainVerifiedAt: org.domainVerifiedAt ?? null,
        domainVerificationError: org.domainVerificationError ?? null,
        expectedCname: `${org.slug}.course360.app`,
        sslStatus,
      };
    }),
    // Perform a live DNS CNAME lookup and update verification status
    verifyDomain: orgAdminProcedure.mutation(async ({ ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
      if (!activeOrgId) throw new TRPCError({ code: "FORBIDDEN", message: "Select an authorized school." });
      await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);
      const rows = await db
        .select({ org: organizations, role: orgMembers.role })
        .from(orgMembers)
        .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
        .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))
        .limit(1);
      if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND" });
      const org = rows[0].org;
      if (!org.customDomain) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "No custom domain configured. Please save a custom domain first." });
      }
      const expectedTarget = `${org.slug}.course360.app`;
      // Set status to pending while we check
      await db.update(organizations)
        .set({ domainVerificationStatus: "pending", domainVerificationError: null })
        .where(eq(organizations.id, org.id));
      try {
        const cnames = await dns.promises.resolveCname(org.customDomain);
        // Check if any resolved CNAME points to the expected target
        const matched = cnames.some((c) =>
          c.toLowerCase().replace(/\.$/, "") === expectedTarget.toLowerCase()
        );
        if (matched) {
          await db.update(organizations)
            .set({
              domainVerificationStatus: "verified",
              domainVerifiedAt: new Date(),
              domainVerificationError: null,
            })
            .where(eq(organizations.id, org.id));
          const sslStatus = await checkSsl(org.customDomain);
          return { status: "verified" as const, cnames, sslStatus };
        } else {
          const errorMsg = `CNAME resolves to [${cnames.join(", ")}] but expected ${expectedTarget}`;
          await db.update(organizations)
            .set({ domainVerificationStatus: "failed", domainVerificationError: errorMsg })
            .where(eq(organizations.id, org.id));
          return { status: "failed" as const, cnames, expected: expectedTarget, error: errorMsg, sslStatus: "pending" as const };
        }
      } catch (err: any) {
        const errorMsg = err.code === "ENOTFOUND" || err.code === "ENODATA"
          ? `No CNAME record found for ${org.customDomain}. Make sure you've added the CNAME record and DNS has propagated.`
          : `DNS lookup failed: ${err.message}`;
        await db.update(organizations)
          .set({ domainVerificationStatus: "failed", domainVerificationError: errorMsg })
          .where(eq(organizations.id, org.id));
        return { status: "failed" as const, cnames: [], expected: expectedTarget, error: errorMsg, sslStatus: "pending" as const };
      }
    }),

    // ── SEO & Custom CSS procedures ────────────────────────────────────────────
    updateSeo: orgAdminProcedure
      .input(z.object({
        orgId: z.number(),
        seoTitle: z.string().max(60).optional().nullable(),
        seoDescription: z.string().max(160).optional().nullable(),
        seoKeywords: z.string().max(500).optional().nullable(),
        seoOgImageUrl: z.string().url().optional().nullable(),
        seoRobotsIndex: z.boolean().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        // Verify the user has access to this org
        const member = await db.select().from(orgMembers)
          .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id)))
          .limit(1);
        const isSiteAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
        if (!isSiteAdmin && !member.find((m) => m.userId === ctx.user.id)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        await db.update(organizations)
          .set({
            ...(input.seoTitle !== undefined && { seoTitle: input.seoTitle }),
            ...(input.seoDescription !== undefined && { seoDescription: input.seoDescription }),
            ...(input.seoKeywords !== undefined && { seoKeywords: input.seoKeywords }),
            ...(input.seoOgImageUrl !== undefined && { seoOgImageUrl: input.seoOgImageUrl }),
            ...(input.seoRobotsIndex !== undefined && { seoRobotsIndex: input.seoRobotsIndex }),
          })
          .where(eq(organizations.id, input.orgId));
        return { success: true };
      }),

    uploadSeoOgImage: orgAdminProcedure
      .input(z.object({ orgId: z.number(), base64: z.string(), mimeType: z.string() }))
      .mutation(async ({ ctx, input }) => {
        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const isSiteAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
        if (!isSiteAdmin) {
          const member = await db.select().from(orgMembers)
            .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id))).limit(1);
          if (!member.find((m) => m.userId === ctx.user.id)) throw new TRPCError({ code: "FORBIDDEN" });
        }
        const buffer = Buffer.from(input.base64, "base64");
        const ext = input.mimeType === "image/png" ? "png" : input.mimeType === "image/webp" ? "webp" : "jpg";
        const key = `org-${input.orgId}/seo-og-${Date.now()}.${ext}`;
        const { url } = await storagePut(key, buffer, input.mimeType);
        await db.update(organizations).set({ seoOgImageUrl: url }).where(eq(organizations.id, input.orgId));
        return { url };
      }),

    updateCustomCss: orgAdminProcedure
      .input(z.object({ orgId: z.number(), customCss: z.string().max(50000) }))
      .mutation(async ({ ctx, input }) => {
        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const isSiteAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
        if (!isSiteAdmin) {
          const member = await db.select().from(orgMembers)
            .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id))).limit(1);
          if (!member.find((m) => m.userId === ctx.user.id)) throw new TRPCError({ code: "FORBIDDEN" });
        }
        await db.update(organizations)
          .set({ customCss: input.customCss || null })
          .where(eq(organizations.id, input.orgId));
        return { success: true };
      }),

    // ── Landing Page procedures ────────────────────────────────────────────
    // Get landing page for an org by slug (public)
    getLandingPage: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return null;
        const org = await getOrgBySlug(input.slug);
        if (!org) return null;
        const rows = await db
          .select()
          .from(orgLandingPages)
          .where(eq(orgLandingPages.orgId, org.id))
          .limit(1);
        return rows[0] ? { ...rows[0], org: course360LaunchTenantOrgDto(org, "member") } : null;
      }),

    // Save / update landing page (org admin only)
    saveLandingPage: protectedProcedure
      .input(z.object({
        orgId: z.number(),
        heroHeadline: z.string().max(255).optional(),
        heroSubheadline: z.string().optional(),
        heroCtaText: z.string().max(100).optional(),
        heroCtaUrl: z.string().max(512).optional(),
        heroBgColor: z.string().max(32).optional(),
        heroTextColor: z.string().max(32).optional(),
        aboutTitle: z.string().max(255).optional(),
        aboutBody: z.string().optional(),
        features: z.string().optional(), // JSON
        accentColor: z.string().max(32).optional(),
        showCourses: z.boolean().optional(),
        isPublished: z.boolean().optional(),
        footerText: z.string().optional(),
        blocksJson: z.string().optional(), // WYSIWYG canvas blocks JSON
      }))
      .mutation(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        // Verify user is admin of this org
        const member = await getOrgMember(input.orgId, ctx.user.id);
        const isOrgAdmin = member && (member.role === "org_admin" || member.role === "org_super_admin");
        const isSiteAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
        if (!isOrgAdmin && !isSiteAdmin) throw new TRPCError({ code: "FORBIDDEN" });
        const { orgId, ...fields } = input;
        // Upsert: insert if not exists, update if exists
        const existing = await db.select({ id: orgLandingPages.id }).from(orgLandingPages).where(eq(orgLandingPages.orgId, orgId)).limit(1);
        if (existing.length) {
          await db.update(orgLandingPages).set({ ...fields, updatedAt: new Date() }).where(eq(orgLandingPages.orgId, orgId));
        } else {
          await db.insert(orgLandingPages).values({ orgId, ...fields });
        }
        return { success: true };
      }),

    // Get landing page data for the editor (org admin only) — auto-seeds default if none exists
    getLandingPageForEditor: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const member = await getOrgMember(input.orgId, ctx.user.id);
        const isOrgAdmin = member && (member.role === "org_admin" || member.role === "org_super_admin");
        const isSiteAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
        if (!isOrgAdmin && !isSiteAdmin) throw new TRPCError({ code: "FORBIDDEN" });
        const [org] = await db.select({ id: organizations.id, name: organizations.name, slug: organizations.slug, description: organizations.description })
          .from(organizations).where(eq(organizations.id, input.orgId)).limit(1);
        if (!org) throw new TRPCError({ code: "NOT_FOUND", message: "Org not found" });
        let [lp] = await db.select().from(orgLandingPages).where(eq(orgLandingPages.orgId, input.orgId)).limit(1);
        if (!lp) {
          const defaultBlocks = JSON.stringify([
            { id: "banner-1", type: "banner", visible: true, data: { headline: `Welcome to ${org.name}`, subheadline: org.description || "Explore our courses and start learning today.", ctaText: "Browse Courses", ctaUrl: "#courses", ctaSecondaryText: "", ctaSecondaryUrl: "", backgroundColor: "#0f2942", textColor: "#ffffff", ctaBgColor: "#0ea5e9", ctaTextColor: "#ffffff", alignment: "center", backgroundType: "color", backgroundImageUrl: "", overlay: false, overlayOpacity: 0.5, minHeight: 500 } },
            { id: "feature-1", type: "feature_grid", visible: true, data: { headline: `Why Choose ${org.name}`, subheadline: "Everything you need to learn and grow.", columns: 3, features: [{ id: "f1", icon: "BookOpen", title: "Expert Content", description: "Courses created by industry professionals." }, { id: "f2", icon: "Award", title: "Earn Certificates", description: "Get recognized for your achievements." }, { id: "f3", icon: "Users", title: "Community", description: "Learn alongside a supportive community." }], backgroundColor: "#ffffff", textColor: "#1e293b", accentColor: "#0ea5e9" } },
            { id: "courses-1", type: "course_outline", visible: true, data: { headline: "Our Courses", subheadline: "Start your learning journey today.", backgroundColor: "#f8fafc", textColor: "#1e293b", accentColor: "#0ea5e9" } },
            { id: "cta-1", type: "cta", visible: true, data: { headline: "Ready to get started?", subtext: "Join thousands of learners already on the platform.", ctaText: "Enroll Now", ctaUrl: "#courses", backgroundType: "color", backgroundColor: "#0ea5e9", textColor: "#ffffff", alignment: "center", overlay: false, overlayOpacity: 0.5 } },
          ]);
          await db.insert(orgLandingPages).values({
            orgId: input.orgId,
            heroHeadline: `Welcome to ${org.name}`,
            heroSubheadline: org.description || "Explore our courses and start learning today.",
            heroCtaText: "Browse Courses",
            heroBgColor: "#0f2942",
            heroTextColor: "#ffffff",
            accentColor: "#0ea5e9",
            showCourses: true,
            isPublished: true,
            aboutTitle: `About ${org.name}`,
            aboutBody: org.description || "We offer high-quality online courses designed to help you grow.",
            footerText: `\u00a9 ${new Date().getFullYear()} ${org.name}. All rights reserved.`,
            blocksJson: defaultBlocks,
          }).onDuplicateKeyUpdate({ set: { updatedAt: new Date() } });
          [lp] = await db.select().from(orgLandingPages).where(eq(orgLandingPages.orgId, input.orgId)).limit(1);
        }
        return { org, landingPage: lp! };
      }),

    create: adminProcedure
      .input(z.object({ name: z.string().min(1), slug: z.string().min(1), description: z.string().optional() }))
      .mutation(async ({ input, ctx }) => {
        const existing = await getOrgBySlug(input.slug);
        if (existing) throw new TRPCError({ code: "CONFLICT", message: "Slug already in use" });
        await createOrg({ ...input, ownerId: ctx.user.id });
        const org = await getOrgBySlug(input.slug);
        if (org) {
          await addOrgMember(org.id, ctx.user.id, "org_super_admin");
          await grantTeachificSchoolAccess(ctx.user.id);
          // Auto-seed landing page on org creation with Teachific teal branding
          const db = await getDb();
          if (db) {
            const defaultBlocks = JSON.stringify([
              {
                id: "banner-1",
                type: "banner",
                visible: true,
                data: {
                  headline: `Welcome to ${org.name}`,
                  subheadline: org.description || "Explore our courses and start learning today.",
                  ctaText: "Browse Courses",
                  ctaUrl: "#courses",
                  ctaSecondaryText: "",
                  ctaSecondaryUrl: "",
                  backgroundColor: "#0f2942",
                  textColor: "#ffffff",
                  ctaBgColor: "#0ea5e9",
                  ctaTextColor: "#ffffff",
                  alignment: "center",
                  backgroundType: "color",
                  backgroundImageUrl: "",
                  overlay: false,
                  overlayOpacity: 0.5,
                  minHeight: 500,
                },
              },
              {
                id: "feature-1",
                type: "feature_grid",
                visible: true,
                data: {
                  headline: `Why Choose ${org.name}`,
                  subheadline: "Everything you need to learn and grow.",
                  columns: 3,
                  features: [
                    { id: "f1", icon: "BookOpen", title: "Expert Content", description: "Courses created by industry professionals." },
                    { id: "f2", icon: "Award", title: "Earn Certificates", description: "Get recognized for your achievements." },
                    { id: "f3", icon: "Users", title: "Community", description: "Learn alongside a supportive community." },
                  ],
                  backgroundColor: "#ffffff",
                  textColor: "#1e293b",
                  accentColor: "#0ea5e9",
                },
              },
              {
                id: "courses-1",
                type: "course_outline",
                visible: true,
                data: {
                  headline: "Our Courses",
                  subheadline: "Start your learning journey today.",
                  backgroundColor: "#f8fafc",
                  textColor: "#1e293b",
                  accentColor: "#0ea5e9",
                },
              },
              {
                id: "cta-1",
                type: "cta",
                visible: true,
                data: {
                  headline: "Ready to get started?",
                  subtext: "Join thousands of learners already on the platform.",
                  ctaText: "Enroll Now",
                  ctaUrl: "#courses",
                  backgroundType: "color",
                  backgroundColor: "#0ea5e9",
                  textColor: "#ffffff",
                  alignment: "center",
                  overlay: false,
                  overlayOpacity: 0.5,
                },
              },
            ]);
            await db.insert(orgLandingPages).values({
              orgId: org.id,
              heroHeadline: `Welcome to ${org.name}`,
              heroSubheadline: org.description || `Explore our courses and start learning today.`,
              heroCtaText: "Browse Courses",
              heroBgColor: "#0f2942",
              heroTextColor: "#ffffff",
              accentColor: "#0ea5e9",
              showCourses: true,
              isPublished: true,
              aboutTitle: `About ${org.name}`,
              aboutBody: org.description || `We offer high-quality online courses designed to help you grow.`,
              footerText: `© ${new Date().getFullYear()} ${org.name}. All rights reserved.`,
              blocksJson: defaultBlocks,
            }).onDuplicateKeyUpdate({ set: { updatedAt: new Date() } });
          }
        }
        return org ? course360LaunchTenantOrgDto(org, ctx.user.role) : null;
      }),

    update: adminProcedure
      .input(z.object({
        id: z.number(),
        name: z.string().min(1).optional(),
        slug: z.string().min(1).optional(),
        description: z.string().optional(),
        adminNotes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        await updateOrg(id, data);
        return { success: true };
      }),

    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        await deleteOrg(input.id, async tx => {
          const [actor]=await tx.select().from(users).where(eq(users.id,ctx.user.id)).limit(1);
          if(!actor || !course360LaunchTenantPlatform(actor.role))throw new TRPCError({code:"FORBIDDEN",message:"Current platform administrator authority required."});
          const [school]=await tx.select().from(organizations).where(eq(organizations.id,input.id)).limit(1);
          if(school){const [owner]=await tx.select().from(users).where(eq(users.id,school.ownerId)).limit(1);if(owner)course360LaunchTenantOwnerGuard(actor,owner.role);}
        }, ctx.user.id);
        return { success: true };
      }),

    // Get and update legal documents (Terms of Service, Privacy Policy)
    getLegalDocs: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        const rows = await db.select({ org: organizations, role: orgMembers.role })
          .from(orgMembers).innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, input.orgId))).limit(1);
        const org = rows.find(r => r.org.id === input.orgId)?.org;
        if (!org && ctx.user.role !== 'site_owner' && ctx.user.role !== 'site_admin') {
          throw new TRPCError({ code: 'FORBIDDEN' });
        }
        const target = org ?? await getOrgById(input.orgId);
        return { termsOfService: target?.termsOfService ?? '', privacyPolicy: target?.privacyPolicy ?? '', requireTermsAgreement: target?.requireTermsAgreement ?? false, footerLinks: target?.footerLinks ?? '' };
      }),
    updateLegalDocs: protectedProcedure
      .input(z.object({ orgId: z.number(), termsOfService: z.string().optional(), privacyPolicy: z.string().optional(), requireTermsAgreement: z.boolean().optional(), footerLinks: z.string().optional() }))
      .mutation(async ({ input, ctx }) => {
        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        const rows = await db.select({ org: organizations, role: orgMembers.role })
          .from(orgMembers).innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, input.orgId))).limit(1);
        const row = rows.find(r => r.org.id === input.orgId);
        if (!row && ctx.user.role !== 'site_owner' && ctx.user.role !== 'site_admin') {
          throw new TRPCError({ code: 'FORBIDDEN' });
        }
        if (row && row.role !== 'org_admin' && row.role !== 'org_super_admin' && ctx.user.role !== 'site_owner' && ctx.user.role !== 'site_admin' && ctx.user.role !== 'org_super_admin') {
          throw new TRPCError({ code: 'FORBIDDEN' });
        }
        const { orgId, ...data } = input;
        await updateOrg(orgId, data);
        return { success: true };
      }),
    // Public endpoint: fetch legal docs for checkout display (no auth required)
    publicLegalDocs: publicProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input }) => {
        const org = await getOrgById(input.orgId);
        if (!org) return { termsOfService: '', privacyPolicy: '', requireTermsAgreement: false };
        return { termsOfService: org.termsOfService ?? '', privacyPolicy: org.privacyPolicy ?? '', requireTermsAgreement: org.requireTermsAgreement ?? false, footerLinks: org.footerLinks ?? '' };
      }),
    // Public endpoint: fetch legal docs by org slug (for school storefront footer, no auth required)
    publicLegalDocsBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const org = await getOrgBySlug(input.slug);
        if (!org) return { termsOfService: '', privacyPolicy: '', requireTermsAgreement: false, orgId: null as number | null, orgName: '' };
        return { termsOfService: org.termsOfService ?? '', privacyPolicy: org.privacyPolicy ?? '', requireTermsAgreement: org.requireTermsAgreement ?? false, orgId: org.id, orgName: org.name, footerLinks: org.footerLinks ?? '' };
      }),
    // Public endpoint: fetch school/org info by slug (for storefront, no auth required)
    /** Public: whether a school's pages must show "Powered by Course360™" (white-label is Pro+ only). */
    publicBranding: publicProcedure
      .input(z.object({ orgId: z.number().int().positive().optional(), slug: z.string().max(100).optional() }))
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return { showCourse360Branding: true };
        let orgId = input.orgId ?? null;
        if (!orgId && input.slug) orgId = (await getOrgBySlug(input.slug))?.id ?? null;
        if (!orgId) return { showCourse360Branding: true };
        return { showCourse360Branding: await schoolShowsCourse360Branding(db, orgId) };
      }),
    publicSchoolBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const org = await getOrgBySlug(input.slug);
        if (!org) return null;
        return { id: org.id, name: org.name, slug: org.slug, description: (org as any).description ?? '' };
      }),
    // Storage usage for the user's primary org
    storageUsage: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input, ctx }) => {
        // Allow org members, org admins, and site admins
        const member = await getOrgMember(input.orgId, ctx.user.id);
        if (!member && ctx.user.role !== 'site_owner' && ctx.user.role !== 'site_admin') {
          throw new TRPCError({ code: 'FORBIDDEN' });
        }
        return getOrgStorageUsage(input.orgId);
      }),
    members: router({
      list: protectedProcedure.input(z.object({ orgId: z.number() })).query(async ({ input, ctx }) => {
        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
        const members = await getOrgMembers(input.orgId);
        const users = await Promise.all(members.map((m) => getUserById(m.userId)));
        return members.map((m, i) => ({ ...m, user: course360LaunchTenantUserDto(users[i]) }));
      }),
      add: adminProcedure
        .input(z.object({ orgId: z.number(), userId: z.number(), role: z.enum(["org_admin", "user"]) }))
        .mutation(async ({ input, ctx }) => {
          await addOrgMember(input.orgId, input.userId, input.role, ctx.user.id);
          if (input.role === "org_admin") await grantTeachificSchoolAccess(input.userId);
        }),
      inviteExisting: orgAdminProcedure
        .input(z.object({ orgId: z.number().int().positive(), userId: z.number().int().positive(), role: z.enum(["org_super_admin", "org_admin", "member", "user"]).default("member"), memberSubRole: z.enum(["basic_member", "instructor", "group_manager", "group_member"]).optional() }))
        .mutation(({ ctx, input }) => course360LaunchTenantInviteExisting(ctx.user, input)),
      reviewInvitation: protectedProcedure
        .input(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }))
        .query(({ ctx, input }) => course360LaunchTenantReviewInvitation(ctx.user, input.token)),
      acceptInvitation: protectedProcedure
        .input(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }))
        .mutation(({ ctx, input }) => course360LaunchTenantAcceptInvitation(ctx.user, input.token)),
      remove: adminProcedure
        .input(z.object({ orgId: z.number(), userId: z.number() }))
        .mutation(({ input }) => removeOrgMember(input.orgId, input.userId)),
      updateRole: adminProcedure
        .input(z.object({ orgId: z.number(), userId: z.number(), role: z.enum(["org_admin", "user"]) }))
        .mutation(async ({ input }) => {
          await updateOrgMemberRole(input.orgId, input.userId, input.role);
          if (input.role === "org_admin") await grantTeachificSchoolAccess(input.userId);
        }),
      // Org-admin accessible updateRole — org admins can change member roles within their org
      updateMemberRole: orgAdminProcedure
        .input(z.object({
          orgId: z.number(),
          userId: z.number(),
          role: z.enum(["org_super_admin", "org_admin", "member", "user"]),
          memberSubRole: z.enum(["basic_member", "instructor", "group_manager", "group_member"]).optional(),
        }))
        .mutation(async ({ input, ctx }) => {
          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
          if (ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin") {
            const membership = await getOrgMember(input.orgId, ctx.user.id);
            if (!membership || (membership.role !== "org_admin" && membership.role !== "org_super_admin")) {
              throw new TRPCError({ code: "FORBIDDEN" });
            }
            if (input.role === "org_super_admin" && membership.role !== "org_super_admin") {
              throw new TRPCError({ code: "FORBIDDEN", message: "Only org super admins can assign the org_super_admin role" });
            }
            const targetMembership = await getOrgMember(input.orgId, input.userId);
            if (targetMembership?.role === "org_super_admin" && membership.role !== "org_super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "Only a school super admin can change another super admin's membership." });
          }
          const db2 = await getDb();
          if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          await db2.transaction(async tx => {
            const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);
            const actor = locked.get(ctx.user.id)!;
            const authority = await course360LaunchCorrectiveSchoolAuthority(tx, actor, input.orgId, input.userId);
            const targetMembership = authority.targetMemberships.find(row => row.orgId === input.orgId);
            if (!course360LaunchTenantPlatform(actor.role) && (input.role === "org_super_admin" || targetMembership?.role === "org_super_admin") && authority.callerMembership?.role !== "org_super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "Only a school super admin can change super admin membership." });
            await tx.update(orgMembers).set({ role: input.role, ...(input.memberSubRole !== undefined ? { memberSubRole: input.memberSubRole } : {}) }).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, input.userId)));
          });
          if (input.role === "org_admin" || input.role === "org_super_admin") {
            await grantTeachificSchoolAccess(input.userId);
          }
          return { success: true };
        }),
      // Org-admin accessible remove member
      removeMember: orgAdminProcedure
        .input(z.object({ orgId: z.number(), userId: z.number() }))
        .mutation(async ({ input, ctx }) => {
          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
          if (ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin") {
            const membership = await getOrgMember(input.orgId, ctx.user.id);
            if (!membership || (membership.role !== "org_admin" && membership.role !== "org_super_admin")) {
              throw new TRPCError({ code: "FORBIDDEN" });
            }
            const targetMembership = await getOrgMember(input.orgId, input.userId);
            if (targetMembership?.role === "org_super_admin" && membership.role !== "org_super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "Only a school super admin can remove another super admin's membership." });
          }
          const db2 = await getDb();
          if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          await db2.transaction(async tx => {
            const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);
            const actor = locked.get(ctx.user.id)!;
            const authority = await course360LaunchCorrectiveSchoolAuthority(tx, actor, input.orgId, input.userId);
            const targetMembership = authority.targetMemberships.find(row => row.orgId === input.orgId);
            if (!course360LaunchTenantPlatform(actor.role) && targetMembership?.role === "org_super_admin" && authority.callerMembership?.role !== "org_super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "Only a school super admin can remove another super admin's membership." });
            await tx.delete(orgMembers).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, input.userId)));
          });
          return { success: true };
        }),

      // Returns the calling user's own membership record for a given org
      getMyMembership: protectedProcedure
        .input(z.object({ orgId: z.number() }))
        .query(async ({ ctx, input }) => {
          const db2 = await getDb();
          if (!db2) return null;
          const { and: andOp } = await import("drizzle-orm");
          const [membership] = await db2
            .select()
            .from(orgMembers)
            .where(andOp(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id)))
            .limit(1);
          return membership ?? null;
        }),

      // Returns org members enriched with user data and course enrollments
      listWithEnrollments: orgAdminProcedure
        .input(z.object({ orgId: z.number() }))
        .query(async ({ input, ctx }) => {
          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
          if (ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin") {
            const membership = await getOrgMember(input.orgId, ctx.user.id);
            if (!membership) throw new TRPCError({ code: "FORBIDDEN" });
          }
          const db2 = await getDb();
          if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          const { inArray, and: andOp, desc: descOp } = await import("drizzle-orm");
          const { courses: coursesTable } = await import("../drizzle/schema");

          const members = await db2
            .select({ member: orgMembers, user: users })
            .from(orgMembers)
            .innerJoin(users, eq(orgMembers.userId, users.id))
            .where(eq(orgMembers.orgId, input.orgId));

          if (!members.length) return [];
          const userIds = members.map(m => m.user.id);

          const enrollments = await db2
            .select({ enrollment: courseEnrollments, course: coursesTable })
            .from(courseEnrollments)
            .innerJoin(coursesTable, eq(courseEnrollments.courseId, coursesTable.id))
            .where(andOp(inArray(courseEnrollments.userId, userIds), eq(courseEnrollments.orgId, input.orgId)))
            .orderBy(descOp(courseEnrollments.enrolledAt));

          return members.map(({ member, user }) => ({
            id: member.id,
            userId: user.id,
            orgId: input.orgId,
            role: member.role,
            joinedAt: member.joinedAt,
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
              loginMethod: user.loginMethod,
              createdAt: user.createdAt,
            },
            enrollments: enrollments
              .filter(e => e.enrollment.userId === user.id)
              .map(e => ({
                id: e.enrollment.id,
                courseId: e.enrollment.courseId,
                courseName: e.course.title,
                progressPct: e.enrollment.progressPct ?? 0,
                isActive: e.enrollment.isActive,
                enrolledAt: e.enrollment.enrolledAt,
                completedAt: e.enrollment.completedAt,
              })),
          }));
        }),

      // Create a new email/password user and add them to the org
      createAndAdd: orgAdminProcedure
        .input(z.object({
          orgId: z.number(),
          name: z.string().min(1),
          email: z.string().email(),
          password: z.string().min(6),
          role: z.enum(["org_super_admin", "org_admin", "user"]).default("user"),
          memberSubRole: z.enum(["basic_member", "instructor", "group_manager", "group_member"]).default("basic_member"),
          courseIds: z.array(z.number()).optional(),
        }))
        .mutation(async ({ input, ctx }) => {
          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
          if (ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin") {
            const membership = await getOrgMember(input.orgId, ctx.user.id);
            if (!membership) throw new TRPCError({ code: "FORBIDDEN" });
            // Only site owners/admins or existing org_super_admins can assign org_super_admin
            if (input.role === "org_super_admin" && membership.role !== "org_super_admin") {
              throw new TRPCError({ code: "FORBIDDEN", message: "Only super admins can assign the super admin role" });
            }
          }
          const email = input.email.trim().toLowerCase();
          const existing = await getUserByEmail(email);
          if (input.courseIds?.length) {
            const schoolCourses = await getCoursesByOrg(input.orgId);
            if (input.courseIds.some(id => !schoolCourses.some(course => course.id === id))) throw new TRPCError({ code: "FORBIDDEN", message: "A selected course does not belong to this organization." });
          }
          let userId: number;
          if (existing) {
            userId = existing.id;
            const existingMember = await getOrgMember(input.orgId, existing.id);
            if (!existingMember) {
              throw new TRPCError({ code: "CONFLICT", message: "This email belongs to an existing identity. Ask the identity owner to accept a school invitation; do not choose a password or attach the identity by email. Platform support can assist with a consent-verified invitation." });
            }
          } else {
            const bcrypt = await import("bcryptjs");
            const passwordHash = await bcrypt.default.hash(input.password, 10);
            const openId = `manual_${nanoid(20)}`;
            await createManualUser({ openId, name: input.name, email, loginMethod: "email", role: "user", passwordHash, emailVerified: false });
            const newUser = await getUserByEmail(email);
            if (!newUser || newUser.openId !== openId) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to create user" });
            userId = newUser.id;
            const orgRole = input.role === "org_super_admin" ? "org_super_admin" : input.role === "org_admin" ? "org_admin" : "member";
            await addOrgMember(input.orgId, userId, orgRole, ctx.user.id, input.memberSubRole);
            if (orgRole === "org_admin" || orgRole === "org_super_admin") await grantTeachificSchoolAccess(userId);
          }
          if (input.courseIds?.length) {
            const { getEnrollment: getEnr } = await import("./lmsDb");
            for (const courseId of input.courseIds) {
              const enr = await getEnr(courseId, userId);
              if (!enr) await createEnrollment({ userId, courseId, orgId: input.orgId, isActive: true, progressPct: 0, certificateIssued: false });
            }
          }
          return { success: true, userId };
        }),

      // Manually enroll an existing org member in a course
      manualEnroll: orgAdminProcedure
        .input(z.object({
          orgId: z.number(),
          userId: z.number(),
          courseId: z.number(),
        }))
        .mutation(async ({ input, ctx }) => {
          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
          if (ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin") {
            const membership = await getOrgMember(input.orgId, ctx.user.id);
            if (!membership) throw new TRPCError({ code: "FORBIDDEN" });
          }
          if (!await getOrgMember(input.orgId, input.userId)) throw new TRPCError({ code: "FORBIDDEN", message: "The user must be a member of this organization." });
          const schoolCourses = await getCoursesByOrg(input.orgId);
          if (!schoolCourses.some(course => course.id === input.courseId)) throw new TRPCError({ code: "FORBIDDEN", message: "The course must belong to this organization." });
          const { getEnrollment: getEnr } = await import("./lmsDb");
          const existing = await getEnr(input.courseId, input.userId);
          if (existing) {
            const db2 = await getDb();
            if (db2 && !existing.isActive) {
              await db2.update(courseEnrollments).set({ isActive: true }).where(eq(courseEnrollments.id, existing.id));
            }
            return { success: true, enrollmentId: existing.id };
          }
          const enrollment = await createEnrollment({ userId: input.userId, courseId: input.courseId, orgId: input.orgId, isActive: true, progressPct: 0, certificateIssued: false });
          return { success: true, enrollmentId: enrollment?.id };
        }),

      // Bulk import members from CSV data
      bulkImport: orgAdminProcedure
        .input(z.object({
          orgId: z.number(),
          users: z.array(z.object({
            name: z.string(),
            email: z.string().email(),
            password: z.string().optional(),
            role: z.enum(["org_admin", "user"]).default("user"),
            memberSubRole: z.enum(["basic_member", "instructor", "group_manager", "group_member"]).default("basic_member"),
          })),
        }))
        .mutation(async ({ input, ctx }) => {
          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
          if (ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin") {
            const membership = await getOrgMember(input.orgId, ctx.user.id);
            if (!membership) throw new TRPCError({ code: "FORBIDDEN" });
          }
          let created = 0, updated = 0, failed = 0;
          let setupEmailsSent = 0, setupEmailsFailed = 0;
          const errors: string[] = [];
          const importedMembers: Array<{ name: string; email: string; role: string; memberSubRole: string | null; status: "created" | "updated" }> = [];
          const bcrypt = await import("bcryptjs");
          const organization = await getOrgById(input.orgId);
          if (!organization) {
            throw new TRPCError({ code: "NOT_FOUND", message: "Organization not found" });
          }
          const organizationBaseUrl = getOrgBaseUrl(
            organization.slug,
            organization.customDomain,
            organization.domainVerificationStatus,
          );
          for (const u of input.users) {
            try {
              const existing = await getUserByEmail(u.email);
              if (existing) {
                const existingMember = await getOrgMember(input.orgId, existing.id);
                const orgRole = u.role === "org_admin" ? "org_admin" : "member";
                if (!existingMember) throw new Error("Existing identity requires owner-accepted invitation; no automatic attachment by email.");
                if (orgRole === "org_admin") await grantTeachificSchoolAccess(existing.id);
                updated++;
                importedMembers.push({ name: u.name, email: u.email, role: existingMember?.role ?? orgRole, memberSubRole: existingMember?.memberSubRole ?? u.memberSubRole, status: "updated" });
              } else {
                const requiresPasswordSetup = !u.password;
                const password = u.password || nanoid(48);
                // Raw setup credentials are delivered only, never stored on users.
                let resetToken: string | undefined;
                const passwordHash = await bcrypt.default.hash(password, 10);
                const openId = `manual_${nanoid(20)}`;
                await createManualUser({
                  openId,
                  name: u.name,
                  email: u.email,
                  loginMethod: "email",
                  role: "user",
                  passwordHash,
                  emailVerified: false,
                });
                const newUser = await getUserByEmail(u.email);
                if (!newUser || newUser.openId !== openId) throw new Error("Failed to safely create user");
                const orgRole = u.role === "org_admin" ? "org_admin" : "member";
                await addOrgMember(input.orgId, newUser.id, orgRole, ctx.user.id, u.memberSubRole);
                if (orgRole === "org_admin") await grantTeachificSchoolAccess(newUser.id);
                if (requiresPasswordSetup) resetToken = await issueCourse360AuthToken({ userId: newUser.id, purpose: "setup_password", ttlMs: 86400000 });
                if (requiresPasswordSetup && resetToken) {
                  const setupUrl = `${organizationBaseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;
                  const wasSent = await sendEmailViaOrg({
                    to: { name: u.name, email: u.email },
                    subject: `Set up your ${organization.name} account`,
                    htmlBody: resetPasswordHtml(u.name, setupUrl),
                  }, input.orgId);
                  if (wasSent) setupEmailsSent++;
                  else {
                    setupEmailsFailed++;
                    errors.push(`${u.email}: account was created, but the password setup email could not be sent`);
                  }
                }
                created++;
                importedMembers.push({ name: u.name, email: u.email, role: orgRole, memberSubRole: u.memberSubRole, status: "created" });
              }
            } catch (e: any) { failed++; errors.push(`${u.email}: ${e.message}`); }
          }
                    return { total: input.users.length, created, updated, failed, errors, importedMembers, setupEmailsSent, setupEmailsFailed };
        }),
      // Org admin (or platform admin) manually sets a member's password
      resetPassword: orgAdminProcedure
        .input(z.object({
          orgId: z.number(),
          userId: z.number(),
          newPassword: z.string().min(6, "Password must be at least 6 characters"),
        }))
        .mutation(async ({ input, ctx }) => {
          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
          // Verify caller is an admin of this org (or a platform admin)
          if (ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin") {
            const membership = await getOrgMember(input.orgId, ctx.user.id);
            if (!membership || (membership.role !== "org_admin" && membership.role !== "org_super_admin")) {
              throw new TRPCError({ code: "FORBIDDEN", message: "Only org admins can reset member passwords" });
            }
            // Verify target user is actually a member of this org
            const targetMembership = await getOrgMember(input.orgId, input.userId);
            if (!targetMembership) throw new TRPCError({ code: "NOT_FOUND", message: "User is not a member of this organization" });
          }
          await course360LaunchTenantIdentityGuard(ctx.user, input.userId, input.orgId, "password");
          const bcrypt = await import("bcryptjs");
          const passwordHash = await bcrypt.default.hash(input.newPassword, 10);
          const db2 = await getDb();
          if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          await db2.transaction(async tx => {
            await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, input.userId, input.orgId, "password", false);
            await revokeCourse360UserSessionsInTransaction(tx, input.userId);
            await tx.update(users).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(users.id, input.userId));
          });
          return { success: true };
        }),
    }),
    // ── Embed configuration ───────────────────────────────────────────────────
    getEmbedConfig: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input, ctx }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const rows = await db
          .select({ org: organizations, role: orgMembers.role })
          .from(orgMembers)
          .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
          .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id)))
          .limit(1);
        if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND" });
        const org = rows[0].org;
        const subscription = await getOrgSubscription(org.id);
        const canWhiteLabel = getLimits(
          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) : "free",
        ).whiteLabel;
        return {
          allowedDomains: org.embedAllowedDomains ? (JSON.parse(org.embedAllowedDomains) as string[]) : [],
          defaultTheme: org.embedDefaultTheme ?? "auto",
          analyticsEnabled: org.embedAnalyticsEnabled ?? true,
          hideTeachificBranding: canWhiteLabel && (org.embedHideTeachificBranding ?? false),
        };
      }),

    saveEmbedConfig: protectedProcedure
      .input(z.object({
        orgId: z.number(),
        allowedDomains: z.array(z.string()).optional(),
        defaultTheme: z.enum(["light", "dark", "auto"]).optional(),
        analyticsEnabled: z.boolean().optional(),
        hideTeachificBranding: z.boolean().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const rows = await db
          .select({ role: orgMembers.role })
          .from(orgMembers)
          .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id)))
          .limit(1);
        if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND" });
        const role = rows[0].role;
        if (role !== "org_admin" && role !== "org_super_admin" && ctx.user.role !== "site_owner" && ctx.user.role !== "site_admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const subscription = await getOrgSubscription(input.orgId);
        const canWhiteLabel = getLimits(
          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) : "free",
        ).whiteLabel;
        if (input.hideTeachificBranding === true && !canWhiteLabel) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "White-label branding requires an active Pro or Enterprise subscription.",
          });
        }
        const updates: Record<string, any> = {};
        if (input.allowedDomains !== undefined) updates.embedAllowedDomains = JSON.stringify(input.allowedDomains);
        if (input.defaultTheme !== undefined) updates.embedDefaultTheme = input.defaultTheme;
        if (input.analyticsEnabled !== undefined) updates.embedAnalyticsEnabled = input.analyticsEnabled;
        if (input.hideTeachificBranding !== undefined || !canWhiteLabel) {
          updates.embedHideTeachificBranding = canWhiteLabel ? input.hideTeachificBranding : false;
        }
        if (Object.keys(updates).length > 0) {
          await db.update(organizations).set(updates).where(eq(organizations.id, input.orgId));
        }
                return { ok: true };
      }),

    // ── Multi-Org Management ─────────────────────────────────────────────────
    // Create an additional org (site owner only) — creates the org and returns its details
    createAdditional: ownerProcedure
      .input(z.object({
        name: z.string().min(2).max(100),
        slug: z.string().min(3).max(50).regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and hyphens only"),
      }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        // Check slug uniqueness
        const existing = await db
          .select({ id: organizations.id })
          .from(organizations)
          .where(eq(organizations.slug, input.slug))
          .limit(1);
        if (existing.length > 0) throw new TRPCError({ code: "CONFLICT", message: "That URL slug is already taken. Please choose a different one." });
        // Create the org
        const result = await db.insert(organizations).values({
          name: input.name,
          slug: input.slug,
          ownerId: ctx.user.id,
        });
        const newOrgId = (result as any).insertId as number;
        // Add the site owner as org_super_admin of the new org
        await addOrgMember(newOrgId, ctx.user.id, "org_super_admin");
        return { orgId: newOrgId, slug: input.slug, name: input.name };
      }),

    // Returns all orgs where the user is an admin (org_admin, org_super_admin)
    // or site owner — used for the org switcher. Regular members are excluded.
    myAdminOrgs: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return [];
      const isSiteAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
      if (isSiteAdmin) {
        // Site admins/owners can see all orgs they own
        const owned = await db
          .select({ org: organizations })
          .from(organizations)
          .where(and(eq(organizations.ownerId, ctx.user.id), eq(organizations.isActive, true)));
        return owned.map(r => ({ ...course360LaunchTenantOrgDto(r.org, ctx.user.role), memberRole: "site_owner" as string }));
      }
      // For org admins: only return orgs where they have admin-level role
      const rows = await db
        .select({ org: organizations, role: orgMembers.role })
        .from(orgMembers)
        .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
        .where(
          and(
            eq(orgMembers.userId, ctx.user.id),
            eq(organizations.isActive, true),
            or(
              eq(orgMembers.role, "org_super_admin"),
              eq(orgMembers.role, "org_admin")
            )
          )
        );
      return rows.map(r => ({ ...course360LaunchTenantOrgDto(r.org, r.role), memberRole: r.role as string }));
    }),

    // Get/set the user's active org preference (admin-only)
    getActiveOrg: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return null;
      const rows = await db
        .select()
        .from(userActiveOrg)
        .where(eq(userActiveOrg.userId, ctx.user.id))
        .limit(1);
      return rows[0] ?? null;
    }),

    setActiveOrg: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
        // Verify the user has admin-level access to the target org
        const isSiteAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
        if (!isSiteAdmin) {
          const membership = await db
            .select({ role: orgMembers.role })
            .from(orgMembers)
            .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id)))
            .limit(1);
          const role = membership[0]?.role;
          if (role !== "org_admin" && role !== "org_super_admin") {
            throw new TRPCError({ code: "FORBIDDEN", message: "Only org admins can switch organizations" });
          }
        }
        await db
          .insert(userActiveOrg)
          .values({ userId: ctx.user.id, orgId: input.orgId })
          .onDuplicateKeyUpdate({ set: { orgId: input.orgId } });
        return { ok: true };
      }),

    // ── Org Linking ──────────────────────────────────────────────────────────
    // Site owner initiates a link to another org by sending an invite token
    link: router({
      // Look up orgs owned/administered by a given email (for the link flow)
      lookupOrgs: orgAdminProcedure
        .input(z.object({ email: z.string().email() }))
        .query(async ({ ctx, input }) => {
          const db = await getDb();
          if (!db) return [];
          const targetUser = await getUserByEmail(input.email);
          if (!targetUser) return [];
          const isSiteAdmin = targetUser.role === "site_owner" || targetUser.role === "site_admin";
          if (isSiteAdmin) {
            const owned = await db
              .select()
              .from(organizations)
              .where(eq(organizations.ownerId, targetUser.id));
            return owned.map(o => ({ id: o.id, name: o.name, slug: o.slug, logoUrl: o.logoUrl, isPrimary: o.isPrimary }));
          }
          const memberships = await db
            .select({ org: organizations })
            .from(orgMembers)
            .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
            .where(
              and(
                eq(orgMembers.userId, targetUser.id),
                or(eq(orgMembers.role, "org_super_admin"), eq(orgMembers.role, "org_admin"))
              )
            );
          return memberships.map(m => ({ id: m.org.id, name: m.org.name, slug: m.org.slug, logoUrl: m.org.logoUrl, isPrimary: m.org.isPrimary }));
        }),
      initiate: orgAdminProcedure
        .input(z.object({
          primaryOrgId: z.number(),
          linkedOrgEmail: z.string().email(), // email of the target org's admin
          targetOrgId: z.number().optional(), // specific org to link (when target owns multiple)
        }))
        .mutation(async ({ ctx, input }) => {
          const db = await getDb();
          if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          await course360LaunchTenantExactAdmin(ctx.user, input.primaryOrgId);
          // Verify caller is admin of primaryOrg
          const primaryOrg = await getOrgById(input.primaryOrgId);
          if (!primaryOrg) throw new TRPCError({ code: "NOT_FOUND", message: "Primary org not found" });
          // Find the target user by email
          const targetUser = await getUserByEmail(input.linkedOrgEmail);
          if (!targetUser) throw new TRPCError({ code: "NOT_FOUND", message: "No user found with that email" });
          // Find an org where the target user is an admin
          // For site_owner / site_admin, look up their orgs directly via ownerId (they are not in orgMembers)
          let linkedOrg: typeof organizations.$inferSelect | undefined;
          const isSiteAdminTarget = targetUser.role === "site_owner" || targetUser.role === "site_admin";
          if (input.targetOrgId) {
            // Caller specified which org to link — verify the target user has access
            const orgRows = await db.select().from(organizations).where(eq(organizations.id, input.targetOrgId)).limit(1);
            linkedOrg = orgRows[0];
          } else if (isSiteAdminTarget) {
            // Find their primary org first, then any owned org
            const primaryOrgs = await db
              .select()
              .from(organizations)
              .where(and(eq(organizations.ownerId, targetUser.id), eq(organizations.isPrimary, true)))
              .limit(1);
            if (primaryOrgs[0]) {
              linkedOrg = primaryOrgs[0];
            } else {
              const anyOwned = await db
                .select()
                .from(organizations)
                .where(eq(organizations.ownerId, targetUser.id))
                .limit(1);
              linkedOrg = anyOwned[0];
            }
          } else {
            const targetMemberships = await db
              .select({ org: organizations, role: orgMembers.role })
              .from(orgMembers)
              .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
              .where(
                and(
                  eq(orgMembers.userId, targetUser.id),
                  or(eq(orgMembers.role, "org_super_admin"), eq(orgMembers.role, "org_admin"))
                )
              );
            linkedOrg = targetMemberships[0]?.org;
          }
          if (!linkedOrg) {
            throw new TRPCError({ code: "NOT_FOUND", message: "That user is not an admin of any organization" });
          }
          await course360LaunchTenantRecipientAdmin(targetUser.id, linkedOrg.id);
          if (linkedOrg.id === input.primaryOrgId) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a different school to link." });
          // Check not already linked
          const existing = await db
            .select()
            .from(orgLinks)
            .where(
              and(
                or(
                  and(eq(orgLinks.primaryOrgId, input.primaryOrgId), eq(orgLinks.linkedOrgId, linkedOrg.id)),
                  and(eq(orgLinks.primaryOrgId, linkedOrg.id), eq(orgLinks.linkedOrgId, input.primaryOrgId))
                ),
                ne(orgLinks.status, "revoked")
              )
            )
            .limit(1);
          if (existing[0]) {
            throw new TRPCError({ code: "CONFLICT", message: "These organizations are already linked or have a pending link" });
          }
          const token = `${nanoid(48)}.r${targetUser.id}`;
          const expiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
          await db.insert(orgLinks).values({
            primaryOrgId: input.primaryOrgId,
            linkedOrgId: linkedOrg.id,
            initiatedByUserId: ctx.user.id,
            inviteToken: course360LaunchTenantLinkToken(token),
            inviteTokenExpiry: expiry,
            status: "pending",
          });
          // Always send email verification — even for self-links (same owner, different orgs)
          // The target admin must click the link to verify and accept
          const invitationUrl = getOrgLinkInvitationUrl(primaryOrg, token);
          await sendEmail({
            to: input.linkedOrgEmail,
            subject: `Organization link invitation from ${primaryOrg.name}`,
            html: `<p>You have been invited to link your organization <strong>${linkedOrg.name}</strong> with <strong>${primaryOrg.name}</strong> using Course360™.</p><p>This allows you to switch between both organizations from your dashboard.</p><p><a href="${invitationUrl}">Accept Link Invitation</a></p><p>This link expires in 7 days.</p>`,
          });
          return { ok: true, linkedOrgName: linkedOrg.name, linkedOrgId: linkedOrg.id };
        }),

      accept: protectedProcedure
        .input(z.object({ token: z.string() }))
        .mutation(async ({ ctx, input }) => {
          const db = await getDb();
          if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          const links = await db
            .select()
            .from(orgLinks)
            .where(and(eq(orgLinks.inviteToken, course360LaunchTenantLinkToken(input.token)), eq(orgLinks.status, "pending")))
            .limit(1);
          const link = links[0];
          if (!link) throw new TRPCError({ code: "NOT_FOUND", message: "Invalid or expired link invitation" });
          if (new Date() > link.inviteTokenExpiry) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "This link invitation has expired" });
          }
          const recipientId = course360LaunchTenantLinkRecipient(link.inviteToken);
          if (recipientId !== null && recipientId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Sign in as the invitation recipient to accept this link." });
          await course360LaunchTenantRecipientAdmin(ctx.user.id, link.linkedOrgId);
          const initiator = await getUserById(link.initiatedByUserId);
          if (!initiator) throw new TRPCError({ code: "FORBIDDEN", message: "The source administrator is no longer available." });
          await course360LaunchTenantExactAdmin(initiator, link.primaryOrgId);
          return db.transaction(tx => course360LaunchCorrectiveAcceptLink(tx, ctx.user.id, link));
        }),
      listPending: orgAdminProcedure
        .input(z.object({ orgId: z.number() }))
        .query(async ({ ctx, input }) => {
          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);
          const db = await getDb();
          if (!db) return [];
          const rows = await db
            .select({
              link: orgLinks,
              linkedOrg: { id: organizations.id, name: organizations.name, slug: organizations.slug, logoUrl: organizations.logoUrl },
            })
            .from(orgLinks)
            .innerJoin(organizations, or(
              and(eq(orgLinks.primaryOrgId, input.orgId), eq(organizations.id, orgLinks.linkedOrgId)),
              and(eq(orgLinks.linkedOrgId, input.orgId), eq(organizations.id, orgLinks.primaryOrgId))
            ))
            .where(and(
              or(eq(orgLinks.primaryOrgId, input.orgId), eq(orgLinks.linkedOrgId, input.orgId)),
              eq(orgLinks.status, "pending")
            ));
          return rows.map(r => ({
            linkId: r.link.id,
            linkedOrg: r.linkedOrg,
            createdAt: r.link.createdAt,
            inviteTokenExpiry: r.link.inviteTokenExpiry,
          }));
        }),
      list: protectedProcedure
        .input(z.object({ orgId: z.number() }))
        .query(async ({ ctx, input }) => {
          const db = await getDb();
          if (!db) return [];
          const membership = await getOrgMember(input.orgId, ctx.user.id);
          const isSiteAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
          if (!isSiteAdmin && !["org_super_admin", "org_admin", "sub_admin"].includes(membership?.role ?? "")) {
            throw new TRPCError({ code: "FORBIDDEN", message: "Organization administrator access is required to view linked organizations" });
          }
          // Return all accepted links for this org
          const rows = await db
            .select({
              link: orgLinks,
              primaryOrg: { id: organizations.id, name: organizations.name, slug: organizations.slug, logoUrl: organizations.logoUrl },
            })
            .from(orgLinks)
            .innerJoin(organizations, or(
              and(eq(orgLinks.primaryOrgId, input.orgId), eq(organizations.id, orgLinks.linkedOrgId)),
              and(eq(orgLinks.linkedOrgId, input.orgId), eq(organizations.id, orgLinks.primaryOrgId))
            ))
            .where(and(
              or(eq(orgLinks.primaryOrgId, input.orgId), eq(orgLinks.linkedOrgId, input.orgId)),
              eq(orgLinks.status, "accepted")
            ));
          return rows.map(r => ({
            linkId: r.link.id,
            linkedOrg: r.primaryOrg,
            linkedAt: r.link.updatedAt,
          }));
        }),

      revoke: orgAdminProcedure
        .input(z.object({ linkId: z.number() }))
        .mutation(async ({ ctx, input }) => {
          const db = await getDb();
          if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          const links = await db.select().from(orgLinks).where(eq(orgLinks.id, input.linkId)).limit(1);
          const link = links[0];
          if (!link) throw new TRPCError({ code: "NOT_FOUND", message: "Organization link not found" });
          const isSiteAdmin = ctx.user.role === "site_owner" || ctx.user.role === "site_admin";
          if (!isSiteAdmin) {
            const [primaryMembership, linkedMembership] = await Promise.all([
              getOrgMember(link.primaryOrgId, ctx.user.id),
              getOrgMember(link.linkedOrgId, ctx.user.id),
            ]);
            const adminRoles = ["org_super_admin", "org_admin", "sub_admin"];
            if (!adminRoles.includes(primaryMembership?.role ?? "") && !adminRoles.includes(linkedMembership?.role ?? "")) {
              throw new TRPCError({ code: "FORBIDDEN", message: "Organization administrator access is required to revoke this link" });
            }
          }
          await db
            .update(orgLinks)
            .set({ status: "revoked" })
            .where(eq(orgLinks.id, input.linkId));
          return { ok: true };
        }),
    }),
  }),
  // ── Content Packages ──────────────────────────────────────────────────────
  packages: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(async ({ input, ctx }) => {
        const requestedOrgId = input?.orgId;
        // Site-wide roles default to their active organization and may explicitly inspect another organization.
        if (["site_owner", "site_admin", "admin"].includes(ctx.user.role)) {
          const activeOrgId = requestedOrgId ?? await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
          return activeOrgId ? getPackagesByOrg(activeOrgId) : [];
        }
        // Organization administrators default to their active organization and can inspect only organizations they administer.
        if (["org_admin", "org_super_admin", "sub_admin"].includes(ctx.user.role)) {
          const activeOrgId = requestedOrgId ?? await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
          if (!activeOrgId) return [];
          await requireOrgAdmin(ctx.user.id, ctx.user.role, activeOrgId);
          return getPackagesByOrg(activeOrgId);
        }
        // Regular members can only list packages from a current organization they belong to.
        const orgs = await getOrgsByUserId(ctx.user.id);
        const orgIds = orgs.map((o) => o.id);
        const activeOrgId = requestedOrgId ?? await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId || !orgIds.includes(activeOrgId)) return [];
        return getPackagesByOrg(activeOrgId);
      }),

    get: publicProcedure.input(z.object({ id: z.number(), orgId: z.number().optional() })).query(async ({ input, ctx }) => {
      const pkg = await getPackageById(input.id);
      if (!pkg) throw new TRPCError({ code: "NOT_FOUND" });
      // Private packages require an active organization that matches the package owner.
      if (!pkg.isPublic && !ctx.user) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "This content is private. Please sign in to access it." });
      }
      if (!pkg.isPublic && ctx.user) {
        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId || activeOrgId !== pkg.orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This content package does not belong to the active organization." });
        }
      }
      const [organization, organizationTheme] = await Promise.all([
        getOrgById(pkg.orgId),
        getOrgTheme(pkg.orgId),
      ]);
      return {
        ...pkg,
        publicOrganization: {
          name: organizationTheme?.schoolName?.trim() || organization?.name || null,
          logoUrl: organizationTheme?.adminLogoUrl || organization?.logoUrl || null,
          primaryColor: organizationTheme?.studentPrimaryColor || organizationTheme?.buttonColor || organizationTheme?.primaryColor || null,
        },
      };
    }),

    getManaged: protectedProcedure
      .input(z.object({ id: z.number(), orgId: z.number().optional() }))
      .query(async ({ input, ctx }) => {
        const pkg = await getPackageById(input.id);
        if (!pkg) throw new TRPCError({ code: "NOT_FOUND" });
        const activeOrgId = input.orgId ?? await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId || pkg.orgId !== activeOrgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This content package does not belong to the active organization." });
        }
        await requireOrgAdmin(ctx.user.id, ctx.user.role, pkg.orgId);
        return pkg;
      }),

    create: protectedProcedure
      .input(z.object({
        orgId: z.number(),
        title: z.string().min(1),
        description: z.string().optional(),
        tags: z.array(z.string()).optional(),
        originalZipKey: z.string(),
        originalZipUrl: z.string(),
        originalZipSize: z.number().optional(),
        contentType: z.enum(["scorm", "html", "articulate", "ispring", "unknown"]).optional(),
        scormVersion: z.enum(["1.2", "2004", "none"]).optional(),
        scormEntryPoint: z.string().optional(),
        displayMode: z.enum(["native", "lms_shell", "quiz"]).default("native"),
        lmsShellConfig: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId || activeOrgId !== input.orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Content can only be created in the active organization." });
        }
        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);
        await createPackage({
          orgId: input.orgId,
          uploadedBy: ctx.user.id,
          title: input.title,
          description: input.description,
          tags: JSON.stringify(input.tags ?? []),
          originalZipKey: input.originalZipKey,
          originalZipUrl: input.originalZipUrl,
          originalZipSize: input.originalZipSize ?? 0,
          contentType: input.contentType ?? "unknown",
          scormVersion: input.scormVersion ?? "none",
          scormEntryPoint: input.scormEntryPoint,
          displayMode: input.displayMode,
          lmsShellConfig: input.lmsShellConfig,
          status: "uploading",
        });
        const pkgs = await getPackagesByOrg(input.orgId);
        return pkgs[0];
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        title: z.string().optional(),
        description: z.string().optional(),
        tags: z.array(z.string()).optional(),
        displayMode: z.enum(["native", "lms_shell", "quiz"]).optional(),
        lmsShellConfig: z.string().optional(),
        isPublic: z.boolean().optional(),
        autoFullscreenMobile: z.boolean().optional(),
        status: z.enum(["uploading", "processing", "ready", "error"]).optional(),
        scormVersion: z.enum(["1.2", "2004", "none"]).optional(),
        scormEntryPoint: z.string().optional(),
        scormManifest: z.string().optional(),
        contentType: z.enum(["scorm", "html", "articulate", "ispring", "unknown"]).optional(),
        llmSummary: z.string().optional(),
        llmTags: z.string().optional(),
        llmValidationNotes: z.string().optional(),
        extractedFolderKey: z.string().optional(),
        currentVersionId: z.number().optional(),
        processingError: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const existingPackage = await getPackageById(input.id);
        if (!existingPackage) throw new TRPCError({ code: "NOT_FOUND" });
        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId || activeOrgId !== existingPackage.orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This content package does not belong to the active organization." });
        }
        await requireOrgAdmin(ctx.user.id, ctx.user.role, existingPackage.orgId);
        const { id, tags, ...rest } = input;
        await updatePackage(id, {
          ...rest,
          ...(tags !== undefined ? { tags: JSON.stringify(tags) } : {}),
        });
        return getPackageById(id);
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const existingPackage = await getPackageById(input.id);
        if (!existingPackage) throw new TRPCError({ code: "NOT_FOUND" });
        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
        if (!activeOrgId || activeOrgId !== existingPackage.orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This content package does not belong to the active organization." });
        }
        await requireOrgAdmin(ctx.user.id, ctx.user.role, existingPackage.orgId);
        return deletePackage(input.id);
      }),

    // LLM analysis of an uploaded package
    analyze: protectedProcedure
      .input(z.object({
        packageId: z.number(),
        fileList: z.array(z.string()),
        manifestXml: z.string().optional(),
        sampleHtml: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const existingPackage = await getPackageById(input.packageId);
        if (!existingPackage) throw new TRPCError({ code: "NOT_FOUND" });
        await requireOrgAdmin(ctx.user.id, ctx.user.role, existingPackage.orgId);
        const prompt = `You are an expert eLearning content analyst. Analyze the following SCORM/HTML content package and provide:
1. A concise description (2-3 sentences) of what this course covers
2. 5-8 relevant tags (single words or short phrases)
3. SCORM compliance validation notes
4. Detected content structure (number of modules, quiz presence, etc.)

File list (first 30): ${input.fileList.slice(0, 30).join(", ")}
${input.manifestXml ? `\nSCORM Manifest (excerpt):\n${input.manifestXml.slice(0, 2000)}` : ""}
${input.sampleHtml ? `\nSample HTML content:\n${input.sampleHtml.slice(0, 1000)}` : ""}

Respond in JSON format: { "description": "...", "tags": [...], "validationNotes": "...", "structure": "..." }`;

        try {
          const response = await invokeLLM({
            messages: [
              { role: "system", content: "You are an eLearning content analyst. Always respond with valid JSON." },
              { role: "user", content: prompt },
            ],
            response_format: { type: "json_object" } as Parameters<typeof invokeLLM>[0]["response_format"],
          });
          const content = response?.choices?.[0]?.message?.content ?? "{}";
          const parsed = JSON.parse(typeof content === "string" ? content : JSON.stringify(content));
          await updatePackage(input.packageId, {
            llmSummary: parsed.description ?? "",
            llmTags: JSON.stringify(parsed.tags ?? []),
            llmValidationNotes: `${parsed.validationNotes ?? ""}\n\nStructure: ${parsed.structure ?? ""}`.trim(),
          });
          return parsed;
        } catch (err) {
          console.error("[LLM Analysis] Failed:", err);
          return { description: "", tags: [], validationNotes: "Analysis unavailable", structure: "" };
        }
      }),

    // Extract questions from SCORM/HTML using LLM
    extractQuestions: protectedProcedure
      .input(z.object({
        packageId: z.number(),
        htmlContent: z.string(),
        orgId: z.number(),
      }))
      .mutation(async ({ input, ctx }) => {
        const existingPackage = await getPackageById(input.packageId);
        if (!existingPackage) throw new TRPCError({ code: "NOT_FOUND" });
        if (existingPackage.orgId !== input.orgId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "The selected package belongs to another organisation." });
        }
        await requireOrgAdmin(ctx.user.id, ctx.user.role, existingPackage.orgId);
        const prompt = `Extract all quiz questions from the following HTML content. For each question identify:
- The question text
- Question type (multiple_choice, true_false, short_answer, matching, multiple_select)
- All answer choices
- Which answer(s) are correct
- Any explanation/rationale provided

HTML Content:
${input.htmlContent.slice(0, 6000)}

Respond in JSON: { "questions": [{ "questionText": "...", "questionType": "multiple_choice", "choices": [{ "text": "...", "isCorrect": true/false }], "explanation": "..." }] }`;

        try {
          const response = await invokeLLM({
            messages: [
              { role: "system", content: "You are an expert at extracting quiz questions from educational HTML content. Always respond with valid JSON." },
              { role: "user", content: prompt },
            ],
            response_format: { type: "json_object" } as Parameters<typeof invokeLLM>[0]["response_format"],
          });
          const content = response?.choices?.[0]?.message?.content ?? "{}";
          const parsed = JSON.parse(typeof content === "string" ? content : JSON.stringify(content));
          return { questions: parsed.questions ?? [] };
        } catch (err) {
          console.error("[Question Extraction] Failed:", err);
          return { questions: [] };
        }
      }),
  }),

  // ── Versions ──────────────────────────────────────────────────────────────
  versions: router({
    list: protectedProcedure
      .input(z.object({ packageId: z.number() }))
      .query(async ({ input, ctx }) => {
        await requireActivePackageAdmin(ctx.user.id, ctx.user.role, input.packageId);
        return getVersionsByPackage(input.packageId);
      }),

    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const version = await getVersionById(input.id);
        if (!version) throw new TRPCError({ code: "NOT_FOUND" });
        await requireActivePackageAdmin(ctx.user.id, ctx.user.role, version.packageId);
        return version;
      }),

    create: protectedProcedure
      .input(z.object({
        packageId: z.number(),
        versionLabel: z.string().optional(),
        changelog: z.string().optional(),
        zipKey: z.string(),
        zipUrl: z.string(),
        zipSize: z.number().optional(),
        extractedFolderKey: z.string().optional(),
        entryPoint: z.string().optional(),
        fileCount: z.number().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const pkg = await requireActivePackageAdmin(ctx.user.id, ctx.user.role, input.packageId);
        // Mark the currently active version as replaced
        if (pkg.currentVersionId) {
          await setVersionReplacedAt(pkg.currentVersionId, new Date());
        }
        const latestNum = await getLatestVersionNumber(input.packageId);
        await createVersion({
          ...input,
          versionNumber: latestNum + 1,
          uploadedBy: ctx.user.id,
          zipSize: input.zipSize ?? 0,
          fileCount: input.fileCount ?? 0,
        });
        const versions = await getVersionsByPackage(input.packageId);
        const newVersion = versions[0];
        if (newVersion) {
          await updatePackage(input.packageId, { currentVersionId: newVersion.id });
        }
        return newVersion;
      }),

    restore: protectedProcedure
      .input(z.object({ packageId: z.number(), versionId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const pkg = await requireActivePackageAdmin(ctx.user.id, ctx.user.role, input.packageId);
        const targetVersion = await getVersionById(input.versionId);
        if (!targetVersion || targetVersion.packageId !== input.packageId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "The requested version does not belong to this content package." });
        }
        // Mark the currently active version as replaced (now)
        if (pkg.currentVersionId && pkg.currentVersionId !== input.versionId) {
          await setVersionReplacedAt(pkg.currentVersionId, new Date());
        }
        // Restore the target version: clear its replacedAt and set as current
        await setVersionReplacedAt(input.versionId, null);
        await updatePackage(input.packageId, { currentVersionId: input.versionId });
        return { success: true };
      }),

    purgeExpired: protectedProcedure
      .input(z.object({ packageId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        await requireActivePackageAdmin(ctx.user.id, ctx.user.role, input.packageId);
        const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
        const cutoff = new Date(Date.now() - THIRTY_DAYS_MS);
        const versions = await getVersionsByPackage(input.packageId);
        const expired = versions.filter(
          (v) => v.replacedAt !== null && v.replacedAt !== undefined && new Date(v.replacedAt) < cutoff
        );
        for (const v of expired) {
          await deleteVersionAssets(v.id);
        }
        return { deleted: expired.length };
      }),

    assets: protectedProcedure
      .input(z.object({ versionId: z.number() }))
      .query(async ({ input, ctx }) => {
        const version = await getVersionById(input.versionId);
        if (!version) throw new TRPCError({ code: "NOT_FOUND" });
        await requireActivePackageAdmin(ctx.user.id, ctx.user.role, version.packageId);
        return getFileAssetsByVersion(input.versionId);
      }),

    entryPoint: protectedProcedure
      .input(z.object({ versionId: z.number() }))
      .query(async ({ input, ctx }) => {
        const version = await getVersionById(input.versionId);
        if (!version) throw new TRPCError({ code: "NOT_FOUND" });
        await requireActivePackageAdmin(ctx.user.id, ctx.user.role, version.packageId);
        return getEntryPointAsset(input.versionId);
      }),
  }),

  // ── Permissions ───────────────────────────────────────────────────────────
  permissions: router({
    get: publicProcedure
      .input(z.object({ packageId: z.number() }))
      .query(({ input }) => getPermissions(input.packageId)),

    getManaged: protectedProcedure
      .input(z.object({ packageId: z.number() }))
      .query(async ({ input, ctx }) => {
        await requireActivePackageAdmin(ctx.user.id, ctx.user.role, input.packageId);
        return getPermissions(input.packageId);
      }),

    update: protectedProcedure
      .input(z.object({
        packageId: z.number(),
        allowDownload: z.boolean().optional(),
        downloadRequiresAuth: z.boolean().optional(),
        maxPlaysPerUser: z.number().nullable().optional(),
        maxTotalPlays: z.number().nullable().optional(),
        playExpiresAt: z.date().nullable().optional(),
        allowEmbed: z.boolean().optional(),
        allowedEmbedDomains: z.array(z.string()).optional(),
        allowExternalLinks: z.boolean().optional(),
        requiresAuth: z.boolean().optional(),
        allowedOrgIds: z.array(z.number()).optional(),
        allowedUserIds: z.array(z.number()).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        await requireActivePackageAdmin(ctx.user.id, ctx.user.role, input.packageId);
        const { packageId, allowedEmbedDomains, allowedOrgIds, allowedUserIds, ...rest } = input;
        const existing = await getPermissions(packageId);
        if (!existing) await createPermissions(packageId);
        await updatePermissions(packageId, {
          ...rest,
          ...(allowedEmbedDomains !== undefined ? { allowedEmbedDomains: JSON.stringify(allowedEmbedDomains) } : {}),
          ...(allowedOrgIds !== undefined ? { allowedOrgIds: JSON.stringify(allowedOrgIds) } : {}),
          ...(allowedUserIds !== undefined ? { allowedUserIds: JSON.stringify(allowedUserIds) } : {}),
        });
        return getPermissions(packageId);
      }),

    generateShareToken: protectedProcedure
      .input(z.object({ packageId: z.number(), expiresInDays: z.number().optional() }))
      .mutation(async ({ input, ctx }) => {
        await requireActivePackageAdmin(ctx.user.id, ctx.user.role, input.packageId);
        const token = nanoid(32);
        const expiresAt = input.expiresInDays
          ? new Date(Date.now() + input.expiresInDays * 86400000)
          : null;
        await updatePermissions(input.packageId, {
          shareToken: token,
          shareTokenExpiresAt: expiresAt ?? undefined,
        });
        return { token };
      }),
  }),

  // ── Play Sessions ─────────────────────────────────────────────────────────
  sessions: router({
    start: publicProcedure
      .input(z.object({
        packageId: z.number(),
        versionId: z.number().optional(),
        orgId: z.number().optional(),
        // Dynamic URL learner identity params
        learnerName:  z.string().max(255).optional(),
        learnerEmail: z.string().max(320).optional(),
        learnerId:    z.string().max(128).optional(),
        learnerGroup: z.string().max(128).optional(),
        customData:   z.string().optional(),
        utmSource:    z.string().max(128).optional(),
        utmMedium:    z.string().max(128).optional(),
        utmCampaign:  z.string().max(128).optional(),
        referrer:     z.string().max(512).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const pkg = await getPackageById(input.packageId);
        if (!pkg) throw new TRPCError({ code: "NOT_FOUND" });

        // Private packages require authentication to start a session
        if (!pkg.isPublic && !ctx.user) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "This content is private. Please sign in to access it." });
        }

        const perms = await getPermissions(input.packageId);

        // Check play limits
        if (perms?.maxTotalPlays && pkg.totalPlayCount >= perms.maxTotalPlays) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Maximum total plays reached" });
        }
        if (perms?.maxPlaysPerUser && ctx.user) {
          const userCount = await getUserPlayCount(input.packageId, ctx.user.id);
          if (userCount >= perms.maxPlaysPerUser) {
            throw new TRPCError({ code: "FORBIDDEN", message: "You have reached the maximum number of plays" });
          }
        }
        if (perms?.playExpiresAt && new Date() > perms.playExpiresAt) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This content has expired" });
        }

        const token = nanoid(32);
        await createPlaySession({
          packageId: input.packageId,
          versionId: input.versionId,
          userId: ctx.user?.id,
          orgId: input.orgId,
          sessionToken: token,
          ipAddress: ctx.req.headers["x-forwarded-for"] as string ?? ctx.req.socket?.remoteAddress,
          userAgent: ctx.req.headers["user-agent"],
          referrer: input.referrer,
          // Dynamic learner identity from URL params
          learnerName:  input.learnerName,
          learnerEmail: input.learnerEmail,
          learnerId:    input.learnerId,
          learnerGroup: input.learnerGroup,
          customData:   input.customData,
          utmSource:    input.utmSource,
          utmMedium:    input.utmMedium,
          utmCampaign:  input.utmCampaign,
        });

        await incrementPlayCount(input.packageId);
        await logAnalyticsEvent({
          packageId: input.packageId,
          userId: ctx.user?.id,
          orgId: input.orgId,
          eventType: "play_start",
          eventData: JSON.stringify({ versionId: input.versionId }),
        });

        return { sessionToken: token };
      }),

    end: publicProcedure
      .input(z.object({
        sessionToken: z.string(),
        durationSeconds: z.number().optional(),
        completionStatus: z.enum(["not_attempted", "incomplete", "completed", "passed", "failed", "unknown"]).optional(),
        scoreRaw: z.number().optional(),
        scoreMax: z.number().optional(),
        scoreMin: z.number().optional(),
        scoreScaled: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const session = await getPlaySession(input.sessionToken);
        if (!session) throw new TRPCError({ code: "NOT_FOUND" });

        const isCompleted = input.completionStatus === "completed" || input.completionStatus === "passed";
        await updatePlaySession(input.sessionToken, {
          endedAt: new Date(),
          durationSeconds: input.durationSeconds,
          completionStatus: input.completionStatus,
          scoreRaw: input.scoreRaw,
          scoreMax: input.scoreMax,
          scoreMin: input.scoreMin,
          scoreScaled: input.scoreScaled,
          isCompleted,
        });

        if (isCompleted) {
          await logAnalyticsEvent({
            packageId: session.packageId,
            sessionId: session.id,
            userId: session.userId ?? undefined,
            orgId: session.orgId ?? undefined,
            eventType: "scorm_complete",
            eventData: JSON.stringify({ score: input.scoreRaw }),
          });
        }
        return { success: true };
      }),

    get: publicProcedure
      .input(z.object({ sessionToken: z.string() }))
      .query(({ input }) => getPlaySession(input.sessionToken)),

    listByPackage: protectedProcedure
      .input(z.object({ packageId: z.number(), limit: z.number().optional() }))
      .query(async ({ input, ctx }) => {
        // org_admin / org_super_admin: verify the package belongs to their org
        if (ctx.user.role === "org_admin" || ctx.user.role === "org_super_admin") {
          const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
          const pkg = await getPackageById(input.packageId);
          if (!pkg || pkg.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }
        return getPlaySessionsByPackage(input.packageId, input.limit ?? 200);
      }),
  }),

  // ── SCORM LMS API ─────────────────────────────────────────────────────────
  scorm: router({
    getData: publicProcedure
      .input(z.object({ sessionToken: z.string() }))
      .query(async ({ input }) => {
        const session = await getPlaySession(input.sessionToken);
        if (!session) throw new TRPCError({ code: "NOT_FOUND" });
        const data = await getScormData(session.id);
        return data ?? { cmiData: "{}", suspendData: "", lessonStatus: "not attempted", lessonLocation: "", score: null, totalTime: "" };
      }),

    setData: publicProcedure
      .input(z.object({
        sessionToken: z.string(),
        cmiData: z.string().optional(),
        suspendData: z.string().optional(),
        lessonStatus: z.string().optional(),
        lessonLocation: z.string().optional(),
        score: z.number().optional(),
        totalTime: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const session = await getPlaySession(input.sessionToken);
        if (!session) throw new TRPCError({ code: "NOT_FOUND" });
        const { sessionToken, ...data } = input;
        await upsertScormData(session.id, session.packageId, session.userId ?? undefined, data);
        await updatePlaySession(sessionToken, { lastActiveAt: new Date() });
        return { success: true };
      }),
  }),

  // ── Analytics ─────────────────────────────────────────────────────────────
  analytics: router({
    summary: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }))
      .query(async ({ input, ctx }) => {
        // org_admin / org_super_admin: always scope to their assigned org
        if (ctx.user.role === "org_admin" || ctx.user.role === "org_super_admin") {
          const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
          return getAnalyticsSummary(orgId ?? undefined);
        }
        return getAnalyticsSummary(input.orgId);
      }),

    byPackage: protectedProcedure
      .input(z.object({ packageId: z.number() }))
      .query(async ({ input, ctx }) => {
        // org_admin / org_super_admin: verify the package belongs to their org before returning data
        if (ctx.user.role === "org_admin" || ctx.user.role === "org_super_admin") {
          const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
          const pkg = await getPackageById(input.packageId);
          if (!pkg || pkg.orgId !== orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }
        return getAnalyticsByPackage(input.packageId);
      }),

    byOrg: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .query(({ input }) => getAnalyticsByOrg(input.orgId)),

    logEvent: publicProcedure
      .input(z.object({
        packageId: z.number(),
        sessionId: z.number().optional(),
        orgId: z.number().optional(),
        eventType: z.enum(["play_start", "play_end", "play_pause", "play_resume", "download", "scorm_complete", "scorm_pass", "scorm_fail", "page_view", "link_click", "error"]),
        eventData: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        await logAnalyticsEvent({
          ...input,
          userId: ctx.user?.id,
          eventData: input.eventData,
        });
        return { success: true };
      }),

    trackDownload: protectedProcedure
      .input(z.object({ packageId: z.number(), orgId: z.number().optional() }))
      .mutation(async ({ input, ctx }) => {
        await incrementDownloadCount(input.packageId);
        await logAnalyticsEvent({
          packageId: input.packageId,
          userId: ctx.user.id,
          orgId: input.orgId,
          eventType: "download",
          eventData: JSON.stringify({}),
        });
        return { success: true };
      }),
  }),

  // ── Quizzes ───────────────────────────────────────────────────────────────
  quizzes: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input, ctx }) => {
        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);
        return getQuizzesByOrg(input.orgId);
      }),

    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const { quiz, isAdmin } = await requireQuizReader(ctx, input.id);
        const questions = await getQuestionsByQuiz(input.id);
        const questionsWithChoices = await Promise.all(
          questions.map(async (q) => {
            const choices = await getChoicesByQuestion(q.id);
            // Learners never receive the answer key; attempts are scored on the server.
            return { ...q, choices: isAdmin ? choices : choices.map(({ isCorrect: _c, ...rest }) => rest) };
          })
        );
        return { ...quiz, questions: questionsWithChoices };
      }),

    create: protectedProcedure
      .input(z.object({
        orgId: z.number(),
        packageId: z.number().optional(),
        title: z.string().min(1),
        description: z.string().optional(),
        instructions: z.string().optional(),
        passingScore: z.number().optional(),
        timeLimit: z.number().optional(),
        maxAttempts: z.number().optional(),
        shuffleQuestions: z.boolean().optional(),
        shuffleAnswers: z.boolean().optional(),
        showFeedbackImmediately: z.boolean().optional(),
        showCorrectAnswers: z.boolean().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);
        return createQuiz({ ...input, createdBy: ctx.user.id });
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        title: z.string().optional(),
        description: z.string().optional(),
        instructions: z.string().optional(),
        passingScore: z.number().optional(),
        timeLimit: z.number().nullable().optional(),
        maxAttempts: z.number().nullable().optional(),
        shuffleQuestions: z.boolean().optional(),
        shuffleAnswers: z.boolean().optional(),
        showFeedbackImmediately: z.boolean().optional(),
        showCorrectAnswers: z.boolean().optional(),
        isPublished: z.boolean().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        await requireQuizAdmin(ctx, id);
        return updateQuiz(id, data);
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        await requireQuizAdmin(ctx, input.id);
        return deleteQuiz(input.id);
      }),

    questions: router({
      list: protectedProcedure
        .input(z.object({ quizId: z.number() }))
        .query(async ({ input, ctx }) => {
          await requireQuizAdmin(ctx, input.quizId);
          const questions = await getQuestionsByQuiz(input.quizId);
          return Promise.all(questions.map(async (q) => ({ ...q, choices: await getChoicesByQuestion(q.id) })));
        }),

      upsert: protectedProcedure
        .input(z.object({
          quizId: z.number(),
          questions: z.array(z.object({
            id: z.number().optional(),
            sortOrder: z.number(),
            questionType: z.enum(["multiple_choice", "true_false", "short_answer", "matching", "multiple_select"]),
            questionText: z.string(),
            questionHtml: z.string().optional(),
            imageUrl: z.string().optional(),
            explanation: z.string().optional(),
            points: z.number().optional(),
            choices: z.array(z.object({
              id: z.number().optional(),
              sortOrder: z.number(),
              choiceText: z.string(),
              choiceHtml: z.string().optional(),
              isCorrect: z.boolean(),
              matchTarget: z.string().optional(),
            })).optional(),
          })),
        }))
        .mutation(async ({ input, ctx }) => {
          await requireQuizAdmin(ctx, input.quizId);
          const ownIds = new Set((await getQuestionsByQuiz(input.quizId)).map((q) => q.id));
          if (input.questions.some((q) => q.id && !ownIds.has(q.id))) {
            throw new TRPCError({ code: "FORBIDDEN", message: "A question in this save belongs to another quiz." });
          }
          for (const q of input.questions) {
            let questionId = q.id;
            if (!questionId) {
              const newQ = await createQuestion({
                quizId: input.quizId,
                sortOrder: q.sortOrder,
                questionType: q.questionType,
                questionText: q.questionText,
                questionHtml: q.questionHtml,
                imageUrl: q.imageUrl,
                explanation: q.explanation,
                points: q.points ?? 1,
              });
              questionId = newQ.insertId;
            } else {
              await updateQuestion(questionId, {
                sortOrder: q.sortOrder,
                questionType: q.questionType,
                questionText: q.questionText,
                questionHtml: q.questionHtml,
                imageUrl: q.imageUrl,
                explanation: q.explanation,
                points: q.points ?? 1,
              });
            }
            if (q.choices && questionId) {
              await upsertChoices(questionId, q.choices);
            }
          }
          return getQuestionsByQuiz(input.quizId);
        }),

      delete: protectedProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input, ctx }) => {
          const question = await getQuizQuestionById(input.id);
          if (!question) throw new TRPCError({ code: "NOT_FOUND" });
          await requireQuizAdmin(ctx, question.quizId);
          return deleteQuestion(input.id);
        }),
    }),

    attempts: router({
      start: protectedProcedure
        .input(z.object({ quizId: z.number(), packageId: z.number().optional(), orgId: z.number().optional() }))
        .mutation(async ({ input, ctx }) => {
          const { quiz } = await requireQuizReader(ctx, input.quizId);
          const existing = await getAttemptsByQuiz(input.quizId, ctx.user.id);
          const attemptNumber = existing.length + 1;
          return createAttempt({
            quizId: input.quizId,
            packageId: input.packageId,
            userId: ctx.user.id,
            orgId: quiz.orgId,
            attemptNumber,
          });
        }),

      saveResponse: protectedProcedure
        .input(z.object({
          attemptId: z.number(),
          questionId: z.number(),
          responseText: z.string().optional(),
          selectedChoiceIds: z.array(z.number()).optional(),
          timeTakenSeconds: z.number().optional(),
        }))
        .mutation(async ({ input, ctx }) => {
          const attempt = await requireOwnAttempt(ctx, input.attemptId);
          const question = await getQuizQuestionById(input.questionId);
          if (!question || question.quizId !== attempt.quizId) throw new TRPCError({ code: "BAD_REQUEST", message: "Question is not part of this quiz." });
          return saveResponse({
            ...input,
            selectedChoiceIds: input.selectedChoiceIds ? JSON.stringify(input.selectedChoiceIds) : undefined,
          });
        }),

      submit: protectedProcedure
        .input(z.object({ attemptId: z.number() }))
        .mutation(async ({ input, ctx }) => {
          await requireOwnAttempt(ctx, input.attemptId);
          return submitAttempt(input.attemptId);
        }),

      get: protectedProcedure
        .input(z.object({ id: z.number() }))
        .query(async ({ input, ctx }) => {
          const attempt = await getAttemptById(input.id);
          if (!attempt) throw new TRPCError({ code: "NOT_FOUND" });
          if (attempt.userId !== ctx.user.id) await requireQuizAdmin(ctx, attempt.quizId);
          const responses = await getResponsesByAttempt(input.id);
          return { ...attempt, responses };
        }),

      list: protectedProcedure
        .input(z.object({ quizId: z.number() }))
        .query(({ input, ctx }) => getAttemptsByQuiz(input.quizId, ctx.user.id)),
    }),

    analytics: protectedProcedure
      .input(z.object({ quizId: z.number() }))
      .query(async ({ input, ctx }) => {
        await requireQuizAdmin(ctx, input.quizId);
        return getQuizAnalytics(input.quizId);
      }),

    // XLS Export — returns base64-encoded XLSX buffer
    exportXls: protectedProcedure
      .input(z.object({ quizId: z.number() }))
      .query(async ({ ctx, input }) => {
        const capability = await requireCourse360AppCapability(ctx.user.id, "quiz_creator", "web");
        const XLSX = await import("xlsx");
        const quiz = await getQuizById(input.quizId);
        if (!quiz || quiz.orgId !== capability.orgId) throw new TRPCError({ code: "NOT_FOUND" });
        const questions = await getQuestionsByQuiz(input.quizId);
        const questionsWithChoices = await Promise.all(
          questions.map(async (q) => ({ ...q, choices: await getChoicesByQuestion(q.id) }))
        );
        const typeMap: Record<string, string> = {
          multiple_choice: "MC", multiple_select: "MR", true_false: "TF",
          short_answer: "TI", matching: "MG", sequence: "SEQ",
          numeric: "NUMG", essay: "ESS", info_slide: "IS",
          ordering: "SEQ", drag_words: "TI", dropdown: "MC",
          likert: "SA", drag_drop: "MG", fill_blank: "TI",
          hotspot: "MC", image_choice: "MC",
        };
        const rows = questionsWithChoices.map((q) => {
          const row: Record<string, string | number> = {
            "Question Type": typeMap[q.questionType] ?? "MC",
            "Question Text": q.questionText,
            Image: "", Video: "", Audio: "",
            "Correct Feedback": q.explanation ?? "",
            "Incorrect Feedback": "",
            Points: q.points ?? 1,
          };
          (q.choices as { choiceText: string; isCorrect: boolean }[]).forEach((c, i) => {
            row[`Answer ${i + 1}`] = c.isCorrect ? `*${c.choiceText}` : c.choiceText;
          });
          return row;
        });
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Questions");
        const templateRows = [{
          "Question Type": "MC|MR|TF|TI|MG",
          "Question Text": "Question text here",
          Image: "", Video: "", Audio: "",
          "Answer 1": "*Correct answer (prefix with *)",
          "Answer 2": "Wrong answer",
          "Correct Feedback": "Explanation",
          "Incorrect Feedback": "",
          Points: 1,
        }];
        const wsTemplate = XLSX.utils.json_to_sheet(templateRows);
        XLSX.utils.book_append_sheet(wb, wsTemplate, "Template");
        // Preserve watermark sheet/copy; scoped paid/manual/support policy only.
        if (!capability.isPaid && !capability.hasManualGrant && !capability.platformSupport) {
          const wsWatermark = XLSX.utils.json_to_sheet([{
            "": "Created with Course360™ — This export was generated on the free/trial plan. Upgrade at course360.app to remove this notice.",
          }]);
          XLSX.utils.book_append_sheet(wb, wsWatermark, "Teachific\u2122");
        }
        const buf = XLSX.write(wb, { type: "base64", bookType: "xlsx" }) as string;
        return { base64: buf, filename: `${quiz.title ?? "quiz"}.xlsx` };
      }),

    // XLS Import — accepts base64-encoded XLSX, returns parsed questions for preview
    importXls: protectedProcedure
      .input(z.object({ base64: z.string() }))
      .mutation(async ({ input, ctx }) => {
        await requireCourse360AppCapability(ctx.user.id, "quiz_creator", "web");
        const XLSX = await import("xlsx");
        const buf = Buffer.from(input.base64, "base64");
        const wb = XLSX.read(buf, { type: "buffer" });
        const sheetName = wb.SheetNames.find((n) => n.toLowerCase() === "questions") ?? wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rows: Record<string, string>[] = XLSX.utils.sheet_to_json(ws, { defval: "" });
        const typeMap: Record<string, string> = {
          MC: "multiple_choice", MR: "multiple_select", TF: "true_false",
          TI: "short_answer", MG: "matching", SEQ: "sequence",
          NUMG: "numeric", ESS: "essay", IS: "info_slide",
          RNK: "sequence", SA: "short_answer",
        };
        const questions = rows
          .filter((r) => r["Question Text"]?.trim())
          .map((r, i) => {
            const qType = typeMap[(r["Question Type"] ?? "").trim().toUpperCase()] ?? "multiple_choice";
            const choices: { text: string; isCorrect: boolean }[] = [];
            for (let j = 1; j <= 10; j++) {
              const raw = (r[`Answer ${j}`] ?? "").trim();
              if (!raw) continue;
              const isCorrect = raw.startsWith("*");
              choices.push({ text: isCorrect ? raw.slice(1).trim() : raw, isCorrect });
            }
            return {
              sortOrder: i,
              questionType: qType,
              questionText: r["Question Text"].trim(),
              explanation: (r["Correct Feedback"] ?? "").trim(),
              points: Number(r["Points"]) || 1,
              choices,
            };
          });
        const warnings: string[] = [];
        questions.forEach((q, i) => {
          if (!q.choices.some((c) => c.isCorrect)) warnings.push(`Row ${i + 1}: no correct answer marked (use * prefix)`);
        });
        return { questions, warnings };
      }),

    // ── Import from QuizMaker .quiz file ──────────────────────────────────────
    importFromQuizMaker: protectedProcedure
      .input(z.object({
        orgId: z.number(),
        // The raw text content of the .quiz file (TEACHIFIC_QUIZ_V1 format)
        quizFileContent: z.string(),
        // Optional title override
        titleOverride: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const capability = await requireCourse360AppCapability(ctx.user.id, "quiz_creator", "web");
        if (input.orgId !== capability.orgId) throw new TRPCError({ code: "FORBIDDEN", message: "Switch to the requested school before importing." });
        // Parse the .quiz file format: TEACHIFIC_QUIZ_V1\n<base64payload>
        const lines = input.quizFileContent.trim().split("\n");
        if (lines[0] !== "TEACHIFIC_QUIZ_V1") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid .quiz file: missing header" });
        }
        const payload = lines[1];
        if (!payload) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid .quiz file: empty payload" });

        // Decode base64 payload (free tier = plain JSON; encrypted files not supported server-side)
        let quizData: {
          meta: {
            title: string;
            description?: string;
            passingScore?: number;
            timeLimit?: number | null;
            shuffleQuestions?: boolean;
            shuffleAnswers?: boolean;
            showFeedback?: string;
            maxAttempts?: number;
          };
          questions: Array<{
            id: string;
            type: string;
            order: number;
            points?: number;
            stem: string;
            explanation?: string;
            data: Record<string, unknown>;
          }>;
        };
        try {
          const decoded = Buffer.from(payload, "base64").toString("utf-8");
          quizData = JSON.parse(decoded);
        } catch {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Could not parse .quiz file. Encrypted files are not supported for import — save without encryption first.",
          });
        }

        if (!quizData.meta || !Array.isArray(quizData.questions)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid .quiz file structure" });
        }

        // Create the quiz record
        const title = input.titleOverride || quizData.meta.title || "Imported Quiz";
        const newQuiz = await createQuiz({
          orgId: input.orgId,
          createdBy: ctx.user.id,
          title,
          description: quizData.meta.description || undefined,
          passingScore: quizData.meta.passingScore ?? 70,
          // timeLimit in .quiz is minutes; DB stores seconds
          timeLimit: quizData.meta.timeLimit ? quizData.meta.timeLimit * 60 : undefined,
          maxAttempts: quizData.meta.maxAttempts ?? undefined,
          shuffleQuestions: quizData.meta.shuffleQuestions ?? false,
          shuffleAnswers: quizData.meta.shuffleAnswers ?? false,
          showFeedbackImmediately: quizData.meta.showFeedback === "immediate",
          showCorrectAnswers: true,
          isPublished: true,
        });
        if (!newQuiz) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to create quiz" });

        // Map QuizMaker question types → DB question types
        const typeMap: Record<string, string> = {
          mcq: "multiple_choice",
          tf: "true_false",
          short_answer: "short_answer",
          matching: "matching",
          fill_blank: "short_answer",
          image_choice: "multiple_choice",
          hotspot: "multiple_choice",
        };

        // Insert questions and choices
        for (const q of quizData.questions) {
          const dbType = (typeMap[q.type] || "multiple_choice") as any;
          const questionResult = await createQuestion({
            quizId: newQuiz.id,
            sortOrder: q.order,
            questionType: dbType,
            questionText: q.stem,
            explanation: q.explanation || undefined,
            points: q.points ?? 1,
          });
          const questionId = questionResult.insertId as number;

          // Build choices based on question type
          const choices: Array<{ sortOrder: number; choiceText: string; isCorrect: boolean; matchTarget?: string }> = [];

          if (q.type === "mcq" || q.type === "image_choice") {
            const data = q.data as { choices: Array<{ text?: string; label?: string; correct: boolean }> };
            (data.choices || []).forEach((c, i) => {
              choices.push({ sortOrder: i, choiceText: c.text || c.label || `Option ${i + 1}`, isCorrect: c.correct });
            });
          } else if (q.type === "tf") {
            const data = q.data as { correct: boolean };
            choices.push({ sortOrder: 0, choiceText: "True", isCorrect: data.correct === true });
            choices.push({ sortOrder: 1, choiceText: "False", isCorrect: data.correct === false });
          } else if (q.type === "matching") {
            const data = q.data as { pairs: Array<{ premise: string; response: string }> };
            (data.pairs || []).forEach((p, i) => {
              choices.push({ sortOrder: i, choiceText: p.premise, isCorrect: true, matchTarget: p.response });
            });
          } else if (q.type === "fill_blank") {
            const data = q.data as { blanks: Array<{ acceptedAnswers: string[] }> };
            const answers = (data.blanks || []).flatMap((b) => b.acceptedAnswers).slice(0, 1);
            if (answers.length > 0) choices.push({ sortOrder: 0, choiceText: answers[0], isCorrect: true });
          } else if (q.type === "short_answer") {
            const data = q.data as { sampleAnswer: string };
            if (data.sampleAnswer) choices.push({ sortOrder: 0, choiceText: data.sampleAnswer, isCorrect: true });
          } else if (q.type === "hotspot") {
            const data = q.data as { regions: Array<{ label: string; correct: boolean }> };
            (data.regions || []).forEach((r, i) => {
              choices.push({ sortOrder: i, choiceText: r.label, isCorrect: r.correct });
            });
          }

          if (choices.length > 0) await upsertChoices(questionId, choices);
        }

        return {
          quizId: newQuiz.id,
          title: newQuiz.title,
          questionCount: quizData.questions.length,
        };
      }),
  }),

  // ── Folders ────────────────────────────────────────────────────────────────────────────────────
  folders: router({
    // List all folders for the current user's org
    list: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input, ctx }) => {
        // org_admin / org_super_admin: always scope to their assigned org, ignore input.orgId
        if (ctx.user.role === "org_admin" || ctx.user.role === "org_super_admin") {
          const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);
          if (!orgId) return [];
          return getFoldersByOrg(orgId);
        }
        return getFoldersByOrg(input.orgId);
      }),

    // Create a new folder
    create: protectedProcedure
      .input(z.object({
        orgId: z.number(),
        name: z.string().min(1).max(255),
        parentId: z.number().nullable().optional(),
        color: z.string().max(32).optional(),
      }))
      .mutation(({ input, ctx }) =>
        createFolder({
          orgId: input.orgId,
          ownerId: ctx.user.id,
          name: input.name.trim(),
          parentId: input.parentId ?? null,
          color: input.color ?? null,
        })
      ),

    // Rename a folder
    rename: protectedProcedure
      .input(z.object({ id: z.number(), name: z.string().min(1).max(255) }))
      .mutation(async ({ input }) => {
        await updateFolder(input.id, { name: input.name.trim() });
        return getFolderById(input.id);
      }),

    // Move a folder to a different parent (or to root if parentId is null)
    move: protectedProcedure
      .input(z.object({ id: z.number(), parentId: z.number().nullable() }))
      .mutation(async ({ input }) => {
        // Prevent moving a folder into itself or its own descendant
        if (input.parentId === input.id)
          throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot move a folder into itself" });
        await updateFolder(input.id, { parentId: input.parentId ?? null });
        return getFolderById(input.id);
      }),

    // Delete a folder (children promoted to parent, packages moved to uncategorized)
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await deleteFolder(input.id);
        return { success: true };
      }),

    // Move a package into a folder (or to root if folderId is null)
    movePackage: protectedProcedure
      .input(z.object({ packageId: z.number(), folderId: z.number().nullable() }))
      .mutation(async ({ input }) => {
        await movePackageToFolder(input.packageId, input.folderId);
        return { success: true };
      }),

    // Reorder folders by updating sortOrder for a batch of IDs
    reorder: protectedProcedure
      .input(z.object({ orderedIds: z.array(z.number()) }))
      .mutation(async ({ input }) => {
        await Promise.all(
          input.orderedIds.map((id, index) => updateFolder(id, { sortOrder: index }))
        );
        return { success: true };
      }),
  }),
  // ── Platform Admin ───────────────────────────────────────────────────────
  platformAdmin: router({
    // Platform settings (registration toggle, maintenance mode, etc.)
    getSettings: ownerProcedure.query(() => getPlatformSettings()),
    updateSettings: ownerProcedure
      .input(z.object({
        allowPublicRegistration: z.boolean().optional(),
        maintenanceMode: z.boolean().optional(),
        platformName: z.string().min(1).max(255).optional(),
        supportEmail: z.string().email().optional().nullable(),
        maxUploadSizeMb: z.number().int().min(1).max(10000).optional(),
        enterpriseMaxUploadSizeMb: z.number().int().min(1).max(50000).optional(),
        // Branding
        logoUrl: z.string().url().optional().nullable(),
        faviconUrl: z.string().url().optional().nullable(),
        primaryColor: z.string().max(32).optional(),
        accentColor: z.string().max(32).optional(),
        // Watermark
        watermarkImageUrl: z.string().url().optional().nullable(),
        watermarkOpacity: z.number().int().min(0).max(100).optional(),
        watermarkPosition: z.string().max(32).optional(),
        watermarkSize: z.number().int().min(20).max(400).optional(),
      }))
      .mutation(({ input }) => updatePlatformSettings(input)),
    // Upload platform logo, favicon, or watermark
    uploadPlatformAsset: ownerProcedure
      .input(z.object({
        fileName: z.string(),
        contentType: z.string(),
        assetType: z.enum(["logo", "favicon", "watermark"]),
      }))
      .mutation(async ({ input }) => {
        const suffix = input.fileName.split(".").pop() || "png";
        const key = `platform/${input.assetType}-${Date.now()}.${suffix}`;
        const { url } = await storagePut(key, Buffer.alloc(0), input.contentType);
        const fileUrl = url.split("?")[0];
        return { uploadUrl: url, fileUrl, assetType: input.assetType };
      }),

    // All users across the platform
    listUsers: adminProcedure.query(async () => (await getAllUsers()).map(course360LaunchTenantUserDto)),
    updateUser: adminProcedure
      .input(z.object({
        userId: z.number(),
        name: z.string().min(1).optional(),
        email: z.string().email().optional(),
        role: z.enum(["site_owner", "site_admin", "org_super_admin", "org_admin", "member"]).optional(),
        orgId: z.number().optional(),
        orgRole: z.enum(["org_super_admin", "org_admin", "member"]).optional(),
        memberSubRole: z.enum(["basic_member", "instructor", "group_manager", "group_member"]).optional(),
        groupId: z.number().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const target = await getUserById(input.userId);
        if (!target) throw new TRPCError({ code: "NOT_FOUND" });
        course360LaunchTenantOwnerGuard(ctx.user, target.role, input.role);
        const { userId, orgId, orgRole, memberSubRole, groupId, ...data } = input;
        await updateUser(userId, data, async tx => {
          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, userId]);
          course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(userId)!, data.role);
        });
        if (orgId && orgRole) {
          const existing = await getOrgMember(orgId, userId);
          if (existing) {
            await updateOrgMemberRole(orgId, userId, orgRole, memberSubRole);
          } else {
            await addOrgMember(orgId, userId, orgRole, undefined, memberSubRole);
          }
          if (groupId) {
            const db2 = await getDb();
            if (db2) {
              const user = await getUserById(userId);
              const { groupMembers: gmTable } = await import("../drizzle/schema");
              await db2.insert(gmTable).values({ groupId, userId, email: user?.email ?? "", name: user?.name ?? "", status: "active" }).onDuplicateKeyUpdate({ set: { status: "active" } });
            }
          }
        }
        return { success: true };
      }),
    deleteUser: ownerProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(({ input, ctx }) => deleteUser(input.userId, async tx => {
        const locked = await course360LaunchCorrectiveLockUsers(tx,[ctx.user.id,input.userId]);
        const actor=locked.get(ctx.user.id)!;
        if(actor.role!=="site_owner")throw new TRPCError({code:"FORBIDDEN",message:"Current site owner authority required."});
        course360LaunchTenantOwnerGuard(actor,locked.get(input.userId)!.role);
      })),
    bulkAddUsers: adminProcedure
      .input(z.object({
        orgId: z.number(),
        users: z.array(z.object({
          name: z.string().optional(),
          email: z.string().email(),
          role: z.enum(["org_super_admin", "org_admin", "member"]).default("member"),
          memberSubRole: z.enum(["basic_member", "instructor", "group_manager", "group_member"]).optional(),
        })),
      }))
      .mutation(async ({ input }) => {
        const results: { email: string; status: string; userId?: number }[] = [];
        for (const u of input.users) {
          try {
            const allUsers = await getAllUsers();
            const existing = allUsers.find((usr) => usr.email === u.email);
            if (existing) {
              await addOrgMember(input.orgId, existing.id, u.role, undefined, u.memberSubRole);
              if (u.role === "org_admin" || u.role === "org_super_admin") {
                await grantTeachificSchoolAccess(existing.id);
              }
              results.push({ email: u.email, status: "added_existing", userId: existing.id });
            } else {
              const openId = `pending_${nanoid(16)}`;
              await upsertUser({ openId, name: u.name ?? null, email: u.email, role: "member" });
              const newUser = (await getAllUsers()).find((usr) => usr.email === u.email);
              if (newUser) {
                await addOrgMember(input.orgId, newUser.id, u.role, undefined, u.memberSubRole);
                if (u.role === "org_admin" || u.role === "org_super_admin") {
                  await grantTeachificSchoolAccess(newUser.id);
                }
                results.push({ email: u.email, status: "created", userId: newUser.id });
              }
            }
          } catch (err) {
            results.push({ email: u.email, status: `error: ${(err as Error).message}` });
          }
        }
        return results;
      }),

    // All organizations
    listOrgs: adminProcedure.query(() => getAllOrgs()),
    updateOrg: adminProcedure
      .input(z.object({
        orgId: z.number(),
        name: z.string().min(1).optional(),
        slug: z.string().min(1).optional(),
        description: z.string().optional(),
        domain: z.string().optional().nullable(),
        logoUrl: z.string().optional().nullable(),
        adminNotes: z.string().optional().nullable(),
      }))
      .mutation(({ input }) => {
        const { orgId, ...data } = input;
        return updateOrg(orgId, data);
      }),

    // Subscription management (manual Enterprise assignment)
    getOrgSubscription: adminProcedure
      .input(z.object({ orgId: z.number() }))
      .query(({ input }) => getOrgSubscription(input.orgId)),
    setOrgPlan: adminProcedure
      .input(z.object({
        orgId: z.number(),
        plan: z.enum(["free", "starter", "builder", "pro", "enterprise"]),
        customPriceUsd: z.number().int().optional().nullable(), // in cents
        customPriceLabel: z.string().optional().nullable(),
        adminNotes: z.string().optional().nullable(),
        status: z.enum(["active", "trialing", "past_due", "cancelled", "unpaid"]).optional(),
      }))
      .mutation(({ input, ctx }) => {
        const { orgId, ...data } = input;
        return upsertOrgSubscription(orgId, { ...data, assignedByUserId: ctx.user.id });
      }),

    // Platform-wide analytics overview
    platformStats: adminProcedure.query(async () => {
      const empty = { totalUsers: 0, totalOrgs: 0, totalCourses: 0, totalEnrollments: 0, totalRevenue: 0, planBreakdown: {} as Record<string, number>, recentOrgs: [] as any[], recentUsers: [] as any[], analytics: { totalPlays: 0, totalDownloads: 0, totalCompletions: 0 } };
      try {
        const db = await getDb();
        if (!db) return empty;
        const { sql: sqlFn, count, desc } = await import("drizzle-orm");
        const { users, organizations: orgsTable, orgSubscriptions } = await import("../drizzle/schema");
        const { courses: lmsCourses, courseEnrollments: enrollTable, courseOrders } = await import("../drizzle/schema");

        const [userCount] = await db.select({ count: count() }).from(users);
        const [orgCount] = await db.select({ count: count() }).from(orgsTable);
        const [courseCount] = await db.select({ count: count() }).from(lmsCourses);
        const [enrollCount] = await db.select({ count: count() }).from(enrollTable);

        // Revenue from paid orders — amount is a float (USD), not cents
        const revenueRows = await db.select({ total: sqlFn<number>`COALESCE(SUM(amount), 0)` }).from(courseOrders).where(sqlFn`status = 'completed'`);
        const totalRevenue = revenueRows[0]?.total ?? 0;

        // Plan breakdown from org_subscriptions
        const planRows = await db.select({ plan: orgSubscriptions.plan, count: count() }).from(orgSubscriptions).groupBy(orgSubscriptions.plan);
        const planBreakdown = Object.fromEntries(planRows.map(r => [r.plan, r.count]));

        // Recent orgs
        const recentOrgs = await db.select({ id: orgsTable.id, name: orgsTable.name, slug: orgsTable.slug, createdAt: orgsTable.createdAt }).from(orgsTable).orderBy(desc(orgsTable.createdAt)).limit(5);

        // Recent users
        const recentUsers = await db.select({ id: users.id, name: users.name, email: users.email, role: users.role, createdAt: users.createdAt }).from(users).orderBy(desc(users.createdAt)).limit(5);

        const analytics = await getAnalyticsSummary();

        return {
          totalUsers: userCount.count,
          totalOrgs: orgCount.count,
          totalCourses: courseCount.count,
          totalEnrollments: enrollCount.count,
          totalRevenue,
          planBreakdown,
          recentOrgs,
          recentUsers,
          analytics,
        };
      } catch (err) {
        console.error("[platformStats] query error:", err);
        return empty;
      }
    }),

    // ── Impersonation ──────────────────────────────────────────────────────
    // Login as the primary org admin for a given org
    impersonateOrg: adminProcedure
      .input(z.object({ orgId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const db2 = await getDb();
        if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        const { orgMembers: orgMembersTable, users: usersTable } = await import("../drizzle/schema");
        const { eq: eqOp, inArray } = await import("drizzle-orm");
        const adminMembers = await db2
          .select({ userId: orgMembersTable.userId })
          .from(orgMembersTable)
          .where(eqOp(orgMembersTable.orgId, input.orgId))
          .limit(20);
        if (!adminMembers.length) throw new TRPCError({ code: "NOT_FOUND", message: "No members found in this organization" });
        const memberIds = adminMembers.map(m => m.userId);
        const members = await db2.select().from(usersTable).where(inArray(usersTable.id, memberIds));
        const orgAdmin = members.find(u => u.role === "org_admin") ?? members[0];
        if (!orgAdmin) throw new TRPCError({ code: "NOT_FOUND", message: "No user found for this organization" });
        if ((orgAdmin.role === "site_owner" || orgAdmin.role === "site_admin") && ctx.user.role !== "site_owner") throw new TRPCError({ code: "FORBIDDEN", message: "Cannot impersonate another admin" });
        // Store current admin session as the original session cookie
        const cookieHeader = ctx.req.headers.cookie ?? "";
        const currentSessionCookie = cookieHeader.split(";").find(c => c.trim().startsWith(COOKIE_NAME + "="))?.split("=").slice(1).join("=");
        const cookieOptions = getSessionCookieOptions(ctx.req);
        if (currentSessionCookie) {
          ctx.res.cookie(IMPERSONATION_ORIGINAL_COOKIE, currentSessionCookie, { ...cookieOptions, maxAge: 60 * 60 * 1000 });
        }
        const impersonationToken = await sdk.createImpersonationToken(
          orgAdmin.openId,
          orgAdmin.name ?? orgAdmin.email ?? "User",
          ctx.user.openId
        );
        ctx.res.cookie(COOKIE_NAME, impersonationToken, { ...cookieOptions, maxAge: 60 * 60 * 1000 });
        return { success: true, impersonatedUser: { id: orgAdmin.id, name: orgAdmin.name, email: orgAdmin.email } };
      }),

    // Login as a specific user by userId
    impersonateUser: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const targetUser = await getUserById(input.userId);
        if (!targetUser) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
        if ((targetUser.role === "site_owner" || targetUser.role === "site_admin") && ctx.user.role !== "site_owner") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Cannot impersonate another admin" });
        }
        const cookieHeader = ctx.req.headers.cookie ?? "";
        const currentSessionCookie = cookieHeader.split(";").find(c => c.trim().startsWith(COOKIE_NAME + "="))?.split("=").slice(1).join("=");
        const cookieOptions = getSessionCookieOptions(ctx.req);
        if (currentSessionCookie) {
          ctx.res.cookie(IMPERSONATION_ORIGINAL_COOKIE, currentSessionCookie, { ...cookieOptions, maxAge: 60 * 60 * 1000 });
        }
        const impersonationToken = await sdk.createImpersonationToken(
          targetUser.openId,
          targetUser.name ?? targetUser.email ?? "User",
          ctx.user.openId
        );
        ctx.res.cookie(COOKIE_NAME, impersonationToken, { ...cookieOptions, maxAge: 60 * 60 * 1000 });
        return { success: true, impersonatedUser: { id: targetUser.id, name: targetUser.name, email: targetUser.email } };
      }),

    // End impersonation — restore original admin session
    createOrgWithAdmin: adminProcedure
      .input(z.object({
        orgName: z.string().min(1),
        orgSlug: z.string().min(1).regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and hyphens only").optional(),
        adminName: z.string().min(1),
        adminEmail: z.string().email(),
        plan: z.enum(["free", "starter", "builder", "pro", "enterprise"]).optional().default("free"),
      }))
      .mutation(async ({ input }) => {
        const db2 = await getDb();
        if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { users: usersTable, organizations: orgsTable, orgMembers: orgMembersTable, orgSubscriptions: orgSubTable } = await import("../drizzle/schema");
        const { eq: eqOp } = await import("drizzle-orm");
        // Auto-generate slug from org name if not provided
        const { generateUniqueOrgSlug } = await import("../shared/slugUtils");
        const finalSlug = input.orgSlug
          ? input.orgSlug
          : await generateUniqueOrgSlug(input.orgName, async (s) => {
              const rows = await db2.select({ id: orgsTable.id }).from(orgsTable).where(eqOp(orgsTable.slug, s)).limit(1);
              return rows.length > 0;
            });
        // Check slug uniqueness if manually provided
        if (input.orgSlug) {
          const existing = await db2.select({ id: orgsTable.id }).from(orgsTable).where(eqOp(orgsTable.slug, finalSlug)).limit(1);
          if (existing.length) throw new TRPCError({ code: "CONFLICT", message: "An organization with this slug already exists" });
        }
        // Check if user exists by email, create if not
        const existingUsers = await db2.select().from(usersTable).where(eqOp(usersTable.email, input.adminEmail)).limit(1);
        let adminUserId: number;
        if (existingUsers.length) {
          adminUserId = existingUsers[0].id;
          throw new TRPCError({ code: "CONFLICT", message: "Existing identities must consent to school ownership. Use the verified school claim flow or a consent-verified platform support process; email alone cannot establish ownership." });
        } else {
          const { nanoid } = await import("nanoid");
          const openId = `manual_${nanoid(16)}`;
          const [result] = await db2.insert(usersTable).values({
            openId,
            name: input.adminName,
            email: input.adminEmail,
            role: "org_super_admin",
          });
          adminUserId = (result as any).insertId;
        }
        // Create the org
        const [orgResult] = await db2.insert(orgsTable).values({
          name: input.orgName,
          slug: finalSlug,
          ownerId: adminUserId,
          isActive: true,
        });
        const orgId = (orgResult as any).insertId;
        // Add the organization creator as super admin for their org.
        await db2.insert(orgMembersTable).values({ orgId, userId: adminUserId, role: "org_super_admin" }).onDuplicateKeyUpdate({ set: { role: "org_super_admin" } });
        // Set subscription plan
        await db2.insert(orgSubTable).values({ orgId, plan: input.plan, status: "active" }).onDuplicateKeyUpdate({ set: { plan: input.plan, status: "active" } });
        await grantTeachificSchoolAccess(adminUserId);
        return { orgId, adminUserId };
      }),
    uploadPlatformLogo: adminProcedure
      .input(z.object({ fileName: z.string(), contentType: z.string() }))
      .mutation(async ({ input }) => {
        const ext = input.fileName.split(".").pop() ?? "png";
        const key = `platform-branding/${Date.now()}-${nanoid(8)}.${ext}`;
        const { url } = await storagePut(key, Buffer.alloc(0), input.contentType);
        const fileUrl = url.split("?")[0];
        return { key, fileUrl, uploadUrl: url };
      }),
    getBranding: adminProcedure.query(async () => {
      const db2 = await getDb();
      if (!db2) return null;
      const { platformSettings: psTable } = await import("../drizzle/schema");
      const rows = await db2.select().from(psTable).limit(1);
      return rows[0] ?? null;
    }),
    updateBranding: adminProcedure
      .input(z.object({
        logoUrl: z.string().optional().nullable(),
        faviconUrl: z.string().optional().nullable(),
        primaryColor: z.string().optional(),
        accentColor: z.string().optional(),
        buttonColor: z.string().optional().nullable(),
        buttonTextColor: z.string().optional().nullable(),
        sidebarBgColor: z.string().optional().nullable(),
        sidebarTextColor: z.string().optional().nullable(),
        sidebarActiveColor: z.string().optional().nullable(),
        pageBgColor: z.string().optional().nullable(),
        platformName: z.string().optional(),
        tagline: z.string().optional().nullable(),
        headingFont: z.string().optional(),
        bodyFont: z.string().optional(),
        watermarkImageUrl: z.string().optional().nullable(),
        watermarkOpacity: z.number().int().min(0).max(100).optional(),
        watermarkPosition: z.string().optional(),
        watermarkSize: z.number().int().min(20).max(400).optional(),
      }))
      .mutation(async ({ input }) => {
        const db2 = await getDb();
        if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { platformSettings: psTable } = await import("../drizzle/schema");
        const existing = await db2.select({ id: psTable.id }).from(psTable).limit(1);
        if (existing.length) {
          await db2.update(psTable).set(input as any);
        } else {
          await db2.insert(psTable).values(input as any);
        }
        return { success: true };
      }),
    // ── Subscription Plan Limits ──────────────────────────────────────────────
    getPlanLimits: adminProcedure.query(() => getPlanLimits()),
    upsertPlanLimit: adminProcedure
      .input(z.object({
        plan: z.enum(["free", "starter", "builder", "pro", "enterprise"]),
        featureKey: z.string().min(1),
        featureLabel: z.string().min(1),
        limitValue: z.number().int().min(-1),
      }))
      .mutation(({ input }) => upsertPlanLimit(input)),

    // ── Org Limit Overrides ────────────────────────────────────────────────────
    getOrgLimits: adminProcedure
      .input(z.object({ orgId: z.number() }))
      .query(({ input }) => getOrgLimitOverrides(input.orgId)),
    getOrgLimitsEnriched: adminProcedure
      .input(z.object({ orgId: z.number() }))
      .query(({ input }) => getOrgLimitsEnriched(input.orgId)),
    upsertOrgLimitOverride: adminProcedure
      .input(z.object({
        orgId: z.number(),
        featureKey: z.string().min(1),
        limitValue: z.number().int().min(-1),
        note: z.string().optional(),
      }))
      .mutation(({ input, ctx }) => upsertOrgLimitOverride({ ...input, overriddenByUserId: ctx.user.id })),
    deleteOrgLimitOverride: adminProcedure
      .input(z.object({ orgId: z.number(), featureKey: z.string() }))
      .mutation(({ input }) => deleteOrgLimitOverride(input.orgId, input.featureKey)),

    // ── Delete Org ─────────────────────────────────────────────────────────────
    deleteOrg: adminProcedure
      .input(z.object({ orgId: z.number() }))
      .mutation(({ input, ctx }) => deleteOrgCascade(input.orgId, async tx => {
        const [actor]=await tx.select().from(users).where(eq(users.id,ctx.user.id)).limit(1);
        if(!actor || !course360LaunchTenantPlatform(actor.role))throw new TRPCError({code:"FORBIDDEN",message:"Current platform administrator authority required."});
        const [school]=await tx.select().from(organizations).where(eq(organizations.id,input.orgId)).limit(1);
        if(school){const [owner]=await tx.select().from(users).where(eq(users.id,school.ownerId)).limit(1);if(owner)course360LaunchTenantOwnerGuard(actor,owner.role);}
      }, ctx.user.id)),

    endImpersonation: protectedProcedure
      .mutation(async ({ ctx }) => {
        const cookieHeader = ctx.req.headers.cookie ?? "";
        const originalSession = cookieHeader.split(";").find(c => c.trim().startsWith(IMPERSONATION_ORIGINAL_COOKIE + "="))?.split("=").slice(1).join("=");
        if (!originalSession) throw new TRPCError({ code: "BAD_REQUEST", message: "No active impersonation session" });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, originalSession, { ...cookieOptions, maxAge: 365 * 24 * 60 * 60 * 1000 });
        ctx.res.clearCookie(IMPERSONATION_ORIGINAL_COOKIE, { ...cookieOptions, maxAge: -1 });
        return { success: true };
      }),

    // ── Platform-level Legal Policies ────────────────────────────────────────
    // Public: anyone can read the platform policies (shown at /policies)
    getPolicies: publicProcedure.query(async () => {
      const settings = await getPlatformSettings();
      return {
        termsOfService: settings?.termsOfService ?? "",
        privacyPolicy: settings?.privacyPolicy ?? "",
      };
    }),
    // Admin-only: update platform policies
    updatePolicies: adminProcedure
      .input(z.object({
        termsOfService: z.string().optional(),
        privacyPolicy: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        await updatePlatformSettings(input);
        return { success: true };
      }),

    // ── Desktop App Version Management ──────────────────────────────────────
    // Public: get latest download URLs for a product
    getLatestAppVersion: protectedProcedure
      .input(z.object({ product: z.enum(["creator", "studio", "quizcreator"]) }))
      .query(async ({ input, ctx }) => {
        await requireCourse360AppCapability(ctx.user.id, input.product === "quizcreator" ? "quiz_creator" : input.product, "desktop");
        const db2 = await getDb();
        if (!db2) return null;
        const { appVersions } = await import("../drizzle/schema");
        const { eq, and } = await import("drizzle-orm");
        const rows = await db2.select().from(appVersions)
          .where(and(eq(appVersions.product, input.product), eq(appVersions.isLatest, true)))
          .limit(1);
        return rows[0] ?? null;
      }),

    // Public: get all versions for all products
    getAllAppVersions: protectedProcedure.query(async ({ ctx }) => {
      await requireCourse360AppOrganization(ctx.user.id);
      const db2 = await getDb();
      if (!db2) return [];
      const { appVersions } = await import("../drizzle/schema");
      const rows = await db2.select().from(appVersions);
      const status = await Promise.all((["studio", "creator", "quiz_creator"] as const).map(app => getCourse360AppCapabilityStatus(ctx.user.id, app, "desktop")));
      return rows.filter(row => status[ row.product === "studio" ? 0 : row.product === "creator" ? 1 : 2 ].access.isActive);
    }),

    // Admin: upsert an app version (create or update)
    upsertAppVersion: adminProcedure
      .input(z.object({
        id: z.number().optional(),
        product: z.enum(["creator", "studio", "quizcreator"]),
        version: z.string().min(1),
        releaseNotes: z.string().optional(),
        windowsUrl: z.string().optional(),
        macUrl: z.string().optional(),
        isLatest: z.boolean().default(false),
      }))
      .mutation(async ({ input }) => {
        const db2 = await getDb();
        if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { appVersions } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        if (input.isLatest) {
          await db2.update(appVersions).set({ isLatest: false }).where(eq(appVersions.product, input.product));
        }
        if (input.id) {
          await db2.update(appVersions).set({
            version: input.version,
            releaseNotes: input.releaseNotes ?? null,
            windowsUrl: input.windowsUrl || null,
            macUrl: input.macUrl || null,
            isLatest: input.isLatest,
          }).where(eq(appVersions.id, input.id));
        } else {
          await db2.insert(appVersions).values({
            product: input.product,
            version: input.version,
            releaseNotes: input.releaseNotes ?? null,
            windowsUrl: input.windowsUrl || null,
            macUrl: input.macUrl || null,
            isLatest: input.isLatest,
          });
        }
        return { success: true };
      }),

    // Admin: delete an app version
    deleteAppVersion: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        const db2 = await getDb();
        if (!db2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { appVersions } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        await db2.delete(appVersions).where(eq(appVersions.id, input.id));
        return { success: true };
      }),

    // ── Org Member Management (Platform Admin) ──────────────────────────────
    getOrgMembers: adminProcedure
      .input(z.object({ orgId: z.number() }))
      .query(async ({ input }) => {
        const members = await getOrgMembers(input.orgId);
        const userList = await Promise.all(members.map((m) => getUserById(m.userId)));
        return members.map((m, i) => ({
          ...m,
          user: course360LaunchTenantUserDto(userList[i]),
        }));
      }),

    removeOrgMember: adminProcedure
      .input(z.object({ orgId: z.number(), userId: z.number() }))
      .mutation(async ({ input }) => {
        await removeOrgMember(input.orgId, input.userId);
        return { success: true };
      }),

    updateOrgMemberRole: adminProcedure
      .input(z.object({
        orgId: z.number(),
        userId: z.number(),
        role: z.enum(["org_super_admin", "org_admin", "member", "user"]),
      }))
      .mutation(async ({ input }) => {
        await updateOrgMemberRole(input.orgId, input.userId, input.role as any);
        if (input.role === "org_admin" || input.role === "org_super_admin") {
          await grantTeachificSchoolAccess(input.userId);
        }
        return { success: true };
      }),

    addUserToOrg: adminProcedure
      .input(z.object({
        orgId: z.number(),
        userId: z.number(),
        role: z.enum(["org_super_admin", "org_admin", "user"]).default("user"),
      }))
      .mutation(async ({ input }) => {
        const existing = await getOrgMember(input.orgId, input.userId);
        if (existing) throw new TRPCError({ code: "CONFLICT", message: "User is already a member of this org" });
        await addOrgMember(input.orgId, input.userId, input.role as any);
        if (input.role === "org_admin" || input.role === "org_super_admin") await grantTeachificSchoolAccess(input.userId);
        return { success: true };
      }),
    addUserToOrgByEmail: adminProcedure
      .input(z.object({
        orgId: z.number(),
        email: z.string().email(),
        role: z.enum(["org_super_admin", "org_admin", "user"]).default("user"),
      }))
      .mutation(async ({ input }) => {
        const user = await getUserByEmail(input.email);
        if (!user) throw new TRPCError({ code: "NOT_FOUND", message: `No user found with email ${input.email}` });
        const existing = await getOrgMember(input.orgId, user.id);
        if (existing) throw new TRPCError({ code: "CONFLICT", message: "User is already a member of this org" });
        await addOrgMember(input.orgId, user.id, input.role as any);
        if (input.role === "org_admin" || input.role === "org_super_admin") await grantTeachificSchoolAccess(user.id);
        return { success: true, userId: user.id, name: user.name, email: user.email };
      }),
    searchUsers: adminProcedure
      .input(z.object({ query: z.string().min(1) }))
      .query(async ({ input }) => {
        return searchUsersByQuery(input.query, 10);
      }),
  }),

  // ─── QuizMaker Product ──────────────────────────────────────────────────────
  quizCreator: router({
    ...course360LaunchPaidToolsQuizLicenseProcedures,
    /** Get the current user's QuizMaker role */
    getMyRole: protectedProcedure.query(async ({ ctx }) => {
      const status = await getCourse360AppCapabilityStatus(ctx.user.id, "quiz_creator", "web");
      return { ...status.access, userId: ctx.user.id, role: status.access.tier, orgId: status.orgId, platformSupport: status.platformSupport, reason: status.reason };
    }),

    /** Admin: set a scoped manual role, retaining historical global fields. */
    setUserRole: adminProcedure
      .input(z.object({ userId: z.number(), role: z.enum(["none", "web", "desktop", "bundle"]) }))
      .mutation(async ({ input, ctx }) => {
        const scope = await requireCourse360AppOrganization(ctx.user.id);
        if (!scope.platformSupport) throw new TRPCError({ code: "FORBIDDEN" });
        await setCourse360PaymentManualRole({ orgId: scope.orgId, userId: input.userId, product: "quiz_creator", tier: input.role, actorId: ctx.user.id, source: "platform-admin", reason: "Explicit authenticated administrator grant", expiresAt: null });
        return { success: true };
      }),

    /** Admin: list all users with their QuizMaker role */
    listUsersWithRole: adminProcedure.query(async () => {
      const allUsers = await getAllUsers();
      return allUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        quizCreatorAccess: u.quizCreatorAccess ?? "none",
      }));
    }),
  }),

  // ── Support ───────────────────────────────────────────────────────────────
  support: router({
    /** Public: submit a support ticket — no auth required */
    submitTicket: publicProcedure
      .input(
        z.object({
          name: z.string().min(1).max(128),
          email: z.string().email().max(255),
          subject: z.string().min(1).max(255),
          category: z.enum(["general", "billing", "technical", "account", "other"]).default("general"),
          message: z.string().min(10).max(5000),
        })
      )
      .mutation(async ({ input, ctx }) => {
        await createSupportTicket({
          ...input,
          userId: ctx.user?.id,
        });
        const categoryLabels: Record<string, string> = {
          general: "General",
          billing: "Billing",
          technical: "Technical",
          account: "Account",
          other: "Other",
        };
        const safeMessage = input.message.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const html = `
          <h2 style="color:#0f172a">New Support Ticket</h2>
          <table style="border-collapse:collapse;width:100%;max-width:600px;font-family:sans-serif">
            <tr><td style="padding:8px 12px;font-weight:bold;background:#f3f4f6;width:120px">From</td><td style="padding:8px 12px">${input.name} &lt;${input.email}&gt;</td></tr>
            <tr><td style="padding:8px 12px;font-weight:bold;background:#f3f4f6">Category</td><td style="padding:8px 12px">${categoryLabels[input.category] ?? input.category}</td></tr>
            <tr><td style="padding:8px 12px;font-weight:bold;background:#f3f4f6">Subject</td><td style="padding:8px 12px">${input.subject}</td></tr>
            <tr><td style="padding:8px 12px;font-weight:bold;background:#f3f4f6;vertical-align:top">Message</td><td style="padding:8px 12px;white-space:pre-wrap">${safeMessage}</td></tr>
            ${ctx.user ? `<tr><td style="padding:8px 12px;font-weight:bold;background:#f3f4f6">User ID</td><td style="padding:8px 12px">${ctx.user.id}</td></tr>` : ""}
          </table>
          <p style="color:#6b7280;font-size:12px;margin-top:16px">Submitted via the Course360™ support form.</p>
        `;
        await sendEmail({
          to: "support@course360.app",
          subject: `[Support] ${input.subject}`,
          html,
          replyTo: input.email,
        });
        return { success: true };
      }),

    /** Admin: list all tickets */
    listTickets: adminProcedure
      .input(
        z.object({
          status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
          limit: z.number().int().min(1).max(200).default(50),
          offset: z.number().int().min(0).default(0),
        })
      )
      .query(async ({ input }) => {
        return getSupportTickets(input);
      }),

    /** Admin: update ticket status */
    updateTicketStatus: adminProcedure
      .input(
        z.object({
          id: z.number().int(),
          status: z.enum(["open", "in_progress", "resolved", "closed"]),
          staffNotes: z.string().max(2000).optional(),
        })
      )
      .mutation(async ({ input }) => {
        await updateSupportTicketStatus(input.id, input.status, input.staffNotes);
        return { success: true };
      }),
  }),
});
export type AppRouter = typeof appRouter;
