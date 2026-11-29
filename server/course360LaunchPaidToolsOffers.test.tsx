import { fireEvent, screen } from "@testing-library/react";
import { course360ReviewSyntheticBilling } from "./course360LaunchContinuationConsentActions";
import { course360SyntheticDisclosureApi } from "./course360LaunchContinuationConsentFixtures";
// @vitest-environment jsdom
import React,{act} from "react";
import { createRoot } from "react-dom/client";
import { afterEach,beforeEach,describe,it,expect,vi } from "vitest";
const mocks=vi.hoisted(()=>({user:null as any,mutate:vi.fn(),navigate:vi.fn()}));
vi.mock("@/hooks/useAuth",()=>({useAuth:()=>({user:mocks.user})}));
vi.mock("@/lib/trpc",()=>({trpc:{billing:{ getCheckoutDisclosure: course360SyntheticDisclosureApi,createStudioSingleCheckout:{useMutation:()=>({mutate:mocks.mutate,mutateAsync:async(input:any)=>mocks.mutate(input),isPending:false})},createCreatorSingleCheckout:{useMutation:()=>({mutate:mocks.mutate,mutateAsync:async(input:any)=>mocks.mutate(input),isPending:false})}}}}));
vi.mock("@/components/Course360AppBillingRecovery",()=>({Course360AppBillingRecovery:()=>null}));
vi.mock("wouter",()=>({Link:({href,children,...props}:any)=><a href={href} {...props}>{children}</a>,useLocation:()=>["/",mocks.navigate]}));
import Studio from "../client/src/pages/StudioLandingPage";
import Creator from "../client/src/pages/CreatorLandingPage";
import Quiz from "../client/src/pages/QuizCreatorLandingPage";
let root:ReturnType<typeof createRoot>,node:HTMLDivElement;
beforeEach(()=>{mocks.user=null;mocks.mutate.mockClear();mocks.navigate.mockClear();vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);history.replaceState({},"","/");node=document.createElement("div");document.body.append(node);root=createRoot(node);});
afterEach(()=>{act(()=>root.unmount());node.remove();});
function selectMode(value:string){const select=node.querySelector('select') as HTMLSelectElement;act(()=>{select.value=value;select.dispatchEvent(new Event("change",{bubbles:true}));});}
describe("retained offers use one reviewed access selection",()=>{
 it.each([["studio",Studio,"39.97"],["creator",Creator,"99.97"],["quiz_creator",Quiz,"39.97"]] as const)("%s guest buttons retain Web intent and approved Web price",(app,Page,price)=>{act(()=>root.render(<Page/>));selectMode("web");const purchaseLinks=[...node.querySelectorAll('a[href^="/login?returnPath="]')];expect(purchaseLinks.length).toBeGreaterThan(0);for(const link of purchaseLinks){const path=new URL(link.getAttribute("href")!,"https://course360.app").searchParams.get("returnPath")!;const params=new URL(path,"https://course360.app").searchParams;expect(params.get("accessTier")).toBe("web");expect(params.get("purchaseApp")).toBe(app);}expect(node.textContent).toContain(`$${price}`);expect(node.textContent).toContain("requires a payment method");expect(node.textContent).toContain("Desktop alone does not");expect(node.textContent).toContain("Retained Desktop reference card");});
 it.each([["studio",Studio],["creator",Creator]] as const)("%s authenticated CTA uses selected Bundle rather than hard-coded Desktop",async(_app,Page)=>{mocks.user={id:1};act(()=>root.render(<Page/>));selectMode("bundle");const subscribe=[...node.querySelectorAll("button")].find(b=>b.textContent==="Subscribe Now")!;act(()=>subscribe.click());await course360ReviewSyntheticBilling(document.body);await act(async()=>fireEvent.click(screen.getByRole("button",{name:"Continue to reviewed app Checkout"})));expect(mocks.mutate).toHaveBeenCalledWith({interval:"monthly",accessTier:"bundle",origin:window.location.origin,billingAcknowledgement:expect.objectContaining({version:1,accepted:true,quoteToken:expect.any(String),disclosureHash:expect.any(String)})});});
 it("restores retained guest purchase intent without silently replacing mode or interval",()=>{history.replaceState({},"","/?purchaseApp=quiz_creator&accessTier=web&interval=annual");act(()=>root.render(<Quiz/>));expect((node.querySelector("select") as HTMLSelectElement).value).toBe("web");expect(node.textContent).toContain("$299.97/year");});
 it("retains existing Studio claims but adds explicit present processing limits",()=>{act(()=>root.render(<Studio/>));expect(node.textContent).toContain("up to 4K");expect(node.textContent).toContain("does not currently deliver 4K rendered MP4");expect(node.textContent).toContain("720p/30");expect(node.textContent).toContain("YouTube downloading is not supported");});
});
