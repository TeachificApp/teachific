import { createHash } from "node:crypto";
import { and, eq, lte, or, isNull } from "drizzle-orm";
import { course360ContinuationSchoolInbox as inbox } from "./course360LaunchContinuationInboxTables";
import { course360GuestJobs as jobs } from "./course360LaunchContinuationGuestTables";
import { COURSE360_GUEST_FAMILY } from "./course360LaunchContinuationGuestCheckout";
import { COURSE360_DIGITAL_BUNDLE_FAMILY } from "./course360LaunchContinuationDigitalBundleAuthority";
import { dispatchCourse360GuestSignedInbox, runCourse360GuestJob, type Course360GuestMailTransport } from "./course360LaunchContinuationGuest";
import { dispatchCourse360DigitalBundleVerifiedEvent } from "./course360LaunchContinuationDigitalBundleFulfillment";
import type { HostedGateway } from "./course360HostedCheckout";
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
/** Application-native bounded retry entry; no timer, provider operation or service
 * starts on import. Runtime installation remains separately owned by operations. */
export async function runCourse360ContinuationGuestJobs(db:any, send?:Course360GuestMailTransport, limit=20) {
  const now=new Date();
  const pending=await db.select().from(jobs).where(and(or(eq(jobs.state,"pending"),eq(jobs.state,"retry"),eq(jobs.state,"leased")),lte(jobs.nextAttemptAt,now),or(isNull(jobs.leaseUntil),lte(jobs.leaseUntil,now)))).limit(Math.min(20,Math.max(1,limit)));
  const results=[];for(const job of pending)results.push(await runCourse360GuestJob(db,job.id,send));return results;
}
/** ONLY called by the raw-signature verified protected school ingress. New
 * commerce, event digest and completion commit together; exceptions roll back
 * both and provider retry remains required. Original financial branch untouched. */
export async function dispatchCourse360ContinuationSchoolInbox(input:{db:any;event:any;verifiedOrgId:number;verifiedAccountId:string;endpointId:string;verifiedLivemode:boolean;gateway:HostedGateway}, send?:Course360GuestMailTransport) {
  const {db,event}=input, family=event.data?.object?.metadata?.type;
  if(![COURSE360_GUEST_FAMILY,COURSE360_DIGITAL_BUNDLE_FAMILY].includes(family))return {handled:false as const};
  if(!event.id || event.livemode!==input.verifiedLivemode || input.gateway.accountId!==input.verifiedAccountId || (input.gateway.gateway==="connect"?event.account!==input.verifiedAccountId:event.account!=null))throw new Error("Verified school Inbox identity required");
  const id=hash(JSON.stringify([input.endpointId,input.verifiedAccountId,input.verifiedLivemode,event.id])),payloadHash=hash(JSON.stringify(event));
  const result=await db.transaction(async(tx:any)=>{
    await tx.insert(inbox).values({id,orgId:input.verifiedOrgId,endpointId:input.endpointId,accountId:input.verifiedAccountId,livemode:Number(input.verifiedLivemode),eventId:event.id,eventType:event.type,payloadHash,state:"pending",createdAt:new Date()}).onDuplicateKeyUpdate({set:{id}});
    const [row]=await tx.select().from(inbox).where(eq(inbox.id,id)).for("update").limit(1);
    if(!row || row.payloadHash!==payloadHash || row.orgId!==input.verifiedOrgId)throw new Error("School Inbox event identity changed");
    if(row.state==="completed")return {handled:true as const,duplicate:true};
    // Guest helper's transaction participates in this exact outer commit, not a
    // new connection/independent transaction. Drizzle methods stay on tx.
    const joined=Object.create(tx);joined.transaction=(work:any)=>work(tx);
    const dispatched=family===COURSE360_GUEST_FAMILY?await dispatchCourse360GuestSignedInbox({...input,db:joined}):await dispatchCourse360DigitalBundleVerifiedEvent({tx,event,verified:{orgId:input.verifiedOrgId,endpointId:input.endpointId,accountId:input.verifiedAccountId,gateway:input.gateway.gateway,livemode:input.verifiedLivemode}});
    if(!dispatched.handled)throw new Error("School commerce lifecycle adapter must retry");
    await tx.update(inbox).set({state:"completed",completedAt:new Date()}).where(and(eq(inbox.id,id),eq(inbox.state,"pending")));
    return {handled:true as const,duplicate:false};
  });
  // Replayed delivery also retries existing durable jobs, but never rolls a
  // completed Inbox back on transport uncertainty. Only safe job errors persist.
  if(family===COURSE360_GUEST_FAMILY) {
    const purchaseId=event.data.object.metadata?.guest_purchase_id;
    if(purchaseId)await runCourse360GuestJob(db,`${purchaseId}:proof`,send);
  }
  return result;
}
