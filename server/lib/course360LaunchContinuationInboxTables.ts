import { mysqlTable, varchar, int, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
/** CREATE-only 0115: deduplication of signature-verified school commerce events.
 * No event payload, raw token, signing credential or customer data persisted. */
export const course360ContinuationSchoolInbox = mysqlTable("course360_continuation_school_inbox", {
  id: varchar("id", { length: 64 }).primaryKey(), orgId: int("org_id").notNull(),
  endpointId: varchar("endpoint_id", { length: 64 }).notNull(), accountId: varchar("account_id", { length: 255 }).notNull(),
  livemode: int("livemode").notNull(), eventId: varchar("event_id", { length: 255 }).notNull(),
  payloadHash: varchar("payload_hash", { length: 64 }).notNull(), eventType: varchar("event_type", { length: 80 }).notNull(),
  state: varchar("state", { length: 16 }).notNull(), createdAt: timestamp("created_at").notNull(), completedAt: timestamp("completed_at"),
}, t => [uniqueIndex("c360_cont_school_event_uq").on(t.endpointId, t.accountId, t.livemode, t.eventId)]);
