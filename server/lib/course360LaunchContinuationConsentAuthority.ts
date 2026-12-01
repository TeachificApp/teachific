import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { organizations, orgMembers, orgSubscriptions, users, userActiveOrg } from "../../drizzle/schema";
import { course360PaymentCheckouts, course360PaymentSlots, course360PaymentTrialHistory } from "./course360PaymentTables";
import { getStripe, STRIPE_PRICE_IDS } from "../stripePlans";
import { course360CrossToolPriceId } from "./course360CrossToolVerifiedCatalog";
import { COURSE360_PRICES, course360StripeCents, type Course360PriceKey } from "../../shared/course360Pricing";
import { COURSE360_CROSS_TOOL_OFFERS } from "../../shared/course360CrossToolOffers";
import { createCourse360CheckoutConsentService, type Course360CheckoutConsentAuthority } from "./course360CheckoutConsent";
import type { Course360CheckoutAcknowledgement, Course360CheckoutDisclosureRequest } from "../../shared/course360CheckoutConsent";
import { assertCourse360PublicCrossToolPurchase } from "./course360PublicOfferingGuard";
import { assertCourse360PrivateToolPurchase } from "./course360PrivateToolPurchase";
import { course360IsPrivateTool } from "../../shared/course360PublicOffering";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export type Course360BillingConsent = { request: Course360CheckoutDisclosureRequest; acknowledgement: Course360CheckoutAcknowledgement };
/** Reuses the existing authorized server signing secret; no new key, environment
 * mutation, persistence, provider operation or customer authentication. */
