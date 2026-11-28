import { boolean, datetime, index, int, mysqlEnum, mysqlTable, varchar } from "drizzle-orm/mysql-core";
export const course360AuthState = mysqlTable("course360_auth_state", {
  userId: int("user_id").primaryKey(), revision: int("revision").default(0).notNull(),
  revokedBefore: datetime("revoked_before", { fsp: 3 }),
  mailboxPending: boolean("mailbox_pending").default(false).notNull(),
});
export const course360AuthSessions = mysqlTable("course360_auth_sessions", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(), userId: int("user_id").notNull(),
  revision: int("revision").notNull(), credentialTag: varchar("credential_tag", { length: 64 }).notNull(),
  actorUserId: int("actor_user_id"), actorRevision: int("actor_revision"),
  actorCredentialTag: varchar("actor_credential_tag", { length: 64 }),
  createdAt: datetime("created_at", { fsp: 3 }).notNull(), expiresAt: datetime("expires_at", { fsp: 3 }).notNull(),
  revokedAt: datetime("revoked_at", { fsp: 3 }),
}, table => [index("course360_auth_session_user_idx").on(table.userId)]);
export const course360AuthTokens = mysqlTable("course360_auth_tokens", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(), userId: int("user_id").notNull(),
  purpose: mysqlEnum("purpose", ["verify_email", "magic_login", "reset_password", "setup_password"]).notNull(),
  revision: int("revision").notNull(), credentialTag: varchar("credential_tag", { length: 64 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(), redirectTo: varchar("redirect_to", { length: 512 }),
  createdAt: datetime("created_at", { fsp: 3 }).notNull(), expiresAt: datetime("expires_at", { fsp: 3 }).notNull(),
  usedAt: datetime("used_at", { fsp: 3 }), revokedAt: datetime("revoked_at", { fsp: 3 }),
}, table => [index("course360_auth_token_user_idx").on(table.userId)]);
export const course360AuthLimits = mysqlTable("course360_auth_limits", {
  bucket: varchar("bucket", { length: 64 }).primaryKey(), count: int("count").default(0).notNull(),
  expiresAt: datetime("expires_at", { fsp: 3 }).notNull(),
});
export const course360AuthEvents = mysqlTable("course360_auth_events", {
  id: varchar("id", { length: 36 }).primaryKey(), userId: int("user_id"),
  method: varchar("method", { length: 40 }).notNull(), outcome: varchar("outcome", { length: 24 }).notNull(),
  reason: varchar("reason", { length: 40 }).notNull(), identityHash: varchar("identity_hash", { length: 64 }),
  ipHash: varchar("ip_hash", { length: 64 }).notNull(), userAgent: varchar("user_agent", { length: 255 }),
  createdAt: datetime("created_at", { fsp: 3 }).notNull(), retainUntil: datetime("retain_until", { fsp: 3 }).notNull(),
}, table => [index("course360_auth_event_retention_idx").on(table.retainUntil)]);
