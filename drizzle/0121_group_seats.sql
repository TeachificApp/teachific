-- Group seats, group managers and group admin sign-up (per school).
-- server/lib/groupSeats/tables.ts also creates these tables on first use, and
-- the startup schema sync creates them from server/lib/course360-full-schema.sql.
CREATE TABLE IF NOT EXISTS `course360_groups` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`organization_name` varchar(255),
	`contact_email` varchar(320),
	`contact_phone` varchar(50),
	`website` varchar(255),
	`notes` text,
	`seats` int NOT NULL DEFAULT 1,
	`status` varchar(32) NOT NULL DEFAULT 'active',
	`source` varchar(32) NOT NULL DEFAULT 'admin_created',
	`purchase_id` varchar(64),
	`legacy_group_id` int,
	`created_by_user_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `course360_groups_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_groups_purchase_uq` UNIQUE(`purchase_id`),
	CONSTRAINT `c360_groups_legacy_uq` UNIQUE(`legacy_group_id`),
	KEY `c360_groups_org_idx` (`org_id`,`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `course360_group_courses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`group_id` int NOT NULL,
	`course_id` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_group_courses_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_group_courses_uq` UNIQUE(`group_id`,`course_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `course360_group_seats` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`group_id` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`member_name` varchar(255),
	`user_id` int,
	`status` varchar(16) NOT NULL DEFAULT 'pending',
	`is_purchaser` boolean NOT NULL DEFAULT false,
	`invite_token` varchar(96),
	`assigned_by_user_id` int,
	`assigned_at` timestamp NOT NULL DEFAULT (now()),
	`accepted_at` timestamp,
	`last_invite_sent_at` timestamp,
	CONSTRAINT `course360_group_seats_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_group_seats_token_uq` UNIQUE(`invite_token`),
	KEY `c360_group_seats_group_idx` (`group_id`,`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `course360_group_managers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`group_id` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`manager_name` varchar(255),
	`user_id` int,
	`status` varchar(16) NOT NULL DEFAULT 'pending',
	`invite_token` varchar(96),
	`added_by_user_id` int,
	`accepted_at` timestamp,
	`last_invite_sent_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_group_managers_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_group_managers_token_uq` UNIQUE(`invite_token`),
	KEY `c360_group_managers_group_idx` (`group_id`,`status`),
	KEY `c360_group_managers_user_idx` (`user_id`,`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `course360_group_signup_settings` (
	`org_id` int NOT NULL,
	`enabled` boolean NOT NULL DEFAULT false,
	`auto_approve` boolean NOT NULL DEFAULT false,
	`course_ids` text,
	`max_seats` int NOT NULL DEFAULT 25,
	`headline` varchar(255),
	`description` longtext,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `course360_group_signup_settings_org_id` PRIMARY KEY(`org_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
