import { restoreCourse360WebinarSource } from "./course360LaunchWebinarPreservation";
import { createHash } from "node:crypto";
const hash=(source:string)=>createHash("sha256").update(source).digest("hex");
/** Exact B1-B4 correction layer. Baseline or approved bytes only; preserved
 * continuation/be560/preintegration/4878683 inverses run after this layer. */
export const COURSE360_REVIEW_FIX_INVERSES = [
  {
    "path": "server/lib/course360LaunchContinuationGuest.ts",
    "baselineSha256": "fbb71464bbc44cc8e69f6c38b9f4429c718c4b6b17ba75e7ac52379c778e9d73",
    "approvedSha256": "f81c2383dde466e220289206f89ed56e41b85338fe8745981671b5551bcba205",
    "edits": [
      {
        "start": 15,
        "end": 16,
        "before": "",
        "after": "import { assertCourse360GuestBindingRecoveryWindow, course360GuestOriginalProviderKey, course360GuestOriginalProviderRequest } from \"./course360LaunchContinuationGuestBinding\";\n"
      },
      {
        "start": 55,
        "end": 55,
        "before": "  const p = await purchase(db, signed.metadata.guest_purchase_id ?? \"\");\n  if (p.orgId !== input.verifiedOrgId || p.accountId !== input.verifiedAccountId || p.endpointId !== input.endpointId || p.livemode !== Number(input.verifiedLivemode) || p.gateway !== input.gateway.gateway || input.gateway.accountId !== p.accountId) throw new Error(\"Guest verified Inbox endpoint mismatch\");\n  validateSession(signed, p);\n  // Read the immutable original merchant, never follow a switched school gateway.\n  const registered = await resolveCourse360SchoolStripeEndpoint(db, p.endpointId!);\n  if (registered.orgId !== p.orgId || registered.livemode !== input.verifiedLivemode || registered.gateway.accountId !== p.accountId || registered.gateway.gateway !== p.gateway) throw new Error(\"Guest original merchant continuity unavailable\");\n  const fresh = await registered.gateway.stripe.checkout.sessions.retrieve(signed.id, { expand: [\"payment_intent\"] }, registered.gateway.requestOptions);\n  validateSession(fresh, p);\n  if (objectId(fresh.customer) !== objectId(signed.customer) || objectId(fresh.payment_intent) !== objectId(signed.payment_intent)) throw new Error(\"Guest signed/fresh customer or payment intent mismatch\");\n  const intent = fresh.payment_intent;\n  if (fresh.payment_status === \"paid\" && (!intent || typeof intent === \"string\" || intent.status !== \"succeeded\" || intent.amount_received !== p.amountMinor || intent.currency !== p.currency || intent.livemode !== input.verifiedLivemode || intent.application_fee_amount !== (guestSpec(p).feeMinor || null))) throw new Error(\"Guest payment intent settlement mismatch\");\n  if (fresh.payment_status === \"paid\" && intent && typeof intent !== \"string\") {\n    for (const [key, value] of Object.entries(guestMetadata(p))) if (intent.metadata?.[key] !== value) throw new Error(\"Guest settled payment intent reservation mismatch\");\n  }\n",
        "after": ""
      },
      {
        "start": 56,
        "end": 80,
        "before": "    const current = await purchase(tx, p.id, true); validateSession(fresh, current);\n",
        "after": "    // Serialize absent-binding recovery, fresh settlement and durable adoption in\n    // this same purchase/outer Inbox transaction. Metadata alone is not origin proof.\n    const current = await purchase(tx, signed.metadata!.guest_purchase_id ?? \"\", true), p = current;\n    if (p.orgId !== input.verifiedOrgId || p.accountId !== input.verifiedAccountId || p.endpointId !== input.endpointId || p.livemode !== Number(input.verifiedLivemode) || p.gateway !== input.gateway.gateway || input.gateway.accountId !== p.accountId) throw new Error(\"Guest verified Inbox endpoint mismatch\");\n    validateSession(signed, p);\n    // Read the immutable original merchant, never follow a switched school gateway.\n    const registered = await resolveCourse360SchoolStripeEndpoint(tx, p.endpointId!);\n    if (registered.orgId !== p.orgId || registered.livemode !== input.verifiedLivemode || registered.gateway.accountId !== p.accountId || registered.gateway.gateway !== p.gateway) throw new Error(\"Guest original merchant continuity unavailable\");\n    let originalId: string | null = null;\n    if (!p.sessionId) {\n      assertCourse360GuestBindingRecoveryWindow(p);\n      const original = await registered.gateway.stripe.checkout.sessions.create(course360GuestOriginalProviderRequest(p), { ...registered.gateway.requestOptions, idempotencyKey: course360GuestOriginalProviderKey(p) });\n      validateSession(original, p);\n      if (original.id !== signed.id) throw new Error(\"Unbound guest session does not match original provider idempotent request\");\n      originalId = original.id;\n    }\n    const fresh = await registered.gateway.stripe.checkout.sessions.retrieve(signed.id, { expand: [\"payment_intent\"] }, registered.gateway.requestOptions);\n    validateSession(fresh, p);\n    if (fresh.id !== signed.id || originalId && fresh.id !== originalId || objectId(fresh.customer) !== objectId(signed.customer) || objectId(fresh.payment_intent) !== objectId(signed.payment_intent)) throw new Error(\"Guest signed/fresh customer or payment intent mismatch\");\n    const intent = fresh.payment_intent;\n    if (fresh.payment_status === \"paid\" && (!intent || typeof intent === \"string\" || intent.status !== \"succeeded\" || intent.amount_received !== p.amountMinor || intent.currency !== p.currency || intent.livemode !== input.verifiedLivemode || intent.application_fee_amount !== (guestSpec(p).feeMinor || null))) throw new Error(\"Guest payment intent settlement mismatch\");\n    if (fresh.payment_status === \"paid\" && intent && typeof intent !== \"string\") {\n      for (const [key, value] of Object.entries(guestMetadata(p))) if (intent.metadata?.[key] !== value) throw new Error(\"Guest settled payment intent reservation mismatch\");\n    }\n"
      }
    ]
  },
  {
    "path": "server/lib/course360LaunchContinuationGuestCheckout.ts",
    "baselineSha256": "7c69b93618b9f4bf0f002a737c8479b711d64689960176f63f7947d128a22c60",
    "approvedSha256": "35808a67e50850fd5417ab5e8ea6960738fd8fbcbee747c80ed806e00c84314d",
    "edits": [
      {
        "start": 21,
        "end": 28,
        "before": "",
        "after": "/** Same reviewed two-decimal convention as digital bundles; no guessed currency exponents. */\nconst supportedGuestCurrencies = new Set(\"usd eur gbp cad aud nzd chf sek nok dkk pln czk huf ron bgn try mxn brl sgd hkd inr zar aed sar ils myr thb php idr\".split(\" \"));\nfunction guestCurrency(value: unknown): string {\n  const currency = String(value).toLowerCase(); if (!/^[a-z]{3}$/.test(currency)) throw new Error(\"Invalid saved currency\");\n  if (!supportedGuestCurrencies.has(currency)) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"This saved guest purchase currency needs a reviewed minor-unit adapter; its offering remains partial, not excluded. Sign in to use the existing offer, or contact the school for purchase recovery.\" });\n  return currency;\n}\n"
      },
      {
        "start": 35,
        "end": 36,
        "before": "",
        "after": "  guestCurrency(purchase.currency); // Refuse old unsupported snapshots before provider retry or recipient review.\n"
      },
      {
        "start": 60,
        "end": 61,
        "before": "",
        "after": "  const currency = guestCurrency(option?.currency ?? content.currency ?? \"usd\");\n"
      },
      {
        "start": 63,
        "end": 63,
        "before": "  const currency = String(option?.currency ?? content.currency ?? \"usd\").toLowerCase(); if (!/^[a-z]{3}$/.test(currency)) throw new Error(\"Invalid saved currency\");\n",
        "after": ""
      }
    ]
  },
  {
    "path": "server/lib/course360LaunchContinuationGuestDownload.ts",
    "baselineSha256": "ba23f7e3dd4a3fcd1b620f745b5009c0b40ac0b19a7007ff16b85618625b2473",
    "approvedSha256": "853b5ecb11991c0e72da032b737be7fe48cb4b9e71698ec78b934b18692cf1ae",
    "edits": [
      {
        "start": 1,
        "end": 2,
        "before": "import { organizations, users, orgMembers, digitalProductFiles } from \"../../drizzle/schema\";\n",
        "after": "import { organizations, users, orgMembers, digitalProducts, digitalProductFiles } from \"../../drizzle/schema\";\n"
      },
      {
        "start": 3,
        "end": 4,
        "before": "import { guestEmail, guestSpec } from \"./course360LaunchContinuationGuestCheckout\";\n",
        "after": "import { guestEmail, guestSpec, type GuestItem } from \"./course360LaunchContinuationGuestCheckout\";\n"
      },
      {
        "start": 9,
        "end": 10,
        "before": "",
        "after": "import { assertPublicQuizDeliveryHost } from \"./publicQuizDeliveryScope\";\n"
      },
      {
        "start": 11,
        "end": 25,
        "before": "export async function listCourse360GuestDownloads(db: any, req: any, userId: number, purchaseId: string) {\n  const [p] = await db.select().from(purchases).where(and(eq(purchases.id, purchaseId), eq(purchases.acceptedUserId, userId))).limit(1);\n  if (!p || p.state !== \"fulfilled\") throw new Error(\"Accepted fulfilled guest purchase required\");\n  await assertCourse360LaunchSchoolCommerceHost(db, req, p.orgId);\n  const output: Array<{ productId: number; title: string; maxDownloads: number | null; count: number; files: Array<{ id: number; fileName: string }> }> = [];\n  for (const item of guestSpec(p).items.filter(item => item.family === \"download\")) {\n    const files = await db.select().from(digitalProductFiles).where(eq(digitalProductFiles.productId, item.id));\n    const [counter] = await db.select().from(counters).where(eq(counters.id, `${p.id}:${item.id}`)).limit(1);\n    output.push({ productId: item.id, title: item.title, maxDownloads: item.maxDownloads, count: counter?.count ?? 0, files: files.map((file: any) => ({ id: file.id, fileName: file.fileName })) });\n  }\n  return output;\n",
        "after": "async function lockedGuestDownloadPurchase(tx: any, req: any, userId: number, purchaseId: string) {\n  const [user] = await tx.select().from(users).where(eq(users.id, userId)).for(\"update\").limit(1);\n  const [hint] = await tx.select().from(purchases).where(eq(purchases.id, purchaseId)).limit(1);\n  if (!user?.emailVerified || !hint || guestEmail(user.email ?? \"\") !== hint.recipientEmail || await isCourse360MailboxPending(user.id, tx)) throw new Error(\"Verified guest recipient required\");\n  const school = await assertCourse360LaunchSchoolCommerceHost(tx, req, hint.orgId);\n  const [lockedSchool] = await tx.select().from(organizations).where(eq(organizations.id, school.id)).for(\"update\").limit(1);\n  if (!lockedSchool?.isActive) throw new Error(\"School unavailable\");\n  // Recheck routing against the locked school rather than trusting an earlier hint.\n  assertPublicQuizDeliveryHost(req, lockedSchool);\n  const memberships = await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, hint.orgId), eq(orgMembers.userId, userId))).for(\"update\");\n  if (memberships.length !== 1) throw new Error(\"Exact guest school membership required\");\n  const [p] = await tx.select().from(purchases).where(and(eq(purchases.id, purchaseId), eq(purchases.acceptedUserId, userId))).for(\"update\").limit(1);\n  if (!p || p.state !== \"fulfilled\" || p.orgId !== lockedSchool.id || p.recipientEmail !== guestEmail(user.email ?? \"\")) throw new Error(\"Exact fulfilled guest purchase required\");\n  return p;\n"
      },
      {
        "start": 26,
        "end": 55,
        "before": "/** Ordinary authenticated recipient + exact source + immutable configured cutoff\n * and atomic purchase/product counter. Does not issue/persist a bearer proof. */\n",
        "after": "\nasync function lockGuestDownloadAuthority(tx: any, p: any, userId: number, item: GuestItem) {\n  // A paid immutable ID is not current ownership. Org merge moves this row while\n  // leaving the historical purchase/source in their original school.\n  const [product] = await tx.select().from(digitalProducts).where(eq(digitalProducts.id, item.id)).for(\"update\").limit(1);\n  if (!product || product.id !== item.id || product.orgId !== p.orgId || product.visibility !== \"published\" || product.enrollmentClosed === true) throw new Error(\"Exact current school guest download unavailable\");\n  if (item.cutoff && new Date(item.cutoff).getTime() <= Date.now()) throw new Error(\"Exact unexpired guest download required\");\n  const boundSources = await tx.select().from(sources).where(and(eq(sources.purchaseId, `guest:${p.id}`), eq(sources.orgId, p.orgId), eq(sources.userId, userId), eq(sources.family, \"download\"), eq(sources.resourceId, product.id))).for(\"update\");\n  if (!boundSources.some((source: any) => hostedSourceAccess(source))) throw new Error(\"Exact guest purchase source is expired or suspended\");\n  return product;\n}\n\ntype GuestDownloadListing = Array<{ productId: number; title: string; maxDownloads: number | null; count: number; files: Array<{ id: number; fileName: string }> }>;\nexport async function listCourse360GuestDownloads(db: any, req: any, userId: number, purchaseId: string): Promise<GuestDownloadListing> {\n  return db.transaction(async (tx: any) => {\n    const p = await lockedGuestDownloadPurchase(tx, req, userId, purchaseId);\n    const output: GuestDownloadListing = [];\n    for (const item of guestSpec(p).items.filter(item => item.family === \"download\")) {\n      const product = await lockGuestDownloadAuthority(tx, p, userId, item);\n      const files = await tx.select().from(digitalProductFiles).where(eq(digitalProductFiles.productId, product.id)).for(\"update\");\n      const [counter] = await tx.select().from(counters).where(eq(counters.id, `${p.id}:${item.id}`)).limit(1);\n      output.push({ productId: item.id, title: item.title, maxDownloads: item.maxDownloads, count: counter?.count ?? 0, files: files.map((file: any) => ({ id: file.id, fileName: file.fileName })) });\n    }\n    return output;\n  });\n}\n/** Ordinary authenticated recipient + exact current school/product/file/source +\n * immutable configured cutoff and atomic purchase/product counter. Does not\n * issue/persist a bearer proof or adopt a moved product into another school. */\n"
      },
      {
        "start": 57,
        "end": 66,
        "before": "    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for(\"update\").limit(1);\n    const [hint] = await tx.select().from(purchases).where(eq(purchases.id, purchaseId)).limit(1);\n    if (!user?.emailVerified || !hint || guestEmail(user.email ?? \"\") !== hint.recipientEmail || await isCourse360MailboxPending(user.id, tx)) throw new Error(\"Verified guest recipient required\");\n    const school = await assertCourse360LaunchSchoolCommerceHost(tx, req, hint.orgId);\n    const [lockedSchool] = await tx.select().from(organizations).where(eq(organizations.id, school.id)).for(\"update\").limit(1);\n    if (!lockedSchool?.isActive) throw new Error(\"School unavailable\");\n    const memberships = await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, hint.orgId), eq(orgMembers.userId, userId))).for(\"update\");\n    if (memberships.length !== 1) throw new Error(\"Exact guest school membership required\");\n    const [p] = await tx.select().from(purchases).where(and(eq(purchases.id, purchaseId), eq(purchases.acceptedUserId, userId))).for(\"update\").limit(1);\n    if (!p || p.state !== \"fulfilled\") throw new Error(\"Exact fulfilled guest purchase required\");\n    const [file] = await tx.select().from(digitalProductFiles).where(eq(digitalProductFiles.id, fileId)).limit(1);\n    const item = file && guestSpec(p).items.find(item => item.family === \"download\" && item.id === file.productId);\n    if (!file?.fileKey || !item || item.cutoff && new Date(item.cutoff).getTime() <= Date.now()) throw new Error(\"Exact unexpired guest download required\");\n    const boundSources = await tx.select().from(sources).where(and(eq(sources.purchaseId, `guest:${p.id}`), eq(sources.orgId, p.orgId), eq(sources.userId, userId), eq(sources.family, \"download\"), eq(sources.resourceId, item.id))).for(\"update\");\n    if (!boundSources.some((source: any) => hostedSourceAccess(source))) throw new Error(\"Exact guest purchase source is expired or suspended\");\n",
        "after": "    const p = await lockedGuestDownloadPurchase(tx, req, userId, purchaseId);\n    const [hint] = await tx.select().from(digitalProductFiles).where(eq(digitalProductFiles.id, fileId)).limit(1);\n    const item = hint && guestSpec(p).items.find(item => item.family === \"download\" && item.id === hint.productId);\n    if (!item) throw new Error(\"Exact unexpired guest download required\");\n    const product = await lockGuestDownloadAuthority(tx, p, userId, item);\n    // The file hint chooses a product lock, never a capability. Reread its parent\n    // and key under lock before consuming a slot so a concurrent reparent fails.\n    const [file] = await tx.select().from(digitalProductFiles).where(eq(digitalProductFiles.id, fileId)).for(\"update\").limit(1);\n    if (!file?.fileKey || file.productId !== product.id) throw new Error(\"Exact current guest download file parent required\");\n"
      },
      {
        "start": 69,
        "end": 70,
        "before": "    if (!counter || item.maxDownloads !== null && counter.count >= item.maxDownloads) throw new Error(\"Configured purchase download limit reached\");\n",
        "after": "    if (!counter || counter.purchaseId !== p.id || counter.productId !== product.id || item.maxDownloads !== null && counter.count >= item.maxDownloads) throw new Error(\"Configured purchase download limit reached\");\n"
      }
    ]
  },
  {
    "path": "server/lib/course360LaunchContinuationConsentAuthority.ts",
    "baselineSha256": "ce1ad61b8cd99e5f2259eda81c58887044a245b3fe9cb2534e914597272623e7",
    "approvedSha256": "99fab1e669078473019ad42a2449f86d6fe71e9c6ec3ff37646919d29e4034fb",
    "edits": [
      {
        "start": 36,
        "end": 40,
        "before": "    if(!school?.isActive || members.length!==1 || (request.target===\"standalone\" ? !([\"site_owner\",\"site_admin\"].includes(user.role) || [\"org_admin\",\"org_super_admin\",\"sub_admin\"].includes(members[0].role) || members[0].memberSubRole===\"instructor\") : !([\"site_owner\",\"site_admin\"].includes(user.role) || [\"org_admin\",\"org_super_admin\"].includes(members[0].role)))) throw new TRPCError({code:\"FORBIDDEN\",message:\"Current exact-school purchase authority required.\"});\n",
        "after": "    // School/package billing matches the mounted routes: platform support is\n    // not purchased authority, even when the school owner is the purchaser.\n    // Standalone author purchases retain their separately reviewed policy.\n    if(!school?.isActive || members.length!==1 || (request.target===\"standalone\" ? !([\"site_owner\",\"site_admin\"].includes(user.role) || [\"org_admin\",\"org_super_admin\",\"sub_admin\"].includes(members[0].role) || members[0].memberSubRole===\"instructor\") : ![\"org_admin\",\"org_super_admin\"].includes(members[0].role))) throw new TRPCError({code:\"FORBIDDEN\",message:\"Current exact-school purchase authority required.\"});\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchContinuationPreservation.ts",
    "baselineSha256": "2f8a4b08020c1d3b8d6c1a4445a0a55acc4cb377265266908019cbec5beb055a",
    "approvedSha256": "ab7e43be2d10d0fc5eb2da44d80d7398976557b65997339954bd85eccd442ea7",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { restoreCourse360LaunchReviewFixSource } from \"./course360LaunchContinuationReviewFixPreservation\";\n"
      },
      {
        "start": 2112,
        "end": 2113,
        "before": "",
        "after": " source=restoreCourse360LaunchReviewFixSource(path,source);\n"
      }
    ]
  }
] as const;
export const COURSE360_REVIEW_FIX_NEW_PINS = [
  {
    "path": "server/lib/course360LaunchContinuationGuestBinding.ts",
    "approvedSha256": "fa433f51dd61e440b6c989ca5a03f45be0507e7ac7d1a75aca949d490e4814b5"
  },
  {
    "path": "server/course360LaunchContinuationReviewFixGuestBinding.test.ts",
    "approvedSha256": "ab351345f24c558268de88e4a934c63abbcffd735ac975f871217c891ee8c8f2"
  },
  {
    "path": "server/course360LaunchContinuationReviewFixGuestCurrency.test.ts",
    "approvedSha256": "e88e71231ed0e9c32e624408653d8952a802fd0df5c884f3d307daa7984da6a3"
  },
  {
    "path": "server/course360LaunchContinuationReviewFixGuestDownloadScope.test.ts",
    "approvedSha256": "f876eab14741be3823581daecd4af8e29956f7f979faed14e00a6789d09eeccf"
  },
  {
    "path": "server/course360LaunchContinuationReviewFixBillingMembership.test.ts",
    "approvedSha256": "61ec03fccfd261faeda12f3efe5e0ebed2afcfba73a61a0fad6ad8a7b7d74872"
  }
] as const;
export function restoreCourse360LaunchReviewFixSource(path:string,source:string):string {
 source=restoreCourse360WebinarSource(path,source);
 const record=COURSE360_REVIEW_FIX_INVERSES.find(item=>item.path===path);
 const pin=COURSE360_REVIEW_FIX_NEW_PINS.find(item=>item.path===path);
 if(!record) {
  if(pin && hash(source)!==pin.approvedSha256)throw new Error(`Unexpected review correction new source bytes: ${path}`);
  return source;
 }
 const current=hash(source);
 if(current===record.baselineSha256)return source;
 if(current!==record.approvedSha256)throw new Error(`Unexpected review correction source bytes: ${path}`);
 const lines=source.match(/[^\n]*\n|[^\n]+$/g)??[];
 for(const edit of [...record.edits].reverse()) {
  if(lines.slice(edit.start,edit.end).join("")!==edit.after)throw new Error(`Unexpected review correction fragment: ${path}`);
  lines.splice(edit.start,edit.end-edit.start,...(edit.before.match(/[^\n]*\n|[^\n]+$/g)??[]));
 }
 const restored=lines.join("");
 if(hash(restored)!==record.baselineSha256)throw new Error(`Review correction baseline mismatch: ${path}`);
 return restored;
}
