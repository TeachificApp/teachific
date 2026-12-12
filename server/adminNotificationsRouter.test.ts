import { describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({ getDb: vi.fn(async () => null) }));

import { adminNotificationsRouter } from "./routers/adminNotificationsRouter";

function caller(role: string | null) {
  const user = role ? ({ id: 1, role } as any) : null;
  return adminNotificationsRouter.createCaller({ user, req: {} as any, res: {} as any } as any);
}

describe("admin notifications router", () => {
  it.each(["org_admin", "org_super_admin", "member", null])("refuses %s", async role => {
    await expect(caller(role).unreadCount()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller(role).list()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller(role).markAllRead()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it.each(["site_admin", "site_owner"])("lets %s through to the database", async role => {
    await expect(caller(role).unreadCount()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });

  it("exposes every procedure the admin notifications page and bell call", () => {
    const procedures = Object.keys((adminNotificationsRouter as any)._def.procedures).sort();
    expect(procedures).toEqual(["clearRead", "delete", "list", "markAllRead", "markRead", "sources", "unreadCount"]);
  });
});
