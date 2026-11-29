// @vitest-environment jsdom
import React,{act} from "react";
import { createRoot } from "react-dom/client";
import { describe,it,expect,vi } from "vitest";
const seams=vi.hoisted(()=>({role:{orgId:10,userId:3,isActive:true,role:"web"} as any,issued:{orgId:10,userId:3,licenseKey:"C360-QF1-synthetic-server-key"},download:vi.fn(async(..._args: any[])=>"synthetic.quiz"),issue:vi.fn(),recover:vi.fn()}));
vi.mock("@/hooks/useAuth",()=>({useAuth:()=>({user:{id:3}})}));
vi.mock("@/hooks/useOrgScope",()=>({useOrgScope:()=>({orgId:10})}));
vi.mock("../client/src/quiz-creator/lib/quizFile",()=>({downloadQuiz:seams.download,openQuizFile:vi.fn()}));
vi.mock("../client/src/quiz-creator/lib/useQuizCurrentCloudSave",()=>({useQuizCurrentCloudSave:()=>({saveCurrent:vi.fn()})}));
vi.mock("../client/src/quiz-creator/components/ScormImportDialog",()=>({ScormImportDialog:()=>null}));
vi.mock("@/components/ui/dialog",()=>({Dialog:()=>null,DialogContent:()=>null,DialogFooter:()=>null,DialogHeader:()=>null,DialogTitle:()=>null,DialogDescription:()=>null}));
vi.mock("@/lib/trpc",()=>({trpc:{quizCreator:{getMyRole:{useQuery:()=>({data:seams.role,isFetching:false,error:null})},course360LaunchPaidToolsLicense:{useMutation:()=>({mutateAsync:seams.issue})},course360LaunchPaidToolsRecoverFileKey:{useQuery:()=>({refetch:seams.recover})}},quizBank:{listBanks:{useQuery:()=>({data:[]})},listTags:{useQuery:()=>({data:[]})},listFolders:{useQuery:()=>({data:[]})}},quizMaker:{exportToQuestionBank:{useMutation:()=>({})}},useUtils:()=>({})}}));
import { EditorToolbar } from "../client/src/quiz-creator/components/EditorToolbar";
import { useQuizStore } from "../client/src/quiz-creator/store/quizStore";

describe("actual Quiz toolbar reconciles authoritative school license",()=>{
 it("fresh Web receives legitimate encryption key before save without replacing legacy local storage",async()=>{vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);seams.issue.mockResolvedValue(seams.issued);seams.download.mockClear();useQuizStore.getState().clearLicense();useQuizStore.getState().newQuiz();const node=document.createElement("div"),root=createRoot(node);document.body.append(node);await act(async()=>root.render(<EditorToolbar onPreview={()=>{}} onSettings={()=>{}} onLicense={()=>{}}/>));expect(useQuizStore.getState().course360LaunchPaidToolsAuthority?.userId).toBe(3);const save=[...node.querySelectorAll("button")].find(b=>b.textContent?.trim()==="Save")!;await act(async()=>save.click());expect(seams.issue).toHaveBeenCalled();expect(seams.download.mock.calls.at(-1)![1]).toBe(seams.issued.licenseKey);expect(useQuizStore.getState().license.licenseKey).toBeNull();act(()=>root.unmount());expect(useQuizStore.getState().course360LaunchPaidToolsAuthority).toBeNull();node.remove();});
 it("existing legitimate local decryption key survives paid issuance",async()=>{vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);seams.issue.mockResolvedValue(seams.issued);useQuizStore.getState().setLicense({licenseKey:"TPQ-PRO-ORIGINAL-KEY"});seams.download.mockClear();const node=document.createElement("div"),root=createRoot(node);document.body.append(node);await act(async()=>root.render(<EditorToolbar onPreview={()=>{}} onSettings={()=>{}} onLicense={()=>{}}/>));const save=[...node.querySelectorAll("button")].find(b=>b.textContent?.trim()==="Save")!;await act(async()=>save.click());expect(seams.download.mock.calls.at(-1)![1]).toBe("TPQ-PRO-ORIGINAL-KEY");expect(useQuizStore.getState().license.licenseKey).toBe("TPQ-PRO-ORIGINAL-KEY");act(()=>root.unmount());node.remove();});
});
