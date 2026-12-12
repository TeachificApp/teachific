import { describe, expect, it } from "vitest";
import { parseMembershipBlocks, membershipExtrasRouter } from "./routers/membershipExtrasRouter";

describe("membershipExtrasRouter", () => {
  it("parses stored block JSON and drops malformed blocks", () => {
    expect(parseMembershipBlocks(null)).toEqual([]);
    expect(parseMembershipBlocks("not json")).toEqual([]);
    const parsed = parseMembershipBlocks(JSON.stringify([
      { id: "a", type: "hero", data: { title: "Hi" } },
      { type: "text" },
      "junk",
    ]));
    expect(parsed).toEqual([{ id: "a", type: "hero", data: { title: "Hi" } }]);
  });

  it("exposes admin page, SEO and Stripe sync procedures plus a public page reader", () => {
    const procs = Object.keys((membershipExtrasRouter as any)._def.procedures).sort();
    expect(procs).toEqual(["getPages", "getPublicPage", "saveMemberPage", "saveSalesPage", "saveSeo", "syncStripe"]);
  });

  it("requires sign-in for admin procedures", async () => {
    const caller = membershipExtrasRouter.createCaller({ user: null, req: {} as any, res: {} as any } as any);
    await expect(caller.getPages({ membershipId: 1 })).rejects.toThrow();
    await expect(caller.syncStripe({ membershipId: 1 })).rejects.toThrow();
  });
});
