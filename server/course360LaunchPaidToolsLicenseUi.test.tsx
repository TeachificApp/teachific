// @vitest-environment jsdom
import React,{act} from "react";
import { createRoot } from "react-dom/client";
import { describe,it,expect,vi } from "vitest";
import { LicenseManager } from "../client/src/quiz-creator/components/LicenseManager";
import { useQuizStore } from "../client/src/quiz-creator/store/quizStore";

describe("retained license controls are not a forged activation path",()=>{
 it("retains input and save action but cannot activate a prefix key as paid status",()=>{
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);useQuizStore.getState().setLicense({tier:"free",licenseKey:null});useQuizStore.getState().setCourse360LaunchPaidToolsAuthority(null);
  const node=document.createElement("div"),root=createRoot(node);document.body.append(node);act(()=>root.render(<LicenseManager onClose={()=>{}}/>));
  const input=node.querySelector("input")!;act(()=>{const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!;setter.call(input,"TPQ-PRO-FAKE-PREFIX-LICENSE");input.dispatchEvent(new Event("input",{bubbles:true}));});
  const activate=[...node.querySelectorAll("button")].find(b=>b.textContent?.trim()==="Activate")!;act(()=>activate.click());
  expect(useQuizStore.getState().license.tier).toBe("free");expect(useQuizStore.getState().license.licenseKey).toBe("TPQ-PRO-FAKE-PREFIX-LICENSE");expect(node.textContent).toContain("not paid authority");expect(node.textContent).toContain("prefix key does not activate");act(()=>root.unmount());node.remove();
 });
 it("original file-key removal remains an explicit action with recovery warning and can be cancelled",()=>{
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);vi.stubGlobal("confirm",vi.fn(()=>false));useQuizStore.getState().setLicense({licenseKey:"TPQ-PRO-ORIGINAL-KEY"});
  const node=document.createElement("div"),root=createRoot(node);document.body.append(node);act(()=>root.render(<LicenseManager onClose={()=>{}}/>));const remove=[...node.querySelectorAll("button")].find(b=>b.textContent?.trim()==="Remove License")!;act(()=>remove.click());expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Older encrypted .quiz files"));expect(useQuizStore.getState().license.licenseKey).toBe("TPQ-PRO-ORIGINAL-KEY");act(()=>root.unmount());node.remove();
 });
});
