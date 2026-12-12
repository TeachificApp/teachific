/**
 * Platform admin notifications.
 *
 * Backs /admin/notifications and the header notification bell. Rows come from
 * logAdminNotification() and are platform-wide (the table has no organization
 * column), so every procedure is limited to site admins and owners.
 */
import { z } from "zod";
import { and, count, desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { adminProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { adminNotifications } from "../../drizzle/schema";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  return db;
}

export const adminNotificationsRouter = router({
  list: adminProcedure
    .input(
      z
        .object({
          source: z.string().trim().min(1).max(100).optional(),
          unreadOnly: z.boolean().optional(),
          limit: z.number().int().min(1).max(200).default(50),
          offset: z.number().int().min(0).default(0),
        })
        .optional(),
    )
    .query(async ({ input }) => {
      const db = await requireDb();
      const limit = input?.limit ?? 50;
      const offset = input?.offset ?? 0;
      const filters = [
        input?.source ? eq(adminNotifications.source, input.source) : undefined,
        input?.unreadOnly ? eq(adminNotifications.isRead, false) : undefined,
      ].filter(Boolean) as ReturnType<typeof eq>[];
      const where = filters.length ? and(...filters) : undefined;

      const [rows, [{ total }], [{ unread }]] = await Promise.all([
        db
          .select()
          .from(adminNotifications)
          .where(where)
          .orderBy(desc(adminNotifications.createdAt), desc(adminNotifications.id))
          .limit(limit)
          .offset(offset),
        db.select({ total: count() }).from(adminNotifications).where(where),
        db.select({ unread: count() }).from(adminNotifications).where(eq(adminNotifications.isRead, false)),
      ]);

      return { notifications: rows, total: Number(total), unread: Number(unread) };
    }),

  unreadCount: adminProcedure.query(async () => {
    const db = await requireDb();
    const [{ unread }] = await db
      .select({ unread: count() })
      .from(adminNotifications)
      .where(eq(adminNotifications.isRead, false));
    return Number(unread);
  }),

  sources: adminProcedure.query(async () => {
    const db = await requireDb();
    const rows = await db
      .selectDistinct({ source: adminNotifications.source })
      .from(adminNotifications)
      .orderBy(adminNotifications.source);
    return rows.map(r => r.source);
  }),

  markRead: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
    const db = await requireDb();
    await db.update(adminNotifications).set({ isRead: true }).where(eq(adminNotifications.id, input.id));
    return { success: true };
  }),

  markAllRead: adminProcedure.mutation(async () => {
    const db = await requireDb();
    await db.update(adminNotifications).set({ isRead: true }).where(eq(adminNotifications.isRead, false));
    return { success: true };
  }),

  delete: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
    const db = await requireDb();
    await db.delete(adminNotifications).where(eq(adminNotifications.id, input.id));
    return { success: true };
  }),

  clearRead: adminProcedure.mutation(async () => {
    const db = await requireDb();
    await db.delete(adminNotifications).where(eq(adminNotifications.isRead, true));
    return { success: true };
  }),
});
