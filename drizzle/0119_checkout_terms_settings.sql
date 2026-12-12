CREATE TABLE IF NOT EXISTS `course360_checkout_terms_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`scope` varchar(64) NOT NULL,
	`settings` text NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `course360_checkout_terms_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `course360_checkout_terms_settings_org_scope` UNIQUE(`orgId`,`scope`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
