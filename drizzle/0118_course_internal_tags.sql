CREATE TABLE IF NOT EXISTS `lms_course_internal_tags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`courseId` int NOT NULL,
	`tag` varchar(50) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_course_internal_tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `lms_course_internal_tags_course_tag` UNIQUE(`courseId`,`tag`),
	KEY `lms_course_internal_tags_org_tag` (`orgId`,`tag`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
