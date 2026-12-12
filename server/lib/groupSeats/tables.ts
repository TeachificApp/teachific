/**
 * Group seats (ported from ultrasound-app's LMS teams, scoped to one school).
 *
 * A school (org) sells or hands out seats to a group: an employer, clinic,
 * class or team. Group managers invite people into the seats; accepting a
 * seat enrolls the person in every course attached to the group.
 *
 * Every row carries orgId so nothing crosses schools. The startup schema sync
 * (server/lib/course360-full-schema.sql) creates these tables, and
 * ensureGroupSeatTables() creates them on first use as a fallback.
 */
import { boolean, index, int, longtext, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const GROUP_STATUSES = ["pending", "active", "suspended", "payment_hold", "declined"] as const;
export const GROUP_SOURCES = ["admin_created", "self_signup", "team_purchase", "legacy_import"] as const;
export const SEAT_STATUSES = ["pending", "active", "revoked"] as const;

export const course360Groups = mysqlTable("course360_groups", {
  id: int("id").autoincrement().primaryKey(),
  orgId: int("org_id").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  organizationName: varchar("organization_name", { length: 255 }),
  contactEmail: varchar("contact_email", { length: 320 }),
  contactPhone: varchar("contact_phone", { length: 50 }),
  website: varchar("website", { length: 255 }),
  notes: text("notes"),
  seats: int("seats").notNull().default(1),
  status: varchar("status", { length: 32 }).notNull().default("active"),
  source: varchar("source", { length: 32 }).notNull().default("admin_created"),
  purchaseId: varchar("purchase_id", { length: 64 }),
  legacyGroupId: int("legacy_group_id"),
  createdByUserId: int("created_by_user_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (t) => [
  index("c360_groups_org_idx").on(t.orgId, t.status),
  uniqueIndex("c360_groups_purchase_uq").on(t.purchaseId),
  uniqueIndex("c360_groups_legacy_uq").on(t.legacyGroupId),
]);

export const course360GroupCourses = mysqlTable("course360_group_courses", {
  id: int("id").autoincrement().primaryKey(),
  orgId: int("org_id").notNull(),
  groupId: int("group_id").notNull(),
  courseId: int("course_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("c360_group_courses_uq").on(t.groupId, t.courseId)]);

export const course360GroupSeats = mysqlTable("course360_group_seats", {
  id: int("id").autoincrement().primaryKey(),
  orgId: int("org_id").notNull(),
  groupId: int("group_id").notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  memberName: varchar("member_name", { length: 255 }),
  userId: int("user_id"),
  status: varchar("status", { length: 16 }).notNull().default("pending"),
  /** The person who bought a team plan holds a seat that can't be handed on. */
  isPurchaser: boolean("is_purchaser").notNull().default(false),
  inviteToken: varchar("invite_token", { length: 96 }),
  assignedByUserId: int("assigned_by_user_id"),
  assignedAt: timestamp("assigned_at").defaultNow().notNull(),
  acceptedAt: timestamp("accepted_at"),
  lastInviteSentAt: timestamp("last_invite_sent_at"),
}, (t) => [
  index("c360_group_seats_group_idx").on(t.groupId, t.status),
  uniqueIndex("c360_group_seats_token_uq").on(t.inviteToken),
]);

export const course360GroupManagers = mysqlTable("course360_group_managers", {
  id: int("id").autoincrement().primaryKey(),
  orgId: int("org_id").notNull(),
  groupId: int("group_id").notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  managerName: varchar("manager_name", { length: 255 }),
  userId: int("user_id"),
  status: varchar("status", { length: 16 }).notNull().default("pending"),
  inviteToken: varchar("invite_token", { length: 96 }),
  addedByUserId: int("added_by_user_id"),
  acceptedAt: timestamp("accepted_at"),
  lastInviteSentAt: timestamp("last_invite_sent_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  index("c360_group_managers_group_idx").on(t.groupId, t.status),
  index("c360_group_managers_user_idx").on(t.userId, t.status),
  uniqueIndex("c360_group_managers_token_uq").on(t.inviteToken),
]);

export const course360GroupSignupSettings = mysqlTable("course360_group_signup_settings", {
  orgId: int("org_id").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  autoApprove: boolean("auto_approve").notNull().default(false),
  courseIds: text("course_ids"),
  maxSeats: int("max_seats").notNull().default(25),
  headline: varchar("headline", { length: 255 }),
  description: longtext("description"),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export type Course360Group = typeof course360Groups.$inferSelect;
export type Course360GroupSeat = typeof course360GroupSeats.$inferSelect;
export type Course360GroupManager = typeof course360GroupManagers.$inferSelect;

/** Same DDL as course360-full-schema.sql, with IF NOT EXISTS for first use. */
export const GROUP_SEAT_TABLE_DDL = [
  `CREATE TABLE IF NOT EXISTS \`course360_groups\` (
	\`id\` int AUTO_INCREMENT NOT NULL,
	\`org_id\` int NOT NULL,
	\`name\` varchar(255) NOT NULL,
	\`organization_name\` varchar(255),
	\`contact_email\` varchar(320),
	\`contact_phone\` varchar(50),
	\`website\` varchar(255),
	\`notes\` text,
	\`seats\` int NOT NULL DEFAULT 1,
	\`status\` varchar(32) NOT NULL DEFAULT 'active',
	\`source\` varchar(32) NOT NULL DEFAULT 'admin_created',
	\`purchase_id\` varchar(64),
	\`legacy_group_id\` int,
	\`created_by_user_id\` int,
	\`created_at\` timestamp NOT NULL DEFAULT (now()),
	\`updated_at\` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT \`course360_groups_id\` PRIMARY KEY(\`id\`),
	CONSTRAINT \`c360_groups_purchase_uq\` UNIQUE(\`purchase_id\`),
	CONSTRAINT \`c360_groups_legacy_uq\` UNIQUE(\`legacy_group_id\`),
	KEY \`c360_groups_org_idx\` (\`org_id\`,\`status\`)
)`,
  `CREATE TABLE IF NOT EXISTS \`course360_group_courses\` (
	\`id\` int AUTO_INCREMENT NOT NULL,
	\`org_id\` int NOT NULL,
	\`group_id\` int NOT NULL,
	\`course_id\` int NOT NULL,
	\`created_at\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`course360_group_courses_id\` PRIMARY KEY(\`id\`),
	CONSTRAINT \`c360_group_courses_uq\` UNIQUE(\`group_id\`,\`course_id\`)
)`,
  `CREATE TABLE IF NOT EXISTS \`course360_group_seats\` (
	\`id\` int AUTO_INCREMENT NOT NULL,
	\`org_id\` int NOT NULL,
	\`group_id\` int NOT NULL,
	\`email\` varchar(320) NOT NULL,
	\`member_name\` varchar(255),
	\`user_id\` int,
	\`status\` varchar(16) NOT NULL DEFAULT 'pending',
	\`is_purchaser\` boolean NOT NULL DEFAULT false,
	\`invite_token\` varchar(96),
	\`assigned_by_user_id\` int,
	\`assigned_at\` timestamp NOT NULL DEFAULT (now()),
	\`accepted_at\` timestamp,
	\`last_invite_sent_at\` timestamp,
	CONSTRAINT \`course360_group_seats_id\` PRIMARY KEY(\`id\`),
	CONSTRAINT \`c360_group_seats_token_uq\` UNIQUE(\`invite_token\`),
	KEY \`c360_group_seats_group_idx\` (\`group_id\`,\`status\`)
)`,
  `CREATE TABLE IF NOT EXISTS \`course360_group_managers\` (
	\`id\` int AUTO_INCREMENT NOT NULL,
	\`org_id\` int NOT NULL,
	\`group_id\` int NOT NULL,
	\`email\` varchar(320) NOT NULL,
	\`manager_name\` varchar(255),
	\`user_id\` int,
	\`status\` varchar(16) NOT NULL DEFAULT 'pending',
	\`invite_token\` varchar(96),
	\`added_by_user_id\` int,
	\`accepted_at\` timestamp,
	\`last_invite_sent_at\` timestamp,
	\`created_at\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`course360_group_managers_id\` PRIMARY KEY(\`id\`),
	CONSTRAINT \`c360_group_managers_token_uq\` UNIQUE(\`invite_token\`),
	KEY \`c360_group_managers_group_idx\` (\`group_id\`,\`status\`),
	KEY \`c360_group_managers_user_idx\` (\`user_id\`,\`status\`)
)`,
  `CREATE TABLE IF NOT EXISTS \`course360_group_signup_settings\` (
	\`org_id\` int NOT NULL,
	\`enabled\` boolean NOT NULL DEFAULT false,
	\`auto_approve\` boolean NOT NULL DEFAULT false,
	\`course_ids\` text,
	\`max_seats\` int NOT NULL DEFAULT 25,
	\`headline\` varchar(255),
	\`description\` longtext,
	\`updated_at\` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT \`course360_group_signup_settings_org_id\` PRIMARY KEY(\`org_id\`)
)`,
];
