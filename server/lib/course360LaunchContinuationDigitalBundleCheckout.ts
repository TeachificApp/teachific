import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "../_core/context";
import { getDb } from "../db";
import { digitalBundles, digitalBundleItems, digitalProducts, organizations, orgMembers, users, orgSubscriptions, coupons } from "../../drizzle/schema";
import { course360SchoolStripeEndpoints as endpoints, course360EntitlementSources, course360EntitlementTargets } from "./course360HostedCheckoutTables";
import { resolveProtectedCourse360CheckoutGateway, resolveCourse360SchoolStripeEndpoint } from "./course360SchoolStripeGateway";
import { requireCourse360LaunchSchoolCommerceLearner } from "./course360LaunchSchoolCommerce";
import { getOrgBaseUrl } from "./orgUrl";
import { PLAN_LIMITS } from "../stripePlans";
import { course360DigitalBundleSlots as slots, course360DigitalBundleReservations as reservations, type DigitalBundleReservation, type DigitalBundleReservationInsert } from "./course360LaunchContinuationDigitalBundleTables";
import { digitalBundleHash, digitalBundleMinor, readDigitalBundleSnapshot, hasCourse360DigitalBundleAuthority, type DigitalBundleSnapshot } from "./course360LaunchContinuationDigitalBundleAuthority";
import { fulfillCourse360DigitalBundleFree } from "./course360LaunchContinuationDigitalBundleFulfillment";
import { digitalBundleProviderRequest, digitalBundleProviderKey } from "./course360LaunchContinuationDigitalBundleProvider";

