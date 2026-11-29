/**
 * Stripe Webhook Handler
 * Handles subscription lifecycle events from Stripe.
 * MUST be registered BEFORE express.json() middleware.
 */
import express from "express";
import type Stripe from "stripe";
import { ENV } from "./_core/env";
import { getStripe, PLAN_LIMITS, type PlanTier } from "./stripePlans";
import { upsertOrgSubscription, createEnrollment, getEnrollment } from "./lmsDb";
import { getUserByEmail, getOrCreateUserByEmail, getDb as getBaseDb } from "./db";
import { sendEmail } from "./sendgrid";
import { buildOrgAdminNewPurchaseEmail, sendEmailViaOrg, buildFunnelPurchaseConfirmationEmail } from "./_core/email";
import { courseEnrollmentHtml } from "./emailTemplates";
import { course360LaunchOnboardingPending, deliverCourse360LaunchOnboarding } from "./lib/course360LaunchOnboarding";
import { course360LaunchContinuationLockIdentities } from "./lib/course360LaunchContinuationIdentityWriters";
import { getCourseById } from "./lmsDb";
import { teachificPayDisputes, teachificPayCharges, organizations, users, digitalBundlePurchases, digitalBundleItems, digitalPurchases, membershipSubscriptions, orgMembers, orgInvoices, orgPaymentSettings, digitalProducts, digitalBundles, membershipPlans, blueprintPendingInstalls, blueprintReferralLinks, blueprintCommissions, lmsEnrollments, coupons, couponRedemptions, physicalProducts, physicalProductOrders, orgSubscriptions, platformTrialSignupFulfillments, userActiveOrg } from "../drizzle/schema";
import { eq, and, inArray, sql } from "drizzle-orm";
import { notifyOwner } from "./_core/notification";
import { fulfillOrderBumpPurchase } from "./lib/orderBumpCheckout";
import { sendPurchaseConfirmationEmail } from "./routers/downloadsRouter";
import { getOrgBaseUrl } from "./lib/orgUrl";
import { getCourse360PlatformAppUrl } from "../shared/brands";
import { fulfillBookvaultOrder } from "./lib/fulfillBookvaultOrder";
import { fulfillPrintfulOrder } from "./lib/fulfillPrintfulOrder";
import { fulfillPrintifyOrder } from "./lib/fulfillPrintifyOrder";
import { emitEmailWorkflowEvent } from "./lib/emailWorkflowEngine";
import { generateUniqueOrgSlug } from "../shared/slugUtils";
import { randomBytes, randomUUID } from "node:crypto";
import { getOrgSubscriptionTrialDates, getOrgSubscriptionPeriodDates, isOrgPlatformSubscription } from "./lib/orgSubscriptionTrialDates";
import { normalizeCourse360StripeStatus, invoiceSubscriptionId, stripeObjectId, isCourse360StripeEvent, assertCourse360PlatformEventBinding, currentCourse360EnrollmentStatus, projectCourse360AppSubscription } from "./lib/course360WebhookLifecycle";

import { currentCourse360PaymentTransaction, getCourse360PaymentDb, processCourse360PaymentVerifiedEvent, completeCourse360PaymentSchoolCheckout, withCourse360PaymentAppCheckout, withCourse360PaymentSignupCompletion, persistCourse360PaymentOwnerClaim, upsertCourse360PaymentPlatformState, dispatchCourse360PaymentHostedPlatformEvent } from "./lib/course360PaymentLedger";
import { dispatchCourse360CrossToolVerifiedEvent, deliverCourse360CrossToolOnboarding } from "./lib/course360CrossToolFulfillment";
async function getDb() { return currentCourse360PaymentTransaction() ?? getBaseDb(); }

export function getOrgAdminPurchaseDashboardUrl(org: {
  slug: string;
  customDomain?: string | null;
  domainVerificationStatus?: string | null;
}): string {
  return `${getOrgBaseUrl(org.slug, org.customDomain, org.domainVerificationStatus)}/admin?tab=enrollments`;
}

export function getPlatformDisputeDashboardUrl(): string {
  return `${getCourse360PlatformAppUrl()}/admin?tab=teachificpay&subtab=disputes`;
}

// ─── Invoice row helper ───────────────────────────────────────────────────────
async function createInvoiceRow(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, opts: {
  orgId: number;
  userId?: number | null;
  productType: "course" | "download" | "bundle" | "membership" | "manual";
  productId?: number | null;
  productTitle: string;
  buyerName?: string | null;
  buyerEmail?: string | null;
  amountPaid: number;
  currency?: string;
  stripePaymentIntentId?: string | null;
  stripeCheckoutSessionId?: string | null;
}): Promise<void> {
  try {
    const [settings] = await db
      .select({ invoicePrefix: orgPaymentSettings.invoicePrefix, nextInvoiceNumber: orgPaymentSettings.nextInvoiceNumber })
      .from(orgPaymentSettings)
      .where(eq(orgPaymentSettings.orgId, opts.orgId))
      .limit(1);
    const prefix = settings?.invoicePrefix?.trim() || "";
    const num = settings?.nextInvoiceNumber ?? 1;
    const invoiceNumber = prefix ? `${prefix}-${String(num).padStart(5, "0")}` : String(num).padStart(5, "0");
    db.update(orgPaymentSettings)
      .set({ nextInvoiceNumber: num + 1 })
      .where(eq(orgPaymentSettings.orgId, opts.orgId))
      .catch(() => {});
    await db.insert(orgInvoices).values({
      orgId: opts.orgId,
      userId: opts.userId ?? null,
      invoiceNumber,
      productType: opts.productType,
      productId: opts.productId ?? null,
      productTitle: opts.productTitle,
      buyerName: opts.buyerName ?? null,
      buyerEmail: opts.buyerEmail ?? null,
      amountPaid: String(opts.amountPaid.toFixed(2)),
      currency: (opts.currency ?? "usd").toLowerCase(),
      status: "paid",
      stripePaymentIntentId: opts.stripePaymentIntentId ?? null,
      stripeCheckoutSessionId: opts.stripeCheckoutSessionId ?? null,
      isManual: false,
    });
  } catch (e: any) {
    console.error("[Invoice] Failed to create invoice row:", e.message);
  }
}

/** Record a validated internal coupon once after Stripe confirms payment. */
async function recordCouponRedemption(session: Stripe.Checkout.Session): Promise<void> {
  const couponId = Number.parseInt(session.metadata?.internal_coupon_id ?? "", 10);
  const orgId = Number.parseInt(session.metadata?.org_id ?? "", 10);
  const contentId = Number.parseInt(session.metadata?.content_id ?? session.metadata?.product_id ?? "", 10);
  const contentType = session.metadata?.content_type ?? session.metadata?.type;
  if (!couponId || !orgId || !contentId || !contentType || !session.id) return;

  const db = await getDb();
  if (!db) return;
  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: couponRedemptions.id })
        .from(couponRedemptions)
        .where(eq(couponRedemptions.stripeCheckoutSessionId, session.id))
        .limit(1);
      if (existing) return;

      const [coupon] = await tx.select({ id: coupons.id, isActive: coupons.isActive })
        .from(coupons)
        .where(and(eq(coupons.id, couponId), eq(coupons.orgId, orgId)))
        .limit(1);
      if (!coupon?.isActive) return;

      await tx.insert(couponRedemptions).values({
        orgId,
        couponId,
        stripeCheckoutSessionId: session.id,
        userId: session.metadata?.user_id ? Number.parseInt(session.metadata.user_id, 10) : null,
        contentType,
        contentId,
      });
      await tx.update(coupons)
        .set({ usedCount: sql`${coupons.usedCount} + 1` })
        .where(and(eq(coupons.id, couponId), eq(coupons.orgId, orgId)));
    });
  } catch (error) {
    console.error("[Stripe Webhook] Failed to record coupon redemption", error);
  }
}

/**
 * Persist a completed native physical-product Checkout session and hand it to
 * exactly one configured fulfillment provider. Guest sessions are resolved to
 * a Course360 account by the Stripe-confirmed email only after checkout
 * succeeds, so shipping is never bypassed by a zero-dollar coupon.
 */
