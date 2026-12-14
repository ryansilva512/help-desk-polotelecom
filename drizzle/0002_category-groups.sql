CREATE TABLE `category_groups` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`name` varchar(140) NOT NULL,
	`slug` varchar(140) NOT NULL,
	`status` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `category_groups_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_category_groups_org_id` UNIQUE(`organization_id`,`id`),
	CONSTRAINT `uq_category_groups_org_slug` UNIQUE(`organization_id`,`slug`)
);
--> statement-breakpoint
ALTER TABLE `ticket_categories` ADD `group_id` char(36) character set ascii collate ascii_bin;--> statement-breakpoint
ALTER TABLE `category_groups` ADD CONSTRAINT `category_groups_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_category_groups_org_status` ON `category_groups` (`organization_id`,`status`);--> statement-breakpoint
ALTER TABLE `ticket_categories` ADD CONSTRAINT `fk_categories_group_tenant` FOREIGN KEY (`organization_id`,`group_id`) REFERENCES `category_groups`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
INSERT INTO `category_groups` (`id`, `organization_id`, `name`, `slug`, `status`)
SELECT UUID(), `organization_id`, 'Geral', 'geral', 'ACTIVE'
FROM `ticket_categories`
GROUP BY `organization_id`;
--> statement-breakpoint
UPDATE `ticket_categories` c
INNER JOIN `category_groups` g ON g.`organization_id` = c.`organization_id` AND g.`slug` = 'geral'
SET c.`group_id` = g.`id`
WHERE c.`group_id` IS NULL;
