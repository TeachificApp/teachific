import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import type Stripe from "stripe";
import { organizations, lmsCourses, lmsPricingOptions, digitalProducts, digitalProductPrices, orderBumps, orgSubscriptions } from "../../drizzle/schema";
import { course360SchoolStripeEndpoints } from "./course360HostedCheckoutTables";
import { assertCourse360HostedPersistenceReady, resolveCourse360HostedGateway } from "./course360HostedCheckout";
import { resolveCourse360SchoolStripeEndpoint } from "./course360SchoolStripeGateway";
import { assertCourse360LaunchSchoolCommerceHost } from "./course360LaunchSchoolCommerce";
import { course360LaunchSchoolCommerceOneTimeCutoff } from "./course360HostedCheckoutReconciliation";
import { course360GuestPurchases as purchases, course360GuestProofs, course360GuestJobs, course360GuestIdentityLocks, course360GuestDownloadCounters, type Course360GuestPurchase } from "./course360LaunchContinuationGuestTables";
import { getOrgBaseUrl } from "./orgUrl";
import { PLAN_LIMITS } from "../stripePlans";

export const COURSE360_GUEST_FAMILY = "course360_guest_purchase_v1";
export const guestHash = (value: string) => createHash("sha256").update(value).digest("hex");
export type GuestFamily = "course" | "download";
export type GuestItem = { family: GuestFamily; id: number; slug: string; title: string; pricingOptionId: number | null; amountMinor: number; currency: string; cutoff: string | null; maxDownloads: number | null; bumpId: number | null };
export type GuestSpec = { version: 1; items: GuestItem[]; pricingType: "free" | "one_time"; stripePriceId: string | null; feeMinor: number; baseUrl: string };
export type GuestCheckoutInput = { contentType: GuestFamily; slug: string; name: string; email: string; pricingOptionId?: number; selectedBumpIds?: number[]; promoCode?: string; origin?: string; termsAccepted: boolean };
export function guestEmail(value: string) { const email = value.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a valid recipient email." }); return email; }
/** Same reviewed two-decimal convention as digital bundles; no guessed currency exponents. */
const supportedGuestCurrencies = new Set("usd eur gbp cad aud nzd chf sek nok dkk pln czk huf ron bgn try mxn brl sgd hkd inr zar aed sar ils myr thb php idr".split(" "));
function guestCurrency(value: unknown): string {
  const currency = String(value).toLowerCase(); if (!/^[a-z]{3}$/.test(currency)) throw new Error("Invalid saved currency");
  if (!supportedGuestCurrencies.has(currency)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This saved guest purchase currency needs a reviewed minor-unit adapter; its offering remains partial, not excluded. Sign in to use the existing offer, or contact the school for purchase recovery." });
  return currency;
}
export function guestMinor(value: unknown): number {
  const text = String(value ?? ""); if (!/^\d+(?:\.\d{1,2})?$/.test(text)) throw new TRPCError({ code: "BAD_REQUEST", message: "This item needs a valid saved price." });
  const [whole, fraction = ""] = text.split("."); const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor < 0 || minor > 2147483647) throw new TRPCError({ code: "BAD_REQUEST", message: "Price is outside supported limits." }); return minor;
}
export function guestSpec(purchase: Course360GuestPurchase): GuestSpec {
  if (guestHash(purchase.spec) !== purchase.specHash) throw new Error("Guest immutable reservation digest mismatch");
  guestCurrency(purchase.currency); // Refuse old unsupported snapshots before provider retry or recipient review.
  const spec = JSON.parse(purchase.spec) as GuestSpec;
  if (spec.version !== 1 || !Array.isArray(spec.items) || !spec.items.length || spec.items.some(item => !["course", "download"].includes(item.family) || !Number.isSafeInteger(item.id) || item.id <= 0 || !Number.isSafeInteger(item.amountMinor) || item.amountMinor < 0 || item.currency !== purchase.currency || (item.cutoff !== null && !Number.isFinite(new Date(item.cutoff).getTime())) || (item.maxDownloads !== null && (!Number.isSafeInteger(item.maxDownloads) || item.maxDownloads < 0))) || spec.items.reduce((sum, item) => sum + item.amountMinor, 0) !== purchase.amountMinor) throw new Error("Invalid guest reservation spec");
  const main = spec.items[0]; if (main.family !== purchase.contentType || main.id !== purchase.contentId || main.slug !== purchase.contentSlug || main.bumpId !== null) throw new Error("Guest content parent mismatch");
  return spec;
}
export function guestMetadata(p: Course360GuestPurchase): Record<string, string> {
  return { type: COURSE360_GUEST_FAMILY, guest_purchase_id: p.id, org_id: String(p.orgId), gateway: p.gateway, stripe_account_id: p.accountId, livemode: String(p.livemode), spec_hash: p.specHash, recipient_hash: guestHash(p.recipientEmail), amount_minor: String(p.amountMinor), currency: p.currency, content_type: p.contentType, content_id: String(p.contentId), content_slug: p.contentSlug, claim_expires_at: String(p.claimExpiresAt.getTime()) };
}
export async function guestOwnedItem(db: any, family: GuestFamily, id: number, orgId: number, lock = false) {
  const table = family === "course" ? lmsCourses : digitalProducts;
  let query = db.select().from(table).where(and(eq(table.id, id), eq(table.orgId, orgId))).limit(1); if (lock) query = query.for("update");
  const [content] = await query;
  const available = family === "course" ? ["public", "hidden", "private", "published"].includes(content?.status) : content?.visibility === "published";
  if (!content || !available || content.enrollmentClosed === true) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This school item is unavailable or enrollment is closed. Contact the school for purchase recovery." });
  return content;
}
async function quoteItem(db: any, family: GuestFamily, content: any, pricingOptionId: number | undefined, reservedAt: Date): Promise<{ item: GuestItem; stripePriceId: string | null }> {
  const table = family === "course" ? lmsPricingOptions : digitalProductPrices;
  const parent = family === "course" ? lmsPricingOptions.courseId : digitalProductPrices.productId;
  const options = await db.select().from(table).where(and(eq(parent, content.id), eq(table.isActive, true)));
  const option = pricingOptionId ? options.find((row: any) => row.id === pricingOptionId) : family === "download" && options.length === 1 ? options[0] : null;
  if (pricingOptionId && !option || family === "download" && !option) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose one active saved pricing option for this item." });
  const pricing = option?.pricingType ?? option?.type ?? content.pricingType;
  if (!["free", "one_time"].includes(pricing) || option?.isTeamPricing || (option?.trialDays ?? content.trialDays ?? 0) > 0) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Guest purchase currently supports individual free and one-time course/download prices. Recurring, trial, installment and team offers remain available through their existing signed-in flow and need a guest lifecycle adapter." });
  const currency = guestCurrency(option?.currency ?? content.currency ?? "usd");
  const amountMinor = guestMinor(option?.price ?? option?.amount ?? content.price);
  if (pricing === "free" && amountMinor !== 0) throw new Error("Saved free pricing is inconsistent");
  const maxDownloads = family === "download" ? content.defaultMaxDownloads ?? null : null;
  if (maxDownloads !== null && (!Number.isSafeInteger(maxDownloads) || maxDownloads < 0)) throw new Error("Invalid configured download count");
  return { item: { family, id: content.id, slug: content.slug, title: content.title, pricingOptionId: option?.id ?? null, amountMinor, currency, cutoff: course360LaunchSchoolCommerceOneTimeCutoff(content, family, reservedAt)?.toISOString() ?? null, maxDownloads, bumpId: null }, stripePriceId: option?.stripePriceId ?? content.stripePriceId ?? null };
}
export async function queueGuestJob(tx: any, purchaseId: string, kind: "proof" | "grant", now = new Date()) {
  const id = `${purchaseId}:${kind}`;
  await tx.insert(course360GuestJobs).values({ id, purchaseId, kind, state: "pending", attempts: 0, nextAttemptAt: now, createdAt: now }).onDuplicateKeyUpdate({ set: { id } });
}
/** All commercial values are server-owned; browser origin is never a return URL authority. */
export async function createCourse360GuestCheckout(db: any, req: any, input: GuestCheckoutInput) {
  if (!input.termsAccepted) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Review and accept this school's purchase terms before continuing." });
  if (input.promoCode?.trim()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Guest discount reservation needs a shared atomic coupon-use adapter. No payment was created; sign in to use this offer, or ask the school for assistance." });
  const email = guestEmail(input.email), name = input.name.trim(); if (!name || name.length > 255) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter the recipient name." });
  const table = input.contentType === "course" ? lmsCourses : digitalProducts;
  const matches = await db.select().from(table).where(eq(table.slug, input.slug));
  if (matches.length !== 1) throw new TRPCError({ code: "NOT_FOUND", message: "Item not found or ambiguous. Use the school's exact purchase link." });
  const content = await guestOwnedItem(db, input.contentType, matches[0].id, matches[0].orgId);
  const org = await assertCourse360LaunchSchoolCommerceHost(db, req, content.orgId);
  const now = new Date(), main = await quoteItem(db, input.contentType, content, input.pricingOptionId, now), items = [main.item];
  const bumpIds = [...new Set(input.selectedBumpIds ?? [])].sort((a, b) => a - b);
  for (const id of bumpIds) {
    const [bump] = await db.select().from(orderBumps).where(and(eq(orderBumps.id, id), eq(orderBumps.orgId, org.id), eq(orderBumps.isActive, true))).limit(1);
    if (!bump || bump.triggerProductType !== input.contentType || bump.triggerProductId !== content.id || (bump.pricingOptionId != null && bump.pricingOptionId !== main.item.pricingOptionId) || bump.placement !== "during_checkout" || bump.bumpMode === "upgrade" || !["course", "download"].includes(bump.bumpProductType)) throw new TRPCError({ code: "BAD_REQUEST", message: "This add-on needs its own supported school purchase adapter." });
    const family = bump.bumpProductType as GuestFamily, added = await guestOwnedItem(db, family, bump.bumpProductId, org.id);
    const quote = await quoteItem(db, family, added, undefined, now);
    if (quote.item.currency !== main.item.currency) throw new Error("Guest add-on currency mismatch");
    const discount = bump.discountPercent ?? 0; if (!Number.isSafeInteger(discount) || discount < 0 || discount > 100) throw new Error("Invalid add-on discount");
    quote.item.amountMinor = bump.discountedPrice != null ? guestMinor(bump.discountedPrice) : Math.round(quote.item.amountMinor * (100 - discount) / 100);
    quote.item.bumpId = id; items.push(quote.item);
  }
  const amountMinor = items.reduce((total, item) => total + item.amountMinor, 0); if (!Number.isSafeInteger(amountMinor) || amountMinor > 2147483647) throw new Error("Invalid total");
  await assertCourse360HostedPersistenceReady(db, false);
  // Assert support tables exist before any provider action. No request-time DDL.
  await db.select().from(purchases).limit(1); await db.select().from(course360GuestProofs).limit(1); await db.select().from(course360GuestJobs).limit(1);
  await db.select().from(course360GuestIdentityLocks).limit(1); await db.select().from(course360GuestDownloadCounters).limit(1);
  const baseUrl = getOrgBaseUrl(org.slug, org.customDomain, org.domainVerificationStatus);
  if (!baseUrl.startsWith("https://")) throw new Error("Guest purchase needs an HTTPS school URL");
  const gateway = amountMinor ? await resolveCourse360HostedGateway(org, "", db) : null;
  let endpoint: any = null, feeMinor = 0;
  if (gateway) {
    const rows = await db.select().from(course360SchoolStripeEndpoints).where(and(eq(course360SchoolStripeEndpoints.orgId, org.id), eq(course360SchoolStripeEndpoints.gateway, gateway.gateway), eq(course360SchoolStripeEndpoints.accountId, gateway.accountId), eq(course360SchoolStripeEndpoints.active, 1)));
    if (rows.length !== 1) throw new Error("Guest checkout requires one exact protected endpoint"); endpoint = rows[0];
    const bound = await resolveCourse360SchoolStripeEndpoint(db, endpoint.id); if (bound.orgId !== org.id || bound.gateway.accountId !== gateway.accountId) throw new Error("Merchant registry changed");
    if (main.stripePriceId) {
      const price = await gateway.stripe.prices.retrieve(main.stripePriceId, {}, gateway.requestOptions);
      if (!price.active || price.type !== "one_time" || price.currency !== main.item.currency || price.unit_amount !== main.item.amountMinor || price.livemode !== bound.livemode) throw new Error("Saved provider price does not match exact school quote");
    }
    const [plan] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, org.id)).limit(1);
    const fee = (PLAN_LIMITS[plan?.plan as keyof typeof PLAN_LIMITS] ?? PLAN_LIMITS.free).teachificPayFeePercent;
    feeMinor = gateway.gateway === "connect" ? Math.round(amountMinor * fee / 100) : 0;
  }
  const spec: GuestSpec = { version: 1, items, pricingType: amountMinor ? "one_time" : "free", stripePriceId: main.stripePriceId, feeMinor, baseUrl };
  const serialized = JSON.stringify(spec), id = randomUUID();
  const reservation = { id, orgId: org.id, recipientEmail: email, recipientName: name, gateway: gateway?.gateway ?? "free", accountId: gateway?.accountId ?? `school:${org.id}`, endpointId: endpoint?.id ?? null, livemode: endpoint?.livemode ?? 0, contentType: input.contentType, contentId: content.id, contentSlug: content.slug, spec: serialized, specHash: guestHash(serialized), amountMinor, currency: main.item.currency, state: amountMinor ? "reserved" : "paid_pending_proof", createdAt: now, checkoutExpiresAt: new Date(now.getTime() + 30 * 60000), claimExpiresAt: new Date(now.getTime() + 7 * 86400000), paidAt: amountMinor ? null : now };
  await db.transaction(async (tx: any) => {
    await tx.insert(purchases).values(reservation);
    if (!amountMinor) await queueGuestJob(tx, id, "proof", now);
  });
  const [purchase] = await db.select().from(purchases).where(eq(purchases.id, id)).limit(1);
  if (!purchase) throw new Error("Guest reservation not persisted");
  if (!gateway) return { type: "free" as const, purchaseId: id, checkoutUrl: null, reviewUrl: `${baseUrl}/guest-purchase/pending?school=${org.id}`, state: "paid_pending_proof", requiresMailboxProof: true };
  const meta = guestMetadata(purchase);
  const params: NonNullable<Parameters<Stripe["checkout"]["sessions"]["create"]>[0]> = { mode: "payment", client_reference_id: id, customer_email: email, metadata: meta, expires_at: Math.floor(purchase.checkoutExpiresAt.getTime() / 1000),
    success_url: `${baseUrl}/guest-purchase/pending?school=${org.id}`, cancel_url: `${baseUrl}/checkout/${input.contentType}/${encodeURIComponent(content.slug)}`,
    line_items: items.map(item => ({ price_data: { currency: item.currency, product_data: { name: item.title }, unit_amount: item.amountMinor }, quantity: 1 })),
    payment_intent_data: { metadata: meta, ...(feeMinor ? { application_fee_amount: feeMinor } : {}) } };
  // Idempotency key remains stable for exact recovery after process/ack loss.
  const session = await gateway.stripe.checkout.sessions.create(params, { ...gateway.requestOptions, idempotencyKey: `course360-guest:${id}` });
  if (!session.id || !session.url || session.livemode !== (purchase.livemode === 1) || session.mode !== "payment") throw new Error("Provider Checkout identity mismatch; reservation retained for recovery");
  await db.transaction(async (tx: any) => {
    const [locked] = await tx.select().from(purchases).where(eq(purchases.id, id)).for("update").limit(1);
    if (!locked || (locked.sessionId && locked.sessionId !== session.id)) throw new Error("Checkout session reservation mismatch");
    await tx.update(purchases).set({ sessionId: session.id, sessionUrl: session.url, ...(locked.state === "reserved" ? { state: "open" } : {}) }).where(eq(purchases.id, id));
  });
  return { type: "paid" as const, purchaseId: id, checkoutUrl: session.url, reviewUrl: `${baseUrl}/guest-purchase/pending?school=${org.id}`, state: "pending_payment", requiresMailboxProof: true };
}
