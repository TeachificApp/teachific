import { describe, expect, it } from "vitest";
import { workshopPagesRouter, workshopSpotsLeft, SEAT_HOLDING_STATUSES } from "./routers/workshopPagesRouter";
import { parseProductBlocks, createProductPagesStore } from "./lib/productPagesStore";

describe("workshopPagesRouter", () => {
  it("counts seats left only when the workshop has a limit", () => {
    expect(workshopSpotsLeft(null, 5)).toBeNull();
    expect(workshopSpotsLeft(0, 5)).toBeNull();
    expect(workshopSpotsLeft(10, 4)).toBe(6);
    expect(workshopSpotsLeft(3, 7)).toBe(0);
  });

  it("treats registered and attended people as holding a seat", () => {
    expect([...SEAT_HOLDING_STATUSES]).toEqual(["registered", "attended"]);
  });

  it("exposes admin page procedures and a public page reader", () => {
    const procs = Object.keys((workshopPagesRouter as any)._def.procedures).sort();
    expect(procs).toEqual(["getPages", "getPublicPage", "getSeats", "saveAttendeePage", "saveSalesPage", "saveSeo"]);
  });

  it("requires sign-in for admin procedures", async () => {
    const caller = workshopPagesRouter.createCaller({ user: null, req: {} as any, res: {} as any } as any);
    await expect(caller.getPages({ workshopId: 1 })).rejects.toThrow();
    await expect(caller.saveSalesPage({ workshopId: 1, blocks: [] })).rejects.toThrow();
  });
});

describe("productPagesStore", () => {
  it("drops malformed blocks", () => {
    expect(parseProductBlocks("[{\"id\":\"a\",\"type\":\"hero\",\"data\":{}},{\"type\":\"x\"}]")).toEqual([{ id: "a", type: "hero", data: {} }]);
  });
  it("rejects unsafe table names", () => {
    expect(() => createProductPagesStore("bad name;", "id")).toThrow();
  });
});
