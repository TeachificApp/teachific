import { describe, expect, it } from "vitest";
import { pickOrgThemeFields } from "./lmsRouter";
import { questionBankRouter } from "./questionBankRouter";

describe("school branding save", () => {
  it("keeps only theme columns, never ids", () => {
    expect(pickOrgThemeFields({ orgId: 9, id: 1, updatedAt: "x", primaryColor: "#111", customCss: "a{}", bogus: 1 }))
      .toEqual({ primaryColor: "#111", customCss: "a{}" });
  });
});

describe("question bank additions", () => {
  it("has bulk organize and AI-to-bank procedures", () => {
    const procs = Object.keys((questionBankRouter as any)._def.procedures);
    expect(procs).toEqual(expect.arrayContaining(["bulkOrganizeQuestions", "aiGenerateToBank", "bulkDelete"]));
  });
  it("requires sign-in", async () => {
    const caller = questionBankRouter.createCaller({ user: null, req: {} as any, res: {} as any } as any);
    await expect(caller.bulkOrganizeQuestions({ questionIds: [1] })).rejects.toThrow();
  });
});