export async function fulfillNativePhysicalProductCheckout(session: Stripe.Checkout.Session): Promise<void> {
  if (session.mode !== "payment" || session.metadata?.type !== "physical_product") return;

  const productId = Number.parseInt(session.metadata.product_id ?? "", 10);
  const orgId = Number.parseInt(session.metadata.org_id ?? "", 10);
  const metadataUserId = Number.parseInt(session.metadata.user_id ?? "", 10);
  const buyerEmail = session.customer_details?.email ?? session.customer_email ?? session.metadata.customer_email ?? "";
  if (!productId || !orgId || !buyerEmail || !session.id) {
    throw new Error("Physical-product Checkout requires complete school-bound purchase data");
  }

  const db = await getDb();
  if (!db) throw new Error("Database unavailable during physical-product fulfillment");

  const [product] = await db.select().from(physicalProducts)
    .where(and(eq(physicalProducts.id, productId), eq(physicalProducts.orgId, orgId)))
    .limit(1);
  if (!product) {
    throw new Error("Physical-product purchase does not match its school");
  }

  let userId = Number.isInteger(metadataUserId) && metadataUserId > 0 ? metadataUserId : 0;
  if (!userId) {
    const resolved = await getOrCreateUserByEmail({
      email: buyerEmail,
      name: session.customer_details?.name ?? undefined,
    });
    userId = resolved.user.id;
  }

  const [existingOrder] = await db.select({ id: physicalProductOrders.id })
    .from(physicalProductOrders)
    .where(eq(physicalProductOrders.stripeCheckoutSessionId, session.id))
    .limit(1);

  let orderId = existingOrder?.id;
  if (!orderId) {
    const shippingDetails = (session as any).shipping_details ?? (session as any).collected_information?.shipping_details;
    const shippingAddress = shippingDetails?.address ?? null;
    const [result] = await db.insert(physicalProductOrders).values({
      userId,
      productId,
      pricingOptionId: Number.parseInt(session.metadata.pricing_option_id ?? "", 10) || null,
      amountPaid: (Number(session.amount_total ?? 0) / 100).toFixed(2),
      currency: (session.currency ?? product.currency ?? "usd").toLowerCase(),
      stripePaymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null,
      stripeCheckoutSessionId: session.id,
      shippingName: shippingDetails?.name ?? session.customer_details?.name ?? null,
      shippingLine1: shippingAddress?.line1 ?? null,
      shippingLine2: shippingAddress?.line2 ?? null,
      shippingCity: shippingAddress?.city ?? null,
      shippingState: shippingAddress?.state ?? null,
      shippingPostalCode: shippingAddress?.postal_code ?? null,
      shippingCountry: shippingAddress?.country ?? null,
      notes: `Stripe Checkout ${session.id}`,
    });
    orderId = (result as any).insertId as number;
  }

  if (!orderId) {
    throw new Error("Physical-product order persistence did not return an order identity");
  }

  const providerOptions = { customerEmail: buyerEmail };
  try {
    // A product should be linked to only one provider. Failed handoffs must
    // remain retryable through Stripe and existing organization-admin controls.
    let fulfillment: { submitted: boolean; reason?: string; error?: string } | undefined;
    if (product.bookvaultEnabled) {
      fulfillment = await fulfillBookvaultOrder(db, orderId, providerOptions);
    } else if (product.printfulEnabled) {
      fulfillment = await fulfillPrintfulOrder(db, orderId, providerOptions);
    } else if (product.printifyEnabled) {
      fulfillment = await fulfillPrintifyOrder(db, orderId, providerOptions);
    }
    if (fulfillment && !fulfillment.submitted && fulfillment.reason !== "already_submitted") {
      throw new Error(fulfillment.error || fulfillment.reason || "Physical-product provider handoff did not complete");
    }
  } catch (error) {
    console.error(`[Stripe Webhook] Physical-product fulfillment handoff failed for order ${orderId}:`, error);
    throw error;
  }
}

/** Send a new-purchase notification to all org_super_admin / org_admin members of an org. */
async function notifyOrgAdminsOfPurchase(orgId: number, opts: {
  buyerName: string;
  buyerEmail: string;
  productName: string;
  amountPaid: number;
  productType: string;
}): Promise<void> {
  try {
    const db = await getDb();
    if (!db) return;
    const ORG_ADMIN_ROLES = ["org_super_admin", "org_admin"] as const;
    const [orgRow] = await db.select({
      name: organizations.name,
      slug: organizations.slug,
      customDomain: organizations.customDomain,
      domainVerificationStatus: organizations.domainVerificationStatus,
    })
      .from(organizations).where(eq(organizations.id, orgId)).limit(1);
    if (!orgRow) return;
    const orgName = orgRow?.name ?? `School #${orgId}`;
    const adminMembers = await db
      .select({ email: users.email, name: users.name })
      .from(orgMembers)
      .innerJoin(users, eq(orgMembers.userId, users.id))
      .where(and(eq(orgMembers.orgId, orgId), inArray(orgMembers.role, ORG_ADMIN_ROLES)));
    const adminDashboardUrl = getOrgAdminPurchaseDashboardUrl(orgRow);
    const { subject, htmlBody, previewText } = buildOrgAdminNewPurchaseEmail({
      orgName,
      buyerName: opts.buyerName,
      buyerEmail: opts.buyerEmail,
      productName: opts.productName,
      amountPaid: opts.amountPaid,
      productType: opts.productType,
      adminDashboardUrl,
    });
    for (const admin of adminMembers) {
      if (admin.email) {
        await sendEmailViaOrg({
          to: { name: admin.name ?? admin.email, email: admin.email },
          subject,
          htmlBody,
          previewText,
        }, orgId).catch(() => {});
      }
    }
    console.log(`[Stripe Webhook] Notified ${adminMembers.length} org admin(s) of purchase for org ${orgId}`);
  } catch (e: any) {
    console.error(`[Stripe Webhook] Org admin notification failed:`, e.message);
  }
}

const router = express.Router();

const normalizeStripeStatus = normalizeCourse360StripeStatus;

/** Resolve lifecycle ownership from signed Stripe metadata, with a saved subscription fallback for webhook ordering/retry safety. */
async function resolveSubscriptionOrgId(subscription: Stripe.Subscription): Promise<number> {
  const metadataOrgId = Number(subscription.metadata?.org_id);
  if (Number.isSafeInteger(metadataOrgId) && metadataOrgId > 0) return metadataOrgId;
  const db = await getDb();
  if (!db) throw new Error("Database unavailable resolving subscription ownership");
  const [storedSubscription] = await db.select({ orgId: orgSubscriptions.orgId })
    .from(orgSubscriptions)
    .where(eq(orgSubscriptions.stripeSubscriptionId, subscription.id))
    .limit(1);
  return storedSubscription?.orgId ?? 0;
}

async function isCurrentOrgPlatformSubscription(orgId: number, subscription: Stripe.Subscription): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable checking current subscription ownership");
  const [stored] = await db.select({ stripeSubscriptionId: orgSubscriptions.stripeSubscriptionId })
    .from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
  return isOrgPlatformSubscription(subscription, stored?.stripeSubscriptionId);
}

/** Project only the freshly retrieved subscription; never trust event arrival order. */
async function reconcileCurrentSubscription(subscription: Stripe.Subscription): Promise<void> {
  if (subscription.metadata?.type === "course360_hosted_checkout_v1") {
    throw new Error("Hosted school subscription requires the account-bound hosted reconciliation adapter");
  }
  if (await projectCourse360AppSubscription(subscription)) return;
  const orgId = await resolveSubscriptionOrgId(subscription);
  const userId = Number(subscription.metadata?.user_id);
  const courseId = Number(subscription.metadata?.content_id);
  if (subscription.metadata?.content_type === "course") {
    if (!Number.isSafeInteger(orgId) || orgId <= 0 || !Number.isSafeInteger(userId) || userId <= 0 || !Number.isSafeInteger(courseId) || courseId <= 0) throw new Error("Course subscription requires school-bound ownership");
    const db = await getDb();
    if (!db) throw new Error("Database unavailable during course subscription reconciliation");
    await db.update(lmsEnrollments).set({ status: currentCourse360EnrollmentStatus(subscription.status) }).where(and(
      eq(lmsEnrollments.orgId, orgId), eq(lmsEnrollments.userId, userId),
      eq(lmsEnrollments.courseId, courseId), eq(lmsEnrollments.stripeSubscriptionId, subscription.id),
    ));
    return;
  }
  if (subscription.metadata?.type === "membership" || subscription.metadata?.membership_plan_id) {
    throw new Error("Recurring membership lifecycle requires a school-bound subscription ledger");
  }
  if (!orgId || !await isCurrentOrgPlatformSubscription(orgId, subscription)) return;
  let rawPlan = subscription.metadata?.plan;
  const priceId = subscription.items?.data?.[0]?.price?.id;
  if (priceId) {
    const price = await getStripe().prices.retrieve(priceId);
    rawPlan = price.metadata?.course360_tier ?? price.metadata?.teachific_tier ?? rawPlan;
  }
  const plan = rawPlan && ["free", "starter", "builder", "pro", "enterprise"].includes(rawPlan) ? rawPlan as PlanTier : undefined;
  await upsertCourse360PaymentPlatformState(orgId, subscription, plan);
}

