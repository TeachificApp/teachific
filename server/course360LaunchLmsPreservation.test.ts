import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COURSE360_LAUNCH_LMS_INVERSES, restoreCourse360LaunchLmsSource } from "./course360LaunchLmsPreservation";
const sha = (text:string)=>createHash("sha256").update(text).digest("hex");
const inventory=JSON.parse(readFileSync("/home/ubuntu/course360-launch-repairs-2026-11-28/baseline-hashes.json","utf8"));
describe("Course360 launch exact scoped LMS preservation",()=>{
  for(const record of COURSE360_LAUNCH_LMS_INVERSES) {
    it(`${record.path}: reconstructs inventory-matched baseline and is idempotent`,()=>{
      const current=restoreCourse360LaunchRepairIntegrationSource(record.path, readFileSync(record.path,"utf8")),original=restoreCourse360LaunchLmsSource(record.path,current);
      expect(record.baselineSha256).toBe(inventory[record.path]);expect(sha(original)).toBe(inventory[record.path]);expect(original).toBe(readFileSync(`/home/ubuntu/course360-launch-repairs-2026-11-28/baseline/${record.path}`,"utf8"));expect(restoreCourse360LaunchLmsSource(record.path,original)).toBe(original);
    });
    it(`${record.path}: rejects unrelated, missing, duplicate and partial edit bytes`,()=>{
      const current=restoreCourse360LaunchRepairIntegrationSource(record.path, readFileSync(record.path,"utf8")),edit=record.edits.find(e=>e.after.length>0)!;
      expect(()=>restoreCourse360LaunchLmsSource(record.path,current+"\n")).toThrow();
      expect(()=>restoreCourse360LaunchLmsSource(record.path,current.replace(edit.after,""))).toThrow();
      expect(()=>restoreCourse360LaunchLmsSource(record.path,current+edit.after)).toThrow();
      expect(()=>restoreCourse360LaunchLmsSource(record.path,current.replace(edit.after,edit.after+"\n/*unexpected*/\n"))).toThrow();
    });
  }
  it("does not alter out-of-scope files or take over old guards",()=>{expect(restoreCourse360LaunchLmsSource("client/src/App.tsx","unchanged")).toBe("unchanged");expect(COURSE360_LAUNCH_LMS_INVERSES).toHaveLength(12);});
});
