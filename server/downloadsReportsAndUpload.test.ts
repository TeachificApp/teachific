import { describe, expect, it } from "vitest";
import { downloadsAdminRouter, isUploadedKeyForOrg } from "./routers/downloadsRouter";

describe("digital downloads admin additions", () => {
  it("only accepts upload keys issued for the product's school", () => {
    expect(isUploadedKeyForOrg("org-7/downloads/1700000000-abc-file.pdf", 7)).toBe(true);
    expect(isUploadedKeyForOrg("org-8/downloads/1700000000-abc-file.pdf", 7)).toBe(false);
    expect(isUploadedKeyForOrg("org-70/downloads/x.pdf", 7)).toBe(false);
    expect(isUploadedKeyForOrg("org-7/../org-8/x.pdf", 7)).toBe(false);
  });

  it("has the procedures the file manager and reports page call", () => {
    const procs = Object.keys((downloadsAdminRouter as any)._def.procedures);
    for (const name of ["registerUploadedFile", "listProducts", "listOrders", "listDownloadLogs"]) {
      expect(procs).toContain(name);
    }
  });

  it("requires sign-in for reports", async () => {
    const caller = downloadsAdminRouter.createCaller({ user: null, req: {} as any, res: {} as any } as any);
    await expect(caller.listOrders({ orgId: 1 })).rejects.toThrow();
  });
});
