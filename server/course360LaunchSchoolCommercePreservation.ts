import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { createHash } from "node:crypto";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export const course360LaunchSchoolCommercePreservation = [
  {
    "path": "server/_core/index.ts",
    "baselineSha256": "1d4056fd77aaf9b8974141e75e7d924bbafcf5ab10356f1c0fba4a8de5d15237",
    "repairedSha256": "d7b54f588405adebed6cf214f01ec2528fc1abe37fca7f821a0ce58eeaeee3bf",
    "edits": [
      {
        "start": 1909,
        "end": 2086,
        "before": "",
        "after": "import course360SchoolStripeWebhookRouter from \"../course360SchoolStripeWebhook\";\nimport { bootstrapCourse360LaunchSchoolCommerce } from \"../lib/course360LaunchSchoolCommerce\";\n"
      },
      {
        "start": 2731,
        "end": 2872,
        "before": "",
        "after": "  // Only local protected-key setup; school merchant endpoints are never provisioned on startup.\n  bootstrapCourse360LaunchSchoolCommerce();\n"
      },
      {
        "start": 8923,
        "end": 8970,
        "before": "",
        "after": "  app.use(course360SchoolStripeWebhookRouter);\n"
      }
    ]
  },
  {
    "path": "server/course360SchoolStripeWebhook.ts",
    "baselineSha256": "da490a4216f724098a82ac8e93934cbd9b429ea5bca1e25a01a4fdce35e380f2",
    "repairedSha256": "ba7535aa6ccbc20d5ac407c3888b94aca9aa2404d0c61a46940f3174b42eee47",
    "edits": [
      {
        "start": 699,
        "end": 799,
        "before": "",
        "after": "import { course360LaunchSchoolCommerceFinancialPolicy } from \"./lib/course360LaunchSchoolCommerce\";\n"
      },
      {
        "start": 1270,
        "end": 1404,
        "before": "",
        "after": "  \"charge.refunded\", \"refund.created\", \"refund.updated\", \"charge.dispute.created\", \"charge.dispute.updated\", \"charge.dispute.closed\",\n"
      },
      {
        "start": 3007,
        "end": 3472,
        "before": "",
        "after": "    if ([\"charge.refunded\", \"refund.created\", \"refund.updated\", \"charge.dispute.created\", \"charge.dispute.updated\", \"charge.dispute.closed\"].includes(event.type)) {\n      // Signature/account verified, but refund/dispute entitlement policy is not\n      // authorized. No mutation, subscription cancellation or inferred purchase adoption.\n      return res.status(200).json({ received: true, policy: course360LaunchSchoolCommerceFinancialPolicy(event.type) });\n    }\n"
      }
    ]
  },
  {
    "path": "server/lib/course360SchoolStripeGateway.ts",
    "baselineSha256": "66ebcba35e4c8546c5f35b083e25b461bd2ce9bb93bc04ed7b928f60d93383a5",
    "repairedSha256": "ba34fb318734e8a2db8a407472094960267a8bf340e0cb29d22a74f8b46dfd9e",
    "edits": [
      {
        "start": 316,
        "end": 415,
        "before": "",
        "after": "import { openCourse360LaunchSchoolCommerceSetting } from \"./course360LaunchSchoolCommerceGateway\";\n"
      },
      {
        "start": 3434,
        "end": 4169,
        "before": "",
        "after": "  const prior = await db.select().from(endpoints).where(and(eq(endpoints.orgId, input.orgId), eq(endpoints.gateway, input.gateway), eq(endpoints.accountId, input.accountId), eq(endpoints.livemode, Number(input.livemode)), eq(endpoints.active, 1)));\n  if (prior.length > 1) throw new Error(\"Ambiguous school endpoint requires owner-mediated recovery\");\n  if (prior.length === 1) {\n    if (open(prior[0].signingSecretCiphertext, prior[0], \"webhook\") !== input.signingSecret || input.gateway === \"own_gateway\" && open(prior[0].merchantKeyCiphertext, prior[0], \"merchant\") !== key) throw new Error(\"Endpoint or merchant rotation requires reviewed continuity; existing bindings were preserved\");\n    return { endpointId: prior[0].id };\n  }\n"
      },
      {
        "start": 6643,
        "end": 6752,
        "before": " * Missing registry is returned to the existing legacy resolver; ambiguous configuration never falls back.\n",
        "after": " * Missing registry fails new charges closed in the hosted caller; ambiguous configuration never falls back.\n"
      },
      {
        "start": 7501,
        "end": 7864,
        "before": "",
        "after": "  if (gateway === \"own_gateway\" && org.ownStripeSecretKeyEncrypted) {\n    const saved = openCourse360LaunchSchoolCommerceSetting(org.id, org.ownStripeSecretKeyEncrypted);\n    if (saved !== open(rows[0].merchantKeyCiphertext, rows[0], \"merchant\")) throw new Error(\"Selected own gateway changed; verify and register the selected merchant before new checkout\");\n  }\n"
      }
    ]
  },
  {
    "path": "server/lib/course360HostedCheckout.ts",
    "baselineSha256": "dacc86da308453bee71d3ebe44d939a1747de57495d067d6f2195fca7aa020de",
    "repairedSha256": "6c7f6130a0f8dbaee12ce824a56264205b491b1703c0966e0deba04705a650b2",
    "edits": [
      {
        "start": 497,
        "end": 596,
        "before": "",
        "after": "import { openCourse360LaunchSchoolCommerceSetting } from \"./course360LaunchSchoolCommerceGateway\";\n"
      },
      {
        "start": 3228,
        "end": 3828,
        "before": "",
        "after": "  // A raw legacy key is not evidence of a signed lifecycle endpoint. Never create\n  // a new charge until the exact school's protected registry is ready.\n  throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School payments need a verified protected merchant and signed endpoint. Ask the school owner to complete payment recovery.\" });\n}\n\n/** Explicit compatibility resolver only; new charges and historical reconciliation must use protected registry. */\nexport async function resolveCourse360LaunchSchoolCommerceLegacyGateway(org: any, platformSecretKey: string): Promise<HostedGateway> {\n"
      },
      {
        "start": 4065,
        "end": 4170,
        "before": "    const key = org.ownStripeSecretKeyEncrypted;\n",
        "after": "    const key = openCourse360LaunchSchoolCommerceSetting(org.id, org.ownStripeSecretKeyEncrypted ?? \"\");\n"
      }
    ]
  },
  {
    "path": "server/lib/course360HostedCheckoutReconciliation.ts",
    "baselineSha256": "c220b55eb2508ace825ee62de6502896c5d3a848f67500e1d0e627be584f8e5c",
    "repairedSha256": "81c24b6c914d7ebc5fe68a3b2907ef9be31071e044cbd4eeb2766c983e7cd1b4",
    "edits": [
      {
        "start": 11300,
        "end": 11802,
        "before": "      await db.insert(digitalOrders).values({ productId: purchase.contentId, priceId: purchase.pricingOptionId ?? content.primaryPriceId ?? 0, orgId: purchase.orgId, buyerEmail: user.email, buyerName: user.name, amount, currency: purchase.currency, status: \"paid\", paymentRef: purchase.stripePaymentIntentId ?? purchase.stripeSessionId ?? purchase.id, downloadToken: randomBytes(24).toString(\"hex\"), paidAt: new Date() });\n",
        "after": "      await db.insert(digitalOrders).values({ productId: purchase.contentId, priceId: purchase.pricingOptionId ?? content.primaryPriceId ?? 0, orgId: purchase.orgId, buyerEmail: user.email, buyerName: user.name, amount, currency: purchase.currency, status: \"paid\", paymentRef: purchase.stripePaymentIntentId ?? purchase.stripeSessionId ?? purchase.id, downloadToken: randomBytes(24).toString(\"hex\"), paidAt: new Date(), accessExpiresAt: periodEnd, maxDownloads: content.defaultMaxDownloads ?? null });\n"
      },
      {
        "start": 15874,
        "end": 16161,
        "before": "  const gateway = input.gateway ?? await resolveProtectedCourse360PurchaseGateway(db, purchase) ?? await resolveCourse360HostedGateway(org, ENV.stripeSecretKey, db);\n",
        "after": "  const gateway = input.gateway ?? await resolveProtectedCourse360PurchaseGateway(db, purchase);\n  if (!gateway) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Original school payment account needs owner-mediated recovery; no merchant inference or replacement charge.\" });\n"
      },
      {
        "start": 20828,
        "end": 21031,
        "before": "",
        "after": "    if (!recurring && [\"course\", \"download\"].includes(purchase.contentType)) {\n      periodEnd = course360LaunchSchoolCommerceOneTimeCutoff(currentContent, purchase.contentType, locked.createdAt);\n    }\n"
      },
      {
        "start": 23207,
        "end": 23995,
        "before": "",
        "after": "\n/** Reservation timestamp anchors configured duration; replay never extends access. */\nexport function course360LaunchSchoolCommerceOneTimeCutoff(content: any, family: string, reservedAt: any): Date | null {\n  const days = family === \"download\" ? content.defaultAccessDays : content.accessDurationDays;\n  if (days == null || days === 0) return null;\n  const anchor = new Date(reservedAt).getTime();\n  if (!Number.isSafeInteger(days) || days < 0 || !Number.isFinite(anchor)) throw new Error(\"Configured purchase duration requires a finite reservation timestamp\");\n  const end = anchor + days * 86400000;\n  if (!Number.isSafeInteger(end) || end > Date.UTC(2038, 0, 19, 3, 14, 7)) throw new Error(\"Configured purchase duration exceeds supported finite boundary\");\n  return new Date(end);\n}\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsCheckoutRouter.ts",
    "baselineSha256": "5f800818849fca0d796578471e62ae0fe5c56a32b749f1d701b47832471bfed0",
    "repairedSha256": "c875a16107841eedc9fa50edbb2a7186cedf9f466187f18ad1c6f67c279cc011",
    "edits": [
      {
        "start": 1498,
        "end": 1518,
        "before": "",
        "after": "  orgSubscriptions,\n"
      },
      {
        "start": 2374,
        "end": 2515,
        "before": "",
        "after": "import { assertCourse360LaunchSchoolCommerceHost, requireCourse360LaunchSchoolCommerceLearner } from \"../lib/course360LaunchSchoolCommerce\";\n"
      },
      {
        "start": 17414,
        "end": 17495,
        "before": "",
        "after": "      await assertCourse360LaunchSchoolCommerceHost(db, ctx.req, content.orgId);\n"
      },
      {
        "start": 24063,
        "end": 25403,
        "before": "",
        "after": "  /** Retained checkout-first guest UI must not establish a global identity from\n   * name/email. Until its durable payment-to-proof adapter is integrated, give\n   * actionable recovery without setting a cookie, verifying email or attaching accounts.\n   */\n  course360LaunchSchoolCommerceGuestCheckout: publicProcedure\n    .input(z.object({ courseSlug: z.string().min(1), name: z.string().min(1), email: z.string().email(), pricingOptionId: z.number().int().positive().optional(), orderBumpId: z.number().int().positive().optional(), promoCode: z.string().optional(), origin: z.string() }))\n    .mutation(async ({ input, ctx }) => {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School checkout is temporarily unavailable.\" });\n      const content = await resolveContentBySlug(db, \"course\", input.courseSlug);\n      if (!content?.isAvailable) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Course not available.\" });\n      await assertCourse360LaunchSchoolCommerceHost(db, ctx.req, content.orgId);\n      throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Guest checkout needs a secure payment-to-email-proof recovery link. No account or payment has been created. You can sign in to purchase, or contact the school owner for checkout-first assistance.\" });\n    }),\n"
      },
      {
        "start": 25818,
        "end": 25897,
        "before": "",
        "after": "      affiliateCode: z.string().max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),\n"
      },
      {
        "start": 26821,
        "end": 26902,
        "before": "",
        "after": "      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, content.orgId);\n"
      },
      {
        "start": 32461,
        "end": 32815,
        "before": "",
        "after": "      const [schoolPlan] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, content.orgId)).limit(1);\n      const { PLAN_LIMITS } = await import(\"../stripePlans\");\n      const feePercent = gateway.gateway === \"connect\" ? (PLAN_LIMITS[schoolPlan?.plan as keyof typeof PLAN_LIMITS] ?? PLAN_LIMITS.free).teachificPayFeePercent : 0;\n"
      },
      {
        "start": 33108,
        "end": 33223,
        "before": "      let commonMeta: Record<string, string> = {};\n",
        "after": "      let commonMeta: Record<string, string> = input.affiliateCode ? { affiliate_code: input.affiliateCode } : {};\n"
      },
      {
        "start": 40676,
        "end": 40984,
        "before": "          ? { subscription_data: { trial_period_days: effectiveTrialDays, metadata: subscriptionMeta } }\n          : { subscription_data: { metadata: subscriptionMeta } };\n",
        "after": "          ? { subscription_data: { trial_period_days: effectiveTrialDays, metadata: subscriptionMeta, ...(feePercent > 0 ? { application_fee_percent: feePercent } : {}) } }\n          : { subscription_data: { metadata: subscriptionMeta, ...(feePercent > 0 ? { application_fee_percent: feePercent } : {}) } };\n"
      },
      {
        "start": 41551,
        "end": 41774,
        "before": "",
        "after": "          ...(feePercent > 0 ? { payment_intent_data: { application_fee_amount: Math.round(lineItems.reduce((sum, item) => sum + (item.price_data?.unit_amount ?? 0) * (item.quantity ?? 1), 0) * feePercent / 100) } } : {}),\n"
      },
      {
        "start": 43484,
        "end": 43565,
        "before": "",
        "after": "      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, content.orgId);\n"
      },
      {
        "start": 44283,
        "end": 44557,
        "before": "      const gateway = await resolveProtectedCourse360PurchaseGateway(db, savedPurchases[0]) ?? await resolveCourse360HostedGateway(organization, ENV.stripeSecretKey, db);\n",
        "after": "      const gateway = await resolveProtectedCourse360PurchaseGateway(db, savedPurchases[0]);\n      if (!gateway) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"The original payment account needs owner-mediated recovery. No replacement charge was created.\" });\n"
      }
    ]
  },
  {
    "path": "server/routers/downloadsRouter.ts",
    "baselineSha256": "3d41d2bb53ae06f5e34000ea2e4f5ddb507e9c07ac72950a6815cf64dab90516",
    "repairedSha256": "a5d0dcd0aecc6b64af3c9531a2cec2c3be4ba1f0445c89e65aa9abd3eb7f16ec",
    "edits": [
      {
        "start": 1202,
        "end": 1546,
        "before": "",
        "after": "import { hasCourse360SourceEntitlement } from \"../lib/course360HostedCheckoutEntitlements\";\nimport { requireCourse360LaunchSchoolCommerceLearner } from \"../lib/course360LaunchSchoolCommerce\";\nimport { course360LaunchSchoolCommercePublicProduct, course360LaunchSchoolCommerceProtectedFiles } from \"../lib/course360LaunchSchoolCommerceDelivery\";\n"
      },
      {
        "start": 4756,
        "end": 4876,
        "before": "      return { products, total: countResult[0]?.count ?? 0 };\n",
        "after": "      return { products: products.map(course360LaunchSchoolCommercePublicProduct), total: countResult[0]?.count ?? 0 };\n"
      },
      {
        "start": 6192,
        "end": 6272,
        "before": "      return { ...product, files };\n",
        "after": "      return { ...course360LaunchSchoolCommercePublicProduct(product), files };\n"
      },
      {
        "start": 7110,
        "end": 7521,
        "before": "      const [purchase] = await db.select().from(digitalPurchases)\n        .where(and(\n          eq(digitalPurchases.userId, ctx.user.id),\n          eq(digitalPurchases.productId, input.productId),\n        )).limit(1);\n      return { purchased: !!purchase };\n",
        "after": "      const [product] = await db.select().from(digitalProducts).where(eq(digitalProducts.id, input.productId)).limit(1);\n      if (!product) return { purchased: false };\n      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, product.orgId);\n      return { purchased: await hasCourse360SourceEntitlement(db, { orgId: product.orgId, userId: ctx.user.id, family: \"download\", resourceId: product.id }) };\n"
      },
      {
        "start": 8148,
        "end": 8403,
        "before": "      const isAdminPreview = input.preview && isAdminRole(ctx.user.role);\n",
        "after": "      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, product.orgId);\n      let isAdminPreview = false;\n      if (input.preview) {\n        await requireOrgAdmin(ctx.user.id, ctx.user.role, product.orgId);\n        isAdminPreview = true;\n      }\n"
      },
      {
        "start": 8451,
        "end": 8749,
        "before": "        const [purchase] = await db.select().from(digitalPurchases)\n          .where(and(\n            eq(digitalPurchases.userId, ctx.user.id),\n            eq(digitalPurchases.productId, input.productId),\n          )).limit(1);\n        if (!purchase) {\n          throw new TRPCError({ code: \"FORBIDDEN\", message: \"You have not purchased this product\" });\n",
        "after": "        if (!await hasCourse360SourceEntitlement(db, { orgId: product.orgId, userId: ctx.user.id, family: \"download\", resourceId: product.id })) {\n          throw new TRPCError({ code: \"FORBIDDEN\", message: \"Current download access is required. Contact the school owner for purchase recovery.\" });\n"
      },
      {
        "start": 8954,
        "end": 9108,
        "before": "      return { product, files };\n",
        "after": "      return { product: course360LaunchSchoolCommercePublicProduct(product), files: course360LaunchSchoolCommerceProtectedFiles(files, isAdminPreview) };\n"
      }
    ]
  },
  {
    "path": "server/teachificPayRouter.ts",
    "baselineSha256": "2da3d658f361dfc9df421c6f0ddf200c2948efe71feeafb16b9c94754f552a5b",
    "repairedSha256": "f90749333880fefa6e0ba44fa3c98c3044e7013ae26e8024f5e814734842269f",
    "edits": [
      {
        "start": 927,
        "end": 1361,
        "before": "",
        "after": "import { protectCourse360LaunchSchoolCommerceSetting, openCourse360LaunchSchoolCommerceSetting, course360LaunchSchoolCommerceGatewayStatus } from \"./lib/course360LaunchSchoolCommerceGateway\";\nimport { provisionCourse360SchoolStripeEndpoint } from \"./lib/course360SchoolStripeGateway\";\nimport Stripe from \"stripe\";\nimport { lmsCheckoutLearnerRouter } from \"./routers/lmsCheckoutRouter\";\nimport { lmsCourses } from \"../drizzle/schema\";\n"
      },
      {
        "start": 2547,
        "end": 5334,
        "before": "",
        "after": "  /** Register a separately owner-created signed endpoint. No provider endpoint\n   * creation here, on startup, or during settings rendering. Merchant verification\n   * is read-only; signing delivery must be certified separately before launch.\n   */\n  course360LaunchSchoolCommerceRegisterEndpoint: protectedProcedure\n    .input(z.object({ orgId: z.number().int().positive(), accountId: z.string().regex(/^acct_[A-Za-z0-9]+$/), livemode: z.boolean(), signingSecret: z.string().regex(/^whsec_[A-Za-z0-9]+$/) }))\n    .mutation(async ({ ctx, input }) => {\n      const { org, limits } = await getOrgWithPlan(input.orgId);\n      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n      const gateway = org.paymentGateway === \"own_gateway\" ? \"own_gateway\" : \"connect\";\n      if (gateway === \"own_gateway\" && !limits.customGateway) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Your plan does not support a custom gateway.\" });\n      if (gateway === \"connect\" && (org.stripeConnectStatus !== \"active\" || org.stripeConnectAccountId !== input.accountId)) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"The school must select its verified active connected account first.\" });\n      const merchantApiKey = gateway === \"own_gateway\" ? openCourse360LaunchSchoolCommerceSetting(input.orgId, org.ownStripeSecretKeyEncrypted ?? \"\") : undefined;\n      if (merchantApiKey && !new RegExp(`^(sk|rk)_${input.livemode ? \"live\" : \"test\"}_`).test(merchantApiKey)) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Merchant key and endpoint mode must match.\" });\n      const stripe = merchantApiKey ? new Stripe(merchantApiKey, { apiVersion: \"2024-06-20\" as any }) : getStripe();\n      let account: any;\n      try { account = gateway === \"own_gateway\" ? await stripe.accounts.retrieve() : await stripe.accounts.retrieve(input.accountId); }\n      catch { throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Could not verify the selected school's merchant. No endpoint was changed.\" }); }\n      if (account.id !== input.accountId || !account.charges_enabled || !account.payouts_enabled) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"This merchant is not ready for charges and payouts.\" });\n      const connection = await getDb();\n      if (!connection) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Protected school registry is unavailable.\" });\n      const registered = await provisionCourse360SchoolStripeEndpoint(connection, { ...input, gateway, merchantApiKey });\n      return { ...registered, path: `/api/webhooks/stripe/school/${registered.endpointId}`, deliveryVerified: false, recovery: \"Configure this exact URL in the already selected merchant, then verify signed delivery. Preserve the encryption key and old-account records.\" };\n    }),\n"
      },
      {
        "start": 5664,
        "end": 5945,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n      const connection = await getDb();\n      const schoolCommerce = connection ? await course360LaunchSchoolCommerceGatewayStatus(connection, org) : { ready: false, recovery: \"School payment storage is unavailable.\" };\n"
      },
      {
        "start": 6394,
        "end": 6418,
        "before": "",
        "after": "        schoolCommerce,\n"
      },
      {
        "start": 6858,
        "end": 6919,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 8471,
        "end": 8532,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 9963,
        "end": 10024,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 10567,
        "end": 10744,
        "before": "        // In production, encrypt the secret key before storing\n",
        "after": "        // Protect only explicitly supplied settings; never rewrite existing keys or\n        // infer merchant ownership. Endpoint registration remains a separate owner action.\n"
      },
      {
        "start": 10784,
        "end": 10991,
        "before": "          updates.ownStripeSecretKeyEncrypted = input.ownStripeSecretKey;\n",
        "after": "          updates.ownStripeSecretKeyEncrypted = protectCourse360LaunchSchoolCommerceSetting(input.orgId, input.ownStripeSecretKey, input.ownStripePublishableKey ?? org.ownStripePublishableKey ?? undefined);\n"
      },
      {
        "start": 11957,
        "end": 13109,
        "before": "      const { org, tier, limits } = await getOrgWithPlan(input.orgId);\n",
        "after": "      const connection = await getDb();\n      if (!connection) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School checkout is unavailable.\" });\n      const [course] = await connection.select().from(lmsCourses).where(and(eq(lmsCourses.id, input.courseId), eq(lmsCourses.orgId, input.orgId))).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Course not found in this school.\" });\n      if (input.groupSize > 1) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Choose the school-owned team pricing tier on the course checkout page to preserve seat limits and pricing.\" });\n      const { org, limits } = await getOrgWithPlan(input.orgId);\n      const result = await lmsCheckoutLearnerRouter.createCaller(ctx).createHostedCheckoutSession({ contentType: \"course\", slug: course.slug, origin: input.successUrl, seatCount: input.groupSize });\n      return { checkoutUrl: result.type === \"redirect\" ? result.checkoutUrl : null, sessionId: result.type === \"redirect\" ? result.sessionId : null, platformFeeAmount: 0, useTeachificPay: org.paymentGateway !== \"own_gateway\", free: result.type === \"free\" };\n"
      },
      {
        "start": 13110,
        "end": 13110,
        "before": "      const stripe = getStripe();\n      const useTeachificPay =\n        !limits.customGateway || // Free/Starter/Builder must use TeachificPay\n        org.paymentGateway === \"teachific_pay\"; // Pro/Enterprise opted into TeachificPay\n\n      if (!useTeachificPay && !org.stripeConnectAccountId) {\n        throw new TRPCError({\n          code: \"BAD_REQUEST\",\n          message: \"Own gateway selected but Stripe Connect account not configured.\",\n        });\n      }\n\n      const feePercent = limits.teachificPayFeePercent;\n      const platformFeeAmount = useTeachificPay\n        ? Math.round(input.priceInCents * (feePercent / 100))\n        : 0;\n\n      const sessionParams: Parameters<typeof stripe.checkout.sessions.create>[0] = {\n        payment_method_types: [\"card\"],\n        line_items: [\n          {\n            price_data: {\n              currency: \"usd\",\n              product_data: {\n                name: input.courseName,\n                metadata: { orgId: String(input.orgId), courseId: String(input.courseId) },\n              },\n              unit_amount: input.priceInCents,\n            },\n            quantity: input.groupSize,\n          },\n        ],\n        mode: \"payment\",\n        success_url: input.successUrl,\n        cancel_url: input.cancelUrl,\n        allow_promotion_codes: true,\n        client_reference_id: String(ctx.user.id),\n        customer_email: ctx.user.email ?? undefined,\n        metadata: {\n          user_id: String(ctx.user.id),\n          org_id: String(input.orgId),\n          course_id: String(input.courseId),\n          is_group_registration: String(input.isGroupRegistration),\n          group_size: String(input.groupSize),\n          gateway: useTeachificPay ? \"teachific_pay\" : \"own_gateway\",\n          platform_fee_percent: String(feePercent),\n        },\n      };\n\n      // Add platform fee and transfer for TeachificPay.\n      // transfer_data MUST always be set so funds route to the connected account.\n      // application_fee_amount is only set when there is actually a fee to collect.\n      if (useTeachificPay && org.stripeConnectAccountId) {\n        sessionParams.payment_intent_data = {\n          ...(platformFeeAmount > 0 ? { application_fee_amount: platformFeeAmount } : {}),\n          transfer_data: {\n            destination: org.stripeConnectAccountId,\n          },\n        };\n      }\n\n      const session = await stripe.checkout.sessions.create(sessionParams);\n      return { checkoutUrl: session.url, sessionId: session.id, platformFeeAmount, useTeachificPay };\n",
        "after": ""
      },
      {
        "start": 13385,
        "end": 13446,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 18304,
        "end": 18365,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 19187,
        "end": 19248,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 20400,
        "end": 20461,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 21260,
        "end": 21321,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      }
    ]
  },
  {
    "path": "server/digitalDownloadRoutes.ts",
    "baselineSha256": "c503bb84ba931e55ecd1cb4a84e4808498b8797b395e034bff74f9648a418268",
    "repairedSha256": "c56c77a1fd32480c4bd89cfe89063682052b7bf5aeb41dafb76d50c5af264cd6",
    "edits": [
      {
        "start": 192,
        "end": 690,
        "before": "",
        "after": "import { getDb, requireOrgAdmin } from \"./db\";\nimport { course360LaunchSchoolCommerceTokenAccess } from \"./lib/course360LaunchSchoolCommerceDownload\";\nimport { createContext } from \"./_core/context\";\nimport { requireCourse360LaunchSchoolCommerceLearner } from \"./lib/course360LaunchSchoolCommerce\";\nimport { hasCourse360SourceEntitlement } from \"./lib/course360HostedCheckoutEntitlements\";\nimport { digitalProductFiles, digitalProducts } from \"../drizzle/schema\";\nimport { eq } from \"drizzle-orm\";\n"
      },
      {
        "start": 716,
        "end": 2542,
        "before": "",
        "after": "router.get(\"/file/:fileId\", async (req: Request, res: Response) => {\n  try {\n    if (!/^[1-9][0-9]*$/.test(req.params.fileId)) return res.status(400).json({ error: \"Invalid file\" });\n    const connection = await getDb();\n    if (!connection) return res.status(503).json({ error: \"Download access is temporarily unavailable.\" });\n    const [file] = await connection.select().from(digitalProductFiles).where(eq(digitalProductFiles.id, Number(req.params.fileId))).limit(1);\n    if (!file) return res.status(404).json({ error: \"File not found.\" });\n    const [product] = await connection.select().from(digitalProducts).where(eq(digitalProducts.id, file.productId)).limit(1);\n    if (!product) return res.status(404).json({ error: \"Product not found.\" });\n    const ctx = await createContext({ req, res, info: undefined as any });\n    await requireCourse360LaunchSchoolCommerceLearner(connection, ctx, product.orgId);\n    let allowed = (product as any).isFree === true || await hasCourse360SourceEntitlement(connection, { orgId: product.orgId, userId: ctx.user!.id, family: \"download\", resourceId: product.id });\n    if (!allowed && req.query.preview === \"1\") {\n      await requireOrgAdmin(ctx.user!.id, ctx.user!.role, product.orgId);\n      allowed = true;\n    }\n    if (!allowed) return res.status(403).json({ error: \"Current download access is required. Contact the school owner for recovery.\" });\n    const { url } = await storageGet(file.fileKey);\n    res.setHeader(\"Cache-Control\", \"private, no-store\");\n    return res.redirect(302, url);\n  } catch (error: any) {\n    const status = error?.code === \"UNAUTHORIZED\" ? 401 : [\"FORBIDDEN\", \"NOT_FOUND\"].includes(error?.code) ? 403 : 503;\n    return res.status(status).json({ error: \"Download access is unavailable. Sign in to the owning school or contact its owner.\" });\n  }\n});\n"
      },
      {
        "start": 3110,
        "end": 3110,
        "before": "    // Check expiry\n    if (order.accessExpiresAt && new Date(order.accessExpiresAt) < new Date()) {\n      return res.status(403).json({\n        error: \"This download link has expired.\",\n        expired: true,\n      });\n    }\n\n",
        "after": ""
      },
      {
        "start": 3665,
        "end": 4276,
        "before": "",
        "after": "    }\n    const connection = await getDb();\n    if (!connection) return res.status(503).json({ error: \"Download access is temporarily unavailable. Please retry or contact the school owner.\" });\n    if (!await course360LaunchSchoolCommerceTokenAccess(connection, req, order, product)) {\n      const expired = !!order.accessExpiresAt && new Date(order.accessExpiresAt).getTime() <= Date.now();\n      return res.status(403).json({ error: expired ? \"This download link has expired.\" : \"Current download access is required. Contact the school owner for purchase recovery.\", ...(expired ? { expired: true } : {}) });\n"
      },
      {
        "start": 4873,
        "end": 5092,
        "before": "    console.error(\"[DigitalDownload] Error:\", err?.message ?? err);\n",
        "after": "    if (err?.code === \"NOT_FOUND\" || err?.code === \"FORBIDDEN\") return res.status(403).json({ error: \"Download is not available in this school.\" });\n    console.error(\"[DigitalDownload] Access or storage unavailable\");\n"
      }
    ]
  },
  {
    "path": "server/contentRoutes.ts",
    "baselineSha256": "cd61f57c1968361e18dbab9bfe56c111495db4cd87dec367878dff894efd5a49",
    "repairedSha256": "ee09f0a3cd1e70e2ed1fbeafdc39ba30a5df147ca0131e15f2bd8fc0988fba3e",
    "edits": [
      {
        "start": 1047,
        "end": 1194,
        "before": "",
        "after": "import { createContext } from \"./_core/context\";\nimport { assertCourse360LaunchSchoolCommercePackage } from \"./lib/course360LaunchSchoolCommerce\";\n"
      },
      {
        "start": 1228,
        "end": 2626,
        "before": "",
        "after": "// Shared middleware runs before entry AND every nested asset, including empty-path redirects.\nrouter.use(\"/:packageId\", async (req, res, next) => {\n  try {\n    if (!/^[1-9][0-9]*$/.test(req.params.packageId)) return res.status(400).json({ error: \"Invalid packageId\" });\n    const packageId = Number(req.params.packageId);\n    if (!Number.isSafeInteger(packageId)) return res.status(400).json({ error: \"Invalid packageId\" });\n    const connection = await getDb();\n    if (!connection) return res.status(503).json({ error: \"Content access is temporarily unavailable.\" });\n    const [pkg] = await connection.select().from(contentPackages).where(eq(contentPackages.id, packageId)).limit(1);\n    if (!pkg) return res.status(404).json({ error: \"Package not found\" });\n    const ctx = await createContext({ req, res, info: undefined as any });\n    await assertCourse360LaunchSchoolCommercePackage(connection, ctx, pkg);\n    res.locals.course360LaunchSchoolCommercePrivatePackage = pkg.isPublic !== true;\n    next();\n  } catch (error: any) {\n    const status = error?.code === \"UNAUTHORIZED\" ? 401 : error?.code === \"NOT_FOUND\" ? 404 : error?.code === \"FORBIDDEN\" ? 403 : 503;\n    res.status(status).json({ error: status === 503 ? \"Content access is temporarily unavailable. Please retry.\" : \"Current access in the owning school is required. Sign in or contact the school owner for recovery.\" });\n  }\n});\n"
      },
      {
        "start": 7891,
        "end": 7987,
        "before": "    if (PROXY_MIME_TYPES.has(mime)) {\n",
        "after": "    if (PROXY_MIME_TYPES.has(mime) || res.locals.course360LaunchSchoolCommercePrivatePackage) {\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "baselineSha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
    "repairedSha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
    "edits": [
      {
        "start": 69931,
        "end": 70240,
        "before": "  const enrollment = myCourses?.find((e: any) => e.courseId === course?.id);\n",
        "after": "  const enrollment = myCourses?.find((e: any) => e.courseId === course?.id && e.enrollmentType !== \"free_preview\" && [\"active\", \"completed\"].includes(e.status) && [e.accessExpiresAt, e.expiresAt].every(value => !value || Number.isFinite(new Date(value).getTime()) && new Date(value).getTime() > Date.now()));\n"
      },
      {
        "start": 71066,
        "end": 71157,
        "before": "  const createCheckout = trpc.lmsLearner.createCheckout.useMutation({\n",
        "after": "  const createCheckout = trpc.lmsCheckoutLearner.createHostedCheckoutSession.useMutation({\n"
      },
      {
        "start": 71184,
        "end": 71218,
        "before": "      if (data.alreadyEnrolled) {\n",
        "after": "      if (data.type === \"free\") {\n"
      },
      {
        "start": 71449,
        "end": 71519,
        "before": "      if (data.checkoutUrl) window.open(data.checkoutUrl, \"_blank\");\n",
        "after": "      if (data.checkoutUrl) window.location.assign(data.checkoutUrl);\n"
      },
      {
        "start": 71996,
        "end": 72109,
        "before": "  const guestCheckoutRegister = trpc.lmsLearner.guestCheckoutRegister.useMutation({\n    onSuccess: async (data) => {\n      // Invalidate auth state so useAuth() picks up the new session cookie immediately\n      await utils.auth.me.invalidate();\n      setGuestModalOpen(false);\n      if (data.enrolled) {\n        toast.success(\"Enrolled! You now have access to this course.\");\n        navigate(`/courses/${slug}/player`);\n      } else if (data.checkoutUrl) {\n        window.open(data.checkoutUrl, \"_blank\");\n      }\n    },\n",
        "after": "  const guestCheckoutRegister = trpc.lmsCheckoutLearner.course360LaunchSchoolCommerceGuestCheckout.useMutation({\n"
      },
      {
        "start": 75063,
        "end": 75063,
        "before": "        referrer: document.referrer || undefined,\n",
        "after": ""
      },
      {
        "start": 76168,
        "end": 76499,
        "before": "      if (resolvedPricingType === \"free\") await enrollFree.mutateAsync({ courseSlug: slug! });\n      else await createCheckout.mutateAsync({ courseSlug: slug!, seats: 1, origin: window.location.origin, orderBumpId: selectedOrderBumpId, pricingOptionId: selectedPricingOptionId, promoCode: promoCode ?? undefined, affiliateCode: getStoredAffiliateCode() ?? undefined });\n",
        "after": "      await createCheckout.mutateAsync({ contentType: \"course\", slug: slug!, seatCount: 1, origin: window.location.origin, selectedBumpIds: selectedOrderBumpId ? [selectedOrderBumpId] : undefined, pricingOptionId: selectedPricingOptionId, promoCode: promoCode ?? undefined, affiliateCode: getStoredAffiliateCode() ?? undefined });\n"
      },
      {
        "start": 77615,
        "end": 77921,
        "before": "      if (resolvedPricingType === \"free\") await enrollFree.mutateAsync({ courseSlug: slug! });\n      else await createCheckout.mutateAsync({ courseSlug: slug!, seats: 1, origin: window.location.origin, orderBumpId: selectedOrderBumpId, pricingOptionId, promoCode: promoCode ?? undefined, affiliateCode: getStoredAffiliateCode() ?? undefined });\n",
        "after": "      await createCheckout.mutateAsync({ contentType: \"course\", slug: slug!, seatCount: 1, origin: window.location.origin, selectedBumpIds: selectedOrderBumpId ? [selectedOrderBumpId] : undefined, pricingOptionId, promoCode: promoCode ?? undefined, affiliateCode: getStoredAffiliateCode() ?? undefined });\n"
      },
      {
        "start": 87004,
        "end": 87476,
        "before": "",
        "after": "          </p>\n          <p role=\"status\" className=\"text-xs text-teal-700\">\n            Your email alone never signs you in or changes an existing account. Guest purchase needs a secure payment-to-email-proof link; if checkout is not ready, contact the school owner. Already have an account? <Link href={getLoginUrl(`/courses/${slug}?checkout=1${guestPricingOptionId ? `&pricingOptionId=${guestPricingOptionId}` : \"\"}`)} className=\"underline\">Sign in to continue</Link>.\n"
      }
    ]
  }
] as const;
/** Compose before inherited preservation inverses; reject any unrelated source drift. */
export function restoreCourse360LaunchSchoolCommerceSource(path: string, source: string): string {
 const entry = course360LaunchSchoolCommercePreservation.find(item => item.path === path);
 if (!entry) return source;
  try { source = restoreCourse360LaunchRepairIntegrationSource(path, source); } catch { throw new Error(`Unexpected school commerce source drift: ${path}`); }
 if (hash(source) !== entry.repairedSha256) throw new Error(`Unexpected school commerce source drift: ${path}`);
 let restored = source;
 for (const edit of [...entry.edits].reverse()) {
  if (restored.slice(edit.start, edit.end) !== edit.after) throw new Error(`School commerce inverse mismatch: ${path}`);
  restored = restored.slice(0, edit.start) + edit.before + restored.slice(edit.end);
 }
 if (hash(restored) !== entry.baselineSha256) throw new Error(`School commerce baseline mismatch: ${path}`);
 return restored;
}
