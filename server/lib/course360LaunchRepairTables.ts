import { int, mysqlEnum, mysqlTable, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
/** Schema-only additive tables. Installation is separately reviewed; no backfill. */
export const course360LaunchPaidToolsQuizKeys = mysqlTable("course360_launch_quiz_file_keys", {
  id: int("id").autoincrement().primaryKey(), orgId: int("org_id").notNull(), userId: int("user_id").notNull(),
  encryptedKey: varchar("encrypted_key", { length: 512 }).notNull(), createdAt: timestamp("created_at").defaultNow().notNull(),
}, table => ({ identity: uniqueIndex("course360_launch_quiz_key_identity").on(table.orgId, table.userId) }));
export const course360LaunchPaidToolsDeliveries = mysqlTable("course360_launch_campaign_deliveries", {
  id: int("id").autoincrement().primaryKey(), orgId: int("org_id").notNull(), campaignId: int("campaign_id").notNull(),
  email: varchar("email", { length: 320 }).notNull(), status: mysqlEnum("status", ["claimed", "accepted", "failed", "uncertain"]).default("claimed").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(), completedAt: timestamp("completed_at"),
}, table => ({ recipient: uniqueIndex("course360_launch_campaign_delivery_recipient").on(table.campaignId, table.email) }));
