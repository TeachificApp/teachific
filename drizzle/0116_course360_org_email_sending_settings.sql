-- Additive school email provider selection; generated in an isolated Drizzle
-- workspace from the exact new schema export. No existing table or row changes.
-- Both provider connections can coexist; white-label transactional email is opt-in.
CREATE TABLE `org_email_sending_settings` (
  `orgId` int NOT NULL,
  `provider` enum('sendgrid','smtp_com') NOT NULL DEFAULT 'sendgrid',
  `smtpComApiKeyEncrypted` text,
  `smtpComChannel` varchar(255),
  `whiteLabelTransactional` boolean NOT NULL DEFAULT false,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `org_email_sending_settings_orgId` PRIMARY KEY(`orgId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