export function course360ContinuationConsentService() {
  if (!process.env.JWT_SECRET) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Billing disclosure signing is unavailable. Contact support." });
  return createCourse360CheckoutConsentService({ signingKey: createHash("sha256").update("course360-billing-consent-v1\0").update(process.env.JWT_SECRET).digest() });
}
export async function resolveCourse360ContinuationConsentAuthority(db: any, request: Course360CheckoutDisclosureRequest, identity: {accountId: string; livemode: boolean}, actorId?: number, lock = false): Promise<Course360CheckoutConsentAuthority> {
  // Historical consent/fulfillment is retained, but no fresh private purchase quote.
  if (["package"].includes(request.product) || ["package_new_school", "package_existing_school"].includes(request.target)) assertCourse360PublicCrossToolPurchase();
  if (request.target === "standalone") await assertCourse360PrivateToolPurchase({ orgId: request.orgId, userId: actorId, product: request.product, selection: request.selection });
  const { matchesVerifiedMemberCustomDomain, parseApprovedPlatformCheckoutOrigin, parseApprovedPlatformSignupOrigin } = await import("../stripeRouter");
  const signup = request.target === "new_school" || request.target === "package_new_school";
  let orgId: number | null = null, user: any, school: any;
  if (signup) {
    if (!parseApprovedPlatformSignupOrigin(request.origin)) throw new TRPCError({code:"BAD_REQUEST",message:"Checkout return URL is not permitted."});
  } else {
    if (!actorId) throw new TRPCError({code:"UNAUTHORIZED",message:"Sign in before reviewing this purchase."});
    let query = db.select().from(users).where(eq(users.id, actorId)); if(lock) query=query.for("update");
    [user] = await query.limit(1);
    if(!user) throw new TRPCError({code:"UNAUTHORIZED",message:"Current purchaser identity unavailable."});
    const [selection] = await db.select().from(userActiveOrg).where(eq(userActiveOrg.userId, actorId)).limit(1);
    orgId=selection?.orgId;
    if(!orgId) throw new TRPCError({code:"FORBIDDEN",message:"Select an active school before reviewing checkout."});
    if(request.target==="standalone" && request.orgId!==undefined && request.orgId!==orgId) throw new TRPCError({code:"FORBIDDEN",message:"The selected school changed. Reload the approved payment request."});
    query=db.select().from(organizations).where(eq(organizations.id, orgId));if(lock)query=query.for("update");[school]=await query.limit(1);
    query=db.select().from(orgMembers).where(and(eq(orgMembers.orgId, orgId!),eq(orgMembers.userId, actorId)));if(lock)query=query.for("update");const members=await query;
    // School/package billing matches the mounted routes: platform support is
    // not purchased authority, even when the school owner is the purchaser.
    // Standalone author purchases retain their separately reviewed policy.
    if(!school?.isActive || members.length!==1 || (request.target==="standalone" ? !(["site_owner","site_admin"].includes(user.role) || ["org_admin","org_super_admin","sub_admin"].includes(members[0].role) || members[0].memberSubRole==="instructor") : !["org_admin","org_super_admin"].includes(members[0].role))) throw new TRPCError({code:"FORBIDDEN",message:"Current exact-school purchase authority required."});
    let permitted=!!parseApprovedPlatformCheckoutOrigin(request.origin);
    try {const url=new URL(request.origin);permitted ||= url.protocol==="https:" && !url.username && !url.password && !url.port && (url.hostname===`${school.slug}.course360.app` || matchesVerifiedMemberCustomDomain(url.hostname,[school]));}catch{}
    if(!permitted)throw new TRPCError({code:"BAD_REQUEST",message:"Checkout return URL is not permitted for the selected school."});
  }
  const priceId=request.product==="package" ? course360CrossToolPriceId(process.env,request.selection as keyof typeof COURSE360_CROSS_TOOL_OFFERS,request.interval) : STRIPE_PRICE_IDS[`${request.product==="platform"?request.selection:`${request.product}_${request.selection}`}_${request.interval}`];
  const entry=request.product==="package"?COURSE360_CROSS_TOOL_OFFERS[request.selection as keyof typeof COURSE360_CROSS_TOOL_OFFERS]:COURSE360_PRICES[(request.product==="platform"?request.selection:`${request.product}_${request.selection}`) as Course360PriceKey];
  if(!priceId || !entry)throw new TRPCError({code:"PRECONDITION_FAILED",message:"Verified approved billing price is unavailable."});
  // Fresh read-only original configured platform client, never browser/customer
  // price data or a cached readiness result. Called again within reservation tx.
  const stripe=getStripe(), options={timeout:12000,maxNetworkRetries:0};
  const price=await stripe.prices.retrieve(priceId,{},options);
  const amount=course360StripeCents(entry[request.interval]);
  const product=typeof price.product==="string"?await stripe.products.retrieve(price.product,{},options):price.product;
  if(price.id!==priceId || !price.active || price.livemode!==identity.livemode || price.type!=="recurring" || price.currency!=="usd" || price.unit_amount!==amount || price.recurring?.interval!==(request.interval==="annual"?"year":"month") || price.recurring?.interval_count!==1 || price.recurring?.usage_type!=="licensed" || price.billing_scheme!=="per_unit" || price.transform_quantity || !product || "deleted" in product || !product.active)throw new TRPCError({code:"PRECONDITION_FAILED",message:"Current provider catalog differs from the reviewed approved billing terms."});
  const slotKey=signup?hash(`signup:${"email" in request?request.email.trim().toLowerCase():""}`):hash(request.target==="standalone"?`app:${orgId}:${actorId}:${request.product}`:`school:${orgId}`);
  const slotId=hash(`${identity.accountId}:${identity.livemode}:${slotKey}`);
  const [slot]=await db.select().from(course360PaymentSlots).where(eq(course360PaymentSlots.id,slotId)).limit(1);
  const [history]=await db.select().from(course360PaymentTrialHistory).where(eq(course360PaymentTrialHistory.id,slotKey)).limit(1);
  let trialEligible=!history;
  if(!signup && request.target!=="standalone") {
    const [sub]=await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId,orgId!)).limit(1);
    trialEligible &&= !sub?.stripeSubscriptionId && !sub?.starterTrialClaimed;
  }
  if(request.target==="standalone") {
    const access=request.product==="studio"?user.studioAccess:request.product==="creator"?user.creatorAccess:user.quizCreatorAccess;
    const end=request.product==="studio"?user.studioTrialEndsAt:request.product==="creator"?user.creatorTrialEndsAt:user.quizCreatorTrialEndsAt;
    trialEligible &&= (!access || access==="none") && !end;
  }
  if(slot?.reservationId) {
    const [prior]=await db.select().from(course360PaymentCheckouts).where(eq(course360PaymentCheckouts.id,slot.reservationId)).limit(1);
    if(prior && ["reserved","open","completing"].includes(prior.state) && prior.userId===(signup?null:actorId) && prior.orgId===orgId && JSON.parse(prior.spec).line_items?.[0]?.price===priceId) trialEligible=prior.trial;
  }
  // An administrator payment request means payment BEFORE activation, never a
  // fresh or historical introductory trial. Public Quiz/LMS trials are unchanged.
  if(course360IsPrivateTool(request.product)) trialEligible=false;
  return {actorBinding:signup?`prospective:${hash(JSON.stringify(["email" in request?request.email.trim().toLowerCase():"","name" in request?request.name:""]))}`:`user:${user.id}:${hash(JSON.stringify([user.email,user.role]))}`,schoolBinding:signup?"new-school":`school:${orgId}`,accountId:identity.accountId,livemode:identity.livemode,priceId,recurringAmountCents:course360StripeCents(entry[request.interval]),currency:"usd",interval:request.interval,trialEligible};
}
export async function verifyCourse360ContinuationReservationConsent(db: any, input: {orgId:number|null;userId:number|null;params:any;billingConsent?:Course360BillingConsent}, identity:{accountId:string;livemode:boolean}) {
  if(!input.billingConsent)return; // Internal historical adapters remain compatible; every mounted producer requires the strict acknowledgement schema.
  const {request,acknowledgement}=input.billingConsent;
  const authority=await resolveCourse360ContinuationConsentAuthority(db,request,identity,input.userId??undefined,true);
  if(authority.schoolBinding!== (input.orgId?`school:${input.orgId}`:"new-school") || input.params.line_items?.length!==1 || input.params.line_items[0]?.price!==authority.priceId) throw new TRPCError({code:"CONFLICT",message:"Reserved school or price changed. Review fresh billing terms."});
  const verified=course360ContinuationConsentService().verify(acknowledgement,request,authority);
  return {...verified,trialEligible:authority.trialEligible};
}
