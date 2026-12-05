CREATE TABLE `lms_collection_publishing` (
	`collection_id` int NOT NULL,
	`orgId` int NOT NULL,
	`is_published` boolean NOT NULL DEFAULT true,
	`directory_visibility` enum('listed','hidden') NOT NULL DEFAULT 'listed',
	`label` varchar(100),
	`color` varchar(20),
	`cover_image_url` text,
	`position` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_collection_publishing_collection_id` PRIMARY KEY(`collection_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
