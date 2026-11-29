import { mysqlTable, varchar, int, text, timestamp, uniqueIndex, index } from "drizzle-orm/mysql-core";

/** CREATE-only 0114; no alteration/adoption of legacy digital or course bundles. */
export const course360DigitalBundleSlots = mysqlTable("course360_digital_bundle_slots", {
  id: varchar("id", { length: 64 }).primaryKey(),
  orgId: int("org_id").notNull(), userId: int("user_id").notNull(), bundleId: int("bundle_id").notNull(),
  reservationId: varchar("reservation_id", { length: 64 }),
}, t => [uniqueIndex("c360_digital_bundle_slot_uq").on(t.orgId, t.userId, t.bundleId)]);

export const course360DigitalBundleReservations = mysqlTable("course360_digital_bundle_reservations", {
  id: varchar("id", { length: 64 }).primaryKey(), slotId: varchar("slot_id", { length: 64 }).notNull(),
  orgId: int("org_id").notNull(), userId: int("user_id").notNull(), bundleId: int("bundle_id").notNull(),
  endpointId: varchar("endpoint_id", { length: 64 }), gateway: varchar("gateway", { length: 32 }).notNull(),
  accountId: varchar("account_id", { length: 255 }).notNull(), livemode: int("livemode").notNull(),
  fingerprint: varchar("fingerprint", { length: 64 }).notNull(),
  /** Immutable server-resolved title/slug, currency/price/discount/fee and per-item identities/durations. No raw tokens. */
  snapshot: text("snapshot").notNull(),
  couponId: int("coupon_id"),
  stripeSessionId: varchar("stripe_session_id", { length: 255 }), sessionUrl: text("session_url"),
  stripePaymentIntentId: varchar("stripe_payment_intent_id", { length: 255 }),
  canonicalPurchaseId: int("canonical_purchase_id"),
  status: varchar("status", { length: 32 }).default("reserved").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(), expiresAt: timestamp("expires_at").notNull(),
  completedAt: timestamp("completed_at"),
}, t => [uniqueIndex("c360_digital_bundle_session_uq").on(t.accountId, t.livemode, t.stripeSessionId), index("c360_digital_bundle_buyer_idx").on(t.orgId, t.userId, t.bundleId), index("c360_digital_bundle_coupon_idx").on(t.orgId, t.couponId)]);
export type DigitalBundleReservation = typeof course360DigitalBundleReservations.$inferSelect;
export type DigitalBundleReservationInsert = typeof course360DigitalBundleReservations.$inferInsert;
