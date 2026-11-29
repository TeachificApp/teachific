import Stripe from "stripe";
import { beforeEach,describe,it,expect,vi } from "vitest";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
import { organizations,lmsCourses,users } from "../drizzle/schema";
import { course360GuestPurchases as purchases,course360GuestJobs as jobs } from "./lib/course360LaunchContinuationGuestTables";
import { course360ContinuationSchoolInbox as inbox } from "./lib/course360LaunchContinuationInboxTables";
const m=vi.hoisted(()=>({db:null as any,gateway:null as any,resolve:vi.fn(),send:vi.fn()}));
vi.mock("./db",()=>({getDb:async()=>m.db}));
vi.mock("./lib/course360HostedCheckout",async original=>({...await original<typeof import("./lib/course360HostedCheckout")>(),resolveCourse360HostedGateway:async()=>m.gateway}));
vi.mock("./lib/course360SchoolStripeGateway",()=>({resolveCourse360SchoolStripeEndpoint:(...args:any[])=>m.resolve(...args)}));
vi.mock("./_core/email",()=>({sendEmailViaOrg:(...args:any[])=>m.send(...args)}));
import { createCourse360GuestCheckout,guestMetadata } from "./lib/course360LaunchContinuationGuestCheckout";
import { handleCourse360SchoolStripeWebhook } from "./course360SchoolStripeWebhook";
const signing=new Stripe("sk_test_synthetic_inert"),secret="whsec_synthetic_not_deployed";
let event:any;
beforeEach(async()=>{
 vi.clearAllMocks();m.db=course360LaunchCorrectiveRegressionDb();m.db.seed(organizations,[{id:7,isActive:true,name:"Academy",slug:"academy"}]);m.db.seed(lmsCourses,[{id:41,orgId:7,title:"Original",slug:"original",status:"public",pricingType:"one_time",price:"25.00",currency:"usd",trialDays:0}]);
 const stripe={checkout:{sessions:{create:vi.fn(async(params:any)=>({id:"cs_synthetic",url:"https://checkout.stripe.com/synthetic",mode:params.mode,livemode:false})),retrieve:vi.fn()}},webhooks:signing.webhooks};
 m.gateway={gateway:"own_gateway",accountId:"acct_original",stripe,requestOptions:{}};m.resolve.mockResolvedValue({orgId:7,livemode:false,gateway:m.gateway,signingSecret:secret});m.send.mockResolvedValue(true);
 // Protected endpoint table is simulated by actual selected lookup in producer.
 const {course360SchoolStripeEndpoints}=await import("./lib/course360HostedCheckoutTables");m.db.seed(course360SchoolStripeEndpoints,[{id:"endpoint7",orgId:7,gateway:"own_gateway",accountId:"acct_original",livemode:0,active:1}]);
 await createCourse360GuestCheckout(m.db,{hostname:"academy.course360.app"},{contentType:"course",slug:"original",name:"Recipient",email:"recipient@example.test",termsAccepted:true});
 const p=m.db.rows(purchases)[0],meta=guestMetadata(p);const intent={id:"pi_synthetic",status:"succeeded",amount_received:p.amountMinor,currency:p.currency,livemode:false,application_fee_amount:null,metadata:meta};
 const session={id:p.sessionId,client_reference_id:p.id,mode:"payment",livemode:false,currency:p.currency,amount_total:p.amountMinor,customer_email:p.recipientEmail,customer:"cus_synthetic",metadata:meta,payment_intent:intent.id,subscription:null,expires_at:Math.floor(p.checkoutExpiresAt.getTime()/1000),status:"complete",payment_status:"paid"};
 stripe.checkout.sessions.retrieve.mockResolvedValue({...session,payment_intent:intent});event={id:"evt_synthetic",object:"event",created:Math.floor(Date.now()/1000),type:"checkout.session.completed",livemode:false,data:{object:session}};
});
async function deliver(value=event,bad=false){const body=JSON.stringify(value),signature=signing.webhooks.generateTestHeaderString({payload:body,secret:bad?"whsec_wrong":secret});let code=0,result:any;const res:any={status:(n:number)=>{code=n;return res;},json:(v:any)=>{result=v;return res;}};await handleCourse360SchoolStripeWebhook({body:Buffer.from(body),headers:{"stripe-signature":signature},params:{endpointId:"endpoint7"}} as any,res);return {code,result};}
describe("actual normal raw signed ingress reaches guest durable after-commit dispatcher",()=>{
 it("closed-tab verified paid event persists Inbox/payment and delivers proof only after commit",async()=>{m.send.mockImplementation(async()=>{expect(m.db.rows(inbox)[0].state).toBe("completed");expect(m.db.rows(purchases)[0].state).toBe("paid_pending_proof");expect(m.db.journal.some((entry:any)=>entry.transaction==="commit")).toBe(true);return true;});expect((await deliver()).code).toBe(200);expect(m.db.rows(inbox)).toHaveLength(1);expect(m.db.rows(jobs)[0].state).toBe("done");expect(m.send).toHaveBeenCalledTimes(1);expect(m.db.rows(users)).toEqual([]);});
 it("invalid actual signature writes no Inbox/purchase/proof identity state",async()=>{expect((await deliver(event,true)).code).toBe(400);expect(m.db.rows(inbox)).toEqual([]);expect(m.db.rows(purchases)[0].state).toBe("open");expect(m.send).not.toHaveBeenCalled();});
 it("replay returns duplicate and never emits an additional consumed proof email",async()=>{await deliver();expect((await deliver()).result.duplicate).toBe(true);expect(m.send).toHaveBeenCalledTimes(1);expect(m.db.rows(inbox)).toHaveLength(1);});
 it("signed stale or copied commercial terms rollback Inbox for provider retry",async()=>{event.data.object.amount_total=1;expect((await deliver()).code).toBe(500);expect(m.db.rows(inbox)).toEqual([]);expect(m.db.rows(purchases)[0].state).toBe("open");expect(m.send).not.toHaveBeenCalled();});
 it("uncertain mail delivery retains paid/inbox commit and durable retry, no auth grant",async()=>{m.send.mockRejectedValue(new Error("synthetic lost mail ack"));expect((await deliver()).code).toBe(200);expect(m.db.rows(inbox)[0].state).toBe("completed");expect(m.db.rows(jobs)[0].state).toBe("retry");expect(m.db.rows(users)).toEqual([]);});
});
