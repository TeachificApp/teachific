import { mysqlTable, varchar, int, text, timestamp, uniqueIndex, index } from "drizzle-orm/mysql-core";

/** CREATE-only support; no modifications or adoption of historical rows. */
export const course360GuestPurchases = mysqlTable("course360_guest_purchases", {
  id: varchar("id", { length: 64 }).primaryKey(), orgId: int("org_id").notNull(),
  recipientEmail: varchar("recipient_email", { length: 320 }).notNull(), recipientName: varchar("recipient_name", { length: 255 }).notNull(),
  gateway: varchar("gateway", { length: 32 }).notNull(), accountId: varchar("account_id", { length: 255 }).notNull(),
  endpointId: varchar("endpoint_id", { length: 64 }), livemode: int("livemode").notNull(),
  contentType: varchar("content_type", { length: 32 }).notNull(), contentId: int("content_id").notNull(), contentSlug: varchar("content_slug", { length: 255 }).notNull(),
  spec: text("spec").notNull(), specHash: varchar("spec_hash", { length: 64 }).notNull(), amountMinor: int("amount_minor").notNull(), currency: varchar("currency", { length: 8 }).notNull(),
  sessionId: varchar("session_id", { length: 255 }), sessionUrl: text("session_url"), paymentIntentId: varchar("payment_intent_id", { length: 255 }),
  state: varchar("state", { length: 32 }).notNull(), acceptedUserId: int("accepted_user_id"),
  createdAt: timestamp("created_at").notNull(), checkoutExpiresAt: timestamp("checkout_expires_at").notNull(), claimExpiresAt: timestamp("claim_expires_at").notNull(),
  paidAt: timestamp("paid_at"), acceptedAt: timestamp("accepted_at"), fulfilledAt: timestamp("fulfilled_at"),
}, t => [uniqueIndex("c360_guest_account_session_uq").on(t.accountId, t.livemode, t.sessionId), index("c360_guest_school_state_idx").on(t.orgId, t.state)]);
export type Course360GuestPurchase = typeof course360GuestPurchases.$inferSelect;
export const course360GuestProofs = mysqlTable("course360_guest_proofs", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(), purchaseId: varchar("purchase_id", { length: 64 }).notNull(),
  recipientHash: varchar("recipient_hash", { length: 64 }).notNull(), specHash: varchar("spec_hash", { length: 64 }).notNull(),
  purpose: varchar("purpose", { length: 32 }).notNull(), createdAt: timestamp("created_at").notNull(), expiresAt: timestamp("expires_at").notNull(), usedAt: timestamp("used_at"),
}, t => [index("c360_guest_proof_purchase_idx").on(t.purchaseId)]);
/** Serializes ONLY participating guest identity creators; other identity writers still require integration review. */
export const course360GuestIdentityLocks = mysqlTable("course360_guest_identity_locks", {
  id: varchar("id", { length: 64 }).primaryKey(),
});
export const course360GuestJobs = mysqlTable("course360_guest_jobs", {
  id: varchar("id", { length: 80 }).primaryKey(), purchaseId: varchar("purchase_id", { length: 64 }).notNull(), kind: varchar("kind", { length: 16 }).notNull(),
  state: varchar("state", { length: 16 }).notNull(), claimToken: varchar("claim_token", { length: 64 }), leaseUntil: timestamp("lease_until"),
  attempts: int("attempts").default(0).notNull(), nextAttemptAt: timestamp("next_attempt_at").notNull(), lastError: varchar("last_error", { length: 64 }),
  createdAt: timestamp("created_at").notNull(), completedAt: timestamp("completed_at"),
}, t => [uniqueIndex("c360_guest_job_purchase_kind_uq").on(t.purchaseId, t.kind), index("c360_guest_job_retry_idx").on(t.state, t.nextAttemptAt)]);
/** Count-bound delivery uses ordinary signed-in identity, never a raw bearer token. */
export const course360GuestDownloadCounters = mysqlTable("course360_guest_download_counters", {
  id: varchar("id", { length: 80 }).primaryKey(), purchaseId: varchar("purchase_id", { length: 64 }).notNull(),
  productId: int("product_id").notNull(), count: int("count").default(0).notNull(),
}, t => [uniqueIndex("c360_guest_download_purchase_product_uq").on(t.purchaseId, t.productId)]);
