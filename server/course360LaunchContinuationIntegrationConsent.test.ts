import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { organizations, orgMembers, users, userActiveOrg, orgSubscriptions } from "../drizzle/schema";
import { course360PaymentCheckouts as checkouts, course360PaymentSlots as slots, course360PaymentTrialHistory as history } from "./lib/course360PaymentTables";
const m=vi.hoisted(()=>({prices:{starter_monthly:"price_starter_monthly",studio_web_monthly:"price_studio_web_monthly"} as Record<string,string>}));
vi.mock("./stripePlans",()=>({STRIPE_PRICE_IDS:m.prices,getStripe:()=>({prices:{retrieve:async(id:string)=>({id,active:true,livemode:false,type:"recurring",currency:"usd",unit_amount:id.includes("studio")?3997:3997,recurring:{interval:"month",interval_count:1,usage_type:"licensed"},billing_scheme:"per_unit",product:{id:"prod_synthetic",active:true}})}}),PLAN_LIMITS:{},getPlatformPaymentReadiness:()=>({ready:false})}));
vi.mock("./_core/env",()=>({ENV:{isProduction:false}}));
import { configureCourse360PaymentLedger, reserveCourse360PaymentCheckout } from "./lib/course360PaymentLedger";
import { course360ContinuationConsentService, resolveCourse360ContinuationConsentAuthority } from "./lib/course360LaunchContinuationConsentAuthority";
import type { Course360CheckoutDisclosureRequest } from "../shared/course360CheckoutConsent";
let db:ReturnType<typeof course360LaunchCorrectiveRegressionDb>;
const identity={accountId:"acct_synthetic",livemode:false};
const request:Course360CheckoutDisclosureRequest={target:"standalone",product:"studio",selection:"web",interval:"monthly",origin:"https://course360.app"};
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
beforeEach(()=>{
 vi.stubEnv("JWT_SECRET","synthetic-consent-secret-not-a-credential");db=course360LaunchCorrectiveRegressionDb();
 db.seed(users,[{id:10,role:"member",email:"author@example.test",studioAccess:"none",studioTrialEndsAt:null}]);
 db.seed(organizations,[{id:7,isActive:true,slug:"academy"}]);db.seed(orgMembers,[{id:1,orgId:7,userId:10,role:"org_admin"}]);db.seed(userActiveOrg,[{userId:10,orgId:7}]);
 configureCourse360PaymentLedger({getDb:async()=>db, ...identity});m.prices.studio_web_monthly="price_studio_web_monthly";
});
async function signed(req=request){const quote=course360ContinuationConsentService().issue(req,await resolveCourse360ContinuationConsentAuthority(db,req,identity,10));return {request:req,acknowledgement:{version:1 as const,accepted:true as const,quoteToken:quote.quoteToken,disclosureHash:quote.disclosureHash},quote};}
function input(consent:any){return {orgId:7,userId:10,product:"studio" as const,selection:"web",interval:"monthly" as const,trialEligible:true,billingConsent:consent,params:{mode:"subscription" as const,line_items:[{price:m.prices.studio_web_monthly,quantity:1}],subscription_data:{trial_period_days:14},metadata:{product_type:"studio",access_tier:"web",org_id:"7",user_id:"10",interval:"monthly"}}};}
describe("fresh mounted-consent authority inside durable reservation",()=>{
 it("reads school/member/trial state without reservation/history writes",async()=>{const {quote}=await signed();expect(quote.trialDays).toBe(14);expect(db.rows(slots)).toEqual([]);expect(db.rows(checkouts)).toEqual([]);expect(db.rows(history)).toEqual([]);});
 it("verified acknowledgement creates exact card-required 14-day reserved spec",async()=>{const c=await signed();const row=await reserveCourse360PaymentCheckout(input(c));expect(row.trial).toBe(true);expect(JSON.parse(row.spec)).toMatchObject({payment_method_collection:"always",subscription_data:{trial_period_days:14},line_items:[{price:"price_studio_web_monthly",quantity:1}]});expect(db.rows(history)).toHaveLength(1);expect(row.spec).not.toContain(c.acknowledgement.quoteToken);});
 it.each(["actor_email","role","school","membership","price","trial_history"])("fresh %s drift rejects before durable writes",async(kind)=>{const c=await signed();if(kind==="actor_email")db.rows(users)[0].email="other@example.test";if(kind==="role")db.rows(users)[0].role="site_admin";if(kind==="school")db.rows(userActiveOrg)[0].orgId=8;if(kind==="membership")db.rows(orgMembers)[0].role="member";if(kind==="price")m.prices.studio_web_monthly="price_changed";if(kind==="trial_history")db.seed(history,[{id:hash("app:7:10:studio"),orgId:7,userId:10,product:"studio",reservationId:"historic"}]);await expect(reserveCourse360PaymentCheckout(input(c))).rejects.toThrow();expect(db.rows(checkouts)).toEqual([]);expect(db.rows(slots)).toEqual([]);});
 it("explicit nontrial disclosure cannot acquire trial from caller hint",async()=>{db.seed(history,[{id:hash("app:7:10:studio"),orgId:7,userId:10,product:"studio",reservationId:"historic"}]);const c=await signed();expect(c.quote.trialDays).toBe(0);const row=await reserveCourse360PaymentCheckout(input(c));expect(row.trial).toBe(false);expect(JSON.parse(row.spec).subscription_data).not.toHaveProperty("trial_period_days");});
 it("fresh acknowledgement reuses actual saved trial without claiming history again",async()=>{const first=await reserveCourse360PaymentCheckout(input(await signed()));const quote=await signed();expect(quote.quote.trialDays).toBe(14);const reused=await reserveCourse360PaymentCheckout(input(quote));expect(reused.id).toBe(first.id);expect(db.rows(checkouts)).toHaveLength(1);expect(db.rows(history)).toHaveLength(1);});
 it.each(["hash","token","missing_acceptance"])("forged %s rejects before trial and reservation",async kind=>{const c=await signed();if(kind==="hash")c.acknowledgement.disclosureHash="0".repeat(64);if(kind==="token")c.acknowledgement.quoteToken+="x";if(kind==="missing_acceptance")(c.acknowledgement as any).accepted=false;await expect(reserveCourse360PaymentCheckout(input(c))).rejects.toThrow();expect(db.rows(history)).toEqual([]);expect(db.rows(checkouts)).toEqual([]);});
 it("missing authorized signing secret blocks disclosure; no generated fallback secret",async()=>{vi.stubEnv("JWT_SECRET","");await expect(signed()).rejects.toMatchObject({code:"PRECONDITION_FAILED"});expect(db.rows(history)).toEqual([]);});
 it("initial-school disclosed history includes saved starter-trial flag",async()=>{db.seed(orgSubscriptions,[{id:1,orgId:7,starterTrialClaimed:true,stripeSubscriptionId:null}]);const c=await signed({target:"school",product:"platform",selection:"starter",interval:"monthly",origin:"https://course360.app"});expect(c.quote.trialDays).toBe(0);});
});