type Context = TrpcContext & { user: NonNullable<TrpcContext["user"]> };
export type DigitalBundleCheckoutInput = { bundleId: number; affiliateCode?: string; promoCode?: string };
const unavailable = (message: string) => new TRPCError({ code: "PRECONDITION_FAILED", message });
/** The inherited amount convention is two-decimal. Unsupported exponents remain visible partial, never silently multiplied. */
const supportedCurrencies = new Set("usd eur gbp cad aud nzd chf sek nok dkk pln czk huf ron bgn try mxn brl sgd hkd inr zar aed sar ils myr thb php idr".split(" "));
async function lockLearner(tx: any, ctx: Context, orgId: number) {
  const [user] = await tx.select().from(users).where(eq(users.id, ctx.user.id)).for("update").limit(1);
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });
  const [school] = await tx.select().from(organizations).where(eq(organizations.id, orgId)).for("update").limit(1);
  await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, ctx.user.id))).for("update");
  await requireCourse360LaunchSchoolCommerceLearner(tx, { ...ctx, user }, orgId);
  return school;
}
async function snapshot(tx: any, bundle: any, school: any, input: DigitalBundleCheckoutInput, gateway: string): Promise<DigitalBundleSnapshot> {
  const currency = bundle.currency.toLowerCase();
  if (!supportedCurrencies.has(currency)) throw unavailable("This saved digital bundle currency needs a reviewed minor-unit adapter; its offering remains partial, not excluded.");
  const grossMinor = digitalBundleMinor(bundle.discountPrice);
  digitalBundleMinor(bundle.originalPrice ?? bundle.discountPrice);
  const rows = await tx.select().from(digitalBundleItems).where(eq(digitalBundleItems.bundleId, bundle.id)).for("update");
  if (!rows.length || new Set(rows.map((r: any) => r.productId)).size !== rows.length) throw unavailable("Review this digital bundle's nonempty, unique item catalog before checkout.");
  rows.sort((a: any, b: any) => a.productId - b.productId);
  const items: DigitalBundleSnapshot["items"] = [];
  for (const row of rows) {
    const [product] = await tx.select().from(digitalProducts).where(and(eq(digitalProducts.id, row.productId), eq(digitalProducts.orgId, bundle.orgId))).for("update").limit(1);
    if (!product || !["published", "hidden", "private"].includes(product.visibility) || product.enrollmentClosed) throw unavailable("Every bundle item must remain available in the exact bundle school.");
    for (const value of [product.defaultAccessDays, product.defaultMaxDownloads]) if (value != null && (!Number.isSafeInteger(value) || value < 0)) throw unavailable("Review the saved item delivery limits before checkout.");
    if (product.defaultAccessDays && Date.now() + product.defaultAccessDays * 86400000 > Date.UTC(2038, 0, 19, 3, 14, 7)) throw unavailable("This bundle item's access duration needs a supported finite date boundary before checkout.");
    // This mounted legacy delivery is signed-in and has no atomic download counter. Do not advertise unsupported finite limits as enforced.
    if (product.defaultMaxDownloads != null) throw unavailable("This bundle item's finite download-count mode needs its delivery counter adapter; the mode remains partial.");
    items.push({ itemId: row.id, productId: product.id, title: product.title, slug: product.slug, accessDays: product.defaultAccessDays ?? null, maxDownloads: product.defaultMaxDownloads ?? null });
  }
  let promo: DigitalBundleSnapshot["promo"] = null; let discountMinor = 0;
  if (input.promoCode) {
    const code = input.promoCode.trim().toUpperCase();
    const matches = await tx.select().from(coupons).where(and(eq(coupons.orgId, bundle.orgId), eq(coupons.code, code))).for("update");
    const coupon = matches[0];
    // Existing granular 'bundle' product targets name COURSE bundles. Never reinterpret that numeric namespace as digital bundles.
    if (matches.length !== 1 || !coupon.isActive || coupon.expiresAt && coupon.expiresAt <= new Date() || coupon.targetScope && coupon.targetScope !== "all") throw new TRPCError({ code: "BAD_REQUEST", message: "This school discount does not support this digital bundle target." });
    if (coupon.maxUses != null) {
      const pending = await tx.select().from(reservations).where(and(eq(reservations.orgId, bundle.orgId), eq(reservations.couponId, coupon.id)));
      // Local clock expiry is not proof the provider session is unpaid/closed; hold until verified expired or settled.
      const held = pending.filter((r: DigitalBundleReservation) => !["completed", "expired"].includes(r.status)).length;
      if ((coupon.usedCount ?? 0) + held >= coupon.maxUses) throw new TRPCError({ code: "BAD_REQUEST", message: "This school discount is fully reserved." });
    }
    const value = Number(coupon.discountValue);
    if (!Number.isFinite(value) || value <= 0 || !["fixed", "percentage"].includes(coupon.discountType) || coupon.discountType === "percentage" && value > 100) throw unavailable("Review this school's saved discount value.");
    discountMinor = coupon.discountType === "percentage" ? Math.round(grossMinor * value / 100) : Math.min(grossMinor, digitalBundleMinor(String(value)));
    promo = { id: coupon.id, code, type: coupon.discountType, value };
  }
  let feePercent = 0;
  if (gateway === "connect") {
    const [plan] = await tx.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, bundle.orgId)).for("update").limit(1);
    // Reuse the exact inherited one-time fee policy; no newly guessed fee/discount policy.
    feePercent = (PLAN_LIMITS[plan?.plan as keyof typeof PLAN_LIMITS] ?? PLAN_LIMITS.free).teachificPayFeePercent;
  }
  const amountMinor = grossMinor - discountMinor; const feeMinor = Math.round(grossMinor * feePercent / 100);
  if (feeMinor > amountMinor) throw unavailable("This discount and Connect fee combination needs reviewed policy; no fee policy was guessed.");
  return { version: 1, bundleId: bundle.id, orgId: bundle.orgId!, slug: bundle.slug, title: bundle.title, subtitle: bundle.subtitle ?? null, baseUrl: getOrgBaseUrl(school.slug, school.customDomain, school.domainVerificationStatus), originalPrice: bundle.originalPrice ?? bundle.discountPrice, discountPrice: bundle.discountPrice, currency, grossMinor, discountMinor, amountMinor, feePercent, feeMinor, affiliateCode: input.affiliateCode ?? null, promo, items };
}

