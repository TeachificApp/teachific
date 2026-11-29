import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { digitalPurchases } from "../../drizzle/schema";
import { course360EntitlementTargets as targets, course360EntitlementSources as sources } from "./course360HostedCheckoutTables";
import { hostedCanonicalAccess, hostedCanonicalFingerprint, hostedSourceAccess } from "./course360HostedCheckoutEntitlements";
import { deliverCourse360GuestDownload } from "./course360LaunchContinuationGuestDownload";
/** Independently eligible canonical/manual or non-guest sources retain delivery.
 * Guest-only authority must use exact immutable purchase counts, including free
 * guest purchases. Mutable public isFree must not bypass an existing guest source. */
export async function course360ContinuationGuestFileDelivery(db:any,req:any,input:{orgId:number;userId:number;productId:number;fileId:number}) {
  const id=createHash("sha256").update(JSON.stringify([input.orgId,input.userId,"download",input.productId])).digest("hex");
  const [target]=await db.select().from(targets).where(eq(targets.id,id)).limit(1);
  if(!target)return {guestOnly:false as const};
  const rows=await db.select().from(digitalPurchases).where(and(eq(digitalPurchases.userId,input.userId),eq(digitalPurchases.productId,input.productId)));
  if(rows.some((row:any)=>(!target.projection || row.id!==target.canonicalId || hostedCanonicalFingerprint("download",row)!==target.projection) && hostedCanonicalAccess("download",row)))return {guestOnly:false as const};
  const all=await db.select().from(sources).where(and(eq(sources.targetId,id),eq(sources.orgId,input.orgId),eq(sources.userId,input.userId)));
  const active=all.filter((source:any)=>hostedSourceAccess(source));
  if(active.some((source:any)=>!source.purchaseId.startsWith("guest:")))return {guestOnly:false as const};
  const guests=active.filter((source:any)=>source.purchaseId.startsWith("guest:")).sort((a:any,b:any)=>a.id.localeCompare(b.id));
  if(!guests.length)return {guestOnly:all.some((source:any)=>source.purchaseId.startsWith("guest:")),url:null};
  // Exact chosen source failure is not bypassed by another expired or exhausted
  // source. A recipient may deliberately choose another purchase in its page.
  const result=await deliverCourse360GuestDownload(db,req,input.userId,guests[0].purchaseId.slice(6),input.fileId);
  return {guestOnly:true as const,url:result.url};
}
