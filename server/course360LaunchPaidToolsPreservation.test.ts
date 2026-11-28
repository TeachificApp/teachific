import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe,it,expect } from "vitest";
import { COURSE360_LAUNCH_PAID_TOOLS_INVERSES,restoreCourse360LaunchPaidToolsSource } from "./course360LaunchPaidToolsPreservation";
const inventory=JSON.parse(readFileSync("/home/ubuntu/course360-launch-repairs-2026-11-28/baseline-hashes.json","utf8"));
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
describe("paid-tools exact authorized source restoration",()=>{
 for(const record of COURSE360_LAUNCH_PAID_TOOLS_INVERSES){
  it(`${record.path} restores inventory-matched original bytes idempotently`,()=>{const source=restoreCourse360LaunchRepairIntegrationSource(record.path, readFileSync(record.path,"utf8")),before=restoreCourse360LaunchPaidToolsSource(record.path,source);expect(sha(before)).toBe(inventory[record.path]);expect(record.baselineSha256).toBe(inventory[record.path]);expect(before).toBe(readFileSync(`/home/ubuntu/course360-launch-repairs-2026-11-28/baseline/${record.path}`,"utf8"));expect(restoreCourse360LaunchPaidToolsSource(record.path,before)).toBe(before);});
  it(`${record.path} rejects any unrelated, deleted or duplicate source bytes`,()=>{const source=restoreCourse360LaunchRepairIntegrationSource(record.path, readFileSync(record.path,"utf8"));expect(()=>restoreCourse360LaunchPaidToolsSource(record.path,source+"\n")).toThrow();expect(()=>restoreCourse360LaunchPaidToolsSource(record.path,source.slice(1))).toThrow();expect(()=>restoreCourse360LaunchPaidToolsSource(record.path,source+source)).toThrow();});
 }
 it("never restores outside owned paths",()=>{expect(restoreCourse360LaunchPaidToolsSource("server/routers.ts","untouched")).toBe("untouched");expect(COURSE360_LAUNCH_PAID_TOOLS_INVERSES).toHaveLength(10);});
});
