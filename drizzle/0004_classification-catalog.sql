CREATE TABLE `product_categories` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`group_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`category_id` char(36) character set ascii collate ascii_bin NOT NULL,
	CONSTRAINT `product_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_product_categories` UNIQUE(`organization_id`,`group_id`,`category_id`)
);
--> statement-breakpoint
ALTER TABLE `category_parent_links` DROP FOREIGN KEY `fk_category_links_child_tenant`;
--> statement-breakpoint
ALTER TABLE `category_parent_links` DROP INDEX `uq_category_parent_links`;--> statement-breakpoint
ALTER TABLE `category_parent_links` ADD `group_id` char(36) character set ascii collate ascii_bin;--> statement-breakpoint
UPDATE `category_parent_links` l INNER JOIN `ticket_categories` c ON c.`organization_id` = l.`organization_id` AND c.`id` = l.`category_id` SET l.`group_id` = c.`group_id`;--> statement-breakpoint
ALTER TABLE `category_parent_links` MODIFY `group_id` char(36) character set ascii collate ascii_bin NOT NULL;--> statement-breakpoint
ALTER TABLE `ticket_categories` ADD `catalog_kind` enum('CATEGORY','SUBCATEGORY');--> statement-breakpoint
ALTER TABLE `category_parent_links` ADD CONSTRAINT `uq_category_parent_links` UNIQUE(`organization_id`,`group_id`,`category_id`,`parent_id`);--> statement-breakpoint
ALTER TABLE `product_categories` ADD CONSTRAINT `fk_product_categories_group_tenant` FOREIGN KEY (`organization_id`,`group_id`) REFERENCES `category_groups`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_categories` ADD CONSTRAINT `fk_product_categories_category_tenant` FOREIGN KEY (`organization_id`,`category_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `category_parent_links` ADD CONSTRAINT `fk_category_links_group_tenant` FOREIGN KEY (`organization_id`,`group_id`) REFERENCES `category_groups`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `category_parent_links` ADD CONSTRAINT `fk_category_links_child_tenant` FOREIGN KEY (`organization_id`,`category_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
INSERT INTO `product_categories` (`id`, `organization_id`, `group_id`, `category_id`)
SELECT UUID(), c.`organization_id`, c.`group_id`, c.`id` FROM `ticket_categories` c WHERE c.`group_id` IS NOT NULL AND c.`parent_id` IS NULL;
--> statement-breakpoint
INSERT INTO `category_parent_links` (`id`, `organization_id`, `group_id`, `category_id`, `parent_id`)
SELECT UUID(), c.`organization_id`, c.`group_id`, c.`id`, c.`parent_id` FROM `ticket_categories` c
WHERE c.`group_id` IS NOT NULL AND c.`parent_id` IS NOT NULL
AND NOT EXISTS (SELECT 1 FROM `category_parent_links` l WHERE l.`organization_id` = c.`organization_id` AND l.`group_id` = c.`group_id` AND l.`category_id` = c.`id` AND l.`parent_id` = c.`parent_id`);
--> statement-breakpoint
WITH RECURSIVE category_paths AS (
  SELECT c.`id`, c.`organization_id`, c.`group_id`, JSON_ARRAY(c.`id`) AS ids, JSON_ARRAY(c.`name`) AS names
  FROM `ticket_categories` c WHERE c.`parent_id` IS NULL
  UNION ALL
  SELECT c.`id`, c.`organization_id`, c.`group_id`, JSON_ARRAY_APPEND(p.ids, '$', c.`id`), JSON_ARRAY_APPEND(p.names, '$', c.`name`)
  FROM `ticket_categories` c INNER JOIN category_paths p ON p.`id` = c.`parent_id` AND p.`organization_id` = c.`organization_id` AND (p.`group_id` <=> c.`group_id`)
)
UPDATE `tickets` t INNER JOIN category_paths p ON p.`organization_id` = t.`organization_id` AND p.`id` = t.`category_id`
LEFT JOIN `category_groups` g ON g.`organization_id` = p.`organization_id` AND g.`id` = p.`group_id`
SET t.`category_path` = JSON_OBJECT('groupId', p.`group_id`, 'groupName', g.`name`, 'ids', p.ids, 'names', p.names), t.`updated_at` = t.`updated_at`
WHERE t.`category_path` IS NULL;
--> statement-breakpoint
UPDATE `ticket_categories` SET `catalog_kind` = IF(`parent_id` IS NULL, 'CATEGORY', 'SUBCATEGORY') WHERE `group_id` IS NOT NULL;
--> statement-breakpoint
UPDATE `ticket_categories` SET `parent_id` = NULL, `group_id` = NULL WHERE `catalog_kind` IS NOT NULL;