/** Mounted legacy bundle route delegates here. Never calls course-bundle or raw platform Checkout. */
export async function createCourse360DigitalBundleCheckout(ctx: Context, input: DigitalBundleCheckoutInput) {
  if (!Number.isSafeInteger(input.bundleId) || input.bundleId <= 0 || input.affiliateCode && !/^[A-Za-z0-9_-]{1,128}$/.test(input.affiliateCode)) throw new TRPCError({ code: "BAD_REQUEST" });
  const db = await getDb(); if (!db) throw unavailable("School bundle checkout is unavailable.");
  const [discovery] = await db.select().from(digitalBundles).where(eq(digitalBundles.id, input.bundleId)).limit(1);
  if (!discovery?.orgId) throw unavailable("The school owner must assign this digital bundle to its exact school before checkout.");
  const reserved = await db.transaction(async (tx: any): Promise<{ already: true } | { row: DigitalBundleReservation; school: any }> => {
    const school = await lockLearner(tx, ctx, discovery.orgId!);
    const slotId = digitalBundleHash([discovery.orgId, ctx.user.id, input.bundleId]);
    await tx.insert(slots).values({ id: slotId, orgId: discovery.orgId, userId: ctx.user.id, bundleId: input.bundleId }).onDuplicateKeyUpdate({ set: { id: slotId } });
    const [slot] = await tx.select().from(slots).where(eq(slots.id, slotId)).for("update").limit(1);
    const [bundle] = await tx.select().from(digitalBundles).where(and(eq(digitalBundles.id, input.bundleId), eq(digitalBundles.orgId, discovery.orgId!))).for("update").limit(1);
    if (!bundle || bundle.status !== "published") throw new TRPCError({ code: "NOT_FOUND" });
    await tx.select().from(course360EntitlementTargets).limit(1); await tx.select().from(course360EntitlementSources).limit(1);
    if (await hasCourse360DigitalBundleAuthority(tx, { orgId: bundle.orgId!, userId: ctx.user.id, bundleId: bundle.id })) return { already: true };
    if (slot.reservationId) {
      const [prior] = await tx.select().from(reservations).where(eq(reservations.id, slot.reservationId)).for("update").limit(1);
      if (!prior || prior.orgId !== bundle.orgId || prior.userId !== ctx.user.id || prior.bundleId !== bundle.id) throw new Error("Digital bundle slot binding mismatch");
      if (prior.status !== "completed" && (prior.gateway === "free" || new Date(prior.expiresAt).getTime() > Date.now())) {
        const saved = readDigitalBundleSnapshot(prior);
        if (saved.affiliateCode !== (input.affiliateCode ?? null) || (saved.promo?.code ?? null) !== (input.promoCode?.trim().toUpperCase() ?? null)) throw unavailable("Resume the pending bundle checkout with its original attribution/discount or wait for expiry.");
        return { row: prior, school }; // Do not mutate a pending immutable offer into today's catalog.
      }
      if (prior.status !== "completed") {
        if (!prior.stripeSessionId || !prior.endpointId) throw unavailable("An expired unbound bundle checkout needs exact-provider reconciliation before another charge.");
        const original = await resolveCourse360SchoolStripeEndpoint(tx, prior.endpointId);
        if (original.orgId !== prior.orgId || original.gateway.accountId !== prior.accountId || original.gateway.gateway !== prior.gateway || Number(original.livemode) !== prior.livemode) throw unavailable("Recover the original bundle merchant binding before another charge.");
        const state = await original.gateway.stripe.checkout.sessions.retrieve(prior.stripeSessionId, {}, original.gateway.requestOptions);
        if (state.id !== prior.stripeSessionId || state.livemode !== original.livemode || state.status !== "expired" || state.payment_status !== "unpaid") throw unavailable("The previous bundle checkout needs current signed reconciliation before another charge.");
      }
    }
    const isFree = digitalBundleMinor(bundle.discountPrice) === 0;
    if (isFree && input.promoCode) throw new TRPCError({ code: "BAD_REQUEST", message: "A genuine free bundle does not redeem a paid discount." });
    let endpointId: string | null = null; let accountId = `school:${bundle.orgId}`; let gateway = "free"; let livemode = 0;
    if (!isFree) {
      const resolved = await resolveProtectedCourse360CheckoutGateway(tx, school);
      if (!resolved) throw unavailable("Policy required: register the exact school's protected merchant and signed endpoint before bundle checkout. The durable digital bundle adapter is available once that existing payment prerequisite is met.");
      const rows = await tx.select().from(endpoints).where(and(eq(endpoints.orgId, bundle.orgId), eq(endpoints.gateway, resolved.gateway), eq(endpoints.accountId, resolved.accountId), eq(endpoints.active, 1))).for("update");
      if (rows.length !== 1) throw unavailable("Digital bundle checkout requires one exact account/mode registry binding.");
      endpointId = rows[0].id; accountId = resolved.accountId; gateway = resolved.gateway; livemode = rows[0].livemode;
    }
    const spec = await snapshot(tx, bundle, school, input, gateway);
    if (Buffer.byteLength(JSON.stringify(spec), "utf8") > 60000) throw unavailable("This digital bundle's immutable item snapshot needs a larger reviewed persistence adapter; the saved offering remains partial.");
    const createdAt = new Date(); const expiresAt = new Date(createdAt.getTime() + 60 * 60 * 1000);
    const value: DigitalBundleReservationInsert = { id: randomUUID(), slotId, orgId: bundle.orgId!, userId: ctx.user.id, bundleId: bundle.id, endpointId, gateway, accountId, livemode, fingerprint: digitalBundleHash(spec), snapshot: JSON.stringify(spec), couponId: spec.promo?.id ?? null, status: "reserved", createdAt, expiresAt };
    await tx.insert(reservations).values(value);
    await tx.update(slots).set({ reservationId: value.id }).where(eq(slots.id, slotId));
    const [row] = await tx.select().from(reservations).where(eq(reservations.id, value.id)).limit(1);
    return { row, school };
  });
  if ("already" in reserved) return { checkoutUrl: null, alreadyPurchased: true as const };
  const { row } = reserved;
  if (row.gateway === "free") {
    await fulfillCourse360DigitalBundleFree(db, row.id, ctx);
    return { checkoutUrl: null, alreadyPurchased: false as const };
  }
  // Holding the slot across provider work makes concurrent retries use the same durable reservation/key/session.
  return db.transaction(async (tx: any) => {
    await lockLearner(tx, ctx, row.orgId);
    await tx.select().from(slots).where(eq(slots.id, row.slotId)).for("update").limit(1);
    const [current] = await tx.select().from(reservations).where(eq(reservations.id, row.id)).for("update").limit(1);
    if (!current || current.fingerprint !== row.fingerprint) throw new Error("Digital bundle reservation changed");
    if (current.status === "completed") return { checkoutUrl: null, alreadyPurchased: true as const };
    const [currentBundle] = await tx.select().from(digitalBundles).where(and(eq(digitalBundles.id, current.bundleId), eq(digitalBundles.orgId, current.orgId))).for("update").limit(1);
    if (!currentBundle || currentBundle.status !== "published") throw unavailable("This bundle is no longer purchasable in its original school; recover its pending reservation.");
    if (new Date(current.expiresAt).getTime() <= Date.now()) throw unavailable("This pending bundle checkout expired. Start a fresh checkout.");
    const endpoint = await resolveCourse360SchoolStripeEndpoint(tx, current.endpointId!);
    if (endpoint.orgId !== current.orgId || endpoint.gateway.accountId !== current.accountId || endpoint.gateway.gateway !== current.gateway || Number(endpoint.livemode) !== current.livemode) throw new Error("Digital bundle protected registry binding changed");
    const s = readDigitalBundleSnapshot(current);
    for (const item of s.items) {
      const [product] = await tx.select().from(digitalProducts).where(and(eq(digitalProducts.id, item.productId), eq(digitalProducts.orgId, current.orgId))).for("update").limit(1);
      if (!product || !["published", "hidden", "private"].includes(product.visibility) || product.enrollmentClosed) throw unavailable("A saved bundle item is no longer available in its original school; recover the pending checkout.");
    }
    if (!current.stripeSessionId && new Date(current.expiresAt).getTime() - Date.now() <= 31 * 60 * 1000) throw unavailable("An old unbound bundle checkout needs signed-event/idempotent recovery before a new charge; no replacement was created.");
    // A bound session is read, not recreated. For a lost bind repeat only the immutable provider request/key.
    const session = current.stripeSessionId
      ? await endpoint.gateway.stripe.checkout.sessions.retrieve(current.stripeSessionId, {}, endpoint.gateway.requestOptions)
      : await endpoint.gateway.stripe.checkout.sessions.create(digitalBundleProviderRequest(current), { ...endpoint.gateway.requestOptions, idempotencyKey: digitalBundleProviderKey(current) });
    if (!session?.id || !session.url || typeof session.livemode !== "boolean" || Number(session.livemode) !== current.livemode || current.stripeSessionId && current.stripeSessionId !== session.id) throw new Error("Digital bundle provider session/mode binding mismatch");
    const url = new URL(session.url); if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") throw new Error("Digital bundle provider checkout URL mismatch");
    await tx.update(reservations).set({ stripeSessionId: session.id, sessionUrl: session.url, status: "pending_payment" }).where(eq(reservations.id, current.id));
    return { checkoutUrl: session.url, alreadyPurchased: false as const };
  });
}
