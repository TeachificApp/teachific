-- Membership sales page, member page and SEO fields.
-- server/routers/membershipExtrasRouter.ts also creates this table on first use.
CREATE TABLE IF NOT EXISTS `course360_membership_pages` (
  `membershipId` int NOT NULL,
  `orgId` int NOT NULL,
  `salesBlocks` longtext,
  `memberBlocks` longtext,
  `seoTitle` varchar(255),
  `seoDescription` text,
  `seoImage` varchar(1024),
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `course360_membership_pages_pk` PRIMARY KEY(`membershipId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
