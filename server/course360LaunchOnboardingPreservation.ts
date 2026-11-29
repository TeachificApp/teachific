import { restoreCourse360LaunchContinuationSource } from "./course360LaunchContinuationPreservation";
import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { createHash } from "node:crypto";
/** Strict inverse for launch-onboarding repairs only. Compose BEFORE existing
 * copy/trademark inverses; all original baseline/hash assertions remain intact. */
export const COURSE360_LAUNCH_ONBOARDING_INVERSES = [
  {
    "path": "server/stripeWebhookRoutes.ts",
    "baselineSha256": "281ae609d1547f5e8e94a04386e138b448a4b3399700c36d84fa4262136952eb",
    "repairedSha256": "5c1a3a4e29a2745b127f1119358c1d0f5465333d132d13391faf673bfa346cb4",
    "edits": [
      {
        "start": 638,
        "end": 813,
        "before": "import { accountSetupHtml, courseEnrollmentHtml, trialActivatedHtml } from \"./emailTemplates\";\n",
        "after": "import { courseEnrollmentHtml } from \"./emailTemplates\";\nimport { course360LaunchOnboardingPending, deliverCourse360LaunchOnboarding } from \"./lib/course360LaunchOnboarding\";\n"
      },
      {
        "start": 19222,
        "end": 19507,
        "before": "",
        "after": "      if (existingFulfillment.status !== \"completed\" || existingFulfillment.stripeSubscriptionId !== subscriptionId || !existingFulfillment.orgId || !existingFulfillment.userId)\n        throw new Error(\"Standalone signup fulfillment requires exact committed identity reconciliation\");\n"
      },
      {
        "start": 19883,
        "end": 19883,
        "before": "    let setupToken: string | null = null;\n",
        "after": ""
      },
      {
        "start": 19900,
        "end": 19900,
        "before": "      setupToken = randomBytes(32).toString(\"hex\");\n",
        "after": ""
      },
      {
        "start": 20221,
        "end": 20221,
        "before": "        resetToken: setupToken,\n        resetTokenExpiry: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),\n",
        "after": ""
      },
      {
        "start": 22409,
        "end": 22453,
        "before": "",
        "after": "      rawStripeStatus: subscription.status,\n"
      },
      {
        "start": 23663,
        "end": 23734,
        "before": "      errorMessage: null,\n",
        "after": "      errorMessage: course360LaunchOnboardingPending(existingAccount),\n"
      },
      {
        "start": 23867,
        "end": 23891,
        "before": "      setupToken,\n",
        "after": "      setupToken: null,\n"
      },
      {
        "start": 24781,
        "end": 24874,
        "before": "  if (!result.duplicate) {\n    const accountUrl = result.setupToken\n      ? `${getCourse360PlatformAppUrl()}/reset-password?token=${result.setupToken}`\n      : `${getCourse360PlatformAppUrl()}/login`;\n    await sendEmail({\n      to: email,\n      subject: result.setupToken ? \"Set up your Course360\u2122 account\" : \"Your Course360\u2122 school is ready\",\n      html: result.setupToken\n        ? accountSetupHtml(result.userName ?? requestedName, accountUrl, result.plan ?? plan)\n        : trialActivatedHtml(result.userName ?? requestedName, accountUrl, result.plan ?? plan),\n    }).catch((error: unknown) => {\n      console.error(\"[Stripe Webhook] Course360 account setup email failed:\", error instanceof Error ? error.message : error);\n    });\n  }\n",
        "after": "  // Durable delivery is attempted only after the outer verified Inbox transaction commits.\n\n"
      },
      {
        "start": 77129,
        "end": 77182,
        "before": "",
        "after": "      await deliverCourse360LaunchOnboarding(event);\n"
      }
    ]
  },
  {
    "path": "server/stripeRouter.ts",
    "baselineSha256": "037b1acccb75ff9d01449197d61fc5b23c5ced6296fa10d5dc15b25278734e57",
    "repairedSha256": "07d96c40b1f0ea244aba97446f0246c8448207f559282a274b8fec508fd18d60",
    "edits": [
      {
        "start": 1673,
        "end": 1962,
        "before": "",
        "after": "import { isCourse360LaunchOnboardingConfigured } from \"./lib/course360CrossToolOnboardingReadiness\";\nimport { getCourse360PaymentBootstrapStatus } from \"./lib/course360PaymentBootstrap\";\nimport { getCourse360LaunchOnboardingSchoolReadiness } from \"./lib/course360LaunchOnboardingCatalog\";\n"
      },
      {
        "start": 10394,
        "end": 10498,
        "before": "",
        "after": "  getSchoolSignupReadiness: publicProcedure.query(() => getCourse360LaunchOnboardingSchoolReadiness()),\n"
      },
      {
        "start": 10608,
        "end": 11286,
        "before": "",
        "after": "    const onboardingReady = isCourse360LaunchOnboardingConfigured();\n    const schoolCatalogReady = [\"starter\", \"builder\", \"pro\"].every(plan => [\"monthly\", \"annual\"].every(interval => /^price_[A-Za-z0-9_]+$/.test(STRIPE_PRICE_IDS[`${plan}_${interval}`] ?? \"\")));\n    const bootstrapReady = getCourse360PaymentBootstrapStatus().state === \"ready\";\n    // Existing inline school sales consume ready/publishableKey. Do not disable\n    // that separate journey because a platform-signup dependency is unavailable.\n    const ready = readiness.ready && course360PaymentLedgerReady();\n    const schoolSignupConfigured = ready && bootstrapReady && schoolCatalogReady && onboardingReady;\n"
      },
      {
        "start": 11299,
        "end": 11389,
        "before": "      ready: readiness.ready && course360PaymentLedgerReady(),\n",
        "after": "      ready, schoolSignupConfigured, onboardingReady, schoolCatalogReady, bootstrapReady,\n"
      },
      {
        "start": 11473,
        "end": 11501,
        "before": "      publishableKey: readiness.ready && course360PaymentLedgerReady()\n",
        "after": "      publishableKey: ready\n"
      },
      {
        "start": 12776,
        "end": 13297,
        "before": "",
        "after": "      if (!isCourse360LaunchOnboardingConfigured()) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School account setup email is not configured. Please retry after support restores onboarding delivery.\" });\n      const signupReadiness = await getCourse360LaunchOnboardingSchoolReadiness();\n      if (!signupReadiness.ready) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: signupReadiness.reason ?? \"School signup is not ready. Please retry after support restores the payment configuration.\" });\n"
      },
      {
        "start": 14718,
        "end": 14808,
        "before": "      return { url: session.url };\n",
        "after": "      return { url: session.url, billingDisclosure: session.course360BillingDisclosure };\n"
      },
      {
        "start": 22630,
        "end": 22722,
        "before": "        return { url: session.url };\n",
        "after": "        return { url: session.url, billingDisclosure: session.course360BillingDisclosure };\n"
      }
    ]
  },
  {
    "path": "server/sendgrid.ts",
    "baselineSha256": "4661da7b50b5c5a3b91731c5b25fcdaf991b421f4230779b56d8e9ff61422e83",
    "repairedSha256": "8c6fa56f4b7826f304d872daf1c0a8d54a9627e96b3715b31c482774854672cd",
    "edits": [
      {
        "start": 2691,
        "end": 2764,
        "before": "    console.error(\"[SendGrid] Send failed:\", err?.response?.body ?? err);\n",
        "after": "    console.error(\"[SendGrid] Send failed; provider details withheld.\");\n"
      },
      {
        "start": 3354,
        "end": 3464,
        "before": "      console.error(\"[SendGrid] Failed to decrypt org key, falling back to platform key:\", e);\n",
        "after": "      console.error(\"[SendGrid] Failed to decrypt org key, falling back to platform key; details withheld.\");\n"
      }
    ]
  },
  {
    "path": "server/emailTemplates.ts",
    "baselineSha256": "e7dd5b7cc72c9e724a867dd23f40dc8bd70a0beedcdf85051b625a62d87f771c",
    "repairedSha256": "ba075bc22d27457243acff1b5150e598e79b877d538ac1f96ab133b851b77d68",
    "edits": [
      {
        "start": 7456,
        "end": 7583,
        "before": "export function accountSetupHtml(name: string, setupUrl: string, plan: string): string {\n",
        "after": "export function accountSetupHtml(name: string, setupUrl: string, plan: string, options: { hasTrial?: boolean } = {}): string {\n"
      },
      {
        "start": 7677,
        "end": 7860,
        "before": "    <h2 style=\"margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;\">Your Course360\u2122 trial is ready</h2>\n",
        "after": "    <h2 style=\"margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;\">${options.hasTrial === false ? \"Your Course360\u2122 school is ready\" : \"Your Course360\u2122 trial is ready\"}</h2>\n"
      },
      {
        "start": 7976,
        "end": 8274,
        "before": "    <p style=\"margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;\">Your 14-day ${planName} plan trial is active. Set a password to finish creating your Course360\u2122 account and start building your school.</p>\n",
        "after": "    <p style=\"margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;\">${options.hasTrial === false ? `Your ${planName} plan checkout is complete.` : `Your 14-day ${planName} plan trial is active.`} Set a password to finish creating your Course360\u2122 account and start building your school.</p>\n"
      },
      {
        "start": 8324,
        "end": 8707,
        "before": "    ${infoBox(\"A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends. This setup link expires in <strong>7 days</strong>.\")}\n",
        "after": "    ${infoBox(options.hasTrial === false ? \"Your billing schedule is shown in your Stripe checkout and billing page. This setup link expires in <strong>7 days</strong>.\" : \"A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends. This setup link expires in <strong>7 days</strong>.\")}\n"
      },
      {
        "start": 8980,
        "end": 9128,
        "before": "    preheader: \"Set a password to access your Course360\u2122 trial.\",\n",
        "after": "    preheader: options.hasTrial === false ? \"Set a password to access your Course360\u2122 school.\" : \"Set a password to access your Course360\u2122 trial.\",\n"
      },
      {
        "start": 9403,
        "end": 9558,
        "before": "export function trialActivatedHtml(name: string, signInUrl: string, plan: string): string {\n",
        "after": "export function trialActivatedHtml(name: string, signInUrl: string, plan: string, options: { hasTrial?: boolean; requiresClaim?: boolean } = {}): string {\n"
      },
      {
        "start": 9886,
        "end": 10434,
        "before": "    <p style=\"margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;\">Your 14-day ${planName} plan trial is active. We connected the new school to your existing Course360\u2122 account\u2014sign in to begin setting it up.</p>\n",
        "after": "    <p style=\"margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;\">${options.hasTrial === false ? `Your ${planName} plan checkout is complete.` : `Your 14-day ${planName} plan trial is active.`} ${options.requiresClaim ? \"Sign in to your existing Course360\u2122 account, verify your email if needed, and explicitly accept the pending paid-school claim on the account setup page. Your existing password and selected school are unchanged.\" : \"We connected the new school to your existing Course360\u2122 account\u2014sign in to begin setting it up.\"}</p>\n"
      },
      {
        "start": 10487,
        "end": 10766,
        "before": "    ${infoBox(\"A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends.\")}\n",
        "after": "    ${infoBox(options.hasTrial === false ? \"Your billing schedule is shown in your Stripe checkout and billing page.\" : \"A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends.\")}\n"
      }
    ]
  },
  {
    "path": "server/lib/course360PaymentLedger.ts",
    "baselineSha256": "7a8969f7a8f23b63061be52810f5a52a6e079a81e383a1bbf79ee12fcb261c56",
    "repairedSha256": "5ce285b50442b6297323083a935268ec5268c1cb97749fa2e79843836f2afdb0",
    "edits": [
      {
        "start": 837,
        "end": 974,
        "before": "",
        "after": "import { course360LaunchCheckoutBillingDisclosure, type Course360LaunchBillingDisclosure } from \"./course360LaunchOnboardingDisclosure\";\n"
      },
      {
        "start": 9805,
        "end": 10015,
        "before": "export async function createCourse360PaymentCheckout(input: Course360PaymentCheckoutInput, stripe: Stripe): Promise<Stripe.Checkout.Session> {\n",
        "after": "export async function createCourse360PaymentCheckout(input: Course360PaymentCheckoutInput, stripe: Stripe): Promise<Stripe.Checkout.Session & { course360BillingDisclosure: Course360LaunchBillingDisclosure }> {\n"
      },
      {
        "start": 11680,
        "end": 11804,
        "before": "  return session;\n",
        "after": "  return Object.assign(session, { course360BillingDisclosure: course360LaunchCheckoutBillingDisclosure(record, session) });\n"
      },
      {
        "start": 16658,
        "end": 16702,
        "before": "",
        "after": "      rawStripeStatus: subscription.status,\n"
      },
      {
        "start": 27451,
        "end": 27862,
        "before": "    await db.update(orgSubscriptions).set({ ...(plan ? { plan } : {}), status, ...getOrgSubscriptionPeriodDates(subscription), ...getOrgSubscriptionTrialDates(subscription), cancelAtPeriodEnd: subscription.cancel_at_period_end }).where(and(eq(orgSubscriptions.id, stored.id), eq(orgSubscriptions.orgId, orgId), eq(orgSubscriptions.stripeSubscriptionId, subscription.id)));\n",
        "after": "    await db.update(orgSubscriptions).set({ ...(plan ? { plan } : {}), status, rawStripeStatus: subscription.status, ...getOrgSubscriptionPeriodDates(subscription), ...getOrgSubscriptionTrialDates(subscription), cancelAtPeriodEnd: subscription.cancel_at_period_end }).where(and(eq(orgSubscriptions.id, stored.id), eq(orgSubscriptions.orgId, orgId), eq(orgSubscriptions.stripeSubscriptionId, subscription.id)));\n"
      }
    ]
  },
  {
    "path": "server/lib/course360CrossToolFulfillment.ts",
    "baselineSha256": "4f4463afff392aef7ed9a475548ad2077b264f1820f8ffc4333e57df07be92e5",
    "repairedSha256": "353ac01cd04356894f6c52c67589a4697649452b07be3ae49501a07a71202bf5",
    "edits": [
      {
        "start": 0,
        "end": 42,
        "before": "import { randomBytes, randomUUID } from \"node:crypto\";\n",
        "after": "import { randomUUID } from \"node:crypto\";\n"
      },
      {
        "start": 1219,
        "end": 1333,
        "before": "import { sendEmail } from \"../sendgrid\";\nimport { accountSetupHtml, trialActivatedHtml } from \"../emailTemplates\";\nimport { getCourse360PlatformAppUrl } from \"../../shared/brands\";\n",
        "after": "import { course360LaunchOnboardingPending, deliverCourse360LaunchOnboarding } from \"./course360LaunchOnboarding\";\n"
      },
      {
        "start": 6984,
        "end": 6984,
        "before": "  let setupToken: string | null = null;\n",
        "after": ""
      },
      {
        "start": 6999,
        "end": 6999,
        "before": "    setupToken = randomBytes(32).toString(\"hex\");\n",
        "after": ""
      },
      {
        "start": 7272,
        "end": 7272,
        "before": "        resetToken: setupToken,\n        resetTokenExpiry: new Date(Date.now() + 7 * 86400000),\n",
        "after": ""
      },
      {
        "start": 9050,
        "end": 9114,
        "before": "      errorMessage: existing\n        ? \"cross_tool_email_pending:existing\"\n        : \"cross_tool_email_pending:new\",\n",
        "after": "      errorMessage: course360LaunchOnboardingPending(existing),\n"
      },
      {
        "start": 9176,
        "end": 9263,
        "before": "    notify: { email, name: user.name || spec.metadata.signup_name, setupToken },\n",
        "after": "    notify: { email, name: user.name || spec.metadata.signup_name, setupToken: null },\n"
      },
      {
        "start": 20531,
        "end": 20689,
        "before": "  const object: any = event.data.object;\n  if (\n    !event.type.startsWith(\"checkout.session.\") ||\n    object.metadata?.type !== COURSE360_CROSS_TOOL_FAMILY\n  )\n    return;\n  const db = await getCourse360PaymentDb();\n  const [marker] = await db\n    .select()\n    .from(platformTrialSignupFulfillments)\n    .where(\n      eq(platformTrialSignupFulfillments.stripeCheckoutSessionId, object.id)\n    )\n    .limit(1);\n  if (\n    !marker?.errorMessage?.startsWith(\"cross_tool_email_pending:\") ||\n    marker.status !== \"completed\"\n  )\n    return;\n  const [record] = await db\n    .select()\n    .from(checkouts)\n    .where(eq(checkouts.sessionId, object.id))\n    .limit(1);\n  const [user] = await db\n    .select()\n    .from(users)\n    .where(eq(users.id, marker.userId!))\n    .limit(1);\n  if (!record || record.state !== \"completed\" || !user?.email)\n    throw new Error(\"Package onboarding committed identity unavailable\");\n  const spec = packageSpec(record);\n  if (\n    user.email.trim().toLowerCase() !== spec.spec.metadata.signup_email ||\n    marker.stripeSubscriptionId !== record.subscriptionId\n  )\n    throw new Error(\"Package onboarding identity mismatch\");\n  // Existing accounts only get login/claim instructions; their reset/password state is never exposed or changed.\n  const setupToken =\n    marker.errorMessage === \"cross_tool_email_pending:new\"\n      ? user.resetToken\n      : null;\n  const url = setupToken\n    ? `${getCourse360PlatformAppUrl()}/reset-password?token=${setupToken}`\n    : `${getCourse360PlatformAppUrl()}/login`;\n  const sent = await sendEmail({\n    to: user.email,\n    subject: setupToken\n      ? \"Set up your Course360\u2122 account\"\n      : \"Your Course360\u2122 school is ready\",\n    html: setupToken\n      ? accountSetupHtml(user.name ?? \"\", url, record.selection)\n      : trialActivatedHtml(user.name ?? \"\", url, record.selection),\n  });\n  if (!sent)\n    throw new Error(\n      \"Package onboarding delivery must retry; paid grant is safely committed\"\n    );\n  await db\n    .update(platformTrialSignupFulfillments)\n    .set({ errorMessage: null })\n    .where(eq(platformTrialSignupFulfillments.id, marker.id));\n",
        "after": "  if ((event.data.object as Stripe.Checkout.Session).metadata?.type !== COURSE360_CROSS_TOOL_FAMILY) return;\n  await deliverCourse360LaunchOnboarding(event);\n"
      }
    ]
  },
  {
    "path": "server/lib/course360CrossToolOnboardingReadiness.ts",
    "baselineSha256": "1ba4fa67601b26dce72139bb2d99b4d377051da249f8400c885ea74120da7ca8",
    "repairedSha256": "e284c61d2222341c67d6261300503d7389d22c04cdf06b62bfbcad37e9812d8e",
    "edits": [
      {
        "start": 241,
        "end": 344,
        "before": "export function isCourse360CrossToolOnboardingConfigured(env: NodeJS.ProcessEnv = process.env): boolean {\n",
        "after": "export function isCourse360LaunchOnboardingConfigured(env: NodeJS.ProcessEnv = process.env): boolean {\n"
      },
      {
        "start": 529,
        "end": 730,
        "before": "",
        "after": "\n/** Retained package API, shared with standalone signup; configuration is not delivery certification. */\nexport const isCourse360CrossToolOnboardingConfigured = isCourse360LaunchOnboardingConfigured;\n"
      }
    ]
  },
  {
    "path": "server/lib/course360CrossToolCatalog.ts",
    "baselineSha256": "d1b7784f392e398fe54d975b2855dcb343bdbab9abaa6532f5bda3602eb5cb21",
    "repairedSha256": "3b0af2d34ab8ba4996596055438cdbc28e673da11165fa0ee86af34a6534e188",
    "edits": [
      {
        "start": 335,
        "end": 444,
        "before": "import { course360PaymentLedgerReady } from \"./course360PaymentLedger\";\n",
        "after": "import { course360PaymentLedgerReady, getCourse360PaymentVerifiedIdentity } from \"./course360PaymentLedger\";\n"
      },
      {
        "start": 3317,
        "end": 3413,
        "before": "  const fingerprint = JSON.stringify(ids);\n",
        "after": "  const fingerprint = JSON.stringify({ ids, identity: getCourse360PaymentVerifiedIdentity() });\n"
      }
    ]
  },
  {
    "path": "server/lib/funnel360Scope.ts",
    "baselineSha256": "e34c349b7353f40c3e64a14f78faab9b2b6a2531acd98e41e2b063a07aea5255",
    "repairedSha256": "63bc7c8035126079ef51c5cb07308d60ecdeb58cd20e86183e566f1612df8539",
    "edits": [
      {
        "start": 230,
        "end": 321,
        "before": "import { getEffectiveSubscriptionPlan } from \"../../shared/subscriptionEntitlement\";\n",
        "after": "import { getEffectiveSchoolSubscriptionPlan } from \"../../shared/subscriptionEntitlement\";\n"
      },
      {
        "start": 1223,
        "end": 1314,
        "before": "    if (![\"pro\", \"enterprise\"].includes(getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status)))\n",
        "after": "    if (![\"pro\", \"enterprise\"].includes(getEffectiveSchoolSubscriptionPlan(subscription)))\n"
      }
    ]
  },
  {
    "path": "server/lib/courseVisibilityEntitlement.ts",
    "baselineSha256": "05ba5a713d2e2defb82184d46305d4a2741f60c8693e87f578e815a63856e464",
    "repairedSha256": "a8a5908453e9e9cf74b0cea419253ad234a28fbcaa689b2a3f5a27ffbdb86115",
    "edits": [
      {
        "start": 0,
        "end": 148,
        "before": "import { getEffectiveSubscriptionPlan, hasUsableSubscriptionStatus } from \"../../shared/subscriptionEntitlement\";\n",
        "after": "import { getEffectiveSubscriptionPlan, hasUsableSubscriptionStatus, type Course360SchoolSubscription } from \"../../shared/subscriptionEntitlement\";\n"
      },
      {
        "start": 550,
        "end": 623,
        "before": "",
        "after": "  subscription?: Course360SchoolSubscription | null,\n  now = new Date(),\n"
      },
      {
        "start": 694,
        "end": 798,
        "before": "  return getLimits(getEffectiveSubscriptionPlan(plan, status)).hiddenPrivateCourses;\n",
        "after": "  return getLimits(getEffectiveSubscriptionPlan(plan, status, subscription, now)).hiddenPrivateCourses;\n"
      }
    ]
  },
  {
    "path": "shared/subscriptionEntitlement.ts",
    "baselineSha256": "4034b56da9bb1165976c48f6aec9f0ae9c966e45bf4673be4c37d55451cacc67",
    "repairedSha256": "d053463aa6489e04b989ef801c24262de747e6831fedce16ad724ba413d80788",
    "edits": [
      {
        "start": 125,
        "end": 224,
        "before": "/** A paid organization retains plan entitlements only while Stripe reports it as active or trialing. */\n",
        "after": "/** Status-only compatibility predicate; never sufficient for a provider-backed paid operation. */\n"
      },
      {
        "start": 402,
        "end": 2765,
        "before": "/** Converts a persisted plan to the entitlement tier that feature gates may use. */\n",
        "after": "export type Course360SchoolSubscription = {\n  plan?: string | null; status?: string | null; rawStripeStatus?: string | null;\n  stripeSubscriptionId?: string | null; assignedByUserId?: number | null;\n  currentPeriodEnd?: Date | string | number | null; trialEndsAt?: Date | string | number | null;\n  cancelAtPeriodEnd?: boolean | null;\n};\nfunction future(value: Date | string | number | null | undefined, now: Date): boolean {\n  if (value == null) return false;\n  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();\n  return Number.isFinite(time) && time > now.getTime();\n}\n\n/** Exact-school paid capability decision. Does not gate login, claims, billing or recovery.\n * Reviewed administrator assignments retain their existing optional expiry; Free\n * remains Free, never a fabricated paid grant. Unknown paid provenance fails closed.\n */\nexport function hasUsableSchoolSubscription(subscription: Course360SchoolSubscription | null | undefined, now = new Date()): boolean {\n  if (!subscription || !Number.isFinite(now.getTime()) || !hasUsableSubscriptionStatus(subscription.status)\n    || (subscription.rawStripeStatus && !hasUsableSubscriptionStatus(subscription.rawStripeStatus))) return false;\n  const status = subscription.rawStripeStatus || subscription.status;\n  if (status === \"trialing\") return future(subscription.trialEndsAt, now)\n    && (subscription.currentPeriodEnd == null || future(subscription.currentPeriodEnd, now));\n  if (subscription.stripeSubscriptionId) return future(subscription.currentPeriodEnd, now);\n  if (subscription.assignedByUserId && subscription.status === \"active\")\n    return subscription.currentPeriodEnd == null || future(subscription.currentPeriodEnd, now);\n  return subscription.plan === \"free\"; // Retained legacy Free policy, no paid features.\n}\nexport function getEffectiveSchoolSubscriptionPlan(subscription: Course360SchoolSubscription | null | undefined, now = new Date()): PlanTier {\n  return hasUsableSchoolSubscription(subscription, now)\n    ? getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status) : \"free\";\n}\n\n/** Converts a persisted plan to the entitlement tier that feature gates may use.\n * Pass the full saved subscription as the third argument at paid operation boundaries.\n * Two-argument compatibility is retained for existing callers pending integration.\n */\n"
      },
      {
        "start": 2883,
        "end": 2956,
        "before": "",
        "after": "  subscription?: Course360SchoolSubscription | null,\n  now = new Date(),\n"
      },
      {
        "start": 2970,
        "end": 3066,
        "before": "",
        "after": "  if (subscription !== undefined) return getEffectiveSchoolSubscriptionPlan(subscription, now);\n"
      }
    ]
  }
] as const;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export function restoreCourse360LaunchOnboardingSource(path: string, source: string): string {
 try { source=restoreCourse360LaunchContinuationSource(path,source); } catch { throw new Error(`Unexpected onboarding source bytes: ${path}`); }
  const entry = COURSE360_LAUNCH_ONBOARDING_INVERSES.find(item => item.path === path);
  if (!entry) return source;
  if (hash(source) === entry.baselineSha256) return source;
  try { source = restoreCourse360LaunchRepairIntegrationSource(path, source); } catch { throw new Error(`Unexpected onboarding source bytes: ${path}`); }
  if (hash(source) !== entry.repairedSha256) throw new Error(`Unexpected onboarding source bytes: ${path}`);
  let restored = source;
  for (const edit of [...entry.edits].reverse()) {
    if (restored.slice(edit.start, edit.end) !== edit.after) throw new Error(`Onboarding inverse mismatch: ${path}`);
    restored = restored.slice(0, edit.start) + edit.before + restored.slice(edit.end);
  }
  if (hash(restored) !== entry.baselineSha256) throw new Error(`Onboarding baseline hash mismatch: ${path}`);
  return restored;
}
