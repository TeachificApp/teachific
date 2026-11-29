import { createCourse360CheckoutConsentService } from "./lib/course360CheckoutConsent";
import type { Course360CheckoutDisclosureRequest, Course360CheckoutAcknowledgement } from "../shared/course360CheckoutConsent";
import { COURSE360_PRICES, course360StripeCents, type Course360PriceKey } from "../shared/course360Pricing";
import { COURSE360_CROSS_TOOL_OFFERS } from "../shared/course360CrossToolOffers";
/** Test-only explicit disclosure. It is a synthetic service reply for inherited
 * rendered/mocked reservation boundaries, never production authority or login. */
export function course360SyntheticDisclosure(request: Course360CheckoutDisclosureRequest) {
 const entry=request.product==="package"?COURSE360_CROSS_TOOL_OFFERS[request.selection as keyof typeof COURSE360_CROSS_TOOL_OFFERS]:COURSE360_PRICES[(request.product==="platform"?request.selection:`${request.product}_${request.selection}`) as Course360PriceKey];
 return createCourse360CheckoutConsentService({signingKey:Buffer.alloc(32,7)}).issue(request,{actorBinding:"synthetic-actor",schoolBinding:"synthetic-school",accountId:"acct_synthetic",livemode:false,priceId:"price_synthetic",recurringAmountCents:course360StripeCents(entry[request.interval]),currency:"usd",interval:request.interval,trialEligible:true});
}
export const course360SyntheticAcknowledgement:Course360CheckoutAcknowledgement={version:1,accepted:true,quoteToken:"synthetic-mocked-reservation-boundary-only",disclosureHash:"7".repeat(64)};
export const course360SyntheticDisclosureApi={useMutation:()=>({mutateAsync:async(request:Course360CheckoutDisclosureRequest)=>course360SyntheticDisclosure(request)})};
