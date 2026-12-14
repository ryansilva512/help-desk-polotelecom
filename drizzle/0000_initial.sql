SET NAMES utf8mb4 COLLATE utf8mb4_0900_ai_ci;
--> statement-breakpoint
SET SESSION time_zone = '+00:00';
--> statement-breakpoint
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION,ONLY_FULL_GROUP_BY';
--> statement-breakpoint
ALTER DATABASE CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
--> statement-breakpoint
CREATE TABLE `ticket_attachments` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`ticket_id` char(36) character set ascii collate ascii_bin,
	`comment_id` char(36) character set ascii collate ascii_bin,
	`uploaded_by_member_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`original_name` varchar(255) NOT NULL,
	`storage_key` varchar(512) NOT NULL,
	`declared_mime` varchar(160) NOT NULL,
	`detected_mime` varchar(160),
	`size_bytes` bigint unsigned NOT NULL,
	`sha256` varchar(64),
	`status` enum('PENDING','SCANNING','READY','REJECTED','DELETED') NOT NULL DEFAULT 'PENDING',
	`visibility` enum('PUBLIC','INTERNAL') NOT NULL DEFAULT 'PUBLIC',
	`scan_result` json,
	`lock_token` char(36) character set ascii collate ascii_bin,
	`locked_until` datetime(3),
	`expires_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ticket_attachments_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_attachments_storage_key` UNIQUE(`storage_key`),
	CONSTRAINT `uq_attachments_org_id` UNIQUE(`organization_id`,`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`actor_member_id` char(36) character set ascii collate ascii_bin,
	`action` varchar(120) NOT NULL,
	`entity_type` varchar(100) NOT NULL,
	`entity_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`previous_value` json,
	`new_value` json,
	`ip_address` varchar(64),
	`user_agent` text,
	`request_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `accounts` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`account_id` varchar(255) NOT NULL,
	`provider_id` varchar(100) NOT NULL,
	`issuer` varchar(255) NOT NULL DEFAULT 'credential',
	`user_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` datetime(3),
	`refresh_token_expires_at` datetime(3),
	`scope` text,
	`password` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `accounts_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_accounts_issuer_account` UNIQUE(`issuer`,`account_id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`token` varchar(255) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`ip_address` varchar(64),
	`user_agent` text,
	`user_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`active_organization_id` char(36) character set ascii collate ascii_bin,
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_sessions_token` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(160) NOT NULL,
	`email` varchar(255) NOT NULL,
	`email_verified` boolean NOT NULL DEFAULT false,
	`image` text,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`must_change_password` boolean NOT NULL DEFAULT false,
	`last_login_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_users_email` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `verifications` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`identifier` varchar(255) NOT NULL,
	`value` varchar(512) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `verifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `client_units` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`client_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(160) NOT NULL,
	`code` varchar(60),
	`email` varchar(255),
	`phone_digits` varchar(20),
	`address` json,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `client_units_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_client_units_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_client_units_client_name` UNIQUE(`client_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `clients` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`legal_name` varchar(200) NOT NULL,
	`trade_name` varchar(200) NOT NULL,
	`document_type` enum('CPF','CNPJ','OTHER'),
	`document_normalized` varchar(32),
	`primary_email` varchar(255),
	`phone_digits` varchar(20),
	`address` json,
	`notes` text,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`disabled_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `clients_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_clients_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_clients_org_document` UNIQUE(`organization_id`,`document_normalized`)
);
--> statement-breakpoint
CREATE TABLE `contacts` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`client_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`unit_id` char(36) character set ascii collate ascii_bin,
	`portal_member_id` char(36) character set ascii collate ascii_bin,
	`name` varchar(180) NOT NULL,
	`cpf_normalized` varchar(11),
	`job_title` varchar(120),
	`email` varchar(255),
	`phone_digits` varchar(20),
	`whatsapp_digits` varchar(20),
	`notes` text,
	`can_open_tickets` boolean NOT NULL DEFAULT true,
	`can_view_client_tickets` boolean NOT NULL DEFAULT false,
	`can_receive_notifications` boolean NOT NULL DEFAULT true,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `contacts_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_contacts_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_contacts_portal_member` UNIQUE(`portal_member_id`)
);
--> statement-breakpoint
CREATE TABLE `invitation_roles` (
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`invitation_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`role_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `uq_invitation_roles` UNIQUE(`organization_id`,`invitation_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `invitations` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`email` varchar(255) NOT NULL,
	`token_hash` varchar(128) NOT NULL,
	`status` enum('PENDING','ACCEPTED','EXPIRED','REVOKED') NOT NULL DEFAULT 'PENDING',
	`invited_by_member_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`accepted_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `invitations_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_invitations_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_invitations_token_hash` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `member_roles` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`member_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`role_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `member_roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_member_roles_member_role` UNIQUE(`member_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `organization_members` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`user_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`status` enum('INVITED','ACTIVE','DISABLED') NOT NULL DEFAULT 'INVITED',
	`last_active_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `organization_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_members_org_user` UNIQUE(`organization_id`,`user_id`),
	CONSTRAINT `uq_members_org_id` UNIQUE(`organization_id`,`id`)
);
--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(180) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`timezone` varchar(64) NOT NULL DEFAULT 'America/Manaus',
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`settings` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `organizations_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_organizations_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `permissions` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`key` varchar(100) NOT NULL,
	`description` varchar(255) NOT NULL,
	`module` varchar(80) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_permissions_key` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`role_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`permission_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `role_permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_role_permissions_role_permission` UNIQUE(`role_id`,`permission_id`)
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`description` text,
	`is_system` boolean NOT NULL DEFAULT false,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_roles_org_slug` UNIQUE(`organization_id`,`slug`),
	CONSTRAINT `uq_roles_org_id` UNIQUE(`organization_id`,`id`)
);
--> statement-breakpoint
CREATE TABLE `business_calendars` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(140) NOT NULL,
	`timezone` varchar(64) NOT NULL DEFAULT 'America/Manaus',
	`is_24x7` boolean NOT NULL DEFAULT false,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_calendars_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_calendars_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_calendars_org_name` UNIQUE(`organization_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `business_hours` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`calendar_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`weekday` int NOT NULL,
	`start_time` time(0) NOT NULL,
	`end_time` time(0) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_hours_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_business_hours_interval` UNIQUE(`calendar_id`,`weekday`,`start_time`,`end_time`)
);
--> statement-breakpoint
CREATE TABLE `category_sla_policies` (
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`category_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`policy_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `uq_category_sla_policy` UNIQUE(`organization_id`,`category_id`)
);
--> statement-breakpoint
CREATE TABLE `client_sla_policies` (
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`client_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`policy_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `uq_client_sla_policy` UNIQUE(`organization_id`,`client_id`)
);
--> statement-breakpoint
CREATE TABLE `holidays` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`calendar_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`holiday_date` date NOT NULL,
	`name` varchar(160) NOT NULL,
	`all_day` boolean NOT NULL DEFAULT true,
	`start_time` time(0),
	`end_time` time(0),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `holidays_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_holidays_calendar_date_name` UNIQUE(`calendar_id`,`holiday_date`,`name`)
);
--> statement-breakpoint
CREATE TABLE `organization_sla_defaults` (
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`policy_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `organization_sla_defaults_organization_id` PRIMARY KEY(`organization_id`)
);
--> statement-breakpoint
CREATE TABLE `sla_instances` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`ticket_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`policy_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`calendar_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`metric` enum('FIRST_RESPONSE','RESOLUTION') NOT NULL,
	`state` enum('RUNNING','PAUSED','MET','BREACHED','CANCELLED') NOT NULL DEFAULT 'RUNNING',
	`target_minutes` int unsigned NOT NULL,
	`consumed_seconds` int unsigned NOT NULL DEFAULT 0,
	`remaining_seconds` int unsigned NOT NULL,
	`started_at` datetime(3) NOT NULL,
	`due_at` datetime(3) NOT NULL,
	`next_due_at` datetime(3) NOT NULL,
	`paused_at` datetime(3),
	`completed_at` datetime(3),
	`breached_at` datetime(3),
	`processing_state` enum('PENDING','CLAIMED','DONE','FAILED') NOT NULL DEFAULT 'PENDING',
	`next_process_at` datetime(3) NOT NULL,
	`lock_token` char(36) character set ascii collate ascii_bin,
	`locked_until` datetime(3),
	`attempt_count` int unsigned NOT NULL DEFAULT 0,
	`last_error` varchar(500),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sla_instances_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_sla_instances_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_sla_instances_ticket_metric` UNIQUE(`organization_id`,`ticket_id`,`metric`)
);
--> statement-breakpoint
CREATE TABLE `sla_pauses` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`sla_instance_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`reason` varchar(255) NOT NULL,
	`started_at` datetime(3) NOT NULL,
	`ended_at` datetime(3),
	`remaining_seconds_at_start` int unsigned NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sla_pauses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sla_policies` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`calendar_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(160) NOT NULL,
	`description` varchar(255),
	`pause_first_response_statuses` json NOT NULL,
	`pause_resolution_statuses` json NOT NULL,
	`warning_levels` json NOT NULL,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sla_policies_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_sla_policies_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_sla_policies_org_name` UNIQUE(`organization_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `sla_targets` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`policy_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`priority_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`type_id` char(36) character set ascii collate ascii_bin,
	`category_id` char(36) character set ascii collate ascii_bin,
	`first_response_minutes` int unsigned NOT NULL,
	`resolution_minutes` int unsigned NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sla_targets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `team_members` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`team_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`member_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `team_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_team_members_org_team_member` UNIQUE(`organization_id`,`team_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `teams` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(140) NOT NULL,
	`description` text,
	`manager_member_id` char(36) character set ascii collate ascii_bin,
	`service_hours` json,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `teams_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_teams_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_teams_org_name` UNIQUE(`organization_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `priorities` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(80) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`color` varchar(9) NOT NULL,
	`icon` varchar(80) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `priorities_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_priorities_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_priorities_org_slug` UNIQUE(`organization_id`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `ticket_categories` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`parent_id` char(36) character set ascii collate ascii_bin,
	`name` varchar(140) NOT NULL,
	`slug` varchar(140) NOT NULL,
	`description` text,
	`default_team_id` char(36) character set ascii collate ascii_bin,
	`default_assignee_id` char(36) character set ascii collate ascii_bin,
	`default_priority_id` char(36) character set ascii collate ascii_bin,
	`default_type_id` char(36) character set ascii collate ascii_bin,
	`sort_order` int NOT NULL DEFAULT 0,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`custom_fields` json NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ticket_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_categories_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_categories_org_parent_slug` UNIQUE(`organization_id`,`parent_id`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `ticket_comments` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`ticket_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`author_member_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`visibility` enum('PUBLIC','INTERNAL') NOT NULL,
	`content_json` json NOT NULL,
	`content_text` text NOT NULL,
	`edited_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ticket_comments_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_comments_org_id` UNIQUE(`organization_id`,`id`)
);
--> statement-breakpoint
CREATE TABLE `ticket_counters` (
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`last_value` bigint unsigned NOT NULL DEFAULT 0,
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ticket_counters_organization_id` PRIMARY KEY(`organization_id`)
);
--> statement-breakpoint
CREATE TABLE `ticket_events` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`ticket_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`actor_member_id` char(36) character set ascii collate ascii_bin,
	`comment_id` char(36) character set ascii collate ascii_bin,
	`type` varchar(100) NOT NULL,
	`description` text NOT NULL,
	`data` json,
	`previous_value` json,
	`new_value` json,
	`visibility` enum('PUBLIC','INTERNAL') NOT NULL DEFAULT 'PUBLIC',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ticket_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ticket_followers` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`ticket_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`contact_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`notify` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ticket_followers_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_followers_ticket_contact` UNIQUE(`ticket_id`,`contact_id`)
);
--> statement-breakpoint
CREATE TABLE `ticket_types` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`description` text,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ticket_types_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_ticket_types_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_ticket_types_org_slug` UNIQUE(`organization_id`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `tickets` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`sequence_number` bigint unsigned NOT NULL,
	`protocol` varchar(32) NOT NULL,
	`creation_key` char(36) character set ascii collate ascii_bin NOT NULL,
	`subject` varchar(255) NOT NULL,
	`description_json` json NOT NULL,
	`description_text` text NOT NULL,
	`client_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`unit_id` char(36) character set ascii collate ascii_bin,
	`requester_contact_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`category_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`type_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`priority_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`status` enum('NOVO','AGUARDANDO_TRIAGEM','A_FAZER','EM_ATENDIMENTO','AGUARDANDO_CLIENTE','AGUARDANDO_TERCEIRO','PAUSADO','AGENDADO','PENDENTE_APROVACAO','RESOLVIDO','ENCERRADO','CANCELADO') NOT NULL DEFAULT 'NOVO',
	`origin` enum('PORTAL','MANUAL','TELEFONE','WHATSAPP','EMAIL','API','CHAT','MONITORAMENTO','SISTEMA','IMPORTACAO') NOT NULL DEFAULT 'MANUAL',
	`impact` enum('INDIVIDUAL','PEQUENO_GRUPO','DEPARTAMENTO','EMPRESA','VARIOS_CLIENTES'),
	`urgency` enum('BAIXA','MEDIA','ALTA','IMEDIATA'),
	`team_id` char(36) character set ascii collate ascii_bin,
	`assignee_id` char(36) character set ascii collate ascii_bin,
	`external_channel` varchar(80),
	`external_id` varchar(160),
	`custom_field_values` json,
	`first_response_at` datetime(3),
	`service_started_at` datetime(3),
	`resolved_at` datetime(3),
	`closed_at` datetime(3),
	`cancelled_at` datetime(3),
	`pause_reason` text,
	`resolution_reason` varchar(160),
	`solution_json` json,
	`solution_text` text,
	`reopened_count` int NOT NULL DEFAULT 0,
	`created_by_member_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tickets_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_tickets_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_tickets_org_sequence` UNIQUE(`organization_id`,`sequence_number`),
	CONSTRAINT `uq_tickets_org_protocol` UNIQUE(`organization_id`,`protocol`),
	CONSTRAINT `uq_tickets_org_creation_key` UNIQUE(`organization_id`,`creation_key`)
);
--> statement-breakpoint
ALTER TABLE `ticket_attachments` ADD CONSTRAINT `fk_attachments_ticket_tenant` FOREIGN KEY (`organization_id`,`ticket_id`) REFERENCES `tickets`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_attachments` ADD CONSTRAINT `fk_attachments_comment_tenant` FOREIGN KEY (`organization_id`,`comment_id`) REFERENCES `ticket_comments`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_attachments` ADD CONSTRAINT `fk_attachments_uploader_tenant` FOREIGN KEY (`organization_id`,`uploaded_by_member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `fk_audit_actor_tenant` FOREIGN KEY (`organization_id`,`actor_member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `accounts` ADD CONSTRAINT `accounts_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `client_units` ADD CONSTRAINT `fk_client_units_client_tenant` FOREIGN KEY (`organization_id`,`client_id`) REFERENCES `clients`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clients` ADD CONSTRAINT `clients_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `contacts` ADD CONSTRAINT `fk_contacts_client_tenant` FOREIGN KEY (`organization_id`,`client_id`) REFERENCES `clients`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `contacts` ADD CONSTRAINT `fk_contacts_unit_tenant` FOREIGN KEY (`organization_id`,`unit_id`) REFERENCES `client_units`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `contacts` ADD CONSTRAINT `fk_contacts_member_tenant` FOREIGN KEY (`organization_id`,`portal_member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invitation_roles` ADD CONSTRAINT `fk_invitation_roles_invitation_tenant` FOREIGN KEY (`organization_id`,`invitation_id`) REFERENCES `invitations`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invitation_roles` ADD CONSTRAINT `fk_invitation_roles_role_tenant` FOREIGN KEY (`organization_id`,`role_id`) REFERENCES `roles`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invitations` ADD CONSTRAINT `invitations_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invitations` ADD CONSTRAINT `fk_invitations_inviter_tenant` FOREIGN KEY (`organization_id`,`invited_by_member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_roles` ADD CONSTRAINT `fk_member_roles_member_tenant` FOREIGN KEY (`organization_id`,`member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_roles` ADD CONSTRAINT `fk_member_roles_role_tenant` FOREIGN KEY (`organization_id`,`role_id`) REFERENCES `roles`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `organization_members` ADD CONSTRAINT `organization_members_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `organization_members` ADD CONSTRAINT `organization_members_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_id_permissions_id_fk` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `roles` ADD CONSTRAINT `roles_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `business_calendars` ADD CONSTRAINT `business_calendars_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `business_hours` ADD CONSTRAINT `fk_business_hours_calendar_tenant` FOREIGN KEY (`organization_id`,`calendar_id`) REFERENCES `business_calendars`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `category_sla_policies` ADD CONSTRAINT `fk_category_sla_category_tenant` FOREIGN KEY (`organization_id`,`category_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `category_sla_policies` ADD CONSTRAINT `fk_category_sla_policy_tenant` FOREIGN KEY (`organization_id`,`policy_id`) REFERENCES `sla_policies`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `client_sla_policies` ADD CONSTRAINT `fk_client_sla_client_tenant` FOREIGN KEY (`organization_id`,`client_id`) REFERENCES `clients`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `client_sla_policies` ADD CONSTRAINT `fk_client_sla_policy_tenant` FOREIGN KEY (`organization_id`,`policy_id`) REFERENCES `sla_policies`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `holidays` ADD CONSTRAINT `fk_holidays_calendar_tenant` FOREIGN KEY (`organization_id`,`calendar_id`) REFERENCES `business_calendars`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `organization_sla_defaults` ADD CONSTRAINT `fk_org_sla_default_policy` FOREIGN KEY (`organization_id`,`policy_id`) REFERENCES `sla_policies`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_instances` ADD CONSTRAINT `fk_sla_instances_ticket_tenant` FOREIGN KEY (`organization_id`,`ticket_id`) REFERENCES `tickets`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_instances` ADD CONSTRAINT `fk_sla_instances_policy_tenant` FOREIGN KEY (`organization_id`,`policy_id`) REFERENCES `sla_policies`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_instances` ADD CONSTRAINT `fk_sla_instances_calendar_tenant` FOREIGN KEY (`organization_id`,`calendar_id`) REFERENCES `business_calendars`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_pauses` ADD CONSTRAINT `fk_sla_pauses_instance_tenant` FOREIGN KEY (`organization_id`,`sla_instance_id`) REFERENCES `sla_instances`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_policies` ADD CONSTRAINT `sla_policies_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_policies` ADD CONSTRAINT `fk_sla_policies_calendar_tenant` FOREIGN KEY (`organization_id`,`calendar_id`) REFERENCES `business_calendars`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_targets` ADD CONSTRAINT `fk_sla_targets_policy_tenant` FOREIGN KEY (`organization_id`,`policy_id`) REFERENCES `sla_policies`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_targets` ADD CONSTRAINT `fk_sla_targets_priority_tenant` FOREIGN KEY (`organization_id`,`priority_id`) REFERENCES `priorities`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_targets` ADD CONSTRAINT `fk_sla_targets_type_tenant` FOREIGN KEY (`organization_id`,`type_id`) REFERENCES `ticket_types`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_targets` ADD CONSTRAINT `fk_sla_targets_category_tenant` FOREIGN KEY (`organization_id`,`category_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `team_members` ADD CONSTRAINT `fk_team_members_team_tenant` FOREIGN KEY (`organization_id`,`team_id`) REFERENCES `teams`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `team_members` ADD CONSTRAINT `fk_team_members_member_tenant` FOREIGN KEY (`organization_id`,`member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `teams` ADD CONSTRAINT `teams_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `teams` ADD CONSTRAINT `fk_teams_manager_tenant` FOREIGN KEY (`organization_id`,`manager_member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `priorities` ADD CONSTRAINT `priorities_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_categories` ADD CONSTRAINT `ticket_categories_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_categories` ADD CONSTRAINT `fk_categories_parent_tenant` FOREIGN KEY (`organization_id`,`parent_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_categories` ADD CONSTRAINT `fk_categories_team_tenant` FOREIGN KEY (`organization_id`,`default_team_id`) REFERENCES `teams`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_categories` ADD CONSTRAINT `fk_categories_assignee_tenant` FOREIGN KEY (`organization_id`,`default_assignee_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_categories` ADD CONSTRAINT `fk_categories_priority_tenant` FOREIGN KEY (`organization_id`,`default_priority_id`) REFERENCES `priorities`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_categories` ADD CONSTRAINT `fk_categories_type_tenant` FOREIGN KEY (`organization_id`,`default_type_id`) REFERENCES `ticket_types`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_comments` ADD CONSTRAINT `fk_comments_ticket_tenant` FOREIGN KEY (`organization_id`,`ticket_id`) REFERENCES `tickets`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_comments` ADD CONSTRAINT `fk_comments_author_tenant` FOREIGN KEY (`organization_id`,`author_member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_counters` ADD CONSTRAINT `ticket_counters_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_events` ADD CONSTRAINT `fk_events_ticket_tenant` FOREIGN KEY (`organization_id`,`ticket_id`) REFERENCES `tickets`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_events` ADD CONSTRAINT `fk_events_actor_tenant` FOREIGN KEY (`organization_id`,`actor_member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_events` ADD CONSTRAINT `fk_events_comment_tenant` FOREIGN KEY (`organization_id`,`comment_id`) REFERENCES `ticket_comments`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_followers` ADD CONSTRAINT `fk_followers_ticket_tenant` FOREIGN KEY (`organization_id`,`ticket_id`) REFERENCES `tickets`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_followers` ADD CONSTRAINT `fk_followers_contact_tenant` FOREIGN KEY (`organization_id`,`contact_id`) REFERENCES `contacts`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ticket_types` ADD CONSTRAINT `ticket_types_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_client_tenant` FOREIGN KEY (`organization_id`,`client_id`) REFERENCES `clients`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_unit_tenant` FOREIGN KEY (`organization_id`,`unit_id`) REFERENCES `client_units`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_requester_tenant` FOREIGN KEY (`organization_id`,`requester_contact_id`) REFERENCES `contacts`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_category_tenant` FOREIGN KEY (`organization_id`,`category_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_type_tenant` FOREIGN KEY (`organization_id`,`type_id`) REFERENCES `ticket_types`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_priority_tenant` FOREIGN KEY (`organization_id`,`priority_id`) REFERENCES `priorities`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_team_tenant` FOREIGN KEY (`organization_id`,`team_id`) REFERENCES `teams`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_assignee_tenant` FOREIGN KEY (`organization_id`,`assignee_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_creator_tenant` FOREIGN KEY (`organization_id`,`created_by_member_id`) REFERENCES `organization_members`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_attachments_org_ticket_status_created` ON `ticket_attachments` (`organization_id`,`ticket_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_attachments_scan_queue` ON `ticket_attachments` (`status`,`locked_until`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_attachments_expiry` ON `ticket_attachments` (`status`,`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_org_created` ON `audit_logs` (`organization_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_audit_org_entity_created` ON `audit_logs` (`organization_id`,`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_org_actor_created` ON `audit_logs` (`organization_id`,`actor_member_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_request` ON `audit_logs` (`request_id`);--> statement-breakpoint
CREATE INDEX `idx_accounts_user` ON `accounts` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_sessions_user_expires` ON `sessions` (`user_id`,`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_sessions_active_org` ON `sessions` (`active_organization_id`,`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_users_status` ON `users` (`status`);--> statement-breakpoint
CREATE INDEX `idx_verifications_identifier` ON `verifications` (`identifier`);--> statement-breakpoint
CREATE INDEX `idx_verifications_expires` ON `verifications` (`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_client_units_org_client_status` ON `client_units` (`organization_id`,`client_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_clients_org_status_name` ON `clients` (`organization_id`,`status`,`trade_name`);--> statement-breakpoint
CREATE INDEX `idx_clients_org_email` ON `clients` (`organization_id`,`primary_email`);--> statement-breakpoint
CREATE INDEX `idx_clients_org_phone` ON `clients` (`organization_id`,`phone_digits`);--> statement-breakpoint
CREATE INDEX `idx_contacts_org_client_status_name` ON `contacts` (`organization_id`,`client_id`,`status`,`name`);--> statement-breakpoint
CREATE INDEX `idx_contacts_org_email` ON `contacts` (`organization_id`,`email`);--> statement-breakpoint
CREATE INDEX `idx_contacts_org_phone` ON `contacts` (`organization_id`,`phone_digits`);--> statement-breakpoint
CREATE INDEX `idx_contacts_org_whatsapp` ON `contacts` (`organization_id`,`whatsapp_digits`);--> statement-breakpoint
CREATE INDEX `idx_invitations_org_email_status` ON `invitations` (`organization_id`,`email`,`status`);--> statement-breakpoint
CREATE INDEX `idx_invitations_expires` ON `invitations` (`status`,`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_member_roles_role` ON `member_roles` (`role_id`,`member_id`);--> statement-breakpoint
CREATE INDEX `idx_members_user_status` ON `organization_members` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_members_org_status` ON `organization_members` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_organizations_status` ON `organizations` (`status`);--> statement-breakpoint
CREATE INDEX `idx_permissions_module` ON `permissions` (`module`);--> statement-breakpoint
CREATE INDEX `idx_role_permissions_permission` ON `role_permissions` (`permission_id`,`role_id`);--> statement-breakpoint
CREATE INDEX `idx_roles_org_status` ON `roles` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_business_hours_calendar_weekday` ON `business_hours` (`calendar_id`,`weekday`);--> statement-breakpoint
CREATE INDEX `idx_holidays_calendar_date` ON `holidays` (`calendar_id`,`holiday_date`);--> statement-breakpoint
CREATE INDEX `idx_sla_worker` ON `sla_instances` (`processing_state`,`next_process_at`,`locked_until`,`organization_id`,`id`);--> statement-breakpoint
CREATE INDEX `idx_sla_org_state_due_ticket` ON `sla_instances` (`organization_id`,`state`,`next_due_at`,`ticket_id`);--> statement-breakpoint
CREATE INDEX `idx_sla_pauses_instance_started` ON `sla_pauses` (`sla_instance_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `idx_sla_policies_org_status` ON `sla_policies` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_sla_targets_policy_priority` ON `sla_targets` (`policy_id`,`priority_id`,`type_id`,`category_id`);--> statement-breakpoint
CREATE INDEX `idx_team_members_org_member_team` ON `team_members` (`organization_id`,`member_id`,`team_id`);--> statement-breakpoint
CREATE INDEX `idx_teams_org_status_name` ON `teams` (`organization_id`,`status`,`name`);--> statement-breakpoint
CREATE INDEX `idx_priorities_org_status_order` ON `priorities` (`organization_id`,`status`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_categories_org_parent_status_order` ON `ticket_categories` (`organization_id`,`parent_id`,`status`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_comments_org_ticket_visibility_created` ON `ticket_comments` (`organization_id`,`ticket_id`,`visibility`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_events_org_ticket_created` ON `ticket_events` (`organization_id`,`ticket_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_events_org_type_created` ON `ticket_events` (`organization_id`,`type`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_ticket_types_org_status_order` ON `ticket_types` (`organization_id`,`status`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_tickets_org_status_updated` ON `tickets` (`organization_id`,`status`,`updated_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_tickets_org_team_status_updated` ON `tickets` (`organization_id`,`team_id`,`status`,`updated_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_tickets_org_assignee_status_updated` ON `tickets` (`organization_id`,`assignee_id`,`status`,`updated_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_tickets_org_client_created` ON `tickets` (`organization_id`,`client_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_tickets_org_requester_created` ON `tickets` (`organization_id`,`requester_contact_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_tickets_org_category_status_created` ON `tickets` (`organization_id`,`category_id`,`status`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_tickets_org_priority_status_created` ON `tickets` (`organization_id`,`priority_id`,`status`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_tickets_org_origin_created` ON `tickets` (`organization_id`,`origin`,`created_at`,`id`);