/**
 * Creates a new owner account and school only after Stripe confirms the
 * card-backed platform trial Checkout session. The fulfillment marker makes
 * normal Stripe webhook retries safe: one completed session can never create a
 * second organization or send a second setup invitation.
 */
export async function fulfillPlatformTrialSignup(session: Stripe.Checkout.Session): Promise<void> {
  if (session.mode !== "subscription" || session.metadata?.type !== "platform_trial_signup") return;

  const sessionId = session.id;
  const subscriptionId = stripeObjectId(session.subscription);
  const customerId = stripeObjectId(session.customer);
  const rawPlan = session.metadata?.plan;
  const email = (session.customer_details?.email ?? session.customer_email ?? session.metadata?.signup_email ?? "").trim().toLowerCase();
  const requestedName = (session.metadata?.signup_name ?? session.customer_details?.name ?? "").trim();
  const blueprintInstallToken = session.metadata?.blueprint_install_token?.trim() || null;

  if (!sessionId || !subscriptionId || !customerId || !email || !["starter", "builder", "pro"].includes(rawPlan ?? "")) {
    throw new Error("Platform trial signup fulfillment requires complete Checkout ownership data");
  }
  const plan = rawPlan as "starter" | "builder" | "pro";

  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  if (!["active", "trialing"].includes(subscription.status)) throw new Error("Platform signup subscription is not currently usable");
  if (stripeObjectId(subscription.customer) !== customerId) throw new Error("Platform signup customer binding mismatch");
  const db = await getDb();
  if (!db) throw new Error("Database unavailable during platform trial signup fulfillment");

  const result: (
    | { duplicate: true; setupToken: null }
    | {
        duplicate: false;
        setupToken: string | null;
        userId: number;
        orgId: number;
        userName: string | null;
        plan: "starter" | "builder" | "pro";
      }
  ) = await withCourse360PaymentSignupCompletion(session, subscription, async () => {
    const tx = await getCourse360PaymentDb();
    const [existingFulfillment] = await tx.select()
      .from(platformTrialSignupFulfillments)
      .where(eq(platformTrialSignupFulfillments.stripeCheckoutSessionId, sessionId))
      .limit(1);
    if (existingFulfillment) {
      if (existingFulfillment.status !== "completed" || existingFulfillment.stripeSubscriptionId !== subscriptionId || !existingFulfillment.orgId || !existingFulfillment.userId)
        throw new Error("Standalone signup fulfillment requires exact committed identity reconciliation");
      return { duplicate: true as const, setupToken: null };
    }

    await tx.insert(platformTrialSignupFulfillments).values({
      stripeCheckoutSessionId: sessionId,
      stripeSubscriptionId: subscriptionId,
      status: "processing",
    });

    let [user] = await tx.select().from(users).where(eq(users.email, email)).limit(1);
    const existingAccount = !!user;
    if (!user) {
      const newOpenId = `checkout_${randomUUID().replace(/-/g, "")}`;
      await tx.insert(users).values({
        openId: newOpenId,
        name: requestedName || email.split("@")[0],
        email,
        loginMethod: "email",
        role: "user",
        // Checkout confirms payment, not control of the email address.
        emailVerified: false,
        lastSignedIn: new Date(),
      });
      [user] = await tx.select().from(users).where(eq(users.openId, newOpenId)).limit(1);
    }
    if (!user) throw new Error("Could not create or resolve the checkout owner account");

    user = (await course360LaunchContinuationLockIdentities(tx, [user.id])).get(user.id)!;
    if (user.email?.trim().toLowerCase() !== email) throw new Error("Checkout owner identity changed; authenticated reconciliation required");

    const schoolOwnerName = (user.name || requestedName || email.split("@")[0]).trim();
    const orgName = `${schoolOwnerName}'s School`;
    const slug = await generateUniqueOrgSlug(orgName, async (candidate) => {
      const [match] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.slug, candidate))
        .limit(1);
      return !!match;
    });
    await tx.insert(organizations).values({
      name: orgName,
      slug,
      description: "Default workspace",
      ownerId: user.id,
      subdomainEnabled: true,
    });
    const [organization] = await tx.select().from(organizations).where(eq(organizations.slug, slug)).limit(1);
    if (!organization) throw new Error("Could not create the checkout organization");

    if (existingAccount) {
      await persistCourse360PaymentOwnerClaim(tx, { orgId: organization.id, userId: user.id, email, sessionId, subscriptionId });
    } else await tx.insert(orgMembers).values({
      orgId: organization.id,
      userId: user.id,
      role: "org_super_admin",
      memberSubRole: "basic_member",
    }).onDuplicateKeyUpdate({ set: { role: "org_super_admin", memberSubRole: "basic_member" } });
    if (!existingAccount && !["site_owner", "site_admin"].includes(user.role)) {
      await tx.update(users).set({ role: "org_super_admin" }).where(eq(users.id, user.id));
    }
    // An unauthenticated payer cannot switch an existing account's school.
    // Existing account holders access this additional school only after login.
    if (!existingAccount) {
      await tx.insert(userActiveOrg).values({ userId: user.id, orgId: organization.id })
        .onDuplicateKeyUpdate({ set: { orgId: organization.id } });
    }
    await tx.insert(orgSubscriptions).values({
      orgId: organization.id,
      plan,
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscriptionId,
      status: normalizeStripeStatus(subscription.status),
      rawStripeStatus: subscription.status,
      ...getOrgSubscriptionPeriodDates(subscription),
      ...getOrgSubscriptionTrialDates(subscription),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      starterTrialClaimed: true,
    });

    // Preserve existing pending Blueprint referral records across the new
    // checkout-first step. Actual Blueprint installation remains in its own
    // reviewed installation workflow and is never fabricated by billing code.
    if (blueprintInstallToken) {
      const [pendingInstall] = await tx.select().from(blueprintPendingInstalls)
        .where(and(
          eq(blueprintPendingInstalls.sessionToken, blueprintInstallToken),
          eq(blueprintPendingInstalls.status, "pending"),
        ))
        .limit(1);
      if (pendingInstall && pendingInstall.expiresAt >= new Date()) {
        await tx.update(blueprintPendingInstalls).set({
          status: "claimed",
          userId: user.id,
          orgId: organization.id,
          claimedAt: new Date(),
        }).where(eq(blueprintPendingInstalls.id, pendingInstall.id));
      }
    }

    await tx.update(platformTrialSignupFulfillments).set({
      userId: user.id,
      orgId: organization.id,
      status: "completed",
      errorMessage: course360LaunchOnboardingPending(existingAccount),
    }).where(eq(platformTrialSignupFulfillments.stripeCheckoutSessionId, sessionId));

    return {
      duplicate: false as const,
      setupToken: null,
      userId: user.id,
      orgId: organization.id,
      userName: user.name ?? requestedName,
      plan,
    };
  });

  if (!result.duplicate) {
    // Subscription lifecycle webhooks carry subscription metadata, not Checkout
    // metadata. Attach the new server-owned organization identifiers after the
    // organization exists so renewal, payment failure, and cancellation updates
    // remain scoped to this school.
    await stripe.subscriptions.update(subscriptionId, {
      metadata: {
        ...subscription.metadata,
        type: "platform_trial_signup",
        org_id: String(result.orgId),
        user_id: String(result.userId),
        plan: result.plan ?? plan,
      },
    }).catch((error: unknown) => {
      console.error("[Stripe Webhook] Failed to attach platform trial subscription metadata:", error instanceof Error ? error.message : error);
    });
  }

  // Durable delivery is attempted only after the outer verified Inbox transaction commits.

}
// Raw body parser for Stripe signature verification
router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const sig = req.headers["stripe-signature"];

    const signingSecret = process.env.COURSE360_STRIPE_WEBHOOK_SECRET?.trim() || ENV.stripeWebhookSecret;
    const platformKey = process.env.COURSE360_STRIPE_SECRET_KEY?.trim() || ENV.stripeSecretKey;
    let event: Stripe.Event;
    if (!signingSecret) {
      return res.status(500).json({ error: "Webhook secret not configured" });
    }
    if (typeof sig !== "string" || !sig) {
      return res.status(400).json({ error: "Missing stripe-signature header" });
    }
    if (!/^(sk|rk)_(test|live)_/.test(platformKey)) {
      return res.status(500).json({ error: "Webhook account/mode configuration unavailable" });
    }
    try {
      const verified = getStripe().webhooks.constructEvent(req.body, sig, signingSecret);
      if (!isCourse360StripeEvent(verified)) return res.status(400).json({ error: "Invalid Stripe event envelope" });
      event = verified;
      assertCourse360PlatformEventBinding(event, platformKey);
    } catch (err: unknown) {
      console.error("[Stripe Webhook] Authentication or binding failed:", err instanceof Error ? err.message : "Invalid event");
      return res.status(400).json({ error: "Invalid Stripe webhook signature or account/mode binding" });
    }

    console.log(`[Stripe Webhook] Event: ${event.type} (${event.id})`);

    try {
      const processEvent = async () => {
      // Optional parent-configured hook receives only the already verified platform account.
      // School own-account/Connect deliveries belong to the separate authenticated endpoint.
      if (await dispatchCourse360PaymentHostedPlatformEvent(event)) return;
      // Invocation-local authenticated current reads; never accept event snapshots or cross-event caches.
      const currentReads = new Map<string, Stripe.Subscription>();
      if (await dispatchCourse360CrossToolVerifiedEvent(event, getStripe(), currentReads)) return;
      switch (event.type) {
        case "checkout.session.async_payment_succeeded":
        case "checkout.session.completed": {
          const session = await getStripe().checkout.sessions.retrieve((event.data.object as Stripe.Checkout.Session).id);
          // Parent integrates hosted fulfillment only after verified endpoint/account binding.
          // Never mistake a school product subscription for a platform plan purchase.
          if (session.metadata?.type === "course360_hosted_checkout_v1") {
            throw new Error("Hosted school Checkout requires the account-bound hosted reconciliation adapter");
          }
          if (session.mode === "payment" && session.payment_status !== "paid"
            && !(session.payment_status === "no_payment_required" && session.amount_total === 0)) {
            throw new Error("One-time Checkout payment is not settled; retry after confirmed payment");
          }
          await recordCouponRedemption(session);

          // ── Checkout-first platform owner signup ────────────────────────────────
          if (session.mode === "subscription" && session.metadata?.type === "platform_trial_signup") {
            await fulfillPlatformTrialSignup(session);
            break;
          }

          // ── Native physical-product purchase ────────────────────────────────────────
          if (session.mode === "payment" && session.metadata?.type === "physical_product") {
            await fulfillNativePhysicalProductCheckout(session);
            break;
          }

          // ── Course purchase (one-time payment) ──────────────────────────────
          if (session.mode === "payment" && session.metadata?.type === "course_purchase") {
            const courseId = parseInt(session.metadata?.course_id ?? "0");
            const orgId = parseInt(session.metadata?.org_id ?? "0");
            const buyerEmail = session.customer_details?.email ?? session.metadata?.customer_email ?? "";
            const amountPaid = session.amount_total ? session.amount_total / 100 : 0;
            if (!courseId || !orgId || !buyerEmail) throw new Error("Course Checkout requires complete school-bound ownership");
            const purchasedCourse = await getCourseById(courseId);
            if (!purchasedCourse || purchasedCourse.orgId !== orgId) throw new Error("Course purchase does not match its school");
            if (courseId && orgId && buyerEmail) {
              try {
                const user = await getUserByEmail(buyerEmail);
                if (user) {
                  const existing = await getEnrollment(courseId, user.id);
                  if (!existing) {
                    await createEnrollment({ courseId, userId: user.id, orgId, amountPaid });
                    console.log(`[Stripe Webhook] User ${user.id} enrolled in course ${courseId}`);
                    const course = await getCourseById(courseId).catch(() => null);
                    const workflowPayload = {
                      courseId,
                      courseTitle: course?.title ?? null,
                      amountPaid,
                      currency: session.currency ?? "usd",
                      stripeCheckoutSessionId: session.id,
                    };
                    // The session key is durable across webhook retries; delivery is
                    // asynchronous so it cannot delay Stripe acknowledgement.
                    void emitEmailWorkflowEvent({
                      orgId,
                      eventType: "purchase_completed",
                      sourceType: "stripe_course_checkout",
                      sourceId: courseId,
                      idempotencyKey: `purchase_completed:${orgId}:${session.id}`,
                      recipientEmail: buyerEmail,
                      recipientName: user.name ?? null,
                      recipientUserId: user.id,
                      payload: workflowPayload,
                    }).catch(() => {});
                    void emitEmailWorkflowEvent({
                      orgId,
                      eventType: "course_enrolled",
                      sourceType: "course_enrollment",
                      sourceId: courseId,
                      idempotencyKey: `course_enrolled:${orgId}:${user.id}:${courseId}`,
                      recipientEmail: buyerEmail,
                      recipientName: user.name ?? null,
                      recipientUserId: user.id,
                      payload: workflowPayload,
                    }).catch(() => {});
                    // Resolve org base URL for org-scoped link
                    let courseOrgBase: string | null = null;
                    try {
                      const dbOrg = await getDb();
                      if (dbOrg) {
                        const [orgInfo] = await dbOrg.select({ slug: organizations.slug, customDomain: organizations.customDomain, domainVerificationStatus: organizations.domainVerificationStatus })
                          .from(organizations).where(eq(organizations.id, orgId)).limit(1);
                        if (orgInfo?.slug) courseOrgBase = getOrgBaseUrl(orgInfo.slug, orgInfo.customDomain, orgInfo.domainVerificationStatus);
                      }
                    } catch { /* suppress email when the organization domain cannot be resolved */ }
                    // Send buyer confirmation via org sender if available
                    if (courseOrgBase) {
                      const { subject: enrollSubj, htmlBody: enrollHtml, previewText: enrollPreview } =
                        buildFunnelPurchaseConfirmationEmail({
                          firstName: (user.name ?? "there").split(" ")[0],
                          productName: course?.title ?? "your course",
                          amountPaid,
                          loginUrl: `${courseOrgBase}/courses/${course?.slug ?? courseId}`,
                        });
                      await sendEmailViaOrg({
                        to: { name: user.name ?? user.email ?? "", email: user.email ?? "" },
                        subject: enrollSubj,
                        htmlBody: enrollHtml,
                        previewText: enrollPreview,
                      }, orgId).catch(() => {});
                    }
                    // Notify org admins via Teachific email (non-blocking)
                    notifyOrgAdminsOfPurchase(orgId, {
                      buyerName: user.name ?? buyerEmail,
                      buyerEmail,
                      productName: course?.title ?? `Course #${courseId}`,
                      amountPaid,
                      productType: "course",
                    }).catch(() => {});
                    // Dispatch Zapier new_order event (non-blocking)
                    import("./zapierRouter").then(({ dispatchZapierEvent }) => {
                      dispatchZapierEvent(orgId, "new_order", {
                        order_type: "course_purchase",
                        user_id: user.id,
                        user_email: buyerEmail,
                        user_name: user.name ?? "",
                        course_id: courseId,
                        course_title: course?.title ?? "",
                        amount: amountPaid,
                        currency: session.currency ?? "usd",
                        ordered_at: new Date().toISOString(),
                        stripe_session_id: session.id,
                      });
                    }).catch(() => {});
                  }
                  // Create invoice row (idempotent — only if new enrollment)
                  if (!existing) {
                    const db2inv = await getDb();
                    if (db2inv) {
                      const course = await getCourseById(courseId).catch(() => null);
                      createInvoiceRow(db2inv, {
                        orgId,
                        userId: user.id,
                        productType: "course",
                        productId: courseId,
                        productTitle: course?.title ?? `Course #${courseId}`,
                        buyerName: user.name ?? null,
                        buyerEmail: buyerEmail,
                        amountPaid,
                        currency: session.currency ?? "usd",
                        stripePaymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null,
                        stripeCheckoutSessionId: session.id,
                      }).catch(() => {});
                    }
                  }
                  // Fulfill order bump purchases even if the learner was already enrolled
                  const db2 = await getDb();
                  if (!db2) throw new Error("Database unavailable during required course order bump fulfillment");
                  if (db2) {
                    const meta = (session.metadata ?? {}) as Record<string, string>;
                    await fulfillOrderBumpPurchase(db2, meta, {
                      userId: user.id,
                      sessionId: session.id as string,
                      triggerOrderType: "course",
                    });
                  }
                } else {
                  throw new Error("Course fulfillment owner not yet available; retry required");
                }
              } catch (enrollErr: any) {
                console.error("[Stripe Webhook] Course enrollment failed:", enrollErr.message);
                throw enrollErr;
              }
            }
            break;
          }

          // ── Digital download purchase (one-time payment) ───────────────────────────
          if (session.mode === "payment" && session.metadata?.type === "digital_download") {
            const productId = parseInt(session.metadata?.product_id ?? "0");
            const userId = parseInt(session.metadata?.user_id ?? "0");
            const purchaseOrgId = Number(session.metadata?.org_id);
            if (!productId || !userId || !Number.isSafeInteger(purchaseOrgId) || purchaseOrgId <= 0) throw new Error("Download Checkout requires complete school-bound ownership");
            if (productId && userId) {
              try {
                const db = await getDb();
                if (!db) throw new Error("Database unavailable during required fulfillment");
                if (db) {
                  const [purchaseProduct] = await db.select({ id: digitalProducts.id }).from(digitalProducts)
                    .where(and(eq(digitalProducts.id, productId), eq(digitalProducts.orgId, purchaseOrgId))).limit(1);
                  if (!purchaseProduct) throw new Error("Download purchase does not match its school");
                  const [existing] = await db.select().from(digitalPurchases)
                    .where(and(eq(digitalPurchases.userId, userId), eq(digitalPurchases.productId, productId)))
                    .limit(1);
                  if (existing) {
                    console.log(`[Stripe Webhook] Digital download already purchased: user ${userId}, product ${productId}`);
                  } else {
                    await db.insert(digitalPurchases).values({
                      userId,
                      productId,
                      stripeCheckoutSessionId: session.id,
                    });
                    await notifyOwner({
                      title: "📦 New Digital Download Purchase",
                      content: `User ID ${userId} purchased digital product ID ${productId}. Amount: $${(((session.amount_total as number) ?? 0) / 100).toFixed(2)}.`,
                    }).catch(() => {});
                    await sendPurchaseConfirmationEmail(userId, productId).catch((e: any) =>
                      console.error("[Stripe Webhook] Digital download confirmation email failed:", e.message)
                    );
                    const [download] = await db.select({ title: digitalProducts.title, orgId: digitalProducts.orgId })
                      .from(digitalProducts).where(eq(digitalProducts.id, productId)).limit(1);
                    if (download?.orgId) {
                      const buyerEmail = session.customer_details?.email ?? session.customer_email ?? null;
                      if (buyerEmail) {
                        void emitEmailWorkflowEvent({
                          orgId: download.orgId,
                          eventType: "purchase_completed",
                          sourceType: "stripe_download_checkout",
                          sourceId: productId,
                          idempotencyKey: `purchase_completed:${download.orgId}:${session.id}`,
                          recipientEmail: buyerEmail,
                          recipientName: session.customer_details?.name ?? null,
                          recipientUserId: userId,
                          payload: {
                            productId,
                            productType: "download",
                            productTitle: download.title ?? null,
                            amountPaid: ((session.amount_total as number) ?? 0) / 100,
                            currency: session.currency ?? "usd",
                            stripeCheckoutSessionId: session.id,
                          },
                        }).catch(() => {});
                      }
                    }
                    console.log(`[Stripe Webhook] Digital download purchase recorded: user ${userId}, product ${productId}`);
                  }
                  // Create invoice row for download
                  if (!existing) {
                    const [dpRow] = await db.select({ title: digitalProducts.title, orgId: digitalProducts.orgId })
                      .from(digitalProducts).where(eq(digitalProducts.id, productId)).limit(1);
                    if (dpRow?.orgId) {
                      createInvoiceRow(db, {
                        orgId: dpRow.orgId,
                        userId,
                        productType: "download",
                        productId,
                        productTitle: dpRow.title ?? `Product #${productId}`,
                        buyerName: null,
                        buyerEmail: session.customer_details?.email ?? null,
                        amountPaid: session.amount_total ? session.amount_total / 100 : 0,
                        currency: session.currency ?? "usd",
                        stripePaymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null,
                        stripeCheckoutSessionId: session.id,
                      }).catch(() => {});
                    }
                  }
                  const meta = (session.metadata ?? {}) as Record<string, string>;
                  await fulfillOrderBumpPurchase(db, meta, {
                    userId,
                    sessionId: session.id,
                    triggerOrderType: "download",
                  });
                }
              } catch (e: any) {
                console.error("[Stripe Webhook] Digital download fulfillment failed:", e.message);
                throw e;
              }
            }
            break;
          }

          // ── Digital bundle purchase (one-time payment) ─────────────────────────────
          if (session.mode === "payment" && session.metadata?.type === "digital_bundle") {
            const bundleId = parseInt(session.metadata?.bundle_id ?? "0");
            const orgId2 = parseInt(session.metadata?.org_id ?? "0");
            const buyerEmail2 = session.customer_details?.email ?? session.metadata?.customer_email ?? "";
            if (!bundleId || !orgId2 || !buyerEmail2) throw new Error("Bundle Checkout requires complete school-bound ownership");
            if (bundleId && buyerEmail2) {
              try {
                const user = await getUserByEmail(buyerEmail2);
                if (!user) throw new Error("Fulfillment owner not yet available; retry required");
                if (user) {
                  const db = await getDb();
                  if (!db) throw new Error("Database unavailable during required fulfillment");
                  if (db) {
                    const [purchaseBundle] = await db.select({ id: digitalBundles.id }).from(digitalBundles)
                      .where(and(eq(digitalBundles.id, bundleId), eq(digitalBundles.orgId, orgId2))).limit(1);
                    if (!purchaseBundle) throw new Error("Bundle purchase does not match its school");
                    const existing = await db.select().from(digitalBundlePurchases)
                      .where(and(eq(digitalBundlePurchases.userId, user.id), eq(digitalBundlePurchases.bundleId, bundleId)))
                      .limit(1);
                    const items = await db.select().from(digitalBundleItems).where(eq(digitalBundleItems.bundleId, bundleId));
                      for (const item of items) {
                        const [child] = await db.select({ id: digitalProducts.id }).from(digitalProducts)
                          .where(and(eq(digitalProducts.id, item.productId), eq(digitalProducts.orgId, orgId2))).limit(1);
                        if (!child) throw new Error("Bundle child product does not match its school");
                        const hasAccess = await db.select().from(digitalPurchases)
                          .where(and(eq(digitalPurchases.userId, user.id), eq(digitalPurchases.productId, item.productId))).limit(1);
                        if (!hasAccess.length) {
                          await db.insert(digitalPurchases).values({ userId: user.id, productId: item.productId, stripeCheckoutSessionId: session.id });
                        }
                      }
                    if (!existing.length) {
                      // Completion marker follows required grants. Retries resume each missing child.
                      await db.insert(digitalBundlePurchases).values({ userId: user.id, bundleId, stripeCheckoutSessionId: session.id });
                      console.log(`[Stripe Webhook] User ${user.id} granted bundle ${bundleId} (${items.length} items)`);
                      // Send buyer confirmation via org sender
                      const bundleAmountPaid = session.amount_total ? session.amount_total / 100 : 0;
                      const [bundleOrg] = await db.select({
                        slug: organizations.slug,
                        customDomain: organizations.customDomain,
                        domainVerificationStatus: organizations.domainVerificationStatus,
                      }).from(organizations).where(eq(organizations.id, orgId2)).limit(1);
                      if (bundleOrg?.slug) {
                        const bundleLibraryUrl = `${getOrgBaseUrl(bundleOrg.slug, bundleOrg.customDomain, bundleOrg.domainVerificationStatus)}/my-library`;
                        const { subject: bundleSubj, htmlBody: bundleHtml, previewText: bundlePreview } =
                          buildFunnelPurchaseConfirmationEmail({
                            firstName: (user.name ?? user.email ?? "there").split(" ")[0],
                            productName: `Bundle #${bundleId}`,
                            amountPaid: bundleAmountPaid,
                            loginUrl: bundleLibraryUrl,
                          });
                        await sendEmailViaOrg({
                          to: { name: user.name ?? user.email ?? "", email: user.email ?? "" },
                          subject: bundleSubj,
                          htmlBody: bundleHtml,
                          previewText: bundlePreview,
                        }, orgId2).catch(() => {});
                      } else {
                        console.warn(`[Stripe Webhook] Skipped bundle confirmation email because organization ${orgId2} could not be resolved`);
                      }
                    // Notify org admins via Teachific email (non-blocking)
                    notifyOrgAdminsOfPurchase(orgId2, {
                      buyerName: user.name ?? buyerEmail2,
                      buyerEmail: buyerEmail2,
                      productName: `Bundle #${bundleId}`,
                      amountPaid: session.amount_total ? session.amount_total / 100 : 0,
                      productType: "bundle",
                    }).catch(() => {});
                    }
                    // Create invoice row for bundle
                    if (!existing.length) {
                      const [bundleRow] = await db.select({ title: digitalBundles.title })
                        .from(digitalBundles).where(eq(digitalBundles.id, bundleId)).limit(1);
                      createInvoiceRow(db, {
                        orgId: orgId2,
                        userId: user.id,
                        productType: "bundle",
                        productId: bundleId,
                        productTitle: bundleRow?.title ?? `Bundle #${bundleId}`,
                        buyerName: user.name ?? null,
                        buyerEmail: buyerEmail2,
                        amountPaid: session.amount_total ? session.amount_total / 100 : 0,
                        currency: session.currency ?? "usd",
                        stripePaymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null,
                        stripeCheckoutSessionId: session.id,
                      }).catch(() => {});
                    }
                    // Fulfill order bumps
                    const meta = (session.metadata ?? {}) as Record<string, string>;
                    await fulfillOrderBumpPurchase(db, meta, { userId: user.id, sessionId: session.id, triggerOrderType: "bundle" });
                  }
                }
              } catch (e: any) { console.error("[Stripe Webhook] Bundle fulfillment failed:", e.message); throw e; }
            }
            break;
          }

          // ── Membership subscription checkout ──────────────────────────────────────────
          if (session.mode === "subscription" && session.metadata?.type === "membership") {
            const membershipPlanId = parseInt(session.metadata?.membership_plan_id ?? "0");
            const orgId2 = parseInt(session.metadata?.org_id ?? "0");
            const buyerEmail2 = session.customer_details?.email ?? session.metadata?.customer_email ?? "";
            if (!membershipPlanId || !orgId2 || !buyerEmail2) throw new Error("Membership Checkout requires complete school-bound ownership");
            const membershipSubscriptionId = stripeObjectId(session.subscription);
            if (!membershipSubscriptionId) throw new Error("Recurring membership Checkout is missing its subscription");
            const currentMembership = await getStripe().subscriptions.retrieve(membershipSubscriptionId);
            const membershipEnd = getOrgSubscriptionPeriodDates(currentMembership).currentPeriodEnd;
            if (!["active", "trialing"].includes(currentMembership.status) || !membershipEnd) throw new Error("Membership subscription is not currently usable with a finite period");
            if (Number(currentMembership.metadata?.org_id) !== orgId2 || Number(currentMembership.metadata?.membership_plan_id) !== membershipPlanId) throw new Error("Membership subscription ownership mismatch");
            if (membershipPlanId && buyerEmail2) {
              try {
                const user = await getUserByEmail(buyerEmail2);
                if (!user) throw new Error("Fulfillment owner not yet available; retry required");
                if (user) {
                  const db = await getDb();
                  if (!db) throw new Error("Database unavailable during required fulfillment");
                  if (db) {
                    const [purchasedPlan] = await db.select({ id: membershipPlans.id }).from(membershipPlans)
                      .where(and(eq(membershipPlans.id, membershipPlanId), eq(membershipPlans.orgId, orgId2))).limit(1);
                    if (!purchasedPlan) throw new Error("Membership plan does not match its school");
                    const existing = await db.select().from(membershipSubscriptions)
                      .where(and(eq(membershipSubscriptions.orgId, orgId2), eq(membershipSubscriptions.userId, user.id), eq(membershipSubscriptions.planId, membershipPlanId)))
                      .limit(1);
                    if (!existing.length) {
                      await db.insert(membershipSubscriptions).values({
                        orgId: orgId2,
                        userId: user.id,
                        planId: membershipPlanId,
                        status: "active",
                        startDate: new Date(),
                        endDate: membershipEnd,
                      });
                      console.log(`[Stripe Webhook] User ${user.id} granted membership plan ${membershipPlanId}`);
                      // Create invoice row for membership
                      const [planRow] = await db.select({ name: membershipPlans.name, price: membershipPlans.price })
                        .from(membershipPlans).where(eq(membershipPlans.id, membershipPlanId)).limit(1);
                      createInvoiceRow(db, {
                        orgId: orgId2,
                        userId: user.id,
                        productType: "membership",
                        productId: membershipPlanId,
                        productTitle: planRow?.name ?? `Membership Plan #${membershipPlanId}`,
                        buyerName: user.name ?? null,
                        buyerEmail: buyerEmail2,
                        amountPaid: session.amount_total ? session.amount_total / 100 : Number(planRow?.price ?? 0),
                        currency: session.currency ?? "usd",
                        stripePaymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null,
                        stripeCheckoutSessionId: session.id,
                      }).catch(() => {});
                    }
                  }
                }
              } catch (e: any) { console.error("[Stripe Webhook] Membership fulfillment failed:", e.message); throw e; }
            }
            break;
          }

          // ── Studio / Creator / QuizMaker subscription checkout ──────────────────────
          const appProductType = session.metadata?.product_type;
          if (session.mode === "subscription" && (appProductType === "studio" || appProductType === "creator" || appProductType === "quiz_creator")) {
            const subscriptionId = stripeObjectId(session.subscription);
            if (!subscriptionId) throw new Error("App Checkout is missing its owned subscription");
            const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
            if (stripeObjectId(subscription.customer) !== stripeObjectId(session.customer)) throw new Error("App Checkout customer binding mismatch");
            await withCourse360PaymentAppCheckout(session, () => projectCourse360AppSubscription(subscription, session));
            break;
          }

          // ── Org subscription checkout ───────────────────────────────────────────────
          if (session.mode !== "subscription") break;

          const orgId = parseInt(session.metadata?.org_id ?? "0");
          const plan = (session.metadata?.plan ?? "starter") as PlanTier;
          const customerId = stripeObjectId(session.customer);
          const subscriptionId = stripeObjectId(session.subscription);
          if (!customerId || !subscriptionId) throw new Error("Organization Checkout is missing customer/subscription ownership");

          if (!orgId) {
            throw new Error("Organization Checkout is missing school ownership");
          }

          // Fetch subscription details
          const stripe = getStripe();
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);

          if (Number(subscription.metadata?.org_id) !== orgId || stripeObjectId(subscription.customer) !== customerId) throw new Error("Organization Checkout ownership mismatch");
          await completeCourse360PaymentSchoolCheckout(session, subscription);

          console.log(`[Stripe Webhook] Org ${orgId} upgraded to ${plan}`);
          break;
        }

        case "customer.subscription.created":
        case "customer.subscription.updated":
        case "customer.subscription.paused":
        case "customer.subscription.resumed":
        case "customer.subscription.deleted": {
          const snapshot = event.data.object as Stripe.Subscription;
          if (!stripeObjectId(snapshot)) throw new Error("Subscription event is missing identity");
          const subscription = await getStripe().subscriptions.retrieve(snapshot.id);
          await reconcileCurrentSubscription(subscription);
          break;
        }

        // ── Subscription renewal (invoice.paid) ───────────────────────────────
        case "invoice.paid": {
          const invoice = event.data.object as Stripe.Invoice;
          const subscriptionId = invoiceSubscriptionId(invoice);
          if (!subscriptionId) break;
          // Only process subscription renewals (billing_reason = subscription_cycle or subscription_update)
          const billingReason = (invoice as any).billing_reason as string;
          if (billingReason !== "subscription_cycle" && billingReason !== "subscription_update" && billingReason !== "subscription_create") break;

          const stripe = getStripe();
          const subscription = currentReads.get(subscriptionId) ?? await stripe.subscriptions.retrieve(subscriptionId);
          const currentInvoice = await stripe.invoices.retrieve(invoice.id);
          await reconcileCurrentSubscription(subscription);
          const orgId = await resolveSubscriptionOrgId(subscription);
          if (orgId && await isCurrentOrgPlatformSubscription(orgId, subscription)) {
            console.log(`[Stripe Webhook] Org ${orgId} reconciled from current subscription ${subscription.status}`);

            // ── Blueprint referral commission on first subscription payment ────────
            if (billingReason === "subscription_create" && currentInvoice.status === "paid" && subscription.status === "active") {
              try {
                const db2 = await getDb();
                if (!db2) throw new Error("Database unavailable during required commission persistence");
                if (db2) {
                  // Find the most recent claimed pending install for this org
                  const [pendingInstall] = await db2
                    .select()
                    .from(blueprintPendingInstalls)
                    .where(and(eq(blueprintPendingInstalls.orgId, orgId), eq(blueprintPendingInstalls.status, "completed")))
                    .limit(1);
                  if (pendingInstall?.referralLinkId) {
                    const [link] = await db2
                      .select()
                      .from(blueprintReferralLinks)
                      .where(and(eq(blueprintReferralLinks.id, pendingInstall.referralLinkId), eq(blueprintReferralLinks.isActive, true)))
                      .limit(1);
                    if (link) {
                      const amountCents = invoice.amount_paid ?? 0;
                      const commissionRate = parseFloat(String(link.commissionRate));
                      const commissionCents = Math.round(amountCents * commissionRate);
                      const currency = (invoice.currency ?? "usd").toUpperCase();
                      const paymentIntentId = stripeObjectId((currentInvoice as unknown as { payment_intent?: unknown }).payment_intent);
                      // Check idempotency — don't double-record
                      const [existingComm] = await db2
                        .select({ id: blueprintCommissions.id })
                        .from(blueprintCommissions)
                        .where(and(
                          eq(blueprintCommissions.referralLinkId, link.id),
                          eq(blueprintCommissions.subscriberOrgId, orgId),
                        ))
                        .limit(1);
                      if (!existingComm) {
                        await db2.insert(blueprintCommissions).values({
                          referralLinkId: link.id,
                          pendingInstallId: pendingInstall.id,
                          subscriberUserId: (parseInt(subscription.metadata?.user_id ?? "0") || pendingInstall.userId) ?? 0,
                          subscriberOrgId: orgId,
                          creatorOrgId: link.creatorOrgId,
                          subscriptionAmountCents: amountCents,
                          commissionAmountCents: commissionCents,
                          currency,
                          status: "pending",
                          stripePaymentIntentId: paymentIntentId,
                        });
                        // Increment totalConversions
                        await db2.update(blueprintReferralLinks)
                          .set({ totalConversions: sql`total_conversions + 1` })
                          .where(eq(blueprintReferralLinks.id, link.id));
                        console.log(`[Stripe Webhook] Blueprint referral commission recorded: ${commissionCents} cents for link ${link.id}, org ${orgId}`);
                      }
                    }
                  }
                }
              } catch (commErr: any) {
                console.error("[Stripe Webhook] Blueprint commission recording failed:", commErr.message);
                throw commErr;
              }
            }
          }
          break;
        }

        case "invoice.payment_failed": {
          const invoice = event.data.object as Stripe.Invoice;
          const subscriptionId = invoiceSubscriptionId(invoice);
          if (!subscriptionId) break;

          const stripe = getStripe();
          const subscription = currentReads.get(subscriptionId) ?? await stripe.subscriptions.retrieve(subscriptionId);
          // Re-read invoice outcome as well as subscription status: a delayed failure
          // must not suspend a recovered subscription or revive a canceled one.
          await stripe.invoices.retrieve(invoice.id);
          await reconcileCurrentSubscription(subscription);
          break;
        }

        // ── TeachificPay: log completed charges ──────────────────────────────
        case "charge.succeeded": {
          const snapshot = event.data.object as Stripe.Charge;
          const charge = await getStripe().charges.retrieve(snapshot.id);
          if (!charge.transfer_data?.destination) break; // Only log TeachificPay charges
          const db = await getDb();
          if (!db) throw new Error("Database unavailable during required webhook persistence");
          // Find org by Connect account ID
          const [org] = await db.select({ id: organizations.id })
            .from(organizations)
            .where(eq(organizations.stripeConnectAccountId as any, charge.transfer_data.destination as string))
            .limit(1);
          if (!org) break;
          const netAmount = charge.amount - (charge.application_fee_amount ?? 0);
          const currentChargeStatus = charge.amount_refunded > 0
            ? charge.amount_refunded >= charge.amount ? "refunded" : "partially_refunded"
            : charge.paid ? "succeeded" : "failed";
          await db.insert(teachificPayCharges).values({
            orgId: org.id,
            stripeChargeId: charge.id,
            stripePaymentIntentId: charge.payment_intent as string ?? null,
            amount: charge.amount,
            platformFee: charge.application_fee_amount ?? 0,
            netAmount,
            currency: charge.currency,
            status: currentChargeStatus,
            amountRefunded: charge.amount_refunded,
            learnerEmail: charge.billing_details?.email ?? null,
          }).onDuplicateKeyUpdate({ set: { status: currentChargeStatus, amountRefunded: charge.amount_refunded } });
          console.log(`[Stripe Webhook] Charge ${charge.id} logged for org ${org.id}`);
          break;
        }

        // ── TeachificPay: dispute opened ──────────────────────────────────────
        case "charge.dispute.created": {
          const snapshot = event.data.object as Stripe.Dispute;
          const dispute = await getStripe().disputes.retrieve(snapshot.id);
          const db = await getDb();
          if (!db) throw new Error("Database unavailable during required webhook persistence");
          // Find org by charge
          const [chargeRow] = await db.select()
            .from(teachificPayCharges)
            .where(eq(teachificPayCharges.stripeChargeId, dispute.charge as string))
            .limit(1);
          const orgId = chargeRow?.orgId ?? 0;
          if (!orgId) {
            throw new Error("Dispute charge prerequisite has not been persisted; retry required");
          }
          await db.insert(teachificPayDisputes).values({
            orgId,
            stripeDisputeId: dispute.id,
            stripeChargeId: dispute.charge as string,
            stripePaymentIntentId: dispute.payment_intent as string ?? null,
            amount: dispute.amount,
            currency: dispute.currency,
            status: dispute.status as any,
            reason: dispute.reason,
            evidenceDueBy: dispute.evidence_details?.due_by ? dispute.evidence_details.due_by * 1000 : null,
            courseId: chargeRow?.courseId ?? null,
            learnerId: chargeRow?.learnerId ?? null,
            learnerEmail: chargeRow?.learnerEmail ?? null,
            accessRevoked: false,
          }).onDuplicateKeyUpdate({ set: { status: dispute.status as any } });
          // Update charge status
          await db.update(teachificPayCharges)
            .set({ status: "refunded" })
            .where(eq(teachificPayCharges.stripeChargeId, dispute.charge as string));
          console.log(`[Stripe Webhook] Dispute ${dispute.id} opened for org ${orgId}`);

          // ── Fetch school name and platform owner email for rich notification ──
          const [disputeOrg] = await db.select({ name: organizations.name })
            .from(organizations).where(eq(organizations.id, orgId)).limit(1);
          const schoolName = disputeOrg?.name ?? `Org #${orgId}`;
          const [ownerRow] = await db.select({ email: users.email, name: users.name })
            .from(users).where(eq(users.openId, ENV.ownerOpenId)).limit(1);
          const ownerEmail = ownerRow?.email ?? null;

          const amountStr = `$${(dispute.amount / 100).toFixed(2)} ${dispute.currency.toUpperCase()}`;
          const reasonLabel = (dispute.reason ?? "unknown").replace(/_/g, " ");
          const dueDateStr = dispute.evidence_details?.due_by
            ? new Date(dispute.evidence_details.due_by * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
            : "Unknown";
          const adminDisputeUrl = getPlatformDisputeDashboardUrl();

          // In-app notification (always fires)
          await notifyOwner({
            title: "⚠️ New Chargeback Dispute",
            content: `${schoolName} has a new ${amountStr} dispute (${reasonLabel}). Evidence due: ${dueDateStr}. Review at ${adminDisputeUrl}`,
          }).catch(() => {});

          // Rich HTML email to platform owner
          if (ownerEmail) {
            const disputeEmailHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f5f5f5;margin:0;padding:0}
  .wrap{max-width:600px;margin:32px auto;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.1)}
  .hdr{background:#dc2626;padding:24px 32px}.hdr h1{color:#fff;margin:0;font-size:20px;font-weight:700}
  .hdr p{color:#fecaca;margin:4px 0 0;font-size:14px}
  .body{padding:32px}
  .alert{background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:16px 20px;margin-bottom:24px}
  .alert .amt{font-size:28px;font-weight:700;color:#dc2626}
  .alert .rsn{font-size:14px;color:#7f1d1d;margin-top:4px;text-transform:capitalize}
  table.det{width:100%;border-collapse:collapse;margin-bottom:24px}
  table.det td{padding:10px 0;border-bottom:1px solid #f3f4f6;font-size:14px;color:#374151}
  table.det td:first-child{font-weight:600;color:#111827;width:40%}
  .dl{background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:14px 20px;margin-bottom:24px}
  .dl strong{color:#92400e}
  .cta{display:inline-block;background:#0d9488;color:#fff;text-decoration:none;padding:12px 28px;border-radius:6px;font-weight:600;font-size:15px}
  .ftr{background:#f9fafb;padding:20px 32px;font-size:12px;color:#9ca3af;border-top:1px solid #e5e7eb}
</style></head>
<body><div class="wrap">
  <div class="hdr"><h1>⚠️ New Chargeback Dispute</h1><p>Action required — evidence submission deadline approaching</p></div>
  <div class="body">
    <div class="alert"><div class="amt">${amountStr}</div><div class="rsn">Reason: ${reasonLabel}</div></div>
    <table class="det">
      <tr><td>School</td><td>${schoolName}</td></tr>
      <tr><td>Learner</td><td>${chargeRow?.learnerEmail ?? "Unknown"}</td></tr>
      <tr><td>Dispute ID</td><td style="font-family:monospace;font-size:12px">${dispute.id}</td></tr>
      <tr><td>Charge ID</td><td style="font-family:monospace;font-size:12px">${dispute.charge as string}</td></tr>
      <tr><td>Status</td><td>${dispute.status}</td></tr>
    </table>
    <div class="dl"><strong>Evidence deadline: ${dueDateStr}</strong><br>
      <span style="font-size:13px;color:#78350f">Submit compelling evidence to Stripe before this date to contest the dispute.</span>
    </div>
    <a href="${adminDisputeUrl}" class="cta">Review Dispute in Admin Panel →</a>
  </div>
  <div class="ftr">Automated notification from Course360™. You are receiving this as the platform owner.</div>
</div></body></html>`;
            await sendEmail({
              to: ownerEmail,
              subject: `⚠️ New Dispute: ${amountStr} from ${schoolName} — Evidence Due ${dueDateStr}`,
              html: disputeEmailHtml,
            }).catch((err) => console.error("[Dispute Email] Failed to send:", err));
          }
          break;
        }

        // ── TeachificPay: dispute updated ─────────────────────────────────────
        case "charge.dispute.updated": {
          const snapshot = event.data.object as Stripe.Dispute;
          const dispute = await getStripe().disputes.retrieve(snapshot.id);
          const db = await getDb();
          if (!db) throw new Error("Database unavailable during required webhook persistence");
          await db.update(teachificPayDisputes)
            .set({
              status: dispute.status as any,
              evidenceDueBy: dispute.evidence_details?.due_by ? dispute.evidence_details.due_by * 1000 : null,
            })
            .where(eq(teachificPayDisputes.stripeDisputeId, dispute.id));
          console.log(`[Stripe Webhook] Dispute ${dispute.id} updated: ${dispute.status}`);
          break;
        }

        // ── TeachificPay: dispute closed (won or lost) ────────────────────────
        case "charge.dispute.closed": {
          const snapshot = event.data.object as Stripe.Dispute;
          const dispute = await getStripe().disputes.retrieve(snapshot.id);
          const db = await getDb();
          if (!db) throw new Error("Database unavailable during required webhook persistence");
          await db.update(teachificPayDisputes)
            .set({ status: dispute.status as any })
            .where(eq(teachificPayDisputes.stripeDisputeId, dispute.id));
          console.log(`[Stripe Webhook] Dispute ${dispute.id} closed: ${dispute.status}`);
          // Fetch school name and owner email for outcome notification
          const [closedDisputeRow] = await db.select({ orgId: teachificPayDisputes.orgId, learnerEmail: teachificPayDisputes.learnerEmail })
            .from(teachificPayDisputes).where(eq(teachificPayDisputes.stripeDisputeId, dispute.id)).limit(1);
          const closedOrgId = closedDisputeRow?.orgId ?? 0;
          let closedSchoolName = `Org #${closedOrgId}`;
          if (closedOrgId) {
            const [cOrg] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, closedOrgId)).limit(1);
            closedSchoolName = cOrg?.name ?? closedSchoolName;
          }
          const [closedOwner] = await db.select({ email: users.email }).from(users).where(eq(users.openId, ENV.ownerOpenId)).limit(1);
          const closedOwnerEmail = closedOwner?.email ?? null;
          const closedAmountStr = `$${(dispute.amount / 100).toFixed(2)} ${dispute.currency.toUpperCase()}`;
          const adminUrl2 = getPlatformDisputeDashboardUrl();

          if (dispute.status === "won") {
            await notifyOwner({
              title: "✅ Dispute Won",
              content: `The ${closedAmountStr} dispute from ${closedSchoolName} was resolved in your favor. Review at ${adminUrl2}`,
            }).catch(() => {});
            if (closedOwnerEmail) {
              await sendEmail({
                to: closedOwnerEmail,
                subject: `✅ Dispute Won: ${closedAmountStr} from ${closedSchoolName}`,
                html: `<div style="font-family:sans-serif;max-width:600px;margin:32px auto;padding:32px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px">
  <h2 style="color:#15803d;margin-top:0">✅ Dispute Resolved in Your Favor</h2>
  <p style="color:#166534">The <strong>${closedAmountStr}</strong> dispute from <strong>${closedSchoolName}</strong> has been <strong>won</strong>. The funds will remain in the connected account.</p>
  <p style="color:#166534">Learner: ${closedDisputeRow?.learnerEmail ?? "Unknown"}</p>
  <a href="${adminUrl2}" style="display:inline-block;background:#0d9488;color:#fff;text-decoration:none;padding:10px 24px;border-radius:6px;font-weight:600;margin-top:16px">View in Admin Panel →</a>
  <p style="font-size:12px;color:#6b7280;margin-top:24px">Course360™ automated notification</p>
</div>`,
              }).catch(() => {});
            }
          } else if (dispute.status === "lost") {
            await notifyOwner({
              title: "❌ Dispute Lost",
              content: `The ${closedAmountStr} dispute from ${closedSchoolName} was resolved against you. Funds returned to cardholder. Review at ${adminUrl2}`,
            }).catch(() => {});
            if (closedOwnerEmail) {
              await sendEmail({
                to: closedOwnerEmail,
                subject: `❌ Dispute Lost: ${closedAmountStr} from ${closedSchoolName}`,
                html: `<div style="font-family:sans-serif;max-width:600px;margin:32px auto;padding:32px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px">
  <h2 style="color:#dc2626;margin-top:0">❌ Dispute Resolved Against You</h2>
  <p style="color:#7f1d1d">The <strong>${closedAmountStr}</strong> dispute from <strong>${closedSchoolName}</strong> has been <strong>lost</strong>. The funds have been returned to the cardholder and a $15 dispute fee has been charged by Stripe.</p>
  <p style="color:#7f1d1d">Learner: ${closedDisputeRow?.learnerEmail ?? "Unknown"}</p>
  <a href="${adminUrl2}" style="display:inline-block;background:#0d9488;color:#fff;text-decoration:none;padding:10px 24px;border-radius:6px;font-weight:600;margin-top:16px">View in Admin Panel →</a>
  <p style="font-size:12px;color:#6b7280;margin-top:24px">Course360™ automated notification</p>
</div>`,
              }).catch(() => {});
            }
          }
          break;
        }

        // ── TeachificPay: charge refunded ─────────────────────────────────────
        case "charge.refunded": {
          const snapshot = event.data.object as Stripe.Charge;
          const charge = await getStripe().charges.retrieve(snapshot.id);
          const db = await getDb();
          if (!db) throw new Error("Database unavailable during required webhook persistence");
          const newStatus = charge.amount_refunded > 0
            ? charge.amount_refunded >= charge.amount ? "refunded" : "partially_refunded"
            : charge.paid ? "succeeded" : "failed";
          await db.update(teachificPayCharges)
            .set({ status: newStatus, amountRefunded: charge.amount_refunded })
            .where(eq(teachificPayCharges.stripeChargeId, charge.id));
          console.log(`[Stripe Webhook] Charge ${charge.id} refunded: ${charge.amount_refunded} cents`);
          break;
        }

        case "account.updated": {
          // Stripe Connect: sync account status when onboarding completes or capabilities change
          const account = event.data.object as Stripe.Account;
          const accountId = account.id;
          if (!accountId) break;
          const db = await getDb();
          if (!db) throw new Error("Database unavailable during required webhook persistence");
          const { organizations } = await import("../drizzle/schema");
          const { eq } = await import("drizzle-orm");
          // Determine new status
          const chargesEnabled = account.charges_enabled ?? false;
          const payoutsEnabled = account.payouts_enabled ?? false;
          const detailsSubmitted = account.details_submitted ?? false;
          let newStatus: string;
          if (chargesEnabled && payoutsEnabled) {
            newStatus = "active";
          } else if (detailsSubmitted) {
            newStatus = "pending";
          } else {
            newStatus = "incomplete";
          }
          // Update the org that has this Connect account
          await db
            .update(organizations)
            .set({ stripeConnectStatus: newStatus } as any)
            .where(eq((organizations as any).stripeConnectAccountId, accountId));
          console.log(`[Stripe Webhook] Connect account ${accountId} status updated to ${newStatus}`);
          break;
        }

        default:
          console.log(`[Stripe Webhook] Unhandled event type: ${event.type}`);
      }
      };
      // Platform-wide InnoDB lock also serializes historical school/app races across processes.
      // The old process-local promise lock is not a durability boundary.
      await processCourse360PaymentVerifiedEvent(event, "platform-account", processEvent);
      await deliverCourse360CrossToolOnboarding(event);
      await deliverCourse360LaunchOnboarding(event);
    } catch (err: any) {
      console.error("[Stripe Webhook] Processing error:", err.message);
      return res.status(500).json({ error: "Webhook processing failed" });
    }

    res.json({ received: true });
  }
);

export default router;
