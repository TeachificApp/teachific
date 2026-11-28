import { describe,it,expect,vi } from "vitest";
import * as schema from "../drizzle/schema";
import { course360LaunchPaidToolsDatabase,course360LaunchPaidToolsProcedure } from "./course360LaunchPaidToolsTestHarness";
import { course360LaunchPaidToolsClaimOwned } from "./lib/course360LaunchPaidToolsMarketing";

describe("retained campaign send waits for positive provider acceptance",()=>{
 it.each([true,false])("provider acceptance=%s is reflected in durable campaign and recipient state",async(accepted)=>{
  const campaign={id:1,orgId:10,status:"draft",subject:"Synthetic",htmlBody:"Synthetic retained template"};const rows=new Map<any,any[]>([[schema.emailCampaigns,[campaign]],[schema.organizations,[{id:10,ownSendGridKeyEncrypted:"synthetic-key-not-a-real-secret"}]]]);const writes:any[]=[];const db=course360LaunchPaidToolsDatabase(rows,writes),provider=vi.fn(async()=>accepted);
  const send=course360LaunchPaidToolsProcedure("./emailCampaignsRouter.ts","send",{getDb:async()=>db,requireCourse360LaunchPaidToolsMarketingOrg:async()=>10,assertCourse360LaunchPaidToolsMarketing:async()=>db,resolveOrgRecipients:async()=>[{id:3,email:"synthetic@example.test"}],course360LaunchPaidToolsClaimOwned,course360LaunchPaidToolsRecipientSuppressed:async()=>false,claimCourse360LaunchPaidToolsRecipient:async()=>true,completeCourse360LaunchPaidToolsRecipient:vi.fn(async()=>{}),ensureUnsubscribeToken:async()=>"synthetic-token",composeCampaignEmailHtml:(s:string)=>s,sendOrgEmail:provider});
  const result=await send({ctx:{user:{id:2,role:"org_admin"}},input:{orgId:10,campaignId:1}});expect(provider).toHaveBeenCalledTimes(1);expect(result.sentCount).toBe(accepted?1:0);expect(result.failedCount).toBe(accepted?0:1);expect(campaign.status).toBe(accepted?"sent":"failed");expect(rows.get(schema.emailCampaignRecipients)![0].status).toBe(accepted?"sent":"failed");await expect(send({ctx:{user:{id:2,role:"org_admin"}},input:{orgId:10,campaignId:1}})).rejects.toThrow("already");expect(provider).toHaveBeenCalledTimes(1);
 });
});
