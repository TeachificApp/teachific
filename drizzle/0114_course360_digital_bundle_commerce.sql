-- Isolated digital-download bundle commerce only. Parent owns review/application.
-- No ALTER, DROP, backfill, historical adoption or course-bundle substitution.
CREATE TABLE `course360_digital_bundle_slots` (
  `id` varchar(64) NOT NULL,
  `org_id` int NOT NULL,
  `user_id` int NOT NULL,
  `bundle_id` int NOT NULL,
  `reservation_id` varchar(64),
  PRIMARY KEY (`id`),
  UNIQUE KEY `c360_digital_bundle_slot_uq` (`org_id`, `user_id`, `bundle_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
--> statement-breakpoint
CREATE TABLE `course360_digital_bundle_reservations` (
  `id` varchar(64) NOT NULL,
  `slot_id` varchar(64) NOT NULL,
  `org_id` int NOT NULL,
  `user_id` int NOT NULL,
  `bundle_id` int NOT NULL,
  `endpoint_id` varchar(64),
  `gateway` varchar(32) NOT NULL,
  `account_id` varchar(255) NOT NULL,
  `livemode` int NOT NULL,
  `fingerprint` varchar(64) NOT NULL,
  `snapshot` text NOT NULL,
  `coupon_id` int,
  `stripe_session_id` varchar(255),
  `session_url` text,
  `stripe_payment_intent_id` varchar(255),
  `canonical_purchase_id` int,
  `status` varchar(32) NOT NULL DEFAULT 'reserved',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` timestamp NOT NULL,
  `completed_at` timestamp,
  PRIMARY KEY (`id`),
  UNIQUE KEY `c360_digital_bundle_session_uq` (`account_id`, `livemode`, `stripe_session_id`),
  KEY `c360_digital_bundle_buyer_idx` (`org_id`, `user_id`, `bundle_id`),
  KEY `c360_digital_bundle_coupon_idx` (`org_id`, `coupon_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
