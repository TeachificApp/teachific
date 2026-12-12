-- Full Course360 schema generated from drizzle/schema.ts with drizzle-kit generate (2026-12-11).
-- Used to create missing tables and columns (additive only): on every server start, and by the import page.
-- Regenerate rather than edit by hand.
CREATE TABLE `accreditationChecklist` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`accreditationType` varchar(32) NOT NULL,
	`sectionKey` varchar(128) NOT NULL,
	`checked` boolean NOT NULL DEFAULT false,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `accreditationChecklist_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormBranchRules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`ruleLabel` varchar(255) DEFAULT '',
	`targetItemId` int NOT NULL,
	`targetType` varchar(20) NOT NULL DEFAULT 'item',
	`conditionItemId` int NOT NULL,
	`conditionValue` varchar(500) NOT NULL,
	`operator` varchar(30) NOT NULL DEFAULT 'equals',
	`logicOperator` varchar(10) NOT NULL DEFAULT 'all',
	`conditions` longtext,
	`action` enum('show','hide','require','unrequire') NOT NULL DEFAULT 'show',
	`isEnabled` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormBranchRules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sectionId` int NOT NULL,
	`templateId` int NOT NULL,
	`label` text NOT NULL,
	`helpText` text,
	`itemType` enum('text','textarea','email','richtext','radio','checkbox','select','scale','heading','info','hidden') NOT NULL,
	`isRequired` boolean NOT NULL DEFAULT false,
	`sortOrder` int NOT NULL DEFAULT 0,
	`scaleMin` int,
	`scaleMax` int,
	`scaleMinLabel` varchar(100),
	`scaleMaxLabel` varchar(100),
	`scoreWeight` int NOT NULL DEFAULT 1,
	`richTextContent` longtext,
	`emailRoutingRules` text,
	`placeholder` varchar(300),
	`validationRegex` varchar(500),
	`extraConfig` longtext,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormItems_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormOptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`itemId` int NOT NULL,
	`label` varchar(500) NOT NULL,
	`value` varchar(200) NOT NULL,
	`sortOrder` int NOT NULL DEFAULT 0,
	`qualityScore` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormOptions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormOrgVisibilityRules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`ruleType` enum('item','section') NOT NULL,
	`targetId` int NOT NULL,
	`action` enum('show_only_for','hide_for') NOT NULL,
	`orgIds` text NOT NULL,
	`label` varchar(300),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormOrgVisibilityRules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormSections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` text,
	`sortOrder` int NOT NULL DEFAULT 0,
	`isCollapsible` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormSections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormSubmissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`formType` varchar(100) NOT NULL,
	`submittedByUserId` int NOT NULL,
	`orgId` int,
	`reviewTargetType` varchar(100),
	`reviewTargetId` int,
	`responses` longtext NOT NULL,
	`qualityScore` int NOT NULL DEFAULT 0,
	`maxPossibleScore` int NOT NULL DEFAULT 0,
	`status` enum('draft','submitted','reviewed') NOT NULL DEFAULT 'submitted',
	`submittedAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormSubmissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormSuccessModules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`name` varchar(200) NOT NULL,
	`moduleType` enum('inline_message','full_page','redirect_url') NOT NULL,
	`inlineContent` longtext,
	`pageContent` longtext,
	`redirectUrl` varchar(2000),
	`isEnabled` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormSuccessModules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormSuccessRoutingRules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`ruleLabel` varchar(255) DEFAULT '',
	`successModuleId` int NOT NULL,
	`logicOperator` varchar(10) NOT NULL DEFAULT 'all',
	`conditions` longtext NOT NULL,
	`grantAccessActions` longtext,
	`stripeEnabled` boolean NOT NULL DEFAULT false,
	`stripePriceId` varchar(255),
	`stripeAmount` int,
	`stripeCheckoutMode` varchar(20) DEFAULT 'payment',
	`stripeSuccessUrl` varchar(2000),
	`stripeCancelUrl` varchar(2000),
	`sortOrder` int NOT NULL DEFAULT 0,
	`isEnabled` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormSuccessRoutingRules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormTemplateAssignments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formType` varchar(100) NOT NULL,
	`templateId` int NOT NULL,
	`orgId` int,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormTemplateAssignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationFormTemplates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(200) NOT NULL,
	`description` text,
	`formType` varchar(100) NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`isActive` boolean NOT NULL DEFAULT true,
	`hostDomain` varchar(255) DEFAULT 'course360.app',
	`themeSettings` longtext,
	`importedFromUrl` varchar(1000),
	`successMessage` longtext,
	`successRedirectUrl` varchar(500),
	`defaultSuccessModuleId` int,
	`passingScorePercent` int,
	`stripeEnabled` boolean NOT NULL DEFAULT false,
	`stripeProductId` varchar(255),
	`stripePriceId` varchar(255),
	`stripeAmount` int,
	`stripeCheckoutMode` varchar(20) DEFAULT 'payment',
	`stripeSuccessUrl` varchar(500),
	`stripeCancelUrl` varchar(500),
	`createdByUserId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `accreditationFormTemplates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationReadiness` (
	`id` int AUTO_INCREMENT NOT NULL,
	`labId` int NOT NULL,
	`userId` int NOT NULL,
	`checklistProgress` text NOT NULL,
	`itemNotes` text NOT NULL,
	`completionPct` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `accreditationReadiness_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationReadinessNavigator` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`checklistProgress` text NOT NULL,
	`itemNotes` text NOT NULL,
	`completionPct` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `accreditationReadinessNavigator_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accreditationTasks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`managedAccountId` int,
	`diyOrgId` int,
	`title` varchar(255) NOT NULL,
	`description` longtext,
	`taskType` enum('image_quality_review','peer_review','echo_correlation','case_mix_submission','readiness_checklist','document_upload','facility_information','general') NOT NULL DEFAULT 'general',
	`priority` enum('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
	`dueDate` timestamp,
	`assignedToUserId` int,
	`assignedToEmail` varchar(320),
	`assignedToName` varchar(150),
	`assignedByUserId` int NOT NULL,
	`status` enum('pending','in_progress','completed','overdue','cancelled') NOT NULL DEFAULT 'pending',
	`completedAt` timestamp,
	`completionNotes` longtext,
	`emailSentAt` timestamp,
	`emailReminderSentAt` timestamp,
	`emailStatus` enum('not_sent','sent','delivered','failed') NOT NULL DEFAULT 'not_sent',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `accreditationTasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `admin_notifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(1200) NOT NULL,
	`content` text NOT NULL,
	`source` varchar(100) NOT NULL DEFAULT 'system',
	`is_read` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `admin_notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `affiliate_clicks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`link_id` int NOT NULL,
	`affiliate_id` int NOT NULL,
	`ip` varchar(64),
	`user_agent` varchar(512),
	`referrer` varchar(512),
	`clicked_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `affiliate_clicks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `affiliate_course_access` (
	`id` int AUTO_INCREMENT NOT NULL,
	`affiliate_id` int NOT NULL,
	`course_id` int NOT NULL,
	`commission_pct_override` int,
	`granted_by_admin_id` int,
	`granted_at` timestamp NOT NULL DEFAULT (now()),
	`revoked_at` timestamp,
	CONSTRAINT `affiliate_course_access_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `affiliate_course_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`course_id` int NOT NULL,
	`affiliate_enabled` boolean NOT NULL DEFAULT false,
	`commission_pct_override` int,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `affiliate_course_settings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `affiliate_links` (
	`id` int AUTO_INCREMENT NOT NULL,
	`affiliate_id` int NOT NULL,
	`course_id` int,
	`slug` varchar(128) NOT NULL,
	`destination_url` text NOT NULL,
	`clicks` int NOT NULL DEFAULT 0,
	`conversions` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `affiliate_links_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `affiliate_org_access` (
	`id` int AUTO_INCREMENT NOT NULL,
	`affiliate_id` int NOT NULL,
	`org_id` int NOT NULL,
	`granted_by_admin_id` int,
	`granted_at` timestamp NOT NULL DEFAULT (now()),
	`revoked_at` timestamp,
	CONSTRAINT `affiliate_org_access_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `affiliates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`userId` int,
	`name` varchar(255) NOT NULL,
	`email` varchar(320) NOT NULL,
	`code` varchar(64) NOT NULL,
	`commissionType` enum('percentage','fixed') NOT NULL DEFAULT 'percentage',
	`commissionValue` float NOT NULL DEFAULT 20,
	`totalClicks` int NOT NULL DEFAULT 0,
	`totalSales` int NOT NULL DEFAULT 0,
	`totalEarned` float NOT NULL DEFAULT 0,
	`totalPaid` float NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `affiliates_id` PRIMARY KEY(`id`),
	CONSTRAINT `affiliates_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `analytics_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`packageId` int NOT NULL,
	`sessionId` int,
	`userId` int,
	`orgId` int,
	`eventType` enum('play_start','play_end','play_pause','play_resume','download','scorm_complete','scorm_pass','scorm_fail','page_view','link_click','error') NOT NULL,
	`eventData` text,
	`occurredAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `analytics_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `app_versions` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`product` enum('creator','studio','quizcreator') NOT NULL,
	`version` varchar(32) NOT NULL,
	`releaseNotes` text,
	`windowsUrl` varchar(1024),
	`macUrl` varchar(1024),
	`isLatest` boolean NOT NULL DEFAULT false,
	`releasedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `app_versions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `assignment_submissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`assignmentId` int NOT NULL,
	`userId` int NOT NULL,
	`userName` varchar(255),
	`userEmail` varchar(320),
	`body` text,
	`fileUrl` text,
	`fileKey` text,
	`grade` varchar(32),
	`score` int,
	`feedback` text,
	`status` enum('pending','graded','returned') NOT NULL DEFAULT 'pending',
	`submittedAt` timestamp NOT NULL DEFAULT (now()),
	`gradedAt` timestamp,
	CONSTRAINT `assignment_submissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `assignments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`courseId` int,
	`title` varchar(500) NOT NULL,
	`description` text,
	`dueDate` timestamp,
	`maxScore` int DEFAULT 100,
	`status` enum('draft','active','closed') NOT NULL DEFAULT 'draft',
	`allowFileUpload` boolean NOT NULL DEFAULT true,
	`allowTextSubmission` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `assignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `authoringProjects` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`orgId` bigint NOT NULL,
	`userId` bigint NOT NULL,
	`title` varchar(255) NOT NULL DEFAULT 'Untitled Project',
	`description` text,
	`settingsJson` text,
	`thumbnailUrl` varchar(1024),
	`status` enum('draft','published') NOT NULL DEFAULT 'draft',
	`lastPublishedUrl` varchar(1024),
	`lastPublishedFormat` enum('scorm12','scorm2004','html5'),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `authoringProjects_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `authoringSlides` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`projectId` bigint NOT NULL,
	`slideIndex` int NOT NULL DEFAULT 0,
	`title` varchar(255) NOT NULL DEFAULT 'Slide',
	`slideType` enum('content','quiz','interaction','scenario','video') NOT NULL DEFAULT 'content',
	`contentJson` text,
	`layout` varchar(64) NOT NULL DEFAULT 'title-content',
	`background` varchar(512),
	`notes` text,
	`nextSlideId` bigint,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `authoringSlides_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blockTemplates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(200) NOT NULL,
	`description` text,
	`blockType` varchar(80) NOT NULL,
	`blockData` longtext NOT NULL,
	`tags` varchar(500),
	`orgId` int,
	`createdByUserId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `blockTemplates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_commissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`referral_link_id` int NOT NULL,
	`pending_install_id` int,
	`subscriber_user_id` int NOT NULL,
	`subscriber_org_id` int NOT NULL,
	`creator_org_id` int NOT NULL,
	`subscription_amount_cents` int NOT NULL,
	`commission_amount_cents` int NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'USD',
	`status` enum('pending','approved','paid','reversed') NOT NULL DEFAULT 'pending',
	`stripe_payment_intent_id` varchar(255),
	`paid_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `blueprint_commissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_installations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blueprint_id` int NOT NULL,
	`blueprint_version_id` int NOT NULL,
	`purchase_id` int,
	`organization_id` int NOT NULL,
	`installed_by_user_id` int NOT NULL,
	`installation_status` enum('queued','validating','copying','configuring','awaiting_setup','completed','failed','rolled_back') NOT NULL DEFAULT 'queued',
	`customization_values` text,
	`resource_id_map` text,
	`installation_log` longtext,
	`installed_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	`last_updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `blueprint_installations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_installed_resources` (
	`id` int AUTO_INCREMENT NOT NULL,
	`installation_id` int NOT NULL,
	`blueprint_resource_id` int NOT NULL,
	`resource_type` enum('course','product','download','page','funnel','webinar','form','email','email_sequence','automation','coupon','tag') NOT NULL,
	`source_resource_id` int NOT NULL,
	`installed_resource_id` int,
	`organization_id` int NOT NULL,
	`installation_status` enum('pending','completed','failed','skipped') NOT NULL DEFAULT 'pending',
	`customized` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `blueprint_installed_resources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_licenses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blueprint_id` int NOT NULL,
	`organization_id` int NOT NULL,
	`license_type` enum('single_organization','multi_organization','platform_subscription','lifetime') NOT NULL DEFAULT 'single_organization',
	`starts_at` timestamp NOT NULL DEFAULT (now()),
	`expires_at` timestamp,
	`update_access` boolean NOT NULL DEFAULT true,
	`support_access` boolean NOT NULL DEFAULT true,
	`status` enum('active','expired','revoked') NOT NULL DEFAULT 'active',
	CONSTRAINT `blueprint_licenses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_pending_installs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blueprint_id` int NOT NULL,
	`referral_link_id` int,
	`session_token` varchar(255) NOT NULL,
	`user_email` varchar(255),
	`user_id` int,
	`org_id` int,
	`status` enum('pending','claimed','installing','completed','expired','failed') NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`claimed_at` timestamp,
	`installed_at` timestamp,
	`expires_at` timestamp NOT NULL,
	CONSTRAINT `blueprint_pending_installs_id` PRIMARY KEY(`id`),
	CONSTRAINT `blueprint_pending_installs_session_token_unique` UNIQUE(`session_token`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_purchases` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blueprint_id` int NOT NULL,
	`blueprint_version_id` int NOT NULL,
	`buyer_user_id` int NOT NULL,
	`buyer_org_id` int NOT NULL,
	`order_id` varchar(255),
	`purchase_price` decimal(10,2) NOT NULL DEFAULT '0',
	`currency` varchar(3) NOT NULL DEFAULT 'USD',
	`license_type` enum('single_organization','multi_organization','platform_subscription','lifetime') NOT NULL DEFAULT 'single_organization',
	`access_status` enum('active','refunded','revoked','expired') NOT NULL DEFAULT 'active',
	`stripe_checkout_session_id` varchar(255),
	`stripe_payment_intent_id` varchar(255),
	`referral_link_id` int,
	`buyer_email` varchar(255),
	`buyer_name` varchar(255),
	`purchased_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `blueprint_purchases_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_referral_links` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blueprint_id` int NOT NULL,
	`creator_org_id` int NOT NULL,
	`creator_user_id` int NOT NULL,
	`slug` varchar(100) NOT NULL,
	`commission_rate` decimal(5,4) NOT NULL DEFAULT '0.2000',
	`total_clicks` int NOT NULL DEFAULT 0,
	`total_signups` int NOT NULL DEFAULT 0,
	`total_conversions` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `blueprint_referral_links_id` PRIMARY KEY(`id`),
	CONSTRAINT `blueprint_referral_links_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_resources` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blueprint_id` int NOT NULL,
	`blueprint_version_id` int,
	`resource_type` enum('course','product','download','page','funnel','webinar','form','email','email_sequence','automation','coupon','tag') NOT NULL,
	`source_resource_id` int NOT NULL,
	`resource_name` varchar(255) NOT NULL,
	`resource_order` int NOT NULL DEFAULT 0,
	`configuration_data` text,
	`required` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `blueprint_resources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_reviews` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blueprint_id` int NOT NULL,
	`user_id` int NOT NULL,
	`organization_id` int NOT NULL,
	`rating` tinyint NOT NULL,
	`title` varchar(255),
	`review_text` text,
	`verified_purchase` boolean NOT NULL DEFAULT false,
	`moderation_status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `blueprint_reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_variables` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blueprint_id` int NOT NULL,
	`variable_key` varchar(100) NOT NULL,
	`label` varchar(255) NOT NULL,
	`description` text,
	`variable_type` enum('text','textarea','url','email','phone','image','logo','color','number','currency','date','select','boolean') NOT NULL DEFAULT 'text',
	`default_value` text,
	`required` boolean NOT NULL DEFAULT false,
	`validation_rules` text,
	`display_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `blueprint_variables_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprint_versions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blueprint_id` int NOT NULL,
	`version_number` varchar(20) NOT NULL,
	`release_notes` text,
	`snapshot_data` longtext NOT NULL,
	`published_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `blueprint_versions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blueprints` (
	`id` int AUTO_INCREMENT NOT NULL,
	`creator_user_id` int,
	`creator_org_id` int,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`short_description` varchar(500),
	`full_description` longtext,
	`category` varchar(100),
	`subcategory` varchar(100),
	`thumbnail_url` text,
	`preview_image_urls` text,
	`preview_url` text,
	`status` enum('draft','pending_review','approved','published','suspended','archived') NOT NULL DEFAULT 'draft',
	`visibility` enum('private','organization_only','marketplace','direct_link','platform_only') NOT NULL DEFAULT 'private',
	`pricing_type` enum('free','one_time','subscription_included','private_access') NOT NULL DEFAULT 'free',
	`price` decimal(10,2),
	`currency` varchar(3) NOT NULL DEFAULT 'USD',
	`current_version` varchar(20) NOT NULL DEFAULT '1.0.0',
	`setup_time_estimate` varchar(50),
	`difficulty_level` enum('beginner','intermediate','advanced') NOT NULL DEFAULT 'beginner',
	`featured` boolean NOT NULL DEFAULT false,
	`published_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `blueprints_id` PRIMARY KEY(`id`),
	CONSTRAINT `blueprints_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `brandMemberships` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`brand` varchar(32) NOT NULL,
	`tier` varchar(32) NOT NULL DEFAULT 'free',
	`status` varchar(32) NOT NULL DEFAULT 'active',
	`stripeCustomerId` varchar(128),
	`stripeSubscriptionId` varchar(128),
	`grantedAt` timestamp NOT NULL DEFAULT (now()),
	`expiresAt` timestamp,
	`source` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `brandMemberships_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bundle_enrollments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bundle_id` int NOT NULL,
	`user_id` int NOT NULL,
	`pricing_option_id` varchar(64),
	`stripe_payment_intent_id` varchar(128),
	`access_expires_at` timestamp,
	`enrolled_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `bundle_enrollments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bundle_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bundle_id` int NOT NULL,
	`item_type` enum('course','quiz','download','product','webinar') NOT NULL,
	`item_id` int NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `bundle_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bundle_pricing_options` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bundle_id` int NOT NULL,
	`label` varchar(255) NOT NULL,
	`sublabel` varchar(500),
	`pricing_type` enum('one_time','subscription','payment_plan','free') NOT NULL DEFAULT 'one_time',
	`price` decimal(10,2) NOT NULL DEFAULT '0',
	`stripe_price_id` varchar(255),
	`subscription_interval` enum('monthly','quarterly','annual'),
	`down_payment` int DEFAULT 0,
	`installment_count` int DEFAULT 0,
	`installment_amount` int DEFAULT 0,
	`installment_interval_days` int DEFAULT 30,
	`cta_label` varchar(100),
	`cta_url` varchar(2048),
	`is_default` boolean DEFAULT false,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `bundle_pricing_options_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bundles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`thumbnailUrl` text,
	`price` float NOT NULL DEFAULT 0,
	`salePrice` float,
	`courseIds` text NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`enrollment_closed` boolean NOT NULL DEFAULT false,
	`totalEnrollments` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `bundles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` text,
	`color` varchar(32) DEFAULT '#0ea5e9',
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `categories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `certificate_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`htmlTemplate` text,
	`previewImageUrl` text,
	`isDefault` boolean NOT NULL DEFAULT false,
	`logoUrl` text,
	`primaryColor` varchar(32),
	`accentColor` varchar(32),
	`bgStyle` enum('white','light','gradient','dark') DEFAULT 'white',
	`signatureName` varchar(255),
	`signatureTitle` varchar(255),
	`signatureImageUrl` text,
	`footerText` text,
	`showTeachificBranding` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `certificate_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `certificates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`enrollmentId` int NOT NULL,
	`userId` int NOT NULL,
	`courseId` int NOT NULL,
	`orgId` int NOT NULL,
	`issuedAt` timestamp NOT NULL DEFAULT (now()),
	`certUrl` text,
	`certKey` text,
	`certData` text,
	`verificationCode` varchar(64),
	CONSTRAINT `certificates_id` PRIMARY KEY(`id`),
	CONSTRAINT `certificates_verificationCode_unique` UNIQUE(`verificationCode`)
);
--> statement-breakpoint
CREATE TABLE `cme_activity_forms` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`courseId` int NOT NULL,
	`productType` varchar(32) NOT NULL DEFAULT 'lms_course',
	`activityTitle` varchar(512),
	`activityType` varchar(64),
	`proposedDate` varchar(128),
	`activityLengthHours` varchar(32),
	`cmeCreditsRequested` varchar(32),
	`offerMocCredit` varchar(32),
	`offeredMoreThanOnce` varchar(32),
	`activityStructure` varchar(64),
	`targetAudience` varchar(64),
	`estimatedLearners` varchar(64),
	`practiceGapDescription` text,
	`practiceGapReasons` text,
	`improvementTypes` text,
	`improvementKnowledgeText` text,
	`improvementCompetenceText` text,
	`improvementPerformanceText` text,
	`learnerOutcomes` text,
	`learningObjectives` text,
	`deliveryDescription` text,
	`activityIncludes` text,
	`assessmentMethods` text,
	`facultyJson` text,
	`contentStatus` varchar(64),
	`contentAvailableDate` varchar(128),
	`marketingChannels` text,
	`marketingMentionsCme` varchar(32),
	`registrationFee` varchar(32),
	`originalReleaseDate` varchar(64),
	`mostRecentReviewDate` varchar(64),
	`expirationDate` varchar(64),
	`attestationName` varchar(256),
	`attestationDate` varchar(64),
	`attestationTitle` varchar(256),
	`signatureDataUrl` longtext,
	`cmeStatus` varchar(32) NOT NULL DEFAULT 'draft',
	`approvedAt` bigint,
	`lastSentAt` bigint,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `cme_activity_forms_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cme_financial_disclosures` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`courseId` int NOT NULL,
	`facultyName` varchar(255) NOT NULL,
	`facultyEmail` varchar(255) NOT NULL,
	`token` varchar(128) NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'pending',
	`rolesJson` text,
	`relationshipsJson` text,
	`hasRelationships` varchar(8),
	`attestationName` varchar(255),
	`attestationDate` varchar(32),
	`submittedAt` bigint,
	`pdfUrl` varchar(1024),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `cme_financial_disclosures_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cme_send_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`courseId` int NOT NULL,
	`sentAt` bigint NOT NULL,
	`subject` varchar(512) NOT NULL,
	`sentBy` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `cme_send_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `communities` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` longtext,
	`cover_image` text,
	`logo_image` text,
	`status` enum('draft','published') NOT NULL DEFAULT 'draft',
	`privacy` enum('public','private','paid','invite_only','course_gated') NOT NULL DEFAULT 'public',
	`access_type` enum('free','paid','restricted','invite_only','course_gated','linked') NOT NULL DEFAULT 'free',
	`pricing_options` longtext,
	`landing_page_blocks` longtext,
	`page_blocks` longtext,
	`accent_color` varchar(32) DEFAULT '#189aa1',
	`sort_order` int NOT NULL DEFAULT 0,
	`icon_image` text,
	`linked_access_items` longtext,
	`banner_image` text,
	`welcome_message` text,
	`header_style` varchar(32) DEFAULT 'banner',
	`layout_style` varchar(32) DEFAULT 'sidebar',
	`primary_color` varchar(32),
	`secondary_color` varchar(32),
	`background_color` varchar(32),
	`seo_title` varchar(255),
	`seo_description` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `communities_id` PRIMARY KEY(`id`),
	CONSTRAINT `communities_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `community_admin_profiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`hubId` int NOT NULL,
	`name` varchar(100) NOT NULL,
	`bio` text,
	`avatarUrl` text,
	`createdByUserId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `community_admin_profiles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_course_linkages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`community_id` int NOT NULL,
	`lms_course_id` int NOT NULL,
	`thinkific_course_id` varchar(64),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `community_course_linkages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_dms` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`fromUserId` int NOT NULL,
	`toUserId` int NOT NULL,
	`content` text NOT NULL,
	`isRead` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `community_dms_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_hubs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`tagline` varchar(500),
	`description` text,
	`coverImageUrl` text,
	`logoUrl` text,
	`primaryColor` varchar(20) DEFAULT '#0d9488',
	`isEnabled` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `community_hubs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_invites` (
	`id` int AUTO_INCREMENT NOT NULL,
	`spaceId` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`token` varchar(64) NOT NULL,
	`invitedByUserId` int NOT NULL,
	`status` enum('pending','accepted','revoked') NOT NULL DEFAULT 'pending',
	`expiresAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `community_invites_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`spaceId` int NOT NULL,
	`userId` int NOT NULL,
	`role` enum('member','moderator','admin') NOT NULL DEFAULT 'member',
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	`isBanned` boolean NOT NULL DEFAULT false,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'approved',
	CONSTRAINT `community_members_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_post_reactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`userId` int NOT NULL,
	`emoji` varchar(10) NOT NULL DEFAULT '👍',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `community_post_reactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_post_replies` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`authorId` int NOT NULL,
	`authorName` varchar(255),
	`authorAvatarUrl` text,
	`content` text NOT NULL,
	`isHidden` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `community_post_replies_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_posts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`spaceId` int NOT NULL,
	`hubId` int NOT NULL,
	`orgId` int NOT NULL,
	`authorId` int NOT NULL,
	`authorName` varchar(255),
	`authorAvatarUrl` text,
	`content` text NOT NULL,
	`imageUrl` text,
	`isPinned` boolean NOT NULL DEFAULT false,
	`isHidden` boolean NOT NULL DEFAULT false,
	`replyCount` int NOT NULL DEFAULT 0,
	`reactionCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `community_posts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_spaces` (
	`id` int AUTO_INCREMENT NOT NULL,
	`hubId` int NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` text,
	`coverImageUrl` text,
	`emoji` varchar(10) DEFAULT '💬',
	`sortOrder` int NOT NULL DEFAULT 0,
	`accessType` enum('open','invite_only','course_enrollment','purchase') NOT NULL DEFAULT 'open',
	`isInviteOnly` boolean NOT NULL DEFAULT false,
	`linkedCourseId` int,
	`price` decimal(10,2) DEFAULT '0',
	`stripePriceId` varchar(255),
	`salesPageTitle` varchar(500),
	`salesPageContent` text,
	`salesPageCta` varchar(255) DEFAULT 'Join Community',
	`memberCount` int NOT NULL DEFAULT 0,
	`postCount` int NOT NULL DEFAULT 0,
	`isArchived` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `community_spaces_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `community_workflow_rules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`community_id` int NOT NULL,
	`name` varchar(200) NOT NULL,
	`trigger_type` enum('any_signup','any_purchase','course_enrollment','webinar_registration','download_purchase','bundle_purchase','brand_membership','membership_subscription') NOT NULL,
	`entity_id` int,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `community_workflow_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `contact_activities` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`contact_id` int NOT NULL,
	`actor_user_id` int,
	`activity_type` varchar(100) NOT NULL,
	`summary` varchar(500) NOT NULL,
	`metadata` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `contact_activities_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `contact_audit_events` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`contact_id` int NOT NULL,
	`actor_user_id` int,
	`action` varchar(100) NOT NULL,
	`field_name` varchar(100),
	`previous_value` json,
	`next_value` json,
	`metadata` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `contact_audit_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `contact_consents` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`contact_id` int NOT NULL,
	`consent_type` enum('marketing_email','marketing_sms','terms','privacy','data_processing') NOT NULL,
	`status` enum('granted','withdrawn','pending') NOT NULL DEFAULT 'pending',
	`source` varchar(100) NOT NULL DEFAULT 'manual',
	`evidence` json,
	`granted_at` timestamp,
	`withdrawn_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contact_consents_id` PRIMARY KEY(`id`),
	CONSTRAINT `contact_consents_org_contact_type_unique` UNIQUE(`org_id`,`contact_id`,`consent_type`)
);
--> statement-breakpoint
CREATE TABLE `contact_custom_field_definitions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`field_key` varchar(100) NOT NULL,
	`label` varchar(150) NOT NULL,
	`field_type` enum('text','number','date','boolean','select','url') NOT NULL DEFAULT 'text',
	`options` json,
	`is_required` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contact_custom_field_definitions_id` PRIMARY KEY(`id`),
	CONSTRAINT `contact_custom_field_definitions_org_key_unique` UNIQUE(`org_id`,`field_key`)
);
--> statement-breakpoint
CREATE TABLE `contact_tag_assignments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`contact_id` int NOT NULL,
	`tag_id` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `contact_tag_assignments_id` PRIMARY KEY(`id`),
	CONSTRAINT `contact_tag_assignments_contact_tag_unique` UNIQUE(`contact_id`,`tag_id`)
);
--> statement-breakpoint
CREATE TABLE `contact_tags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`name` varchar(100) NOT NULL,
	`color` varchar(20),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `contact_tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `contact_tags_org_name_unique` UNIQUE(`org_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `contacts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int,
	`first_name` varchar(128),
	`last_name` varchar(128),
	`display_name` varchar(255),
	`email` varchar(320),
	`email_normalized` varchar(320),
	`email_verified` boolean NOT NULL DEFAULT false,
	`phone` varchar(32),
	`phone_normalized` varchar(32),
	`phone_verified` boolean NOT NULL DEFAULT false,
	`lifecycle_stage` enum('lead','subscriber','learner','customer','inactive') NOT NULL DEFAULT 'lead',
	`source` varchar(100) NOT NULL DEFAULT 'manual',
	`source_detail` varchar(255),
	`attribution` json,
	`custom_fields` json,
	`deleted_at` timestamp,
	`anonymized_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contacts_id` PRIMARY KEY(`id`),
	CONSTRAINT `contacts_org_email_normalized_unique` UNIQUE(`org_id`,`email_normalized`),
	CONSTRAINT `contacts_org_phone_normalized_unique` UNIQUE(`org_id`,`phone_normalized`)
);
--> statement-breakpoint
CREATE TABLE `content_availability` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`product_type` varchar(64) NOT NULL,
	`product_id` int NOT NULL,
	`status` enum('open','waitlist','presale','enrollment_closed') NOT NULL DEFAULT 'open',
	`presale_heading` varchar(255),
	`presale_body` text,
	`presale_media_url` text,
	`presale_cta_label` varchar(255),
	`presale_cta_url` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `content_availability_id` PRIMARY KEY(`id`),
	CONSTRAINT `content_availability_org_product_unique` UNIQUE(`org_id`,`product_type`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `content_folders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`ownerId` int NOT NULL,
	`parentId` int,
	`name` varchar(255) NOT NULL,
	`color` varchar(32),
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `content_folders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `content_packages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`uploadedBy` int NOT NULL,
	`title` varchar(500) NOT NULL,
	`description` text,
	`tags` text,
	`scormVersion` enum('1.2','2004','none') NOT NULL DEFAULT 'none',
	`scormEntryPoint` text,
	`scormManifest` text,
	`contentType` enum('scorm','html','articulate','ispring','unknown') NOT NULL DEFAULT 'unknown',
	`displayMode` varchar(20) NOT NULL DEFAULT 'native',
	`lmsShellConfig` text,
	`llmSummary` text,
	`llmTags` text,
	`llmValidationNotes` text,
	`originalZipKey` text NOT NULL,
	`originalZipUrl` text NOT NULL,
	`originalZipSize` bigint DEFAULT 0,
	`extractedFolderKey` text,
	`status` enum('uploading','processing','ready','error') NOT NULL DEFAULT 'uploading',
	`processingError` text,
	`currentVersionId` int,
	`totalPlayCount` int NOT NULL DEFAULT 0,
	`totalDownloadCount` int NOT NULL DEFAULT 0,
	`isPublic` boolean NOT NULL DEFAULT false,
	`autoFullscreenMobile` boolean NOT NULL DEFAULT false,
	`folderId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `content_packages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `content_versions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`packageId` int NOT NULL,
	`versionNumber` int NOT NULL,
	`versionLabel` varchar(100),
	`changelog` text,
	`uploadedBy` int NOT NULL,
	`zipKey` text NOT NULL,
	`zipUrl` text NOT NULL,
	`zipSize` bigint DEFAULT 0,
	`extractedFolderKey` text,
	`entryPoint` text,
	`fileCount` int DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`replacedAt` timestamp,
	CONSTRAINT `content_versions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `content_waitlist_entries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`product_type` varchar(64) NOT NULL,
	`product_id` int NOT NULL,
	`parent_product_id` int,
	`user_id` int,
	`name` varchar(255) NOT NULL,
	`email` varchar(320) NOT NULL,
	`notified_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `content_waitlist_entries_id` PRIMARY KEY(`id`),
	CONSTRAINT `content_waitlist_org_product_email_unique` UNIQUE(`org_id`,`product_type`,`product_id`,`email`)
);
--> statement-breakpoint
CREATE TABLE `coupon_redemptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`couponId` int NOT NULL,
	`stripeCheckoutSessionId` varchar(255) NOT NULL,
	`userId` int,
	`contentType` varchar(64) NOT NULL,
	`contentId` int NOT NULL,
	`redeemedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `coupon_redemptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `coupon_redemptions_session_unique` UNIQUE(`stripeCheckoutSessionId`)
);
--> statement-breakpoint
CREATE TABLE `coupons` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`code` varchar(64) NOT NULL,
	`discountType` enum('percentage','fixed') NOT NULL DEFAULT 'percentage',
	`discountValue` float NOT NULL,
	`maxUses` int,
	`usedCount` int NOT NULL DEFAULT 0,
	`expiresAt` timestamp,
	`appliesToCourseIds` text,
	`targetScope` enum('all','content_types','products') NOT NULL DEFAULT 'all',
	`targetContentTypes` text,
	`targetProducts` text,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `coupons_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course360_builder_template_ownership` (
	`template_kind` varchar(32) NOT NULL,
	`template_id` int NOT NULL,
	`org_id` int NOT NULL,
	`saved_by_user_id` int NOT NULL,
	`source_course_id` int,
	`source_section_id` int,
	`evidence` varchar(255) NOT NULL,
	`verified_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_builder_template_ownership_template_kind_template_id_pk` PRIMARY KEY(`template_kind`,`template_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_entitlement_sources` (
	`id` varchar(64) NOT NULL,
	`target_id` varchar(64) NOT NULL,
	`purchase_id` varchar(64) NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`family` varchar(32) NOT NULL,
	`resource_id` int NOT NULL,
	`subscription_id` varchar(255),
	`canonical_values` text,
	`source` varchar(128) NOT NULL,
	`status` varchar(32) NOT NULL,
	`cutoff` timestamp,
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_entitlement_sources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course360_entitlement_targets` (
	`id` varchar(64) NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`family` varchar(32) NOT NULL,
	`resource_id` int NOT NULL,
	`canonical_id` int,
	`projection` text,
	CONSTRAINT `course360_entitlement_targets_id` PRIMARY KEY(`id`),
	CONSTRAINT `course360_target_identity_uq` UNIQUE(`org_id`,`user_id`,`family`,`resource_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_hosted_checkout_purchases` (
	`id` varchar(64) NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`content_type` varchar(32) NOT NULL,
	`content_id` int NOT NULL,
	`content_slug` varchar(255) NOT NULL,
	`gateway` varchar(32) NOT NULL,
	`account_id` varchar(255) NOT NULL,
	`stripe_session_id` varchar(255),
	`stripe_subscription_id` varchar(255),
	`stripe_payment_intent_id` varchar(255),
	`pricing_option_id` int,
	`pricing_type` varchar(32) NOT NULL,
	`unit_price` decimal(12,2) NOT NULL,
	`seats` int NOT NULL,
	`currency` varchar(8) NOT NULL,
	`trial_days` int NOT NULL DEFAULT 0,
	`zero_payment_eligible` int NOT NULL DEFAULT 0,
	`selected_bump_ids` text,
	`amount` decimal(12,2),
	`status` varchar(32) NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	CONSTRAINT `course360_hosted_checkout_purchases_id` PRIMARY KEY(`id`),
	CONSTRAINT `course360_hosted_account_session_uq` UNIQUE(`gateway`,`account_id`,`stripe_session_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_launch_campaign_deliveries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`campaign_id` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`status` enum('claimed','accepted','failed','uncertain') NOT NULL DEFAULT 'claimed',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	CONSTRAINT `course360_launch_campaign_deliveries_id` PRIMARY KEY(`id`),
	CONSTRAINT `course360_launch_campaign_delivery_recipient` UNIQUE(`campaign_id`,`email`)
);
--> statement-breakpoint
CREATE TABLE `course360_launch_quiz_file_keys` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`encrypted_key` varchar(512) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_launch_quiz_file_keys_id` PRIMARY KEY(`id`),
	CONSTRAINT `course360_launch_quiz_key_identity` UNIQUE(`org_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_recurring_bindings` (
	`id` varchar(64) NOT NULL,
	`purchase_id` varchar(64) NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`content_type` varchar(32) NOT NULL,
	`content_id` int NOT NULL,
	`gateway` varchar(32) NOT NULL,
	`account_id` varchar(255) NOT NULL,
	`subscription_id` varchar(255) NOT NULL,
	`customer_id` varchar(255) NOT NULL,
	`livemode` int NOT NULL,
	`raw_status` varchar(64) NOT NULL,
	`period_end` timestamp,
	`cancel_at_period_end` int NOT NULL DEFAULT 0,
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_recurring_bindings_id` PRIMARY KEY(`id`),
	CONSTRAINT `course360_recurring_account_sub_uq` UNIQUE(`account_id`,`subscription_id`,`livemode`),
	CONSTRAINT `course360_recurring_purchase_uq` UNIQUE(`purchase_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_school_stripe_endpoints` (
	`id` varchar(64) NOT NULL,
	`org_id` int NOT NULL,
	`gateway` varchar(32) NOT NULL,
	`account_id` varchar(255) NOT NULL,
	`livemode` int NOT NULL,
	`active` int NOT NULL DEFAULT 1,
	`signing_secret_ciphertext` text NOT NULL,
	`merchant_key_ciphertext` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_school_stripe_endpoints_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_announcements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`course_id` int NOT NULL,
	`author_id` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` longtext,
	`is_pinned` boolean DEFAULT false,
	`send_email` boolean DEFAULT false,
	`created_at` bigint NOT NULL,
	`updated_at` bigint NOT NULL,
	CONSTRAINT `course_announcements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`courseId` int NOT NULL,
	`categoryId` int NOT NULL,
	CONSTRAINT `course_categories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_enrollments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`courseId` int NOT NULL,
	`userId` int NOT NULL,
	`orgId` int NOT NULL,
	`pricingId` int,
	`enrolledAt` timestamp NOT NULL DEFAULT (now()),
	`completedAt` timestamp,
	`expiresAt` timestamp,
	`progressPct` float NOT NULL DEFAULT 0,
	`lastLessonId` int,
	`lastAccessedAt` timestamp,
	`amountPaid` float DEFAULT 0,
	`currency` varchar(3) DEFAULT 'USD',
	`stripePaymentIntentId` varchar(255),
	`couponId` int,
	`isActive` boolean NOT NULL DEFAULT true,
	`certificateIssued` boolean NOT NULL DEFAULT false,
	CONSTRAINT `course_enrollments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_lessons` (
	`id` int AUTO_INCREMENT NOT NULL,
	`courseId` int NOT NULL,
	`sectionId` int NOT NULL,
	`title` varchar(500) NOT NULL,
	`lessonType` enum('video','text','scorm','quiz','flashcard','exam','pdf','audio','assignment','live','download','weblink','zoom') NOT NULL DEFAULT 'text',
	`contentJson` text,
	`videoUrl` text,
	`videoProvider` enum('upload','youtube','vimeo','wistia') DEFAULT 'upload',
	`packageId` int,
	`quizId` int,
	`pdfUrl` text,
	`audioUrl` text,
	`downloadUrl` text,
	`downloadFileName` varchar(255),
	`webLinkUrl` text,
	`richTextAddOn` text,
	`liveSessionJson` text,
	`startBannerEnabled` boolean NOT NULL DEFAULT false,
	`startBannerPosition` enum('top','bottom','left') DEFAULT 'top',
	`startBannerMessage` text,
	`startBannerImageUrl` text,
	`startBannerSound` varchar(64),
	`startBannerCustomSoundUrl` text,
	`startBannerConfetti` boolean NOT NULL DEFAULT false,
	`startBannerConfettiStyle` enum('burst','cannon','rain','fireworks') DEFAULT 'burst',
	`startBannerDurationMs` int DEFAULT 5000,
	`completeBannerEnabled` boolean NOT NULL DEFAULT false,
	`completeBannerPosition` enum('top','bottom','left') DEFAULT 'bottom',
	`completeBannerMessage` text,
	`completeBannerImageUrl` text,
	`completeBannerSound` varchar(64),
	`completeBannerCustomSoundUrl` text,
	`completeBannerConfetti` boolean NOT NULL DEFAULT false,
	`completeBannerConfettiStyle` enum('burst','cannon','rain','fireworks') DEFAULT 'burst',
	`completeBannerDurationMs` int DEFAULT 5000,
	`sortOrder` int NOT NULL DEFAULT 0,
	`durationSeconds` int,
	`isFreePreview` boolean NOT NULL DEFAULT false,
	`isPublished` boolean NOT NULL DEFAULT true,
	`isPrerequisite` boolean NOT NULL DEFAULT false,
	`requiresCompletion` boolean NOT NULL DEFAULT true,
	`passingScore` int,
	`allowSkip` boolean NOT NULL DEFAULT false,
	`estimatedMinutes` int,
	`dripDays` int,
	`dripDate` timestamp,
	`dripType` enum('immediate','days_after_enrollment','specific_date') NOT NULL DEFAULT 'immediate',
	`dripOutDays` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `course_lessons_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`userId` int,
	`customerName` varchar(255),
	`customerEmail` varchar(320) NOT NULL,
	`courseId` int,
	`pricingId` int,
	`productType` enum('course','bundle','membership','digital') NOT NULL DEFAULT 'course',
	`productName` varchar(255),
	`amount` float NOT NULL DEFAULT 0,
	`currency` varchar(3) NOT NULL DEFAULT 'USD',
	`status` enum('pending','completed','refunded','failed') NOT NULL DEFAULT 'pending',
	`couponId` int,
	`couponCode` varchar(64),
	`discountAmount` float DEFAULT 0,
	`stripePaymentIntentId` varchar(255),
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course_orders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_pricing` (
	`id` int AUTO_INCREMENT NOT NULL,
	`courseId` int NOT NULL,
	`pricingType` enum('free','one_time','subscription','payment_plan') NOT NULL DEFAULT 'free',
	`name` varchar(255),
	`price` float NOT NULL DEFAULT 0,
	`salePrice` float,
	`currency` varchar(3) NOT NULL DEFAULT 'USD',
	`accessDays` int,
	`subscriptionInterval` enum('monthly','yearly'),
	`installmentCount` int,
	`installmentAmount` float,
	`stripePriceId` varchar(255),
	`isActive` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course_pricing_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_resources` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`course_id` int NOT NULL,
	`lesson_id` int,
	`title` varchar(255) NOT NULL,
	`description` text,
	`file_url` varchar(2048),
	`file_key` varchar(1024),
	`file_name` varchar(255),
	`file_size` int,
	`mime_type` varchar(100),
	`external_url` varchar(2048),
	`resource_type` varchar(50) DEFAULT 'file',
	`sort_order` int DEFAULT 0,
	`created_at` bigint NOT NULL,
	CONSTRAINT `course_resources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_reviews` (
	`id` int AUTO_INCREMENT NOT NULL,
	`courseId` int NOT NULL,
	`userId` int NOT NULL,
	`orgId` int NOT NULL,
	`rating` int NOT NULL,
	`reviewText` text,
	`isPublished` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `course_reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course_sections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`courseId` int NOT NULL,
	`title` varchar(500) NOT NULL,
	`description` text,
	`sortOrder` int NOT NULL DEFAULT 0,
	`isFreePreview` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `course_sections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `courses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`instructorId` int,
	`title` varchar(500) NOT NULL,
	`slug` varchar(200) NOT NULL,
	`description` text,
	`shortDescription` varchar(500),
	`thumbnailUrl` text,
	`promoVideoUrl` text,
	`status` enum('draft','published','hidden','private','archived') NOT NULL DEFAULT 'draft',
	`isPrivate` boolean NOT NULL DEFAULT false,
	`isHidden` boolean NOT NULL DEFAULT false,
	`disableTextCopy` boolean NOT NULL DEFAULT false,
	`seoTitle` varchar(255),
	`seoDescription` text,
	`enableChapterShare` boolean NOT NULL DEFAULT true,
	`enableCompletionShare` boolean NOT NULL DEFAULT true,
	`socialShareText` text,
	`playerThemeColor` varchar(32),
	`playerSidebarStyle` enum('full','minimal','hidden') NOT NULL DEFAULT 'full',
	`playerShowProgress` boolean NOT NULL DEFAULT true,
	`playerShowProgressPercent` boolean NOT NULL DEFAULT true,
	`playerAllowNotes` boolean NOT NULL DEFAULT false,
	`playerShowLessonIcons` boolean NOT NULL DEFAULT true,
	`completionType` enum('all_lessons','percentage','quiz_pass') NOT NULL DEFAULT 'all_lessons',
	`completionPercentage` int DEFAULT 100,
	`welcomeEmailEnabled` boolean NOT NULL DEFAULT true,
	`welcomeEmailSubject` varchar(255),
	`welcomeEmailBody` text,
	`afterPurchaseRedirectUrl` text,
	`thankYouPageEnabled` boolean NOT NULL DEFAULT false,
	`thankYouPageBlocks` text,
	`upsellCourseId` int,
	`headerCode` text,
	`footerCode` text,
	`designTemplate` varchar(64) DEFAULT 'colossal',
	`showCompleteButton` boolean NOT NULL DEFAULT true,
	`enableCertificate` boolean NOT NULL DEFAULT false,
	`trackProgress` boolean NOT NULL DEFAULT true,
	`requireSequential` boolean NOT NULL DEFAULT false,
	`language` varchar(16) DEFAULT 'en',
	`copiedFromId` int,
	`notificationOverrides` text,
	`whatYouLearn` text,
	`requirements` text,
	`targetAudience` text,
	`instructorBio` text,
	`preStartPageEnabled` boolean NOT NULL DEFAULT true,
	`accessDurationType` enum('lifetime','days','date') NOT NULL DEFAULT 'lifetime',
	`accessDurationDays` int,
	`accessExpiryDate` timestamp,
	`sortOrder` int NOT NULL DEFAULT 0,
	`totalEnrollments` int NOT NULL DEFAULT 0,
	`totalCompletions` int NOT NULL DEFAULT 0,
	`totalRevenue` float NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `courses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `curriculum_embed_visibility` (
	`id` int AUTO_INCREMENT NOT NULL,
	`course_id` int NOT NULL,
	`item_type` enum('section','lesson') NOT NULL,
	`item_id` int NOT NULL,
	`hidden` boolean NOT NULL DEFAULT true,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `curriculum_embed_visibility_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_cev_course_item` UNIQUE(`course_id`,`item_type`,`item_id`)
);
--> statement-breakpoint
CREATE TABLE `digital_bundle_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bundle_id` int NOT NULL,
	`product_id` int NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `digital_bundle_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `digital_bundle_purchases` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`bundle_id` int NOT NULL,
	`stripe_checkout_session_id` varchar(255),
	`purchased_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `digital_bundle_purchases_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `digital_bundles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(255) NOT NULL,
	`title` varchar(255) NOT NULL,
	`subtitle` varchar(500),
	`description` longtext,
	`thumbnail_url` text,
	`original_price` decimal(10,2) NOT NULL DEFAULT '0',
	`discount_price` decimal(10,2) NOT NULL DEFAULT '0',
	`currency` varchar(8) NOT NULL DEFAULT 'usd',
	`status` enum('draft','published','hidden','private','archived') NOT NULL DEFAULT 'draft',
	`org_id` int,
	`after_purchase_workflow` longtext,
	`hide_pricing_options` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `digital_bundles_id` PRIMARY KEY(`id`),
	CONSTRAINT `digital_bundles_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `digital_download_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`product_id` int NOT NULL,
	`file_id` int NOT NULL,
	`purchase_id` int,
	`downloaded_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `digital_download_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `digital_download_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`productId` int NOT NULL,
	`downloadedAt` timestamp DEFAULT (now()),
	`ipAddress` varchar(45),
	`userAgent` text,
	CONSTRAINT `digital_download_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `digital_orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`priceId` int NOT NULL,
	`orgId` int NOT NULL,
	`buyerEmail` varchar(255) NOT NULL,
	`buyerName` varchar(255),
	`amount` varchar(20) NOT NULL,
	`currency` varchar(3) DEFAULT 'USD',
	`status` varchar(50) NOT NULL DEFAULT 'pending',
	`paymentRef` varchar(255),
	`downloadToken` varchar(64) NOT NULL,
	`accessExpiresAt` timestamp,
	`maxDownloads` int,
	`downloadCount` int DEFAULT 0,
	`notes` text,
	`createdAt` timestamp DEFAULT (now()),
	`paidAt` timestamp,
	CONSTRAINT `digital_orders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `digital_product_files` (
	`id` int AUTO_INCREMENT NOT NULL,
	`product_id` int NOT NULL,
	`file_name` varchar(500) NOT NULL,
	`file_url` text NOT NULL,
	`file_key` varchar(500) NOT NULL,
	`file_size` int NOT NULL DEFAULT 0,
	`mime_type` varchar(100),
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `digital_product_files_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `digital_product_prices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`label` varchar(255) NOT NULL,
	`type` varchar(50) NOT NULL,
	`amount` varchar(20) NOT NULL,
	`currency` varchar(3) DEFAULT 'USD',
	`installments` int,
	`installmentAmount` varchar(20),
	`intervalDays` int,
	`isActive` boolean DEFAULT true,
	`stripePaymentLinkUrl` varchar(2048),
	`stripePaymentLinkId` varchar(255),
	`stripe_price_id` varchar(255),
	`stripe_product_id` varchar(255),
	`createdAt` timestamp DEFAULT (now()),
	CONSTRAINT `digital_product_prices_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `digital_products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` text,
	`fileUrl` text NOT NULL,
	`fileKey` varchar(512) NOT NULL,
	`fileType` varchar(100),
	`fileSize` bigint,
	`thumbnailUrl` text,
	`salesPageBlocksJson` json,
	`isPublished` boolean DEFAULT false,
	`visibility` enum('draft','published','hidden','private','archived') NOT NULL DEFAULT 'draft',
	`defaultAccessDays` int,
	`defaultMaxDownloads` int,
	`after_purchase_workflow` longtext,
	`member_page_blocks_above` longtext,
	`member_page_blocks_below` longtext,
	`hide_pricing_options` boolean NOT NULL DEFAULT false,
	`purchase_terms_agreement` varchar(2048),
	`purchase_terms_link1_label` varchar(255),
	`purchase_terms_link1_url` varchar(1024),
	`purchase_terms_link2_label` varchar(255),
	`purchase_terms_link2_url` varchar(1024),
	`enrollment_closed` boolean NOT NULL DEFAULT false,
	`subtitle` varchar(500),
	`price` decimal(10,2) DEFAULT '0',
	`isFree` boolean NOT NULL DEFAULT false,
	`bundleOnly` boolean NOT NULL DEFAULT false,
	`status` enum('draft','published','hidden','private','archived') NOT NULL DEFAULT 'draft',
	`showInLibrary` boolean NOT NULL DEFAULT true,
	`libraryOrder` int NOT NULL DEFAULT 0,
	`downloadCount` int NOT NULL DEFAULT 0,
	`landingHeadline` varchar(500),
	`landingBody` longtext,
	`landingFeatures` longtext,
	`landingBlocks` longtext,
	`metaTitle` varchar(255),
	`metaDescription` text,
	`seoTitle` varchar(255),
	`seoDescription` text,
	`seoImage` text,
	`maxDownloadsPerFile` int,
	`stripeProductId` varchar(255),
	`stripePriceId` varchar(255),
	`createdAt` timestamp DEFAULT (now()),
	`updatedAt` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `digital_products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `digital_purchases` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`product_id` int NOT NULL,
	`stripe_payment_intent_id` varchar(255),
	`stripe_checkout_session_id` varchar(255),
	`purchased_at` timestamp NOT NULL DEFAULT (now()),
	`status` varchar(32) NOT NULL DEFAULT 'paid',
	`amount` int,
	`currency` varchar(10) NOT NULL DEFAULT 'usd',
	`access_expires_at` timestamp,
	`max_downloads_per_file` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `digital_purchases_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `discussion_replies` (
	`id` int AUTO_INCREMENT NOT NULL,
	`discussionId` int NOT NULL,
	`authorId` int NOT NULL,
	`authorName` varchar(255),
	`body` text NOT NULL,
	`isInstructorReply` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `discussion_replies_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `discussions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`courseId` int,
	`title` varchar(500) NOT NULL,
	`body` text,
	`authorId` int NOT NULL,
	`authorName` varchar(255),
	`isPinned` boolean NOT NULL DEFAULT false,
	`status` enum('open','resolved','closed') NOT NULL DEFAULT 'open',
	`replyCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `discussions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `diyOrganizations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerUserId` int NOT NULL,
	`name` varchar(300) NOT NULL,
	`facilityType` varchar(100),
	`address` text,
	`city` varchar(100),
	`state` varchar(100),
	`zip` varchar(20),
	`country` varchar(100),
	`phone` varchar(30),
	`website` varchar(255),
	`contactName` varchar(200),
	`contactEmail` varchar(320),
	`notes` text,
	`accreditationTypes` text,
	`isShellOrg` boolean DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `diyOrganizations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `emailCampaignEvents` (
	`id` int AUTO_INCREMENT NOT NULL,
	`campaignId` int NOT NULL,
	`userId` int,
	`recipientKey` varchar(128) NOT NULL,
	`eventType` enum('open','click','unsubscribe') NOT NULL,
	`metadata` text,
	`country` varchar(100),
	`region` varchar(100),
	`city` varchar(100),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `emailCampaignEvents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_campaign_recipients` (
	`id` int AUTO_INCREMENT NOT NULL,
	`campaignId` int NOT NULL,
	`userId` int,
	`email` varchar(320) NOT NULL,
	`status` enum('pending','sent','failed','bounced') NOT NULL DEFAULT 'pending',
	`sentAt` timestamp,
	`openedAt` timestamp,
	`clickedAt` timestamp,
	`errorMessage` text,
	CONSTRAINT `email_campaign_recipients_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_campaigns` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int,
	`name` varchar(255) NOT NULL,
	`templateId` int,
	`subject` varchar(255) NOT NULL,
	`htmlBody` text NOT NULL,
	`textBody` text,
	`blocksJson` longtext,
	`previewText` varchar(300),
	`audienceFilter` longtext,
	`senderProfileId` int,
	`fromName` varchar(200),
	`fromEmail` varchar(300),
	`headerTitle` varchar(300),
	`headerSubtext` varchar(500),
	`headerColor` varchar(20),
	`headerEnabled` boolean NOT NULL DEFAULT true,
	`errorMessage` text,
	`sentByUserId` int,
	`scheduleCronTaskUid` varchar(65),
	`status` enum('draft','scheduled','sending','sent','failed') NOT NULL DEFAULT 'draft',
	`scheduledAt` timestamp,
	`scheduledTimezone` varchar(64),
	`sentAt` timestamp,
	`recipientCount` int NOT NULL DEFAULT 0,
	`sentCount` int NOT NULL DEFAULT 0,
	`failedCount` int NOT NULL DEFAULT 0,
	`openCount` int NOT NULL DEFAULT 0,
	`clickCount` int NOT NULL DEFAULT 0,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `email_campaigns_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `emailListSubscribers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`listId` int NOT NULL,
	`email` varchar(300) NOT NULL,
	`name` varchar(300),
	`userId` int,
	`source` varchar(100),
	`sourceId` varchar(100),
	`status` varchar(50) NOT NULL DEFAULT 'subscribed',
	`subscribedAt` timestamp NOT NULL DEFAULT (now()),
	`unsubscribedAt` timestamp,
	`metadata` text,
	CONSTRAINT `emailListSubscribers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `emailLists` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(200) NOT NULL,
	`description` text,
	`isActive` boolean NOT NULL DEFAULT true,
	`subscriberCount` int NOT NULL DEFAULT 0,
	`webhookToken` varchar(64),
	`orgId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `emailLists_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_send_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int,
	`recipient_email` varchar(255) NOT NULL,
	`recipient_name` varchar(255),
	`email_type` varchar(50) NOT NULL DEFAULT 'other',
	`subject` varchar(500) NOT NULL,
	`campaign_id` int,
	`status` enum('sent','failed','bounced','opened','clicked') NOT NULL DEFAULT 'sent',
	`metadata` text,
	`sent_at` timestamp NOT NULL DEFAULT (now()),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `email_send_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `emailSenderProfiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int,
	`name` varchar(200) NOT NULL,
	`email` varchar(300) NOT NULL,
	`replyTo` varchar(300),
	`isDefault` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `emailSenderProfiles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int,
	`createdByUserId` int,
	`name` varchar(255) NOT NULL,
	`subject` varchar(255) NOT NULL,
	`htmlBody` text NOT NULL,
	`textBody` text,
	`blocksJson` longtext,
	`previewText` varchar(300),
	`isDefault` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `email_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_unsubscribes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int,
	`email` varchar(320) NOT NULL,
	`orgId` int,
	`unsubscribedAt` timestamp NOT NULL DEFAULT (now()),
	`reason` text,
	CONSTRAINT `email_unsubscribes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_workflow_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`event_type` varchar(64) NOT NULL,
	`source_type` varchar(64) NOT NULL,
	`source_id` int NOT NULL,
	`recipient_email` varchar(320) NOT NULL,
	`recipient_name` varchar(255),
	`recipient_user_id` int,
	`payload` json,
	`idempotency_key` varchar(255) NOT NULL,
	`occurred_at` timestamp NOT NULL DEFAULT (now()),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `email_workflow_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `email_workflow_events_org_key_unique` UNIQUE(`org_id`,`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `email_workflow_executions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`workflow_id` int NOT NULL,
	`workflow_step_id` int NOT NULL,
	`event_id` int NOT NULL,
	`recipient_email` varchar(320) NOT NULL,
	`recipient_name` varchar(255),
	`recipient_user_id` int,
	`status` enum('pending','scheduled','sending','sent','skipped','failed','cancelled') NOT NULL DEFAULT 'pending',
	`due_at` timestamp NOT NULL,
	`schedule_cron_task_uid` varchar(65),
	`attempts` int NOT NULL DEFAULT 0,
	`error_message` text,
	`sent_at` timestamp,
	`completed_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `email_workflow_executions_id` PRIMARY KEY(`id`),
	CONSTRAINT `email_workflow_executions_event_step_unique` UNIQUE(`event_id`,`workflow_step_id`)
);
--> statement-breakpoint
CREATE TABLE `email_workflow_steps` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workflow_id` int NOT NULL,
	`org_id` int NOT NULL,
	`position` int NOT NULL,
	`delay_minutes` int NOT NULL DEFAULT 0,
	`subject` varchar(500) NOT NULL,
	`html_body` longtext NOT NULL,
	`preview_text` varchar(300),
	`sender_profile_id` int,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `email_workflow_steps_id` PRIMARY KEY(`id`),
	CONSTRAINT `email_workflow_steps_workflow_position_unique` UNIQUE(`workflow_id`,`position`)
);
--> statement-breakpoint
CREATE TABLE `email_workflows` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`managed_by_platform` boolean NOT NULL DEFAULT false,
	`is_platform_wide` boolean NOT NULL DEFAULT false,
	`name` varchar(255) NOT NULL,
	`description` varchar(1000),
	`trigger_type` enum('form_submitted','lesson_completed','course_completed','course_enrolled','purchase_completed','campaign_opened','campaign_clicked') NOT NULL,
	`trigger_resource_id` int,
	`condition_field` varchar(128),
	`condition_operator` enum('equals','not_equals','contains','is_set'),
	`condition_value` varchar(1000),
	`is_active` boolean NOT NULL DEFAULT false,
	`created_by_user_id` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `email_workflows_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `embed_widgets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`token` varchar(64) NOT NULL,
	`name` varchar(200) NOT NULL,
	`title` varchar(200) NOT NULL DEFAULT '',
	`subtitle` text,
	`layout` enum('grid','carousel','list') NOT NULL DEFAULT 'grid',
	`theme` enum('light','dark','brand') NOT NULL DEFAULT 'light',
	`card_style` enum('standard','compact','minimal') NOT NULL DEFAULT 'standard',
	`show_price` boolean NOT NULL DEFAULT true,
	`show_enroll_button` boolean NOT NULL DEFAULT true,
	`show_course_details` boolean NOT NULL DEFAULT false,
	`button_text` varchar(100) NOT NULL DEFAULT 'Enroll Now',
	`button_url` varchar(500) NOT NULL DEFAULT '',
	`max_cards` int NOT NULL DEFAULT 6,
	`items_json` text NOT NULL DEFAULT ('[]'),
	`is_active` boolean NOT NULL DEFAULT true,
	`view_count` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `embed_widgets_id` PRIMARY KEY(`id`),
	CONSTRAINT `embed_widgets_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `embedded_checkout_snapshots` (
	`purchase_id` int NOT NULL,
	`org_id` int NOT NULL,
	`manifest` longtext NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `embedded_checkout_snapshots_purchase_id` PRIMARY KEY(`purchase_id`)
);
--> statement-breakpoint
CREATE TABLE `file_assets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`versionId` int NOT NULL,
	`packageId` int NOT NULL,
	`relativePath` text NOT NULL,
	`s3Key` text NOT NULL,
	`s3Url` text NOT NULL,
	`mimeType` varchar(255),
	`fileSize` bigint DEFAULT 0,
	`isEntryPoint` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `file_assets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `flashcard_cards` (
	`id` int AUTO_INCREMENT NOT NULL,
	`deckId` int NOT NULL,
	`front` text NOT NULL,
	`back` text NOT NULL,
	`frontImageUrl` varchar(1024),
	`backImageUrl` varchar(1024),
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `flashcard_cards_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `flashcard_decks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`category` varchar(100),
	`cardCount` int NOT NULL DEFAULT 0,
	`isPublic` boolean NOT NULL DEFAULT false,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `flashcard_decks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_analytics_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`sessionId` int NOT NULL,
	`fieldId` int,
	`event` varchar(50) NOT NULL,
	`value` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `form_analytics_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_branching_rules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`sourceFieldId` int NOT NULL,
	`operator` varchar(50) NOT NULL,
	`value` text,
	`action` varchar(50) NOT NULL,
	`targetFieldId` int,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `form_branching_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_docs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`docType` varchar(50) NOT NULL DEFAULT 'merged_pdf',
	`template` text,
	`templateFileUrl` text,
	`templateFileKey` varchar(1000),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `form_docs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_fields` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`type` varchar(50) NOT NULL,
	`label` text NOT NULL,
	`placeholder` text,
	`helpText` text,
	`required` boolean NOT NULL DEFAULT false,
	`sortOrder` int NOT NULL DEFAULT 0,
	`options` text,
	`minLength` int,
	`maxLength` int,
	`isBranchingSource` boolean NOT NULL DEFAULT false,
	`isHidden` boolean NOT NULL DEFAULT false,
	`memberVarName` varchar(100),
	`scaleMin` int,
	`scaleMax` int,
	`scaleMinLabel` varchar(100),
	`scaleMaxLabel` varchar(100),
	`richTextContent` text,
	`emailRoutingRules` text,
	`scoreWeight` int DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `form_fields_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_filters` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`conditions` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `form_filters_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_integrations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`type` enum('course','custom_page','landing_page') NOT NULL,
	`targetId` int,
	`targetUrl` text,
	`triggerOn` enum('on_submit','on_completion') NOT NULL DEFAULT 'on_submit',
	`action` enum('enroll','redirect','tag','embed') NOT NULL,
	`label` varchar(255),
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `form_integrations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_labels` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`fieldId` int NOT NULL,
	`customLabel` varchar(500) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `form_labels_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_scheduled_exports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`frequency` varchar(20) NOT NULL DEFAULT 'weekly',
	`dayValue` int,
	`hourUtc` int NOT NULL DEFAULT 8,
	`deliveryEmail` varchar(320) NOT NULL,
	`format` varchar(10) NOT NULL DEFAULT 'csv',
	`filterId` int,
	`isActive` boolean NOT NULL DEFAULT true,
	`lastRunAt` timestamp,
	`nextRunAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `form_scheduled_exports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`sessionToken` varchar(100) NOT NULL,
	`userId` int,
	`respondentEmail` varchar(255),
	`droppedAtFieldId` int,
	`completed` boolean NOT NULL DEFAULT false,
	`memberVars` text,
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`completedAt` timestamp,
	`durationSeconds` int,
	CONSTRAINT `form_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_submissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`userId` int,
	`respondentEmail` varchar(255),
	`respondentName` varchar(255),
	`answers` text NOT NULL,
	`ipAddress` varchar(50),
	`userAgent` text,
	`submittedAt` timestamp NOT NULL DEFAULT (now()),
	`status` enum('pending','reviewed','approved','rejected') NOT NULL DEFAULT 'pending',
	`scoreTotal` int,
	`scoreMax` int,
	CONSTRAINT `form_submissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `form_views` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`visibleFieldIds` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `form_views_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `forms` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`slug` varchar(200) NOT NULL,
	`status` enum('draft','published','closed') NOT NULL DEFAULT 'draft',
	`notifyEmails` text,
	`notifyOrgAdmin` boolean NOT NULL DEFAULT false,
	`notifyRespondent` boolean NOT NULL DEFAULT false,
	`sendConfirmation` boolean NOT NULL DEFAULT false,
	`confirmationEmailField` varchar(100),
	`confirmationSubject` varchar(255),
	`confirmationBody` text,
	`successMessage` text,
	`successMessageHtml` text,
	`redirectUrl` text,
	`showPageProgressBar` boolean NOT NULL DEFAULT true,
	`requireLogin` boolean NOT NULL DEFAULT false,
	`allowMultipleSubmissions` boolean NOT NULL DEFAULT true,
	`primaryColor` varchar(20),
	`buttonColor` varchar(20),
	`buttonTextColor` varchar(20),
	`headerBgColor` varchar(20),
	`headerTextColor` varchar(20),
	`fontFamily` varchar(100),
	`headerImageUrl` text,
	`useOrgBranding` boolean NOT NULL DEFAULT true,
	`customCss` text,
	`memberVarMappings` text,
	`submissionCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `forms_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `free_preview_enrollments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`course_id` int NOT NULL,
	`user_id` int,
	`email` varchar(320) NOT NULL,
	`first_name` varchar(100),
	`last_name` varchar(100),
	`source` varchar(128),
	`utm_source` varchar(128),
	`utm_medium` varchar(128),
	`utm_campaign` varchar(128),
	`access_token` varchar(128) NOT NULL,
	`access_expires_at` timestamp NOT NULL,
	`follow_up_sent_at` timestamp,
	`tags` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `free_preview_enrollments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `funnel360_draft_requests` (
	`orgId` int NOT NULL,
	`requestId` varchar(36) NOT NULL,
	`actorId` int NOT NULL,
	`payloadHash` varchar(64) NOT NULL,
	`funnelId` int,
	`pageIdsJson` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `funnel360_draft_requests_orgId_requestId_pk` PRIMARY KEY(`orgId`,`requestId`)
);
--> statement-breakpoint
CREATE TABLE `funnel360_page_learn_settings` (
	`orgId` int NOT NULL,
	`pageId` int NOT NULL,
	`seoKeywords` varchar(1000),
	`displayName` varchar(255),
	`showInLibrary` boolean NOT NULL DEFAULT false,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `funnel360_page_learn_settings_orgId_pageId_pk` PRIMARY KEY(`orgId`,`pageId`)
);
--> statement-breakpoint
CREATE TABLE `funnel_branch_conditions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`rule_id` int NOT NULL,
	`variable` enum('product_purchased','order_bump_selected','email_contains','email_domain','purchase_price','source_url','utm_source','utm_medium','utm_campaign','date_range','day_of_week','hour_of_day','country','device_type','custom_field') NOT NULL,
	`operator` enum('equals','not_equals','contains','not_contains','starts_with','ends_with','greater_than','less_than','between','in_list','not_in_list','is_set','is_not_set') NOT NULL,
	`value` varchar(1024) NOT NULL DEFAULT '',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `funnel_branch_conditions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `funnel_branch_rules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`page_id` int NOT NULL,
	`condition` varchar(500) NOT NULL,
	`target_page_id` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `funnel_branch_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `funnel_leads` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`page_id` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`name` varchar(255),
	`lead_data` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `funnel_leads_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `funnel_pages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`type` enum('landing','sales','thank_you','checkout') NOT NULL,
	`content` longtext,
	`customDomain` varchar(255),
	`customDomainVerified` boolean NOT NULL DEFAULT false,
	`customDomainVerificationToken` varchar(128),
	`customDomainVerificationStatus` enum('unverified','pending','verified') NOT NULL DEFAULT 'unverified',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `funnel_pages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `funnel_purchases` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`user_id` int,
	`lead_id` int,
	`email` varchar(320) NOT NULL,
	`name` varchar(255),
	`phone` varchar(20),
	`product_name` varchar(255) NOT NULL,
	`product_type` enum('course','download','quiz','physical','membership','bundle','other') NOT NULL DEFAULT 'other',
	`product_id` int,
	`amount` decimal(12,2) NOT NULL,
	`currency` varchar(10) NOT NULL DEFAULT 'USD',
	`order_bumps` longtext,
	`stripe_payment_intent_id` varchar(255),
	`stripe_session_id` varchar(255),
	`source_type` enum('funnel','landing_page','product_page','lms_lesson','email','other') NOT NULL DEFAULT 'other',
	`source_funnel_id` int,
	`source_funnel_page_id` int,
	`source_landing_page_id` int,
	`source_lms_lesson_id` int,
	`fulfillment_course_id` int,
	`fulfillment_download_id` int,
	`fulfillment_quiz_id` int,
	`fulfillment_membership_id` int,
	`fulfillment_bundle_id` int,
	`shipping_name` varchar(255),
	`shipping_line1` varchar(255),
	`shipping_line2` varchar(255),
	`shipping_city` varchar(100),
	`shipping_state` varchar(100),
	`shipping_postal_code` varchar(20),
	`shipping_country` varchar(10),
	`promo_code` varchar(100),
	`discount_applied` decimal(12,2),
	`status` enum('pending','paid','completed','failed','refunded') NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `funnel_purchases_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `funnel_steps` (
	`id` int AUTO_INCREMENT NOT NULL,
	`funnelId` int NOT NULL,
	`sortOrder` int NOT NULL DEFAULT 0,
	`name` varchar(255) NOT NULL,
	`stepType` enum('landing','sales','order','upsell','downsell','thank_you','webinar','custom') NOT NULL DEFAULT 'landing',
	`pageId` int,
	`slug` varchar(200),
	`visitors` int NOT NULL DEFAULT 0,
	`conversions` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `funnel_steps_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `funnel_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`pages_json` longtext NOT NULL,
	`accent_color` varchar(20) DEFAULT '#0d9488',
	`bg_color` varchar(20) DEFAULT '#f8fafc',
	`logo_url` text,
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `funnel_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `funnels` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`slug` varchar(200) NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`courseId` int,
	`totalVisitors` int NOT NULL DEFAULT 0,
	`totalConversions` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `funnels_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `general_form_branch_rules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`form_id` int NOT NULL,
	`condition` varchar(500) NOT NULL,
	`action` varchar(500) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `general_form_branch_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `generalFormEmbedAnalytics` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`widgetId` int,
	`eventType` varchar(40) NOT NULL,
	`triggerSource` varchar(80),
	`deviceType` varchar(20),
	`hostDomain` varchar(255),
	`sessionKey` varchar(64),
	`metadataJson` longtext,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `generalFormEmbedAnalytics_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `generalFormEmbedWidgets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`widgetKey` varchar(64) NOT NULL,
	`name` varchar(200) NOT NULL DEFAULT 'Default Widget',
	`isEnabled` boolean NOT NULL DEFAULT false,
	`displayType` enum('inline','popup','slide_in') NOT NULL DEFAULT 'inline',
	`settingsJson` longtext NOT NULL,
	`domainMode` enum('all','allowlist') NOT NULL DEFAULT 'all',
	`allowedDomains` longtext,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `generalFormEmbedWidgets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `general_form_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`section_id` int NOT NULL,
	`field_type` varchar(50) NOT NULL,
	`label` varchar(255) NOT NULL,
	`required` boolean NOT NULL DEFAULT false,
	`position` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `general_form_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `general_form_options` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`item_id` int NOT NULL,
	`option_label` varchar(255) NOT NULL,
	`option_value` varchar(255) NOT NULL,
	`position` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `general_form_options_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `general_form_progress_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`session_id` varchar(64) NOT NULL,
	`template_id` int NOT NULL,
	`user_id` int,
	`field_id` int,
	`page_index` smallint NOT NULL DEFAULT 0,
	`event_type` enum('session_start','field_view','field_answer','page_advance','form_submit','form_abandon') NOT NULL,
	`created_at` bigint NOT NULL,
	CONSTRAINT `general_form_progress_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `general_form_sections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`form_id` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`position` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `general_form_sections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `general_form_submissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`form_id` int NOT NULL,
	`submission_data` json NOT NULL,
	`submitted_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `general_form_submissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `generalFormSuccessModules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`name` varchar(200) NOT NULL,
	`moduleType` enum('inline_message','full_page','redirect_url') NOT NULL,
	`inlineContent` longtext,
	`pageContent` longtext,
	`redirectUrl` varchar(2000),
	`isEnabled` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `generalFormSuccessModules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `generalFormSuccessRoutingRules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`templateId` int NOT NULL,
	`ruleLabel` varchar(255) DEFAULT '',
	`successModuleId` int NOT NULL,
	`logicOperator` varchar(10) NOT NULL DEFAULT 'all',
	`conditions` longtext NOT NULL,
	`grantAccessActions` longtext,
	`stripeEnabled` boolean NOT NULL DEFAULT false,
	`stripePriceId` varchar(255),
	`stripeAmount` int,
	`stripeCheckoutMode` varchar(20) DEFAULT 'payment',
	`stripeSuccessUrl` varchar(2000),
	`stripeCancelUrl` varchar(2000),
	`sortOrder` int NOT NULL DEFAULT 0,
	`isEnabled` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `generalFormSuccessRoutingRules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `general_form_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` longtext,
	`customDomain` varchar(255),
	`customDomainVerified` boolean NOT NULL DEFAULT false,
	`customDomainVerificationToken` varchar(128),
	`customDomainVerificationStatus` enum('unverified','pending','verified') NOT NULL DEFAULT 'unverified',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `general_form_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `general_form_webhooks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`form_id` int NOT NULL,
	`webhook_url` text NOT NULL,
	`event` varchar(100) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `general_form_webhooks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `global_form_theme` (
	`id` int AUTO_INCREMENT NOT NULL,
	`theme_settings` text,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `global_form_theme_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `googleFormIntegrations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`formId` int NOT NULL,
	`googleClientId` varchar(500),
	`googleClientSecret` varchar(500),
	`accessToken` text,
	`refreshToken` text,
	`tokenExpiresAt` bigint,
	`connectedEmail` varchar(255),
	`spreadsheetId` varchar(255),
	`spreadsheetName` varchar(500),
	`sheetTabName` varchar(255) DEFAULT 'Form Responses',
	`headersInitialised` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `googleFormIntegrations_id` PRIMARY KEY(`id`),
	CONSTRAINT `googleFormIntegrations_formId_unique` UNIQUE(`formId`)
);
--> statement-breakpoint
CREATE TABLE `group_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`groupId` int NOT NULL,
	`userId` int,
	`email` varchar(320) NOT NULL,
	`name` varchar(255),
	`status` enum('invited','active','removed') NOT NULL DEFAULT 'invited',
	`enrolledAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `group_members_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `groups` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`managerId` int,
	`managerName` varchar(255),
	`managerTitle` varchar(255),
	`managerEmail` varchar(320),
	`managerPhone` varchar(50),
	`productIds` text,
	`welcomeEmailSent` boolean NOT NULL DEFAULT false,
	`seats` int NOT NULL DEFAULT 10,
	`usedSeats` int NOT NULL DEFAULT 0,
	`courseId` int,
	`notes` text,
	`expiresAt` timestamp,
	`inviteToken` varchar(96),
	`inviteExpiresAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `groups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `instructor_course_permissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`instructor_id` int NOT NULL,
	`course_id` int NOT NULL,
	`can_self_publish` boolean NOT NULL DEFAULT false,
	`granted_by_admin_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `instructor_course_permissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `instructor_payout_config` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`instructor_id` int NOT NULL,
	`payout_method` enum('stripe','bank_transfer','paypal') NOT NULL,
	`payout_details` text,
	`commission_percentage` decimal(5,2) NOT NULL DEFAULT '0.00',
	`total_earned` decimal(12,2) NOT NULL DEFAULT '0.00',
	`total_paid` decimal(12,2) NOT NULL DEFAULT '0.00',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `instructor_payout_config_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `instructor_publish_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`course_id` int NOT NULL,
	`instructor_id` int NOT NULL,
	`ipr_status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`note` text,
	`review_note` text,
	`reviewed_by_admin_id` int,
	`requested_at` timestamp NOT NULL DEFAULT (now()),
	`reviewed_at` timestamp,
	CONSTRAINT `instructor_publish_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `instructors` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`orgId` int NOT NULL,
	`displayName` varchar(255),
	`title` varchar(255),
	`bio` text,
	`avatarUrl` text,
	`socialLinks` text,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `instructors_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `integration_oauth_states` (
	`state` varchar(64) NOT NULL,
	`provider` varchar(32) NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`code_verifier` varchar(128) NOT NULL,
	`return_url` text,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `integration_oauth_states_state` PRIMARY KEY(`state`)
);
--> statement-breakpoint
CREATE TABLE `ip_access_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`ip_address` varchar(45) NOT NULL,
	`user_agent` text,
	`content_type` enum('course','download','paid_content') NOT NULL,
	`content_id` int,
	`accessed_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ip_access_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `kajabi_integrations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`api_key` text NOT NULL,
	`school_name` varchar(255),
	`status` varchar(50) NOT NULL DEFAULT 'active',
	`last_sync_at` bigint,
	`last_sync_stats` json,
	`created_at` bigint NOT NULL,
	`updated_at` bigint NOT NULL,
	CONSTRAINT `kajabi_integrations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `labSubscriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`adminUserId` int NOT NULL,
	`labName` varchar(200) NOT NULL,
	`labAddress` text,
	`labPhone` varchar(30),
	`plan` enum('basic','professional','enterprise') NOT NULL DEFAULT 'basic',
	`status` enum('active','trialing','past_due','canceled','paused') NOT NULL DEFAULT 'trialing',
	`seats` int NOT NULL DEFAULT 5,
	`stripeCustomerId` varchar(64),
	`stripeSubscriptionId` varchar(64),
	`billingCycleStart` timestamp,
	`billingCycleEnd` timestamp,
	`trialEndsAt` timestamp,
	`canceledAt` timestamp,
	`notes` text,
	`accreditationTypes` text,
	`accreditationOnboardingComplete` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `labSubscriptions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `leadCaptureWidgets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int,
	`name` varchar(255) NOT NULL,
	`headline` varchar(500) NOT NULL DEFAULT 'Stay in the loop',
	`subtext` varchar(1000),
	`emailPlaceholder` varchar(200) NOT NULL DEFAULT 'Enter your email',
	`namePlaceholder` varchar(200) DEFAULT 'Your name (optional)',
	`buttonText` varchar(200) NOT NULL DEFAULT 'Subscribe',
	`buttonColor` varchar(20) NOT NULL DEFAULT '#189aa1',
	`buttonTextColor` varchar(20) NOT NULL DEFAULT '#ffffff',
	`bgColor` varchar(20) NOT NULL DEFAULT '#f0fbfc',
	`textColor` varchar(20) NOT NULL DEFAULT '#0e1e2e',
	`borderRadius` int NOT NULL DEFAULT 8,
	`showNameField` boolean NOT NULL DEFAULT false,
	`listId` int,
	`embedCode` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `leadCaptureWidgets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lesson_bookmarks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`courseId` int NOT NULL,
	`lessonId` int NOT NULL,
	`enrollmentId` int NOT NULL,
	`label` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lesson_bookmarks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lesson_comments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`lesson_id` int NOT NULL,
	`user_id` int NOT NULL,
	`content` text NOT NULL,
	`parent_id` int,
	`deleted_at` timestamp,
	`deleted_by_admin_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lesson_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lesson_notes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`courseId` int NOT NULL,
	`lessonId` int NOT NULL,
	`enrollmentId` int NOT NULL,
	`content` text NOT NULL,
	`videoTimestamp` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lesson_notes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lesson_progress` (
	`id` int AUTO_INCREMENT NOT NULL,
	`enrollmentId` int NOT NULL,
	`lessonId` int NOT NULL,
	`userId` int NOT NULL,
	`courseId` int NOT NULL,
	`status` enum('not_started','in_progress','completed') NOT NULL DEFAULT 'not_started',
	`completedAt` timestamp,
	`timeSpentSeconds` int DEFAULT 0,
	`scormData` text,
	`quizScore` float,
	`quizPassed` boolean,
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lesson_progress_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lesson_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`lesson_type` varchar(64) NOT NULL DEFAULT 'video',
	`blocks` longtext,
	`cover_image` text,
	`tags` text,
	`created_by_admin_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lesson_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_affiliate_conversions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`affiliate_id` int NOT NULL,
	`course_id` int NOT NULL,
	`enrollment_id` int NOT NULL,
	`commission_amount` decimal(12,2) NOT NULL,
	`status` enum('pending','approved','paid') NOT NULL DEFAULT 'pending',
	`paid_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_affiliate_conversions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_affiliates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int,
	`name` varchar(255) NOT NULL,
	`email` varchar(320),
	`code` varchar(64) NOT NULL,
	`commission_pct` int NOT NULL DEFAULT 10,
	`is_active` boolean NOT NULL DEFAULT true,
	`total_earned` int NOT NULL DEFAULT 0,
	`total_paid` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_affiliates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_archive` (
	`id` int AUTO_INCREMENT NOT NULL,
	`item_type` enum('course','quiz','download','product','bundle') NOT NULL,
	`original_id` int NOT NULL,
	`title` varchar(500) NOT NULL,
	`snapshot` longtext NOT NULL,
	`deleted_by_user_id` int NOT NULL,
	`deleted_at` timestamp NOT NULL DEFAULT (now()),
	`purge_at` timestamp NOT NULL,
	CONSTRAINT `lms_archive_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_certificate_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int,
	`name` varchar(255) NOT NULL,
	`description` text,
	`logo_url` text,
	`background_image_url` text,
	`background_color_hex` varchar(20) DEFAULT '#f0fbfc',
	`title_text` varchar(255) DEFAULT 'Certificate of Completion',
	`subtitle_text` varchar(255),
	`body_text` text,
	`signature_text` varchar(255),
	`signature_title_text` varchar(255),
	`footer_text` text,
	`font_family` varchar(100) DEFAULT 'Helvetica',
	`primary_color_hex` varchar(20) DEFAULT '#189aa1',
	`accent_color_hex` varchar(20) DEFAULT '#c9a84c',
	`text_color_hex` varchar(20) DEFAULT '#0e1e2e',
	`show_border` boolean DEFAULT true,
	`border_color_hex` varchar(20) DEFAULT '#189aa1',
	`border_width` int DEFAULT 3,
	`layout` enum('classic','modern','minimal') DEFAULT 'classic',
	`is_default` boolean DEFAULT false,
	`show_platform_attribution` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_certificate_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_certificates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`enrollment_id` int NOT NULL,
	`user_id` int,
	`course_id` int,
	`template_id` int,
	`certificate_url` text,
	`certificate_number` varchar(64) NOT NULL,
	`issued_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_certificates_id` PRIMARY KEY(`id`),
	CONSTRAINT `lms_certificates_certificate_number_unique` UNIQUE(`certificate_number`)
);
--> statement-breakpoint
CREATE TABLE `lms_checkout_page_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`header_config` longtext,
	`course_info_config` longtext,
	`trust_badges_config` longtext,
	`payment_form_config` longtext,
	`footer_config` longtext,
	`sections_order` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_checkout_page_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_checkout_pages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`course_id` int,
	`content_type` enum('course','download','physical_product','webinar','membership','membership_plan','bundle') NOT NULL DEFAULT 'course',
	`content_id` int NOT NULL DEFAULT 0,
	`header_config` longtext,
	`course_info_config` longtext,
	`trust_badges_config` longtext,
	`payment_form_config` longtext,
	`footer_config` longtext,
	`sections_order` text,
	`primary_color` varchar(20),
	`accent_color` varchar(20),
	`bg_color` varchar(20),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_checkout_pages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_checkout_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`config` longtext NOT NULL,
	`created_by_user_id` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_checkout_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_cohort_assignments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`cohort_session_id` int,
	`course_id` int,
	`cohort_group_id` int,
	`title` varchar(255) NOT NULL,
	`description` longtext,
	`content_blocks` longtext,
	`due_date` datetime,
	`max_points` int NOT NULL DEFAULT 100,
	`submission_type` enum('text','file','url','none') NOT NULL DEFAULT 'none',
	`status` enum('draft','published') NOT NULL DEFAULT 'draft',
	`position` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_cohort_assignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_cohort_group_enrollments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`cohort_group_id` int NOT NULL,
	`user_id` int NOT NULL,
	`course_id` int,
	`enrollment_id` int,
	`joined_at` datetime,
	`enrolled_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_cohort_group_enrollments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_cohort_groups` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`cohort_session_id` int,
	`course_id` int,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255),
	`description` text,
	`start_date` datetime,
	`end_date` datetime,
	`enrollment_close_date` datetime,
	`max_students` int,
	`status` enum('draft','open','active','completed','archived') NOT NULL DEFAULT 'draft',
	`sort_order` int NOT NULL DEFAULT 0,
	`is_featured_on_landing` tinyint NOT NULL DEFAULT 0,
	`access_duration_days` int,
	`page_blocks` longtext,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_cohort_groups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_cohort_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`cohort_session_id` int,
	`course_id` int,
	`cohort_group_id` int,
	`user_id` int NOT NULL,
	`body` longtext,
	`media_urls` longtext,
	`is_admin_post` tinyint NOT NULL DEFAULT 0,
	`is_pinned` tinyint NOT NULL DEFAULT 0,
	`updated_at` datetime,
	`deleted_at` datetime,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_cohort_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_cohort_recordings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`cohort_session_id` int,
	`course_id` int,
	`cohort_group_id` int,
	`session_id` int,
	`title` varchar(255) NOT NULL,
	`description` text,
	`video_url` text,
	`thumbnail_url` text,
	`duration_seconds` int,
	`status` enum('draft','published') NOT NULL DEFAULT 'draft',
	`position` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_cohort_recordings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_cohort_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`course_id` int NOT NULL,
	`cohort_group_id` int,
	`title` varchar(255),
	`description` text,
	`session_date` datetime,
	`duration_minutes` int NOT NULL DEFAULT 60,
	`meeting_url` text,
	`recording_url` text,
	`status` enum('draft','published','cancelled') NOT NULL DEFAULT 'draft',
	`timezone` varchar(100) NOT NULL DEFAULT 'America/New_York',
	`recurrence_rule` enum('weekly','biweekly','monthly'),
	`recurrence_days_of_week` varchar(20),
	`recurrence_interval` int,
	`recurrence_end_date` datetime,
	`recurrence_occurrence_count` int,
	`parent_session_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_cohort_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_cohort_staff` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`cohort_session_id` int,
	`course_id` int,
	`cohort_group_id` int,
	`user_id` int NOT NULL,
	`role` enum('instructor','ta','facilitator') NOT NULL DEFAULT 'instructor',
	`can_add_assignments` tinyint NOT NULL DEFAULT 0,
	`can_add_recordings` tinyint NOT NULL DEFAULT 0,
	`can_add_sessions` tinyint NOT NULL DEFAULT 0,
	`can_manage_discussions` tinyint NOT NULL DEFAULT 0,
	`assigned_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_cohort_staff_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_cohort_submissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`assignment_id` int NOT NULL,
	`user_id` int NOT NULL,
	`submission_content` longtext,
	`submitted_at` timestamp NOT NULL DEFAULT (now()),
	`grade_received` decimal(5,2),
	`feedback` longtext,
	CONSTRAINT `lms_cohort_submissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_collection_courses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`collection_id` int NOT NULL,
	`course_id` int NOT NULL,
	`position` int NOT NULL DEFAULT 0,
	CONSTRAINT `lms_collection_courses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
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
);
--> statement-breakpoint
CREATE TABLE `lms_collections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` longtext,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_collections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_course_instructors` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`course_id` int NOT NULL,
	`instructor_id` int NOT NULL,
	`role` enum('primary','secondary') NOT NULL DEFAULT 'primary',
	`assigned_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_course_instructors_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_course_internal_tags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`courseId` int NOT NULL,
	`tag` varchar(50) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_course_internal_tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `lms_course_internal_tags_course_tag` UNIQUE(`courseId`,`tag`)
);
--> statement-breakpoint
CREATE TABLE `lms_courses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`slug` varchar(255) NOT NULL,
	`title` varchar(255) NOT NULL,
	`subtitle` varchar(500),
	`description` longtext,
	`cover_image_url` text,
	`status` enum('draft','public','hidden','private','archived') NOT NULL DEFAULT 'draft',
	`type` enum('course','quiz','download','cohort') NOT NULL DEFAULT 'course',
	`enrollment_close_date` timestamp,
	`price` decimal(10,2) NOT NULL DEFAULT '0',
	`is_free` boolean NOT NULL DEFAULT false,
	`bundle_only` boolean NOT NULL DEFAULT false,
	`currency` varchar(8) NOT NULL DEFAULT 'usd',
	`pricing_type` enum('free','one_time','subscription','payment_plan','trial_then_subscription') NOT NULL DEFAULT 'one_time',
	`subscription_interval` enum('monthly','quarterly','annual'),
	`trialDays` int,
	`accessDurationDays` int,
	`down_payment` decimal(10,2) DEFAULT '0',
	`installment_count` int DEFAULT 0,
	`installment_amount` decimal(10,2) DEFAULT '0',
	`installment_interval_days` int DEFAULT 30,
	`stripe_price_id` varchar(255),
	`meta_title` varchar(255),
	`meta_description` text,
	`meta_keywords` text,
	`has_certificate` boolean NOT NULL DEFAULT false,
	`certificate_template_id` int,
	`credit_hours` varchar(16),
	`certificate_title_override` varchar(512),
	`is_featured` boolean NOT NULL DEFAULT false,
	`is_drip` boolean NOT NULL DEFAULT false,
	`show_instructor` boolean NOT NULL DEFAULT false,
	`hide_progress` boolean NOT NULL DEFAULT false,
	`show_progress_percent` boolean NOT NULL DEFAULT true,
	`show_lesson_icons` boolean NOT NULL DEFAULT true,
	`show_in_library` boolean NOT NULL DEFAULT true,
	`course_overview_top_blocks` longtext,
	`course_overview_blocks` longtext,
	`course_overview_bottom_blocks` longtext,
	`send_enrollment_email` boolean NOT NULL DEFAULT true,
	`inherit_organization_theme` boolean NOT NULL DEFAULT true,
	`primary_color` varchar(20) DEFAULT '#179ca3',
	`accent_color` varchar(20) DEFAULT '#0d9488',
	`gradient_from` varchar(20) DEFAULT '#179ca3',
	`gradient_to` varchar(20) DEFAULT '#0d9488',
	`gradient_direction` varchar(30) DEFAULT '135deg',
	`thumbnail_url` text,
	`custom_labels` longtext,
	`default_mark_complete` int NOT NULL DEFAULT 1,
	`player_theme` enum('light','dark') NOT NULL DEFAULT 'light',
	`player_color` varchar(20) DEFAULT '#00b4b4',
	`allow_group_purchase` boolean NOT NULL DEFAULT true,
	`created_by_user_id` int NOT NULL,
	`library_order` int NOT NULL DEFAULT 0,
	`publish_domain` varchar(255),
	`customDomain` varchar(255),
	`customDomainVerified` boolean NOT NULL DEFAULT false,
	`customDomainVerificationToken` varchar(128),
	`customDomainVerificationStatus` enum('unverified','pending','verified') NOT NULL DEFAULT 'unverified',
	`multi_cohort_mode` boolean NOT NULL DEFAULT false,
	`completion_email_enabled` boolean NOT NULL DEFAULT false,
	`completion_email_subject` varchar(512),
	`completion_email_body` longtext,
	`completion_redirect_url` varchar(1024),
	`welcome_email_enabled` boolean NOT NULL DEFAULT false,
	`welcome_email_subject` varchar(512),
	`welcome_email_body` longtext,
	`custom_thank_you_enabled` boolean NOT NULL DEFAULT false,
	`custom_thank_you_blocks` longtext,
	`post_purchase_redirect_url` varchar(1024),
	`waitlist_enabled` boolean NOT NULL DEFAULT false,
	`waitlist_heading` varchar(512),
	`waitlist_body` longtext,
	`waitlist_cta_label` varchar(255),
	`waitlist_cta_url` varchar(1024),
	`waitlist_redirect_url` varchar(1024),
	`waitlist_success_message` longtext,
	`upsell_enabled` boolean NOT NULL DEFAULT false,
	`upsell_headline` varchar(512),
	`upsell_description` longtext,
	`upsell_course_id` int,
	`upsell_product_id` int,
	`upsell_product_type` varchar(64),
	`hide_pricing_options` boolean NOT NULL DEFAULT false,
	`player_sidebar_blocks` longtext,
	`brand` varchar(128),
	`checkout_page_config` longtext,
	`purchase_terms_agreement` varchar(1024),
	`purchase_terms_link1_label` varchar(255),
	`purchase_terms_link1_url` varchar(1024),
	`purchase_terms_link2_label` varchar(255),
	`purchase_terms_link2_url` varchar(1024),
	`enrollment_closed` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_courses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_enrollments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`user_id` int NOT NULL,
	`course_id` int NOT NULL,
	`status` enum('active','completed','cancelled','expired','suspended') NOT NULL DEFAULT 'active',
	`enrolled_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	`expires_at` timestamp,
	`progress_percent` decimal(5,2) NOT NULL DEFAULT '0.00',
	`last_accessed_at` timestamp,
	`enrollment_type` enum('full','free_preview') NOT NULL DEFAULT 'full',
	`order_id` int,
	`source` varchar(128),
	`stripe_subscription_id` varchar(256),
	`access_expires_at` timestamp,
	`affiliate_code` varchar(128),
	`group_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_enrollments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_group_courses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`group_id` int NOT NULL,
	`course_id` int NOT NULL,
	CONSTRAINT `lms_group_courses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_group_seats` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`group_id` int NOT NULL,
	`user_id` int NOT NULL,
	`assigned_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_group_seats_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_groups` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` longtext,
	`seats` int DEFAULT 10,
	`manager_id` int,
	`manager_email` varchar(255),
	`manager_phone` varchar(50),
	`notes` longtext,
	`invite_token` varchar(100),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_groups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_inline_quiz_attempts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`user_id` int NOT NULL,
	`enrollment_id` int NOT NULL,
	`course_id` int NOT NULL,
	`lesson_id` int NOT NULL,
	`quiz_block_id` varchar(128) NOT NULL,
	`score` int NOT NULL,
	`passed` boolean NOT NULL,
	`submitted_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_inline_quiz_attempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_inline_quiz_responses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`attempt_id` int NOT NULL,
	`question_key` varchar(128) NOT NULL,
	`question_text` text NOT NULL,
	`question_type` varchar(32) NOT NULL,
	`answer_value` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_inline_quiz_responses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_instructors` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`user_id` int NOT NULL,
	`bio` longtext,
	`profile_image_url` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`display_name` varchar(255),
	`title` varchar(255),
	`social_links` text,
	`is_active` boolean NOT NULL DEFAULT true,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`requires_lesson_approval` boolean NOT NULL DEFAULT true,
	`linked_user_id` int,
	CONSTRAINT `lms_instructors_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_interests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`category` varchar(50) NOT NULL DEFAULT 'general',
	`brand_filter` varchar(20) NOT NULL DEFAULT 'both',
	`icon_emoji` varchar(10),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_interests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_landing_pages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`course_id` int NOT NULL,
	`hero_title` varchar(255),
	`hero_subtitle` text,
	`hero_image_url` text,
	`body_content` longtext,
	`cta_text` varchar(128) DEFAULT 'Enroll Now',
	`what_you_learn` longtext,
	`requirements` longtext,
	`is_custom` boolean NOT NULL DEFAULT false,
	`blocks` longtext,
	`seo_title` varchar(255),
	`seo_description` text,
	`seo_image` varchar(512),
	`publish_domain` varchar(255),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_landing_pages_id` PRIMARY KEY(`id`),
	CONSTRAINT `lms_landing_pages_course_id_unique` UNIQUE(`course_id`)
);
--> statement-breakpoint
CREATE TABLE `lms_lesson_bookmarks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`enrollment_id` int NOT NULL,
	`lesson_id` int NOT NULL,
	`bookmarked_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_lesson_bookmarks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_lesson_notes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`enrollment_id` int NOT NULL,
	`lesson_id` int NOT NULL,
	`note_content` longtext NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_lesson_notes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_lesson_progress` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`enrollment_id` int NOT NULL,
	`lesson_id` int NOT NULL,
	`status` enum('not_started','in_progress','completed') NOT NULL DEFAULT 'not_started',
	`completed_at` timestamp,
	`watch_time_seconds` int NOT NULL DEFAULT 0,
	`last_accessed_at` timestamp,
	`quiz_score` int,
	`quiz_passed` boolean,
	`attempts` int NOT NULL DEFAULT 0,
	CONSTRAINT `lms_lesson_progress_id` PRIMARY KEY(`id`),
	CONSTRAINT `lms_lesson_progress_enrollment_lesson_unique` UNIQUE(`enrollment_id`,`lesson_id`)
);
--> statement-breakpoint
CREATE TABLE `lms_lessons` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int,
	`course_id` int,
	`section_id` int,
	`title` varchar(255) NOT NULL,
	`type` enum('video','text','quiz','download','embed','video_text') NOT NULL DEFAULT 'text',
	`content` longtext,
	`video_content` longtext,
	`embed_url` varchar(500),
	`standalone_quiz_id` int,
	`media_asset_id` int,
	`position` int NOT NULL DEFAULT 0,
	`is_preview` boolean NOT NULL DEFAULT false,
	`preview_mode` enum('none','preview','preview_hide_after_purchase') NOT NULL DEFAULT 'none',
	`drip_days` int NOT NULL DEFAULT 0,
	`duration_minutes` int,
	`require_video_completion` int NOT NULL DEFAULT 0,
	`require_manual_complete` int,
	`effect_enabled` boolean DEFAULT false,
	`effect_trigger` varchar(20) DEFAULT 'lesson_start',
	`effect_banner_text` varchar(500),
	`effect_banner_bg_color` varchar(20),
	`effect_banner_text_color` varchar(20),
	`effect_sound` varchar(50),
	`effect_sound_url` varchar(500),
	`effect_confetti` boolean DEFAULT false,
	`effect_confetti_colors` varchar(500),
	`effect_confetti_mode` enum('fall','cannon') DEFAULT 'fall',
	`effect_banner_duration` int DEFAULT 5,
	`content_blocks` longtext,
	`learning_objectives` longtext,
	`show_instructor` enum('inherit','show','hide') NOT NULL DEFAULT 'inherit',
	`is_prerequisite` boolean NOT NULL DEFAULT false,
	`prerequisite_lesson_id` int,
	`meeting_link` varchar(1024),
	`live_start_at` bigint,
	`live_end_at` bigint,
	`comments_enabled` boolean NOT NULL DEFAULT false,
	`count_toward_completion` boolean NOT NULL DEFAULT true,
	`lesson_status` varchar(32) NOT NULL DEFAULT 'published',
	`show_video_controls` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_lessons_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`user_id` int,
	`course_id` int NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`currency` varchar(8) NOT NULL DEFAULT 'usd',
	`status` enum('pending','completed','failed','refunded') NOT NULL DEFAULT 'pending',
	`stripe_payment_intent_id` varchar(255),
	`stripe_session_id` varchar(255),
	`stripe_subscription_id` varchar(255),
	`affiliate_id` int,
	`seats` int NOT NULL DEFAULT 1,
	`pricing_option_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_orders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_page_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`template_type` enum('page','block') NOT NULL DEFAULT 'page',
	`block_type` varchar(64),
	`blocks` longtext NOT NULL,
	`thumbnail_url` text,
	`org_id` int,
	`created_by` int,
	`created_at` bigint NOT NULL,
	`updated_at` bigint NOT NULL,
	CONSTRAINT `lms_page_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_pending_enrollments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`import_id` int NOT NULL,
	`lms_course_id` int NOT NULL,
	`thinkific_user_id` int,
	`thinkific_email` varchar(255) NOT NULL,
	`thinkific_name` varchar(255),
	`lms_user_id` int,
	`thinkific_enrolled_at` timestamp,
	`thinkific_completed_at` timestamp,
	`thinkific_progress_pct` int DEFAULT 0,
	`lms_pending_enrollment_status` enum('pending','activated','skipped') NOT NULL DEFAULT 'pending',
	`activated_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_pending_enrollments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_pricing_options` (
	`id` int AUTO_INCREMENT NOT NULL,
	`course_id` int NOT NULL,
	`label` varchar(255) NOT NULL,
	`sublabel` varchar(500),
	`pricing_type` enum('one_time','subscription','payment_plan','free') NOT NULL DEFAULT 'one_time',
	`price` decimal(10,2) NOT NULL DEFAULT '0',
	`stripe_price_id` varchar(255),
	`subscription_interval` enum('monthly','quarterly','annual'),
	`down_payment` decimal(10,2) DEFAULT '0',
	`installment_count` int DEFAULT 0,
	`installment_amount` decimal(10,2) DEFAULT '0',
	`installment_interval_days` int DEFAULT 30,
	`cta_label` varchar(100),
	`cta_url` varchar(2048),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`stripe_payment_link_url` varchar(2048),
	`stripe_payment_link_id` varchar(255),
	`is_team_pricing` boolean NOT NULL DEFAULT false,
	`min_seats` int DEFAULT 2,
	`max_seats` int DEFAULT 100,
	`per_seat_price` decimal(10,2),
	`team_stripe_price_id` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_pricing_options_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_quiz_attempts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`enrollment_id` int NOT NULL,
	`user_id` int NOT NULL,
	`lesson_id` int NOT NULL,
	`course_id` int NOT NULL,
	`quiz_id` int NOT NULL,
	`score` decimal(5,2) NOT NULL,
	`passed` boolean NOT NULL,
	`total_questions` int NOT NULL DEFAULT 0,
	`correct_answers` int NOT NULL DEFAULT 0,
	`attempt_number` int NOT NULL DEFAULT 1,
	`time_taken_sec` int,
	`answers_json` longtext,
	`selected_question_ids` text,
	`completed_at` timestamp NOT NULL DEFAULT (now()),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_quiz_attempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_quiz_group_questions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`group_id` int NOT NULL,
	`question_bank_id` int NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_quiz_group_questions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_quiz_question_groups` (
	`id` int AUTO_INCREMENT NOT NULL,
	`quiz_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`display_count` int NOT NULL DEFAULT 1,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_quiz_question_groups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_quiz_questions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`quiz_id` int NOT NULL,
	`type` enum('multiple_choice','true_false','short_answer','matching','hotspot','image_comparison','drag_sort','branching','fill_blank','annotation','flashcard') NOT NULL DEFAULT 'multiple_choice',
	`question` longtext NOT NULL,
	`explanation` longtext,
	`position` int NOT NULL DEFAULT 0,
	`points` int NOT NULL DEFAULT 1,
	`shuffle_answer_options` boolean,
	`lock_answer_order` boolean NOT NULL DEFAULT false,
	`options` longtext,
	`correct_answer` text,
	`correct_answers` longtext,
	`question_image_url` varchar(1024),
	`question_video_url` varchar(1024),
	`feedback_image_url` varchar(1024),
	`feedback_video_url` varchar(1024),
	`hotspot_markers` longtext,
	`matching_pairs` longtext,
	`comparison_image_a` varchar(1024),
	`comparison_image_b` varchar(1024),
	`comparison_label_a` varchar(255),
	`comparison_label_b` varchar(255),
	`drag_items` longtext,
	`branching_config` longtext,
	`fill_blank_template` longtext,
	`fill_blank_answers` longtext,
	`annotation_image_url` varchar(1024),
	`annotation_target_zones` longtext,
	`flashcard_front` longtext,
	`flashcard_back` longtext,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_quiz_questions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_quizzes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`course_id` int NOT NULL,
	`lesson_id` int,
	`title` varchar(255) NOT NULL,
	`description` text,
	`passing_score` int NOT NULL DEFAULT 70,
	`attempts_allowed` int NOT NULL DEFAULT 1,
	`show_answers` boolean NOT NULL DEFAULT true,
	`randomize_questions` boolean NOT NULL DEFAULT false,
	`randomize_answers` boolean NOT NULL DEFAULT false,
	`require_passing_to_progress` boolean NOT NULL DEFAULT false,
	`allow_retakes` boolean NOT NULL DEFAULT true,
	`show_correct_answers` boolean NOT NULL DEFAULT true,
	`show_per_question_result` boolean NOT NULL DEFAULT true,
	`show_only_percentage` boolean NOT NULL DEFAULT false,
	`use_question_groups` boolean NOT NULL DEFAULT false,
	`show_group_names` boolean NOT NULL DEFAULT false,
	`question_bank_folder_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_quizzes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_section_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`section_title` varchar(255) NOT NULL,
	`lessons_json` longtext NOT NULL,
	`lesson_count` int NOT NULL DEFAULT 0,
	`created_by_user_id` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_section_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_sections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int,
	`course_id` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`position` int NOT NULL DEFAULT 0,
	`is_preview` boolean NOT NULL DEFAULT false,
	`drip_days` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_sections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_thinkific_imports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`thinkific_course_id` int NOT NULL,
	`thinkific_course_name` varchar(255) NOT NULL,
	`thinkific_slug` varchar(255),
	`lms_course_id` int,
	`thinkific_status` enum('pending','running','complete','failed') NOT NULL DEFAULT 'pending',
	`imported_by_user_id` int NOT NULL,
	`sections_imported` int NOT NULL DEFAULT 0,
	`lessons_imported` int NOT NULL DEFAULT 0,
	`enrollments_pending` int NOT NULL DEFAULT 0,
	`enrollments_activated` int NOT NULL DEFAULT 0,
	`error_message` text,
	`import_log` longtext,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lms_thinkific_imports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lms_video_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`user_id` int NOT NULL,
	`enrollment_id` int NOT NULL,
	`lesson_id` int NOT NULL,
	`course_id` int NOT NULL,
	`event_type` enum('play','pause','seek','complete','progress') NOT NULL,
	`position_sec` int NOT NULL DEFAULT 0,
	`duration_sec` int NOT NULL DEFAULT 0,
	`percent_watched` int NOT NULL DEFAULT 0,
	`event_data` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lms_video_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `magic_link_tokens` (
	`id` int AUTO_INCREMENT NOT NULL,
	`token` varchar(128) NOT NULL,
	`email` varchar(255) NOT NULL,
	`user_id` int,
	`redirect_to` varchar(512),
	`used_at` timestamp,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `magic_link_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `magic_link_tokens_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `mcp_oauth_clients` (
	`client_id` varchar(64) NOT NULL,
	`client_name` varchar(255),
	`redirect_uris` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `mcp_oauth_clients_client_id` PRIMARY KEY(`client_id`)
);
--> statement-breakpoint
CREATE TABLE `mcp_oauth_requests` (
	`id` varchar(64) NOT NULL,
	`client_id` varchar(64) NOT NULL,
	`redirect_uri` text NOT NULL,
	`code_challenge` varchar(128) NOT NULL,
	`state` text,
	`scope` varchar(255),
	`resource` text,
	`user_id` int,
	`org_id` int,
	`code_hash` varchar(64),
	`expires_at` timestamp NOT NULL,
	`used_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `mcp_oauth_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `mcp_oauth_tokens` (
	`id` int AUTO_INCREMENT NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`kind` varchar(16) NOT NULL,
	`grant_id` varchar(64) NOT NULL,
	`client_id` varchar(64) NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`scope` varchar(255),
	`expires_at` timestamp NOT NULL,
	`revoked_at` timestamp,
	`last_used_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `mcp_oauth_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `mcp_oauth_tokens_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `media_access_grants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`rule_id` int NOT NULL,
	`user_id` int NOT NULL,
	`granted_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `media_access_grants_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `media_access_rules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`asset_id` int NOT NULL,
	`access_type` enum('public','private','restricted') NOT NULL DEFAULT 'private',
	`expires_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `media_access_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `media_assets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`folderId` int,
	`filename` varchar(255) NOT NULL,
	`mimeType` varchar(100) NOT NULL,
	`size` bigint NOT NULL,
	`s3Key` varchar(500) NOT NULL,
	`s3Url` text NOT NULL,
	`uploadedBy` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`slug` varchar(255),
	`title` varchar(255),
	`mediaType` varchar(50),
	`description` text,
	`access` enum('public','private') NOT NULL DEFAULT 'private',
	`tags` text,
	`createdByUserId` int,
	`thumbnailUrl` text,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deletedAt` timestamp,
	CONSTRAINT `media_assets_id` PRIMARY KEY(`id`),
	CONSTRAINT `media_assets_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `media_folders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`parent_folder_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `media_folders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `media_upload_folders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int,
	`name` varchar(255) NOT NULL,
	`description` text,
	`created_by` int,
	`created_at` bigint NOT NULL,
	CONSTRAINT `media_upload_folders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `media_upload_responses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int,
	`user_id` int NOT NULL,
	`block_id` varchar(128),
	`page_id` varchar(128),
	`page_type` varchar(64),
	`folder_id` int,
	`file_url` varchar(1024) NOT NULL,
	`file_key` varchar(512) NOT NULL,
	`file_name` varchar(512),
	`mime_type` varchar(128),
	`file_size` int,
	`created_at` bigint NOT NULL,
	CONSTRAINT `media_upload_responses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `media_upload_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`uploaded_by` int NOT NULL,
	`status` enum('pending','completed','failed') NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	CONSTRAINT `media_upload_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `media_versions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`assetId` int NOT NULL,
	`versionNumber` int NOT NULL,
	`s3Key` varchar(500) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`s3Url` text,
	`fileName` varchar(255),
	`fileSize` bigint,
	`mimeType` varchar(100),
	`notes` text,
	`uploadedByUserId` int,
	`scormExtractionStatus` varchar(32),
	`scormExtractedPrefix` text,
	`scormLaunchFile` text,
	`scormExtractionError` text,
	CONSTRAINT `media_versions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `media_view_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`assetId` int NOT NULL,
	`viewedBy` int,
	`viewedAt` timestamp NOT NULL DEFAULT (now()),
	`ipHash` varchar(128),
	`viewType` enum('embed','direct') NOT NULL DEFAULT 'direct',
	`referer` text,
	CONSTRAINT `media_view_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `member_activity_events` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`userId` int,
	`orgId` int,
	`sessionKey` varchar(64),
	`eventType` enum('page_view','page_exit','session_start','session_heartbeat','session_end','video_play','video_pause','video_seek','video_complete','video_progress','lesson_start','lesson_complete','quiz_start','quiz_submit','download','link_click','button_click','search','enrollment','course_complete') NOT NULL,
	`pageUrl` varchar(2048),
	`pageTitle` varchar(500),
	`courseId` int,
	`lessonId` int,
	`quizId` int,
	`durationMs` int,
	`videoPositionSec` float,
	`videoDurationSec` float,
	`metadata` text,
	`userAgent` varchar(512),
	`referrer` varchar(2048),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `member_activity_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `membership_content` (
	`id` int AUTO_INCREMENT NOT NULL,
	`membershipId` int NOT NULL,
	`contentType` enum('course','digital_product','community','webinar') NOT NULL,
	`contentId` int NOT NULL,
	`addedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `membership_content_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `membership_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`membershipId` int NOT NULL,
	`userId` int NOT NULL,
	`status` enum('active','paused','cancelled','expired') NOT NULL DEFAULT 'active',
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	`expiresAt` timestamp,
	`cancelledAt` timestamp,
	`stripeSubscriptionId` varchar(255),
	CONSTRAINT `membership_members_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `membership_plan_access` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`plan_id` int NOT NULL,
	`resource_type` varchar(100) NOT NULL,
	`resource_id` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `membership_plan_access_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `membership_plans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` longtext,
	`price` decimal(12,2) NOT NULL,
	`billing_interval` enum('monthly','quarterly','annual') NOT NULL,
	`stripe_price_id` varchar(255),
	`stripe_product_id` varchar(255),
	`stripe_payment_link_url` varchar(2048),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `membership_plans_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `membership_rules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`membershipId` int NOT NULL,
	`triggerType` enum('course_purchase','product_purchase','webinar_registration','tag_added','manual') NOT NULL,
	`triggerEntityId` int,
	`triggerTag` varchar(255),
	`action` enum('add_to_membership','remove_from_membership') NOT NULL DEFAULT 'add_to_membership',
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `membership_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `membership_subscriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`user_id` int NOT NULL,
	`plan_id` int NOT NULL,
	`status` enum('active','paused','cancelled') NOT NULL DEFAULT 'active',
	`start_date` timestamp NOT NULL DEFAULT (now()),
	`end_date` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `membership_subscriptions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `memberships` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`price` float NOT NULL DEFAULT 0,
	`billingInterval` enum('monthly','yearly','one_time') NOT NULL DEFAULT 'monthly',
	`trialDays` int DEFAULT 0,
	`courseAccess` enum('all','specific') NOT NULL DEFAULT 'all',
	`courseIds` text,
	`isActive` boolean NOT NULL DEFAULT true,
	`memberCount` int NOT NULL DEFAULT 0,
	`stripe_price_id` varchar(255),
	`stripe_product_id` varchar(255),
	`stripe_payment_link_url` varchar(2048),
	`enrollment_closed` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `memberships_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `newsletter_subscribers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int,
	`email` varchar(320) NOT NULL,
	`firstName` varchar(100),
	`lastName` varchar(100),
	`profession` varchar(200),
	`interests` text,
	`source` varchar(100) NOT NULL DEFAULT 'subscribe_page',
	`isActive` tinyint NOT NULL DEFAULT 1,
	`unsubscribeToken` varchar(64),
	`subscribedAt` bigint,
	`unsubscribedAt` bigint,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `newsletter_subscribers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `order_bump_conversions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bumpId` int NOT NULL,
	`orgId` int NOT NULL,
	`triggerOrderId` int,
	`bumpOrderId` int,
	`buyerEmail` varchar(255),
	`accepted` boolean NOT NULL DEFAULT false,
	`sessionId` varchar(128),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `order_bump_conversions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `order_bumps` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`triggerProductType` enum('course','download','quiz') NOT NULL,
	`triggerProductId` int NOT NULL,
	`bumpProductType` enum('course','download','quiz') NOT NULL,
	`bumpProductId` int NOT NULL,
	`placement` enum('before_checkout','during_checkout','after_checkout') NOT NULL DEFAULT 'during_checkout',
	`headline` varchar(500),
	`description` text,
	`discountPercent` int DEFAULT 0,
	`discountedPrice` varchar(20),
	`landingPageJson` json,
	`buttonText` varchar(100) DEFAULT 'Add to Order',
	`declineText` varchar(100) DEFAULT 'No thanks',
	`imageUrl` text,
	`isActive` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`pricing_option_id` int,
	`bump_mode` enum('addon','upgrade') NOT NULL DEFAULT 'addon',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `order_bumps_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_api_keys` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`key_prefix` varchar(32) NOT NULL,
	`key_hash` varchar(64) NOT NULL,
	`created_by_user_id` int,
	`last_used_at` timestamp,
	`revoked_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `org_api_keys_id` PRIMARY KEY(`id`),
	CONSTRAINT `org_api_keys_key_hash_unique` UNIQUE(`key_hash`)
);
--> statement-breakpoint
CREATE TABLE `org_canva_connections` (
	`org_id` int NOT NULL,
	`canva_user_id` varchar(128),
	`display_name` varchar(255),
	`access_token_encrypted` text NOT NULL,
	`refresh_token_encrypted` text,
	`expires_at` timestamp,
	`scope` text,
	`connected_by_user_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_canva_connections_org_id` PRIMARY KEY(`org_id`)
);
--> statement-breakpoint
CREATE TABLE `org_email_sending_settings` (
	`orgId` int NOT NULL,
	`provider` enum('sendgrid','smtp_com') NOT NULL DEFAULT 'sendgrid',
	`smtpComApiKeyEncrypted` text,
	`smtpComChannel` varchar(255),
	`whiteLabelTransactional` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_email_sending_settings_orgId` PRIMARY KEY(`orgId`)
);
--> statement-breakpoint
CREATE TABLE `org_invoices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int,
	`invoice_number` varchar(64) NOT NULL,
	`product_type` enum('course','download','bundle','membership','manual') NOT NULL DEFAULT 'manual',
	`product_id` int,
	`product_title` varchar(512) NOT NULL,
	`buyer_name` varchar(255),
	`buyer_email` varchar(320),
	`amount_paid` decimal(12,2) NOT NULL DEFAULT '0.00',
	`currency` varchar(8) NOT NULL DEFAULT 'usd',
	`status` enum('paid','pending','refunded') NOT NULL DEFAULT 'paid',
	`stripe_payment_intent_id` varchar(255),
	`stripe_checkout_session_id` varchar(255),
	`notes` text,
	`is_manual` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_invoices_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_landing_pages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`heroHeadline` varchar(255),
	`heroSubheadline` text,
	`heroCtaText` varchar(100),
	`heroCtaUrl` varchar(512),
	`heroBgColor` varchar(32) DEFAULT '#0f172a',
	`heroTextColor` varchar(32) DEFAULT '#ffffff',
	`aboutTitle` varchar(255),
	`aboutBody` text,
	`features` text,
	`accentColor` varchar(32) DEFAULT '#0ea5e9',
	`showCourses` boolean NOT NULL DEFAULT true,
	`isPublished` boolean NOT NULL DEFAULT true,
	`footerText` text,
	`blocksJson` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_landing_pages_id` PRIMARY KEY(`id`),
	CONSTRAINT `org_landing_pages_orgId_unique` UNIQUE(`orgId`)
);
--> statement-breakpoint
CREATE TABLE `org_limit_overrides` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`featureKey` varchar(100) NOT NULL,
	`limitValue` int NOT NULL,
	`overriddenByUserId` int,
	`note` varchar(255),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_limit_overrides_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_links` (
	`id` int AUTO_INCREMENT NOT NULL,
	`primaryOrgId` int NOT NULL,
	`linkedOrgId` int NOT NULL,
	`initiatedByUserId` int NOT NULL,
	`acceptedByUserId` int,
	`inviteToken` varchar(128) NOT NULL,
	`inviteTokenExpiry` timestamp NOT NULL,
	`status` enum('pending','accepted','rejected','revoked') NOT NULL DEFAULT 'pending',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_links_id` PRIMARY KEY(`id`),
	CONSTRAINT `org_links_inviteToken_unique` UNIQUE(`inviteToken`)
);
--> statement-breakpoint
CREATE TABLE `org_media_folders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_media_folders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_media_library` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`uploadedBy` int NOT NULL,
	`filename` varchar(500) NOT NULL,
	`mimeType` varchar(100) NOT NULL,
	`fileSize` int NOT NULL DEFAULT 0,
	`fileKey` varchar(1000) NOT NULL,
	`url` text NOT NULL,
	`altText` varchar(500),
	`tags` text,
	`source` enum('form','course','direct','other') NOT NULL DEFAULT 'direct',
	`sourceId` int,
	`durationSeconds` int,
	`captionsUrl` text,
	`transcriptJson` text,
	`folderId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_media_library_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`userId` int NOT NULL,
	`role` enum('org_super_admin','org_admin','member','user') NOT NULL DEFAULT 'member',
	`memberSubRole` enum('basic_member','instructor','group_manager','group_member') DEFAULT 'basic_member',
	`invitedBy` int,
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `org_members_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_merge_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`source_org_id` int NOT NULL,
	`target_org_id` int NOT NULL,
	`initiated_by` int NOT NULL,
	`status` enum('pending','in_progress','completed','failed') NOT NULL DEFAULT 'pending',
	`summary` json,
	`error_message` text,
	`created_at` bigint NOT NULL,
	`completed_at` bigint,
	CONSTRAINT `org_merge_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_payment_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`stripePublishableKey` varchar(255),
	`stripeSecretKey` varchar(255),
	`stripeConnectAccountId` varchar(255),
	`stripeConnectEnabled` boolean NOT NULL DEFAULT false,
	`stripeConnectOnboardingComplete` boolean NOT NULL DEFAULT false,
	`paypalEmail` varchar(320),
	`paypalEnabled` boolean NOT NULL DEFAULT false,
	`paypalClientId` varchar(255),
	`paypalClientSecret` varchar(255),
	`currency` varchar(10) NOT NULL DEFAULT 'USD',
	`autoEnrollNewMembers` boolean NOT NULL DEFAULT false,
	`autoEnrollCourseIds` text,
	`revenueShareJson` text,
	`invoicePrefix` varchar(20),
	`nextInvoiceNumber` int NOT NULL DEFAULT 1,
	`purchaseDescriptionTemplate` varchar(255),
	`purchase_terms_agreement` varchar(1024),
	`purchase_terms_link1_label` varchar(255),
	`purchase_terms_link1_url` varchar(1024),
	`purchase_terms_link2_label` varchar(255),
	`purchase_terms_link2_url` varchar(1024),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_payment_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `org_payment_settings_orgId_unique` UNIQUE(`orgId`)
);
--> statement-breakpoint
CREATE TABLE `org_site_pages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`slug` varchar(255) NOT NULL DEFAULT 'home',
	`title` varchar(255) NOT NULL DEFAULT 'Home',
	`blocks` json NOT NULL,
	`meta_title` varchar(255),
	`meta_description` text,
	`published_at` bigint,
	`created_at` bigint NOT NULL,
	`updated_at` bigint NOT NULL,
	CONSTRAINT `org_site_pages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_subscriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`plan` enum('free','starter','builder','pro','enterprise') NOT NULL DEFAULT 'free',
	`stripeSubscriptionId` varchar(255),
	`stripeCustomerId` varchar(255),
	`status` enum('active','trialing','past_due','cancelled','unpaid') NOT NULL DEFAULT 'active',
	`currentPeriodStart` timestamp,
	`currentPeriodEnd` timestamp,
	`trialStartedAt` timestamp,
	`trialEndsAt` timestamp,
	`rawStripeStatus` varchar(64),
	`cancelAtPeriodEnd` boolean NOT NULL DEFAULT false,
	`starterTrialClaimed` boolean NOT NULL DEFAULT false,
	`customPriceUsd` decimal(10,2),
	`customPriceLabel` varchar(100),
	`adminNotes` text,
	`assignedByUserId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `org_subscriptions_orgId_unique` UNIQUE(`orgId`)
);
--> statement-breakpoint
CREATE TABLE `org_themes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`bgMode` enum('light','dark') NOT NULL DEFAULT 'light',
	`primaryColor` varchar(32) NOT NULL DEFAULT '#189aa1',
	`accentColor` varchar(32) NOT NULL DEFAULT '#4ad9e0',
	`buttonColor` varchar(32),
	`buttonTextColor` varchar(32),
	`sidebarBgColor` varchar(32),
	`sidebarTextColor` varchar(32),
	`sidebarActiveColor` varchar(32),
	`pageBgColor` varchar(32),
	`fontFamily` varchar(128) NOT NULL DEFAULT 'Inter',
	`schoolName` varchar(255),
	`adminLogoUrl` text,
	`faviconUrl` text,
	`customCss` text,
	`studentPrimaryColor` varchar(32),
	`studentAccentColor` varchar(32),
	`studentTheme` enum('light','dark') DEFAULT 'light',
	`notificationSettings` text,
	`emailBranding` text,
	`watermarkImageUrl` text,
	`watermarkOpacity` int DEFAULT 30,
	`watermarkPosition` varchar(32) DEFAULT 'bottom-left',
	`watermarkSize` int DEFAULT 120,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_themes_id` PRIMARY KEY(`id`),
	CONSTRAINT `org_themes_orgId_unique` UNIQUE(`orgId`)
);
--> statement-breakpoint
CREATE TABLE `org_user_roles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`userId` int NOT NULL,
	`role` enum('org_super_admin','org_admin','instructor','affiliate','member') NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `org_user_roles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`description` text,
	`logoUrl` text,
	`ownerId` int NOT NULL,
	`maxStorageBytes` bigint DEFAULT 10737418240,
	`usedStorageBytes` bigint DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`subdomainEnabled` boolean NOT NULL DEFAULT false,
	`customSubdomain` varchar(100),
	`customDomain` varchar(255),
	`timezone` varchar(64) NOT NULL DEFAULT 'UTC',
	`customSenderEmail` varchar(320),
	`customSenderName` varchar(255),
	`senderDomainVerified` boolean NOT NULL DEFAULT false,
	`senderDomainVerifiedAt` timestamp,
	`termsOfService` text,
	`privacyPolicy` text,
	`requireTermsAgreement` boolean NOT NULL DEFAULT false,
	`footerLinks` text,
	`isPrimary` boolean NOT NULL DEFAULT false,
	`stripeConnectAccountId` varchar(255),
	`stripeConnectStatus` enum('not_connected','pending','active','restricted','suspended') NOT NULL DEFAULT 'not_connected',
	`paymentGateway` enum('teachific_pay','own_gateway') NOT NULL DEFAULT 'own_gateway',
	`ownStripePublishableKey` varchar(255),
	`ownStripeSecretKeyEncrypted` text,
	`domainVerificationStatus` enum('unverified','pending','verified','failed') NOT NULL DEFAULT 'unverified',
	`domainVerifiedAt` timestamp,
	`domainVerificationError` varchar(500),
	`adminNotes` text,
	`seoTitle` varchar(60),
	`seoDescription` varchar(160),
	`seoKeywords` varchar(500),
	`seoOgImageUrl` text,
	`seoRobotsIndex` boolean NOT NULL DEFAULT true,
	`customCss` longtext,
	`ownSendGridKeyEncrypted` text,
	`printifyApiKey` text,
	`printfulApiKey` text,
	`bookvaultApiKey` text,
	`cmeEnabled` boolean NOT NULL DEFAULT false,
	`cmeOrgName` varchar(255),
	`cmeContactEmail` varchar(320),
	`cmeDriveClientId` varchar(512),
	`cmeDriveClientSecret` varchar(512),
	`cmeDriveRefreshToken` text,
	`cmeDriveAccessToken` text,
	`cmeDriveTokenExpiresAt` bigint,
	`cmeDriveFolderId` varchar(255),
	`cmeDriveFolderName` varchar(255),
	`cmeDriveEnabled` boolean NOT NULL DEFAULT false,
	`embedAllowedDomains` text,
	`embedDefaultTheme` enum('light','dark','auto') NOT NULL DEFAULT 'auto',
	`embedAnalyticsEnabled` boolean NOT NULL DEFAULT true,
	`embedHideTeachificBranding` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `organizations_id` PRIMARY KEY(`id`),
	CONSTRAINT `organizations_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `page_builder_pages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`courseId` int,
	`pageType` enum('course_sales','school_home','custom','checkout','thank_you') NOT NULL DEFAULT 'course_sales',
	`slug` varchar(200),
	`title` varchar(255),
	`blocksJson` text NOT NULL DEFAULT ('[]'),
	`isPublished` boolean NOT NULL DEFAULT false,
	`showHeader` boolean NOT NULL DEFAULT true,
	`showFooter` boolean NOT NULL DEFAULT true,
	`metaTitle` varchar(255),
	`metaDescription` text,
	`customCss` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `page_builder_pages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `payout_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int,
	`requestor_type` enum('affiliate','instructor') NOT NULL,
	`affiliate_id` int,
	`instructor_user_id` int,
	`amount` decimal(10,2) NOT NULL,
	`currency` varchar(8) NOT NULL DEFAULT 'USD',
	`payout_status` enum('pending','approved','paid','rejected') NOT NULL DEFAULT 'pending',
	`payment_method` varchar(64),
	`payment_reference` varchar(255),
	`notes` text,
	`reviewed_by_admin_id` int,
	`requested_at` timestamp NOT NULL DEFAULT (now()),
	`reviewed_at` timestamp,
	`paid_at` timestamp,
	CONSTRAINT `payout_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `permissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`packageId` int NOT NULL,
	`allowDownload` boolean NOT NULL DEFAULT false,
	`downloadRequiresAuth` boolean NOT NULL DEFAULT true,
	`maxPlaysPerUser` int,
	`maxTotalPlays` int,
	`playExpiresAt` timestamp,
	`allowEmbed` boolean NOT NULL DEFAULT true,
	`allowedEmbedDomains` text,
	`allowExternalLinks` boolean NOT NULL DEFAULT true,
	`requiresAuth` boolean NOT NULL DEFAULT true,
	`allowedOrgIds` text,
	`allowedUserIds` text,
	`shareToken` varchar(64),
	`shareTokenExpiresAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `permissions_packageId_unique` UNIQUE(`packageId`)
);
--> statement-breakpoint
CREATE TABLE `physical_product_orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`product_id` int NOT NULL,
	`pricing_option_id` int,
	`amount_paid` decimal(10,2) NOT NULL DEFAULT '0',
	`currency` varchar(8) NOT NULL DEFAULT 'usd',
	`stripe_payment_intent_id` varchar(255),
	`stripe_checkout_session_id` varchar(255),
	`shipping_name` varchar(255),
	`shipping_line1` varchar(255),
	`shipping_line2` varchar(255),
	`shipping_city` varchar(100),
	`shipping_state` varchar(100),
	`shipping_postal_code` varchar(20),
	`shipping_country` varchar(10),
	`physical_fulfillment_status` enum('pending','processing','shipped','delivered','cancelled','refunded') NOT NULL DEFAULT 'pending',
	`tracking_number` varchar(255),
	`tracking_carrier` varchar(100),
	`notes` text,
	`bookvault_doc_ref` varchar(64),
	`bookvault_pod_ref` varchar(64),
	`bookvault_status` varchar(64),
	`bookvault_error` text,
	`bookvault_submitted_at` timestamp,
	`printify_order_id` varchar(64),
	`printify_status` varchar(64),
	`printify_submitted_at` timestamp,
	`printify_error` text,
	`printful_order_id` varchar(64),
	`printful_status` varchar(64),
	`printful_submitted_at` timestamp,
	`printful_error` text,
	`ordered_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `physical_product_orders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `physical_product_pricing_options` (
	`id` int AUTO_INCREMENT NOT NULL,
	`product_id` int NOT NULL,
	`label` varchar(255) NOT NULL,
	`sublabel` varchar(500),
	`physical_pricing_type` enum('one_time','free') NOT NULL DEFAULT 'one_time',
	`price` decimal(10,2) NOT NULL DEFAULT '0',
	`compare_at_price` decimal(10,2),
	`stripe_price_id` varchar(255),
	`cta_label` varchar(100),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`stripe_payment_link_url` varchar(2048),
	`stripe_payment_link_id` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `physical_product_pricing_options_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `physical_products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(255) NOT NULL,
	`title` varchar(255) NOT NULL,
	`subtitle` varchar(500),
	`description` longtext,
	`details` longtext,
	`thumbnail_url` text,
	`price` decimal(10,2) NOT NULL DEFAULT '0',
	`compare_at_price` decimal(10,2),
	`is_free` boolean NOT NULL DEFAULT false,
	`currency` varchar(8) NOT NULL DEFAULT 'usd',
	`checkout_mode` enum('native','shopify','external') NOT NULL DEFAULT 'native',
	`shopify_product_url` text,
	`shopify_embed_code` longtext,
	`shopify_product_id` varchar(255),
	`external_checkout_url` text,
	`stripe_price_id` varchar(255),
	`stripe_product_id` varchar(255),
	`requires_shipping` boolean NOT NULL DEFAULT true,
	`shipping_countries` text,
	`status` enum('draft','published','hidden','private','archived') NOT NULL DEFAULT 'draft',
	`landing_headline` varchar(500),
	`landing_body` longtext,
	`landing_features` longtext,
	`landing_blocks` longtext,
	`org_id` int,
	`printify_shop_id` int,
	`printify_product_id` varchar(128),
	`printify_variant_id` int,
	`printify_enabled` boolean NOT NULL DEFAULT false,
	`printful_store_id` int,
	`printful_sync_product_id` int,
	`printful_sync_variant_id` int,
	`printful_enabled` boolean NOT NULL DEFAULT false,
	`bookvault_enabled` boolean NOT NULL DEFAULT false,
	`bookvault_isbn` varchar(32),
	`meta_title` varchar(255),
	`meta_description` text,
	`meta_image` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `physical_products_id` PRIMARY KEY(`id`),
	CONSTRAINT `physical_products_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `platform_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`allowPublicRegistration` boolean NOT NULL DEFAULT false,
	`maintenanceMode` boolean NOT NULL DEFAULT false,
	`platformName` varchar(255) NOT NULL DEFAULT 'Teachific',
	`supportEmail` varchar(320),
	`maxUploadSizeMb` int NOT NULL DEFAULT 500,
	`enterpriseMaxUploadSizeMb` int NOT NULL DEFAULT 5000,
	`logoUrl` text,
	`faviconUrl` text,
	`primaryColor` varchar(32) NOT NULL DEFAULT '#189aa1',
	`accentColor` varchar(32) NOT NULL DEFAULT '#4ad9e0',
	`buttonColor` varchar(32),
	`buttonTextColor` varchar(32),
	`sidebarBgColor` varchar(32),
	`sidebarTextColor` varchar(32),
	`sidebarActiveColor` varchar(32),
	`pageBgColor` varchar(32),
	`tagline` varchar(500),
	`headingFont` varchar(128) DEFAULT 'Inter',
	`bodyFont` varchar(128) DEFAULT 'Inter',
	`termsOfService` text,
	`privacyPolicy` text,
	`terms_url` varchar(2048),
	`privacy_url` varchar(2048),
	`watermarkImageUrl` text,
	`watermarkOpacity` int DEFAULT 30,
	`watermarkPosition` varchar(32) DEFAULT 'bottom-left',
	`watermarkSize` int DEFAULT 120,
	`customDomains` text,
	`enrollmentEmailEnabled` boolean NOT NULL DEFAULT true,
	`enrollmentEmailSubject` varchar(255),
	`enrollmentEmailIntro` text,
	`scormHealthAlertEmail` varchar(320),
	`scormHealthSnapshot` text,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `platform_settings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `platform_trial_signup_fulfillments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`stripeCheckoutSessionId` varchar(255) NOT NULL,
	`stripeSubscriptionId` varchar(255),
	`userId` int,
	`orgId` int,
	`status` enum('processing','completed','failed') NOT NULL DEFAULT 'processing',
	`errorMessage` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `platform_trial_signup_fulfillments_id` PRIMARY KEY(`id`),
	CONSTRAINT `platform_trial_signup_fulfillments_stripeCheckoutSessionId_unique` UNIQUE(`stripeCheckoutSessionId`)
);
--> statement-breakpoint
CREATE TABLE `play_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`packageId` int NOT NULL,
	`versionId` int,
	`userId` int,
	`orgId` int,
	`sessionToken` varchar(64) NOT NULL,
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`lastActiveAt` timestamp NOT NULL DEFAULT (now()),
	`endedAt` timestamp,
	`durationSeconds` int DEFAULT 0,
	`completionStatus` enum('not_attempted','incomplete','completed','passed','failed','unknown') DEFAULT 'not_attempted',
	`scoreRaw` float,
	`scoreMax` float,
	`scoreMin` float,
	`scoreScaled` float,
	`ipAddress` varchar(45),
	`userAgent` text,
	`referrer` text,
	`country` varchar(2),
	`isCompleted` boolean NOT NULL DEFAULT false,
	`learnerName` varchar(255),
	`learnerEmail` varchar(320),
	`learnerId` varchar(128),
	`learnerGroup` varchar(128),
	`customData` text,
	`utmSource` varchar(128),
	`utmMedium` varchar(128),
	`utmCampaign` varchar(128),
	CONSTRAINT `play_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `play_sessions_sessionToken_unique` UNIQUE(`sessionToken`)
);
--> statement-breakpoint
CREATE TABLE `printful_sync_products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`printful_product_id` int NOT NULL,
	`store_id` int NOT NULL,
	`external_id` varchar(255),
	`name` varchar(500) NOT NULL,
	`thumbnail_url` text,
	`variant_count` int NOT NULL DEFAULT 0,
	`synced_variant_count` int NOT NULL DEFAULT 0,
	`is_ignored` boolean NOT NULL DEFAULT false,
	`retail_price` varchar(50),
	`currency` varchar(10) NOT NULL DEFAULT 'USD',
	`variants_json` longtext,
	`last_synced_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `printful_sync_products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `private_invites` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`productType` enum('course','download','quiz') NOT NULL,
	`productId` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`inviteToken` varchar(64) NOT NULL,
	`invitedBy` int NOT NULL,
	`status` enum('pending','accepted','expired') NOT NULL DEFAULT 'pending',
	`expiresAt` timestamp,
	`acceptedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `private_invites_id` PRIMARY KEY(`id`),
	CONSTRAINT `private_invites_inviteToken_unique` UNIQUE(`inviteToken`)
);
--> statement-breakpoint
CREATE TABLE `product_addon_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`source_type` varchar(30) NOT NULL,
	`source_id` int NOT NULL,
	`pricing_option_id` int,
	`target_type` varchar(30) NOT NULL,
	`target_id` int NOT NULL,
	`label` varchar(255) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `product_addon_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `question_bank` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`question` longtext NOT NULL,
	`type` enum('mcq','truefalse','multiselect','hotspot','matching','flashcard') NOT NULL DEFAULT 'mcq',
	`options` longtext,
	`correct_answer` varchar(500) NOT NULL,
	`correct_answers` text,
	`explanation` longtext,
	`question_image_url` text,
	`question_video_url` text,
	`hotspot_markers` text,
	`matching_pairs` text,
	`flashcard_front` longtext,
	`flashcard_back` longtext,
	`flashcard_hint` longtext,
	`flashcard_back_image_url` text,
	`feedback_image_url` text,
	`feedback_video_url` text,
	`source_quiz_id` int,
	`source_quiz_question_id` int,
	`source_lesson_id` int,
	`source_block_id` varchar(128),
	`source_card_index` int,
	`folder_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `question_bank_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `question_bank_folders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`parentId` int,
	`name` varchar(255) NOT NULL,
	`description` text,
	`color` varchar(32),
	`sortOrder` int NOT NULL DEFAULT 0,
	`sharedInQuizCreator` boolean NOT NULL DEFAULT false,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `question_bank_folders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `question_bank_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`folderId` int,
	`questionType` enum('mcq','tf','short_answer','long_answer','matching','multiple_select','image_choice','hotspot','ordering','fill_blank','numeric','rating_scale','flashcard') NOT NULL DEFAULT 'mcq',
	`stem` text NOT NULL,
	`dataJson` longtext NOT NULL,
	`flashcard_front` longtext,
	`flashcard_back` longtext,
	`flashcard_hint` longtext,
	`flashcard_back_image_url` text,
	`points` float NOT NULL DEFAULT 1,
	`difficulty` enum('easy','medium','hard') DEFAULT 'medium',
	`tags` text,
	`explanation` text,
	`createdBy` int NOT NULL,
	`source_lesson_id` int,
	`source_block_id` varchar(128),
	`source_question_index` int,
	`source_card_index` int,
	`source_quiz_id` int,
	`source_quiz_question_id` int,
	`usageCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `question_bank_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `question_bank_tag_map` (
	`id` int AUTO_INCREMENT NOT NULL,
	`question_id` int NOT NULL,
	`tag_id` int NOT NULL,
	CONSTRAINT `question_bank_tag_map_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `question_bank_tags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`name` varchar(100) NOT NULL,
	`color` varchar(32) NOT NULL DEFAULT '#179ca3',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `question_bank_tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `question_bank_tags_org_name_unique` UNIQUE(`org_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `quiz_access_grants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`quiz_id` int NOT NULL,
	`user_id` int NOT NULL,
	`granted_at` timestamp NOT NULL DEFAULT (now()),
	`expires_at` timestamp,
	`grant_source` enum('purchase','manual','org_member','course_enrollment') DEFAULT 'manual',
	`stripe_payment_intent_id` varchar(255),
	CONSTRAINT `quiz_access_grants_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_answer_choices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`question_id` int NOT NULL,
	`choice_text` text,
	`choice_html` text,
	`choice_media_type` enum('none','image','video') DEFAULT 'none',
	`media_url` varchar(1024),
	`media_alt` varchar(255),
	`is_correct` boolean NOT NULL DEFAULT false,
	`sort_order` int NOT NULL DEFAULT 0,
	`match_pair_id` varchar(50),
	`match_side` enum('left','right'),
	`feedback_text` text,
	`feedback_media_url` varchar(1024),
	CONSTRAINT `quiz_answer_choices_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_attempt_responses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`attempt_id` int NOT NULL,
	`question_id` int NOT NULL,
	`question_type` varchar(30) NOT NULL,
	`selected_choice_ids` json,
	`hotspot_click_x` decimal(6,2),
	`hotspot_click_y` decimal(6,2),
	`text_answer` text,
	`numeric_answer` decimal(15,4),
	`is_correct` boolean,
	`is_partially_correct` boolean DEFAULT false,
	`points_earned` int NOT NULL DEFAULT 0,
	`time_spent_seconds` int,
	`answered_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `quiz_attempt_responses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_attempts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`quiz_id` int NOT NULL,
	`user_id` int,
	`guest_email` varchar(255),
	`attempt_number` int NOT NULL DEFAULT 1,
	`attempt_status` enum('in_progress','completed','abandoned','timed_out') NOT NULL DEFAULT 'in_progress',
	`question_snapshot` json,
	`total_points` int NOT NULL DEFAULT 0,
	`earned_points` int NOT NULL DEFAULT 0,
	`score_percent` decimal(5,2),
	`passed` boolean,
	`started_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	`time_spent_seconds` int,
	`source_type` enum('standalone','lesson','funnel','landing_page') DEFAULT 'standalone',
	`source_lesson_id` int,
	`source_funnel_page_id` int,
	`quizId` int,
	`packageId` int,
	`userId` int,
	`sessionId` int,
	`orgId` int,
	`attemptNumber` int,
	`startedAt` timestamp,
	`submittedAt` timestamp,
	`scoreRaw` float,
	`scorePct` float,
	`isPassed` boolean,
	`isCompleted` boolean,
	`timeTakenSeconds` int,
	`takerName` varchar(255),
	`takerEmail` varchar(320),
	`answersJson` longtext,
	`shareToken` varchar(32),
	`totalPoints` float,
	CONSTRAINT `quiz_attempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_bank_folders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`bank_id` int NOT NULL,
	`parent_id` int,
	`name` varchar(255) NOT NULL,
	`description` text,
	`color` varchar(32) DEFAULT '#24abbc',
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `quiz_bank_folders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_bank_questions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`bank_id` int NOT NULL,
	`folder_id` int,
	`source_quiz_id` int,
	`source_question_id` varchar(64),
	`source_quiz_payload` json,
	`question_type` enum('mc','tf','ms','hotspot','puzzle','matching','sequence','numeric','short_answer','info_slide') NOT NULL DEFAULT 'mc',
	`question_text` text NOT NULL,
	`question_html` text,
	`q_media_type` enum('none','image','video') DEFAULT 'none',
	`media_url` varchar(1024),
	`media_alt` varchar(255),
	`hotspot_zones` json,
	`puzzle_config` json,
	`numeric_min` decimal(15,4),
	`numeric_max` decimal(15,4),
	`points` int NOT NULL DEFAULT 1,
	`partial_credit` boolean DEFAULT false,
	`penalty_points` int DEFAULT 0,
	`difficulty` enum('easy','medium','hard') DEFAULT 'medium',
	`shuffle_answer_options` boolean,
	`lock_answer_order` boolean NOT NULL DEFAULT false,
	`explanation_text` text,
	`explanation_html` text,
	`exp_media_type` enum('none','image','video') DEFAULT 'none',
	`explanation_media_url` varchar(1024),
	`import_source` varchar(50),
	`import_job_id` int,
	`is_archived` boolean DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `quiz_bank_questions_id` PRIMARY KEY(`id`),
	CONSTRAINT `quiz_bank_questions_source_unique` UNIQUE(`org_id`,`bank_id`,`source_quiz_id`,`source_question_id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_bank_tags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`name` varchar(100) NOT NULL,
	`color` varchar(20) DEFAULT '#24abbc',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `quiz_bank_tags_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_banks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`is_default` boolean DEFAULT false,
	`question_count` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `quiz_banks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_import_jobs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`bank_id` int,
	`imported_by_id` int NOT NULL,
	`import_source` enum('scorm','csv','xls') NOT NULL,
	`filename` varchar(255) NOT NULL,
	`file_url` varchar(1024),
	`import_status` enum('pending','parsing','preview_ready','importing','completed','failed') NOT NULL DEFAULT 'pending',
	`parsed_questions` json,
	`imported_count` int DEFAULT 0,
	`skipped_count` int DEFAULT 0,
	`error_log` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	CONSTRAINT `quiz_import_jobs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_question_overrides` (
	`id` int AUTO_INCREMENT NOT NULL,
	`quiz_id` int NOT NULL,
	`question_id` int NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`always_include` boolean NOT NULL DEFAULT true,
	CONSTRAINT `quiz_question_overrides_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_question_pools` (
	`id` int AUTO_INCREMENT NOT NULL,
	`quiz_id` int NOT NULL,
	`bank_id` int NOT NULL,
	`tag_id` int,
	`draw_count` int NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `quiz_question_pools_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_question_tags` (
	`question_id` int NOT NULL,
	`tag_id` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `quiz_questions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`quizId` int NOT NULL,
	`sortOrder` int NOT NULL DEFAULT 0,
	`questionType` enum('multiple_choice','true_false','short_answer','long_answer','matching','multiple_select','hotspot','ordering','fill_blank','numeric','rating_scale') NOT NULL DEFAULT 'multiple_choice',
	`questionText` text NOT NULL,
	`questionHtml` text,
	`imageUrl` text,
	`videoUrl` text,
	`videoType` varchar(20),
	`fileUrl` text,
	`fileLabel` varchar(255),
	`wordLimit` int,
	`charLimit` int,
	`rubric` text,
	`hotspotRegionsJson` text,
	`orderingItemsJson` text,
	`fillBlankAnswersJson` text,
	`numericAnswer` float,
	`numericTolerance` float,
	`ratingMin` int DEFAULT 1,
	`ratingMax` int DEFAULT 5,
	`ratingLabelsJson` text,
	`branchOnCorrect` int,
	`branchOnIncorrect` int,
	`explanation` text,
	`points` float NOT NULL DEFAULT 1,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `quiz_questions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_responses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`attemptId` int NOT NULL,
	`questionId` int NOT NULL,
	`responseText` text,
	`selectedChoiceIds` text,
	`isCorrect` boolean,
	`pointsEarned` float DEFAULT 0,
	`timeTakenSeconds` int,
	`answeredAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `quiz_responses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quiz_widget_launches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`quiz_id` int NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`label` varchar(120),
	`created_by_user_id` int NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`expires_at` timestamp NOT NULL,
	`revoked_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `quiz_widget_launches_id` PRIMARY KEY(`id`),
	CONSTRAINT `quiz_widget_launches_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `quizzes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`packageId` int,
	`createdBy` int,
	`title` varchar(500) NOT NULL,
	`description` text,
	`cover_image_url` varchar(1024),
	`instructions` text,
	`timeLimit` int,
	`passingScore` float,
	`maxAttempts` int,
	`pass_score_percent` int NOT NULL DEFAULT 70,
	`shuffleQuestions` boolean,
	`shuffleAnswers` boolean,
	`showFeedbackImmediately` boolean,
	`randomize_questions` boolean NOT NULL DEFAULT false,
	`randomize_answers` boolean NOT NULL DEFAULT false,
	`feedback_mode` enum('immediate','end','never') NOT NULL DEFAULT 'end',
	`showCorrectAnswers` boolean NOT NULL DEFAULT true,
	`show_explanations` boolean NOT NULL DEFAULT true,
	`allow_partial_credit` boolean NOT NULL DEFAULT true,
	`penalty_for_wrong` boolean NOT NULL DEFAULT false,
	`mock_exam_enabled` boolean NOT NULL DEFAULT false,
	`isPublished` boolean NOT NULL DEFAULT false,
	`visibility` enum('draft','published','hidden','private','archived') NOT NULL DEFAULT 'private',
	`quiz_type` varchar(32) NOT NULL DEFAULT 'assessment',
	`theme_config` json,
	`price_amount` decimal(10,2) DEFAULT '0',
	`currency` varchar(8) DEFAULT 'usd',
	`stripe_product_id` varchar(255),
	`stripe_price_id` varchar(255),
	`userId` int,
	`shareToken` varchar(32),
	`publishedAt` timestamp,
	`brandPrimaryColor` varchar(32),
	`brandBgColor` varchar(32),
	`brandLogoUrl` text,
	`brandFontFamily` varchar(128),
	`completionMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `quizzes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `revenue_partners` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`email` varchar(320) NOT NULL,
	`shareType` enum('percentage','fixed') NOT NULL DEFAULT 'percentage',
	`shareValue` float NOT NULL DEFAULT 10,
	`appliesTo` enum('all','specific') NOT NULL DEFAULT 'all',
	`courseIds` text,
	`totalEarned` float NOT NULL DEFAULT 0,
	`totalPaid` float NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `revenue_partners_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `scorm_data` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`packageId` int NOT NULL,
	`userId` int,
	`cmiData` text,
	`suspendData` text,
	`lessonStatus` varchar(64),
	`lessonLocation` text,
	`score` float,
	`totalTime` varchar(32),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `scorm_data_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sharing_abuse_flags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`status` enum('flagged','confirmed','dismissed','warned') NOT NULL DEFAULT 'flagged',
	`distinct_ip_count` int NOT NULL DEFAULT 0,
	`ip_addresses` longtext,
	`detection_reason` text,
	`alert_sent_at` timestamp,
	`reviewed_at` timestamp,
	`reviewed_by` int,
	`notes` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sharing_abuse_flags_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `site_nav_menus` (
	`id` int AUTO_INCREMENT NOT NULL,
	`domain` varchar(255) NOT NULL,
	`menu_key` enum('header','sidebar','profile','footer') NOT NULL,
	`items_json` longtext NOT NULL DEFAULT '[]',
	`updated_by_user_id` int,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `site_nav_menus_id` PRIMARY KEY(`id`),
	CONSTRAINT `site_nav_menus_domain_key` UNIQUE(`domain`,`menu_key`)
);
--> statement-breakpoint
CREATE TABLE `site_pages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`domain` varchar(255) NOT NULL,
	`slug` varchar(200) NOT NULL,
	`title` varchar(300) NOT NULL,
	`page_kind` enum('standard','home','legal_privacy','legal_terms','error_404','login','sales','system') NOT NULL DEFAULT 'standard',
	`status` enum('draft','published') NOT NULL DEFAULT 'draft',
	`blocks` longtext,
	`seo_title` varchar(255),
	`seo_description` text,
	`seo_image` varchar(512),
	`parent_page_id` int,
	`nav_sort_order` int NOT NULL DEFAULT 0,
	`show_in_header_nav` boolean NOT NULL DEFAULT false,
	`show_in_sidebar_nav` boolean NOT NULL DEFAULT false,
	`show_in_profile_nav` boolean NOT NULL DEFAULT false,
	`is_hidden_from_nav` boolean NOT NULL DEFAULT true,
	`is_home_page` boolean NOT NULL DEFAULT false,
	`external_url` varchar(512),
	`created_by_user_id` int,
	`editable_zones` longtext,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `site_pages_id` PRIMARY KEY(`id`),
	CONSTRAINT `site_pages_domain_slug` UNIQUE(`domain`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `site_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`setting_key` varchar(100) NOT NULL,
	`setting_value` text,
	`updated_at` bigint NOT NULL DEFAULT 0,
	`updated_by` int,
	CONSTRAINT `site_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `site_settings_setting_key_unique` UNIQUE(`setting_key`)
);
--> statement-breakpoint
CREATE TABLE `sonoQuizzes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`createdByUserId` int NOT NULL,
	`title` varchar(300) NOT NULL,
	`description` text,
	`timeLimitSeconds` int NOT NULL DEFAULT 20,
	`musicTrack` varchar(100),
	`theme` varchar(50) NOT NULL DEFAULT 'teal',
	`coverImageUrl` text,
	`sono_category` enum('Abdominal','Small Parts','Pelvic/Gyn','OB 1st Trimester','OB 2nd/3rd Trimester','Fetal Echo','Breast','Vascular','MSK','POCUS','Physics','General') NOT NULL DEFAULT 'General',
	`questionCount` int NOT NULL DEFAULT 0,
	`sono_status` enum('draft','published','archived') NOT NULL DEFAULT 'draft',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sonoQuizzes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sso_tokens` (
	`id` int AUTO_INCREMENT NOT NULL,
	`token` varchar(128) NOT NULL,
	`user_id` int NOT NULL,
	`used_at` timestamp,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sso_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `sso_tokens_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `subscription_plan_limits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`plan` enum('free','starter','builder','pro','enterprise') NOT NULL,
	`featureKey` varchar(100) NOT NULL,
	`featureLabel` varchar(150) NOT NULL,
	`limitValue` int NOT NULL DEFAULT 0,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscription_plan_limits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `support_tickets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(128) NOT NULL,
	`email` varchar(255) NOT NULL,
	`userId` int,
	`subject` varchar(255) NOT NULL,
	`category` enum('general','billing','technical','account','other') NOT NULL DEFAULT 'general',
	`message` text NOT NULL,
	`status` enum('open','in_progress','resolved','closed') NOT NULL DEFAULT 'open',
	`staffNotes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `support_tickets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `teach_game_answers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`session_id` int NOT NULL,
	`participant_id` int NOT NULL,
	`question_id` int NOT NULL,
	`selected_answer` int NOT NULL DEFAULT -1,
	`is_correct` boolean NOT NULL DEFAULT false,
	`points_earned` int NOT NULL DEFAULT 0,
	`response_time_ms` int,
	`answered_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `teach_game_answers_id` PRIMARY KEY(`id`),
	CONSTRAINT `teach_game_answers_response_idx` UNIQUE(`session_id`,`participant_id`,`question_id`)
);
--> statement-breakpoint
CREATE TABLE `teach_game_participants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`session_id` int NOT NULL,
	`user_id` int,
	`display_name` varchar(100) NOT NULL,
	`avatar_seed` varchar(50),
	`total_score` int NOT NULL DEFAULT 0,
	`final_rank` int,
	`is_active` boolean NOT NULL DEFAULT true,
	`joined_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `teach_game_participants_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `teach_game_questions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`game_id` int NOT NULL,
	`question` longtext NOT NULL,
	`options` text NOT NULL,
	`correct_answer` int NOT NULL,
	`explanation` longtext,
	`media_url` text,
	`teach_game_media_type` enum('image','video','gif'),
	`time_limit_seconds` int,
	`points` int NOT NULL DEFAULT 100,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `teach_game_questions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `teach_game_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`game_id` int NOT NULL,
	`host_user_id` int NOT NULL,
	`join_code` varchar(10) NOT NULL,
	`teach_game_session_status` enum('lobby','active','paused','ended') NOT NULL DEFAULT 'lobby',
	`current_question_index` int,
	`question_started_at` timestamp,
	`allow_anonymous` boolean NOT NULL DEFAULT true,
	`show_leaderboard` boolean NOT NULL DEFAULT true,
	`game_snapshot` longtext NOT NULL,
	`participant_count` int NOT NULL DEFAULT 0,
	`started_at` timestamp,
	`ended_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `teach_game_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `teach_game_sessions_join_code_unique` UNIQUE(`join_code`)
);
--> statement-breakpoint
CREATE TABLE `teach_games` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`created_by_user_id` int NOT NULL,
	`title` varchar(300) NOT NULL,
	`description` text,
	`time_limit_seconds` int NOT NULL DEFAULT 20,
	`music_track` varchar(100),
	`theme` varchar(50) NOT NULL DEFAULT 'org',
	`cover_image_url` text,
	`category` varchar(120) NOT NULL DEFAULT 'General',
	`question_count` int NOT NULL DEFAULT 0,
	`teach_game_status` enum('draft','published','archived') NOT NULL DEFAULT 'draft',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `teach_games_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `teachable_integrations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`api_key` varchar(512) NOT NULL,
	`school_name` varchar(255),
	`status` varchar(20) NOT NULL DEFAULT 'connected',
	`last_sync_at` timestamp,
	`last_sync_stats` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `teachable_integrations_id` PRIMARY KEY(`id`),
	CONSTRAINT `teachable_integrations_org_id_unique` UNIQUE(`org_id`)
);
--> statement-breakpoint
CREATE TABLE `teachific_pay_charges` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`orgId` bigint NOT NULL,
	`stripeChargeId` varchar(128) NOT NULL,
	`stripePaymentIntentId` varchar(128),
	`stripeCheckoutSessionId` varchar(128),
	`amount` bigint NOT NULL,
	`platformFee` bigint NOT NULL DEFAULT 0,
	`netAmount` bigint NOT NULL,
	`currency` varchar(8) NOT NULL DEFAULT 'usd',
	`chargeStatus` enum('succeeded','pending','failed','refunded','partially_refunded') NOT NULL DEFAULT 'succeeded',
	`amountRefunded` bigint NOT NULL DEFAULT 0,
	`courseId` bigint,
	`learnerId` bigint,
	`learnerEmail` varchar(256),
	`isGroupRegistration` boolean NOT NULL DEFAULT false,
	`groupSize` bigint NOT NULL DEFAULT 1,
	`chargedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `teachific_pay_charges_id` PRIMARY KEY(`id`),
	CONSTRAINT `teachific_pay_charges_stripeChargeId_unique` UNIQUE(`stripeChargeId`)
);
--> statement-breakpoint
CREATE TABLE `teachific_pay_disputes` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`orgId` bigint NOT NULL,
	`stripeDisputeId` varchar(128) NOT NULL,
	`stripeChargeId` varchar(128) NOT NULL,
	`stripePaymentIntentId` varchar(128),
	`amount` bigint NOT NULL,
	`currency` varchar(8) NOT NULL DEFAULT 'usd',
	`status` enum('warning_needs_response','warning_under_review','warning_closed','needs_response','under_review','charge_refunded','won','lost') NOT NULL DEFAULT 'needs_response',
	`reason` varchar(128),
	`evidenceDueBy` bigint,
	`evidenceSubmitted` boolean NOT NULL DEFAULT false,
	`courseId` bigint,
	`learnerId` bigint,
	`learnerEmail` varchar(256),
	`accessRevoked` boolean NOT NULL DEFAULT false,
	`adminNotes` text,
	`escalated` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `teachific_pay_disputes_id` PRIMARY KEY(`id`),
	CONSTRAINT `teachific_pay_disputes_stripeDisputeId_unique` UNIQUE(`stripeDisputeId`)
);
--> statement-breakpoint
CREATE TABLE `thinkific_integrations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`subdomain` varchar(255) NOT NULL,
	`api_key` varchar(512) NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'connected',
	`last_sync_at` timestamp,
	`last_sync_stats` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `thinkific_integrations_id` PRIMARY KEY(`id`),
	CONSTRAINT `thinkific_integrations_org_id_unique` UNIQUE(`org_id`)
);
--> statement-breakpoint
CREATE TABLE `user_active_org` (
	`userId` int NOT NULL,
	`orgId` int NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user_active_org_userId` PRIMARY KEY(`userId`)
);
--> statement-breakpoint
CREATE TABLE `user_activity_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`event_type` varchar(64) NOT NULL,
	`description` varchar(512) NOT NULL,
	`path` varchar(512),
	`ip_address` varchar(64),
	`user_agent` text,
	`metadata` json,
	`course_id` int,
	`lesson_id` int,
	`content_title` varchar(512),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `user_activity_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_email_aliases` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`email` varchar(255) NOT NULL,
	`label` varchar(100),
	`source` enum('admin_added','account_merge') NOT NULL DEFAULT 'admin_added',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `user_email_aliases_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_interests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`interest_id` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `user_interests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_login_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`ip_address` varchar(64),
	`user_agent` text,
	`country` varchar(64),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `user_login_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_page_view_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int,
	`session_id` varchar(64),
	`path` varchar(512) NOT NULL,
	`referrer` varchar(512),
	`ip_address` varchar(64),
	`duration_ms` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `user_page_view_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_roles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`user_role_type` enum('diy_user','platform_admin','accreditation_manager','education_manager','education_admin','education_student','platform_owner','platform_moderator','instructor','team_admin','affiliate') NOT NULL,
	`grantedByLabId` int,
	`assignedByUserId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `user_roles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`openId` varchar(64) NOT NULL,
	`name` text,
	`email` varchar(320),
	`loginMethod` varchar(64),
	`role` enum('site_owner','site_admin','org_super_admin','org_admin','instructor','affiliate','member','user') NOT NULL DEFAULT 'member',
	`passwordHash` varchar(255),
	`emailVerified` boolean NOT NULL DEFAULT false,
	`emailVerificationToken` varchar(128),
	`emailVerificationExpiry` timestamp,
	`resetToken` varchar(128),
	`resetTokenExpiry` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`lastSignedIn` timestamp NOT NULL DEFAULT (now()),
	`quizCreatorAccess` enum('none','web','desktop','bundle') NOT NULL DEFAULT 'none',
	`quizCreatorTrialEndsAt` timestamp,
	`studioAccess` enum('none','web','desktop','bundle') NOT NULL DEFAULT 'none',
	`studioTrialEndsAt` timestamp,
	`creatorAccess` enum('none','web','desktop','bundle') NOT NULL DEFAULT 'none',
	`creatorTrialEndsAt` timestamp,
	`unsubscribeToken` varchar(128),
	`displayName` varchar(255),
	`firstName` varchar(128),
	`lastName` varchar(128),
	`avatarUrl` text,
	`bio` text,
	`specialty` varchar(200),
	`credentials` varchar(200),
	`location` varchar(255),
	`website` varchar(500),
	`timezone` varchar(64),
	`isDemo` boolean NOT NULL DEFAULT false,
	`isPremium` boolean NOT NULL DEFAULT false,
	`accessToken` varchar(128),
	`notificationPrefs` text,
	`interestPrefs` text,
	`isPending` boolean NOT NULL DEFAULT false,
	`unsubscribedAt` timestamp,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_openId_unique` UNIQUE(`openId`)
);
--> statement-breakpoint
CREATE TABLE `video_clips` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`mediaItemId` int NOT NULL,
	`label` varchar(255) NOT NULL DEFAULT 'Clip',
	`startSec` float NOT NULL DEFAULT 0,
	`endSec` float NOT NULL DEFAULT 0,
	`videoUrl` text,
	`videoKey` text,
	`captionsUrl` text,
	`captionsBaked` boolean NOT NULL DEFAULT false,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `video_clips_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `webinar_funnel_steps` (
	`id` int AUTO_INCREMENT NOT NULL,
	`webinarId` int NOT NULL,
	`stepOrder` int DEFAULT 0,
	`stepType` enum('registration','confirmation','reminder','watch','offer','thankyou') NOT NULL,
	`title` varchar(255),
	`pageBlocksJson` json,
	`emailSubject` varchar(255),
	`emailBody` text,
	`triggerType` enum('immediate','delay','scheduled') DEFAULT 'immediate',
	`triggerDelayMinutes` int DEFAULT 0,
	`isActive` boolean DEFAULT true,
	CONSTRAINT `webinar_funnel_steps_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `webinar_registrations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`webinarId` int NOT NULL,
	`orgId` int NOT NULL,
	`firstName` varchar(128),
	`lastName` varchar(128),
	`email` varchar(320) NOT NULL,
	`phone` varchar(32),
	`customFields` json,
	`registeredAt` timestamp NOT NULL DEFAULT (now()),
	`attended` boolean DEFAULT false,
	`watchedSeconds` int DEFAULT 0,
	`completedAt` timestamp,
	`convertedAt` timestamp,
	`ipAddress` varchar(45),
	CONSTRAINT `webinar_registrations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `webinar_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`webinarId` int NOT NULL,
	`registrationId` int,
	`sessionToken` varchar(128) NOT NULL,
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`lastHeartbeatAt` timestamp DEFAULT (now()),
	`endedAt` timestamp,
	`watchedSeconds` int DEFAULT 0,
	`peakViewerCount` int DEFAULT 0,
	`ipAddress` varchar(45),
	`userAgent` text,
	CONSTRAINT `webinar_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `webinar_sessions_sessionToken_unique` UNIQUE(`sessionToken`)
);
--> statement-breakpoint
CREATE TABLE `webinars` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` text,
	`type` enum('live','evergreen') NOT NULL DEFAULT 'evergreen',
	`videoSource` enum('upload','youtube','vimeo','zoom','teams','embed') DEFAULT 'youtube',
	`videoUrl` text,
	`videoFileUrl` text,
	`videoFileKey` text,
	`meetingUrl` text,
	`meetingId` varchar(128),
	`scheduledAt` timestamp,
	`durationMinutes` int DEFAULT 60,
	`timezone` varchar(64) DEFAULT 'America/New_York',
	`replayDelayMinutes` int DEFAULT 0,
	`aiViewersEnabled` boolean DEFAULT false,
	`aiViewersMin` int DEFAULT 50,
	`aiViewersMax` int DEFAULT 300,
	`aiViewersPeakAt` int DEFAULT 30,
	`salesPageBlocksJson` json,
	`thumbnailUrl` text,
	`requireRegistration` boolean DEFAULT true,
	`registrationFormFields` json,
	`postWebinarAction` enum('product','url','thankyou','none') DEFAULT 'none',
	`postWebinarProductId` int,
	`postWebinarUrl` text,
	`postWebinarMessage` text,
	`postWebinarDelaySeconds` int DEFAULT 0,
	`linked_course_id` int,
	`price` decimal(10,2) DEFAULT '0',
	`currency` varchar(8) DEFAULT 'usd',
	`pricing_type` enum('free','one_time','subscription') DEFAULT 'free',
	`stripe_price_id` varchar(255),
	`stripe_product_id` varchar(255),
	`stripe_payment_link_url` varchar(2048),
	`isPublished` boolean DEFAULT false,
	`purchase_terms_agreement` varchar(2048),
	`purchase_terms_link1_label` varchar(255),
	`purchase_terms_link1_url` varchar(1024),
	`purchase_terms_link2_label` varchar(255),
	`purchase_terms_link2_url` varchar(1024),
	`enrollment_closed` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `webinars_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `workshop_enrollments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workshop_id` int NOT NULL,
	`instance_id` int NOT NULL,
	`user_id` int NOT NULL,
	`stripe_payment_intent_id` varchar(255),
	`stripe_session_id` varchar(255),
	`amount_paid` int NOT NULL DEFAULT 0,
	`currency` varchar(8) NOT NULL DEFAULT 'usd',
	`status` enum('active','cancelled','refunded') NOT NULL DEFAULT 'active',
	`access_granted_at` timestamp NOT NULL DEFAULT (now()),
	`access_expires_at` timestamp,
	`attended` boolean NOT NULL DEFAULT false,
	`attended_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `workshop_enrollments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `workshop_instances` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workshop_id` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`start_date` timestamp NOT NULL,
	`end_date` timestamp,
	`timezone` varchar(64) NOT NULL DEFAULT 'America/New_York',
	`duration_minutes` int NOT NULL DEFAULT 480,
	`location_type` enum('in_person','virtual','hybrid') NOT NULL DEFAULT 'in_person',
	`venue_name` varchar(255),
	`venue_address` text,
	`venue_city` varchar(100),
	`venue_state` varchar(100),
	`venue_country` varchar(100),
	`meeting_url` text,
	`capacity` int,
	`enrolled_count` int NOT NULL DEFAULT 0,
	`price` decimal(10,2),
	`compare_at_price` decimal(10,2),
	`stripe_price_id` varchar(255),
	`enrollment_close_date` timestamp,
	`available_for_purchase` boolean NOT NULL DEFAULT false,
	`sales_close_date` timestamp,
	`sales_open_date` timestamp,
	`status` enum('draft','published','cancelled','completed') NOT NULL DEFAULT 'draft',
	`stripe_product_id` varchar(255),
	`instance_content` longtext,
	`landing_blocks` longtext,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `workshop_instances_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `workshop_pricing_options` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workshop_id` int NOT NULL,
	`label` varchar(255) NOT NULL,
	`sublabel` varchar(500),
	`pricing_type` enum('one_time','free') NOT NULL DEFAULT 'one_time',
	`price` decimal(10,2) NOT NULL DEFAULT '0',
	`compare_at_price` decimal(10,2),
	`stripe_price_id` varchar(255),
	`cta_label` varchar(100),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `workshop_pricing_options_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `workshop_registrations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workshop_id` int NOT NULL,
	`user_id` int,
	`first_name` varchar(100),
	`last_name` varchar(100),
	`email` varchar(255) NOT NULL,
	`phone` varchar(50),
	`status` varchar(20) NOT NULL DEFAULT 'registered',
	`amount_paid` decimal(10,2) DEFAULT '0.00',
	`currency` varchar(10) DEFAULT 'usd',
	`stripe_session_id` varchar(255),
	`stripe_payment_intent_id` varchar(255),
	`check_in_at` timestamp,
	`notes` text,
	`registered_at` timestamp NOT NULL DEFAULT (now()),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `workshop_registrations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `workshop_resources` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workshop_id` int NOT NULL,
	`instance_id` int,
	`title` varchar(255) NOT NULL,
	`description` text,
	`card_image_url` text,
	`action_type` enum('link','download') NOT NULL DEFAULT 'link',
	`link_url` text,
	`file_url` text,
	`file_key` varchar(512),
	`file_name` varchar(512),
	`status` enum('draft','published') NOT NULL DEFAULT 'published',
	`position` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `workshop_resources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `workshop_waitlist_entries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workshop_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`email` varchar(255) NOT NULL,
	`phone` varchar(50),
	`message` text,
	`created_at` bigint NOT NULL,
	CONSTRAINT `workshop_waitlist_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `workshops` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` text,
	`short_description` varchar(500),
	`cover_image_url` varchar(1024),
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`format` varchar(20) NOT NULL DEFAULT 'in_person',
	`location` varchar(255),
	`virtual_url` varchar(1024),
	`start_date` timestamp,
	`end_date` timestamp,
	`timezone` varchar(100) DEFAULT 'UTC',
	`max_attendees` int,
	`price` decimal(10,2) NOT NULL DEFAULT '0.00',
	`compare_at_price` decimal(10,2),
	`currency` varchar(10) NOT NULL DEFAULT 'usd',
	`is_free` boolean NOT NULL DEFAULT false,
	`stripe_product_id` varchar(255),
	`stripe_price_id` varchar(255),
	`checkout_slug` varchar(255),
	`landing_page_blocks` json,
	`checkout_page_blocks` json,
	`thank_you_page_blocks` json,
	`instructor_name` varchar(255),
	`instructor_bio` text,
	`instructor_image_url` varchar(1024),
	`tags` json,
	`purchase_terms_agreement` varchar(2048),
	`purchase_terms_link1_label` varchar(255),
	`purchase_terms_link1_url` varchar(1024),
	`purchase_terms_link2_label` varchar(255),
	`purchase_terms_link2_url` varchar(1024),
	`enrollment_closed` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `workshops_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `zapier_webhook_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`webhook_id` int NOT NULL,
	`org_id` int NOT NULL,
	`event_type` varchar(100) NOT NULL,
	`payload` text,
	`response_status` int,
	`response_body` text,
	`success` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `zapier_webhook_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `zapier_webhooks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`webhook_url` text NOT NULL,
	`secret` varchar(128),
	`event_type` varchar(100) NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`last_triggered_at` timestamp,
	`last_status` varchar(20),
	`trigger_count` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `zapier_webhooks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course360_payment_app_subscriptions` (
	`id` varchar(36) NOT NULL,
	`account_id` varchar(64) NOT NULL,
	`livemode` boolean NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`product` varchar(32) NOT NULL,
	`tier` varchar(16) NOT NULL,
	`subscription_id` varchar(255) NOT NULL,
	`customer_id` varchar(255) NOT NULL,
	`reservation_id` varchar(36) NOT NULL,
	`session_id` varchar(255) NOT NULL,
	`raw_status` varchar(32) NOT NULL,
	`current_period_start` timestamp,
	`current_period_end` timestamp,
	`trial_start` timestamp,
	`trial_end` timestamp,
	`cancel_at_period_end` boolean NOT NULL DEFAULT false,
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_payment_app_subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_app_subscription_uq` UNIQUE(`account_id`,`livemode`,`subscription_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_payment_checkouts` (
	`id` varchar(36) NOT NULL,
	`slot_id` varchar(64) NOT NULL,
	`account_id` varchar(64) NOT NULL,
	`livemode` boolean NOT NULL,
	`org_id` int,
	`user_id` int,
	`product` varchar(32) NOT NULL,
	`selection` varchar(32) NOT NULL,
	`billing_interval` varchar(16) NOT NULL,
	`fingerprint` varchar(64) NOT NULL,
	`spec` longtext NOT NULL,
	`previous_subscription_id` varchar(255),
	`customer_id` varchar(255),
	`session_id` varchar(255),
	`subscription_id` varchar(255),
	`session_url` longtext,
	`state` varchar(24) NOT NULL DEFAULT 'reserved',
	`trial` boolean NOT NULL DEFAULT false,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	CONSTRAINT `course360_payment_checkouts_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_checkout_session_uq` UNIQUE(`account_id`,`livemode`,`session_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_payment_inbox` (
	`id` varchar(64) NOT NULL,
	`account_id` varchar(64) NOT NULL,
	`livemode` boolean NOT NULL,
	`endpoint` varchar(64) NOT NULL,
	`event_id` varchar(255) NOT NULL,
	`event_type` varchar(255) NOT NULL,
	`object_id` varchar(255),
	`org_id` int,
	`payload` longtext NOT NULL,
	`payload_hash` varchar(64) NOT NULL,
	`state` varchar(24) NOT NULL DEFAULT 'pending',
	`claim_token` varchar(36),
	`lease_until` timestamp,
	`attempts` int NOT NULL DEFAULT 0,
	`last_error` longtext,
	`received_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	CONSTRAINT `course360_payment_inbox_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_inbox_event_uq` UNIQUE(`endpoint`,`account_id`,`livemode`,`event_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_payment_locks` (
	`id` varchar(64) NOT NULL,
	`revision` int NOT NULL DEFAULT 0,
	CONSTRAINT `course360_payment_locks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course360_payment_manual_grants` (
	`id` varchar(36) NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`product` varchar(32) NOT NULL,
	`tier` varchar(16) NOT NULL,
	`actor_id` int NOT NULL,
	`source` varchar(255) NOT NULL,
	`reason` longtext NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`expires_at` timestamp,
	`revoked_at` timestamp,
	CONSTRAINT `course360_payment_manual_grants_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course360_payment_owner_claims` (
	`id` varchar(36) NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`session_id` varchar(255) NOT NULL,
	`subscription_id` varchar(255) NOT NULL,
	`state` varchar(24) NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`claimed_at` timestamp,
	CONSTRAINT `course360_payment_owner_claims_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_owner_session_uq` UNIQUE(`session_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_payment_slots` (
	`id` varchar(64) NOT NULL,
	`reservation_id` varchar(36),
	`revision` int NOT NULL DEFAULT 0,
	CONSTRAINT `course360_payment_slots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course360_payment_trial_history` (
	`id` varchar(64) NOT NULL,
	`org_id` int,
	`user_id` int,
	`product` varchar(32) NOT NULL,
	`reservation_id` varchar(36) NOT NULL,
	`claimed_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_payment_trial_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course360_auth_events` (
	`id` varchar(36) NOT NULL,
	`user_id` int,
	`method` varchar(40) NOT NULL,
	`outcome` varchar(24) NOT NULL,
	`reason` varchar(40) NOT NULL,
	`identity_hash` varchar(64),
	`ip_hash` varchar(64) NOT NULL,
	`user_agent` varchar(255),
	`created_at` datetime(3) NOT NULL,
	`retain_until` datetime(3) NOT NULL,
	CONSTRAINT `course360_auth_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course360_auth_limits` (
	`bucket` varchar(64) NOT NULL,
	`count` int NOT NULL DEFAULT 0,
	`expires_at` datetime(3) NOT NULL,
	CONSTRAINT `course360_auth_limits_bucket` PRIMARY KEY(`bucket`)
);
--> statement-breakpoint
CREATE TABLE `course360_auth_sessions` (
	`token_hash` varchar(64) NOT NULL,
	`user_id` int NOT NULL,
	`revision` int NOT NULL,
	`credential_tag` varchar(64) NOT NULL,
	`actor_user_id` int,
	`actor_revision` int,
	`actor_credential_tag` varchar(64),
	`created_at` datetime(3) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`revoked_at` datetime(3),
	CONSTRAINT `course360_auth_sessions_token_hash` PRIMARY KEY(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `course360_auth_state` (
	`user_id` int NOT NULL,
	`revision` int NOT NULL DEFAULT 0,
	`revoked_before` datetime(3),
	`mailbox_pending` boolean NOT NULL DEFAULT false,
	CONSTRAINT `course360_auth_state_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_auth_tokens` (
	`token_hash` varchar(64) NOT NULL,
	`user_id` int NOT NULL,
	`purpose` enum('verify_email','magic_login','reset_password','setup_password') NOT NULL,
	`revision` int NOT NULL,
	`credential_tag` varchar(64) NOT NULL,
	`email` varchar(320) NOT NULL,
	`redirect_to` varchar(512),
	`created_at` datetime(3) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`used_at` datetime(3),
	`revoked_at` datetime(3),
	CONSTRAINT `course360_auth_tokens_token_hash` PRIMARY KEY(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `course360_guest_download_counters` (
	`id` varchar(80) NOT NULL,
	`purchase_id` varchar(64) NOT NULL,
	`product_id` int NOT NULL,
	`count` int NOT NULL DEFAULT 0,
	CONSTRAINT `course360_guest_download_counters_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_guest_download_purchase_product_uq` UNIQUE(`purchase_id`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_guest_identity_locks` (
	`id` varchar(64) NOT NULL,
	CONSTRAINT `course360_guest_identity_locks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `course360_guest_jobs` (
	`id` varchar(80) NOT NULL,
	`purchase_id` varchar(64) NOT NULL,
	`kind` varchar(16) NOT NULL,
	`state` varchar(16) NOT NULL,
	`claim_token` varchar(64),
	`lease_until` timestamp,
	`attempts` int NOT NULL DEFAULT 0,
	`next_attempt_at` timestamp NOT NULL,
	`last_error` varchar(64),
	`created_at` timestamp NOT NULL,
	`completed_at` timestamp,
	CONSTRAINT `course360_guest_jobs_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_guest_job_purchase_kind_uq` UNIQUE(`purchase_id`,`kind`)
);
--> statement-breakpoint
CREATE TABLE `course360_guest_proofs` (
	`token_hash` varchar(64) NOT NULL,
	`purchase_id` varchar(64) NOT NULL,
	`recipient_hash` varchar(64) NOT NULL,
	`spec_hash` varchar(64) NOT NULL,
	`purpose` varchar(32) NOT NULL,
	`created_at` timestamp NOT NULL,
	`expires_at` timestamp NOT NULL,
	`used_at` timestamp,
	CONSTRAINT `course360_guest_proofs_token_hash` PRIMARY KEY(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `course360_guest_purchases` (
	`id` varchar(64) NOT NULL,
	`org_id` int NOT NULL,
	`recipient_email` varchar(320) NOT NULL,
	`recipient_name` varchar(255) NOT NULL,
	`gateway` varchar(32) NOT NULL,
	`account_id` varchar(255) NOT NULL,
	`endpoint_id` varchar(64),
	`livemode` int NOT NULL,
	`content_type` varchar(32) NOT NULL,
	`content_id` int NOT NULL,
	`content_slug` varchar(255) NOT NULL,
	`spec` text NOT NULL,
	`spec_hash` varchar(64) NOT NULL,
	`amount_minor` int NOT NULL,
	`currency` varchar(8) NOT NULL,
	`session_id` varchar(255),
	`session_url` text,
	`payment_intent_id` varchar(255),
	`state` varchar(32) NOT NULL,
	`accepted_user_id` int,
	`created_at` timestamp NOT NULL,
	`checkout_expires_at` timestamp NOT NULL,
	`claim_expires_at` timestamp NOT NULL,
	`paid_at` timestamp,
	`accepted_at` timestamp,
	`fulfilled_at` timestamp,
	CONSTRAINT `course360_guest_purchases_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_guest_account_session_uq` UNIQUE(`account_id`,`livemode`,`session_id`)
);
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
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`expires_at` timestamp NOT NULL,
	`completed_at` timestamp,
	CONSTRAINT `course360_digital_bundle_reservations_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_digital_bundle_session_uq` UNIQUE(`account_id`,`livemode`,`stripe_session_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_digital_bundle_slots` (
	`id` varchar(64) NOT NULL,
	`org_id` int NOT NULL,
	`user_id` int NOT NULL,
	`bundle_id` int NOT NULL,
	`reservation_id` varchar(64),
	CONSTRAINT `course360_digital_bundle_slots_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_digital_bundle_slot_uq` UNIQUE(`org_id`,`user_id`,`bundle_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_continuation_school_inbox` (
	`id` varchar(64) NOT NULL,
	`org_id` int NOT NULL,
	`endpoint_id` varchar(64) NOT NULL,
	`account_id` varchar(255) NOT NULL,
	`livemode` int NOT NULL,
	`event_id` varchar(255) NOT NULL,
	`payload_hash` varchar(64) NOT NULL,
	`event_type` varchar(80) NOT NULL,
	`state` varchar(16) NOT NULL,
	`created_at` timestamp NOT NULL,
	`completed_at` timestamp,
	CONSTRAINT `course360_continuation_school_inbox_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_cont_school_event_uq` UNIQUE(`endpoint_id`,`account_id`,`livemode`,`event_id`)
);
--> statement-breakpoint
CREATE INDEX `analytics_package_idx` ON `analytics_events` (`packageId`);--> statement-breakpoint
CREATE INDEX `analytics_org_idx` ON `analytics_events` (`orgId`);--> statement-breakpoint
CREATE INDEX `analytics_event_type_idx` ON `analytics_events` (`eventType`);--> statement-breakpoint
CREATE INDEX `contact_activities_org_contact_created_idx` ON `contact_activities` (`org_id`,`contact_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `contact_audit_events_org_contact_created_idx` ON `contact_audit_events` (`org_id`,`contact_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `contact_consents_org_contact_idx` ON `contact_consents` (`org_id`,`contact_id`);--> statement-breakpoint
CREATE INDEX `contact_tag_assignments_org_contact_idx` ON `contact_tag_assignments` (`org_id`,`contact_id`);--> statement-breakpoint
CREATE INDEX `contacts_org_lifecycle_idx` ON `contacts` (`org_id`,`lifecycle_stage`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `contacts_org_user_idx` ON `contacts` (`org_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `content_availability_org_status_idx` ON `content_availability` (`org_id`,`status`);--> statement-breakpoint
CREATE INDEX `content_waitlist_org_product_idx` ON `content_waitlist_entries` (`org_id`,`product_type`,`product_id`);--> statement-breakpoint
CREATE INDEX `coupon_redemptions_coupon_idx` ON `coupon_redemptions` (`orgId`,`couponId`);--> statement-breakpoint
CREATE INDEX `course360_builder_template_org_idx` ON `course360_builder_template_ownership` (`org_id`,`template_kind`);--> statement-breakpoint
CREATE INDEX `course360_source_purchase_target_idx` ON `course360_entitlement_sources` (`purchase_id`,`target_id`);--> statement-breakpoint
CREATE INDEX `course360_source_target_idx` ON `course360_entitlement_sources` (`target_id`);--> statement-breakpoint
CREATE INDEX `course360_school_endpoint_org_idx` ON `course360_school_stripe_endpoints` (`org_id`);--> statement-breakpoint
CREATE INDEX `email_workflow_events_org_type_idx` ON `email_workflow_events` (`org_id`,`event_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `email_workflow_executions_org_status_idx` ON `email_workflow_executions` (`org_id`,`workflow_id`,`status`,`due_at`);--> statement-breakpoint
CREATE INDEX `email_workflow_executions_cron_task_idx` ON `email_workflow_executions` (`schedule_cron_task_uid`);--> statement-breakpoint
CREATE INDEX `email_workflow_steps_org_workflow_idx` ON `email_workflow_steps` (`org_id`,`workflow_id`);--> statement-breakpoint
CREATE INDEX `email_workflows_org_trigger_idx` ON `email_workflows` (`org_id`,`trigger_type`,`is_active`);--> statement-breakpoint
CREATE INDEX `embedded_snapshot_org` ON `embedded_checkout_snapshots` (`org_id`,`purchase_id`);--> statement-breakpoint
CREATE INDEX `groups_invite_token_idx` ON `groups` (`inviteToken`);--> statement-breakpoint
CREATE INDEX `lesson_templates_org_created_idx` ON `lesson_templates` (`orgId`,`created_at`);--> statement-breakpoint
CREATE INDEX `lms_course_internal_tags_org_tag` ON `lms_course_internal_tags` (`orgId`,`tag`);--> statement-breakpoint
CREATE INDEX `lms_inline_quiz_attempts_org_course_lesson_idx` ON `lms_inline_quiz_attempts` (`orgId`,`course_id`,`lesson_id`);--> statement-breakpoint
CREATE INDEX `lms_inline_quiz_attempts_enrollment_block_idx` ON `lms_inline_quiz_attempts` (`enrollment_id`,`quiz_block_id`);--> statement-breakpoint
CREATE INDEX `lms_inline_quiz_responses_org_attempt_idx` ON `lms_inline_quiz_responses` (`orgId`,`attempt_id`);--> statement-breakpoint
CREATE INDEX `member_activity_events_org_created_at_idx` ON `member_activity_events` (`orgId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `member_activity_events_org_user_created_at_idx` ON `member_activity_events` (`orgId`,`userId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `question_bank_lesson_flashcard_source_idx` ON `question_bank` (`org_id`,`source_lesson_id`,`source_block_id`,`source_card_index`);--> statement-breakpoint
CREATE INDEX `question_bank_items_lesson_source_idx` ON `question_bank_items` (`orgId`,`source_lesson_id`,`source_block_id`,`source_question_index`);--> statement-breakpoint
CREATE INDEX `question_bank_items_flashcard_source_idx` ON `question_bank_items` (`orgId`,`source_lesson_id`,`source_block_id`,`source_card_index`);--> statement-breakpoint
CREATE INDEX `question_bank_items_quiz_source_idx` ON `question_bank_items` (`orgId`,`source_quiz_question_id`);--> statement-breakpoint
CREATE INDEX `quiz_widget_launches_org_quiz_active_idx` ON `quiz_widget_launches` (`org_id`,`quiz_id`,`is_active`,`expires_at`);--> statement-breakpoint
CREATE INDEX `teach_game_participants_session_score_idx` ON `teach_game_participants` (`session_id`,`total_score`);--> statement-breakpoint
CREATE INDEX `teach_game_questions_game_sort_idx` ON `teach_game_questions` (`game_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `teach_game_sessions_org_status_idx` ON `teach_game_sessions` (`org_id`,`teach_game_session_status`);--> statement-breakpoint
CREATE INDEX `teach_game_sessions_game_idx` ON `teach_game_sessions` (`game_id`);--> statement-breakpoint
CREATE INDEX `teach_games_org_updated_idx` ON `teach_games` (`org_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `teach_games_org_status_idx` ON `teach_games` (`org_id`,`teach_game_status`);--> statement-breakpoint
CREATE INDEX `c360_app_school_idx` ON `course360_payment_app_subscriptions` (`org_id`,`user_id`,`product`);--> statement-breakpoint
CREATE INDEX `c360_checkout_slot_idx` ON `course360_payment_checkouts` (`slot_id`);--> statement-breakpoint
CREATE INDEX `c360_manual_school_idx` ON `course360_payment_manual_grants` (`org_id`,`user_id`,`product`);--> statement-breakpoint
CREATE INDEX `course360_auth_event_retention_idx` ON `course360_auth_events` (`retain_until`);--> statement-breakpoint
CREATE INDEX `course360_auth_session_user_idx` ON `course360_auth_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `course360_auth_token_user_idx` ON `course360_auth_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `c360_guest_job_retry_idx` ON `course360_guest_jobs` (`state`,`next_attempt_at`);--> statement-breakpoint
CREATE INDEX `c360_guest_proof_purchase_idx` ON `course360_guest_proofs` (`purchase_id`);--> statement-breakpoint
CREATE INDEX `c360_guest_school_state_idx` ON `course360_guest_purchases` (`org_id`,`state`);--> statement-breakpoint
CREATE INDEX `c360_digital_bundle_buyer_idx` ON `course360_digital_bundle_reservations` (`org_id`,`user_id`,`bundle_id`);--> statement-breakpoint
CREATE INDEX `c360_digital_bundle_coupon_idx` ON `course360_digital_bundle_reservations` (`org_id`,`coupon_id`);--> statement-breakpoint
CREATE TABLE `course360_groups` (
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
);
--> statement-breakpoint
CREATE TABLE `course360_group_courses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`org_id` int NOT NULL,
	`group_id` int NOT NULL,
	`course_id` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `course360_group_courses_id` PRIMARY KEY(`id`),
	CONSTRAINT `c360_group_courses_uq` UNIQUE(`group_id`,`course_id`)
);
--> statement-breakpoint
CREATE TABLE `course360_group_seats` (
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
);
--> statement-breakpoint
CREATE TABLE `course360_group_managers` (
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
);
--> statement-breakpoint
CREATE TABLE `course360_group_signup_settings` (
	`org_id` int NOT NULL,
	`enabled` boolean NOT NULL DEFAULT false,
	`auto_approve` boolean NOT NULL DEFAULT false,
	`course_ids` text,
	`max_seats` int NOT NULL DEFAULT 25,
	`headline` varchar(255),
	`description` longtext,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `course360_group_signup_settings_org_id` PRIMARY KEY(`org_id`)
);
