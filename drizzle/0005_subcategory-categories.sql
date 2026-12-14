CREATE TABLE `catalog_category_links` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`category_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`subcategory_id` char(36) character set ascii collate ascii_bin NOT NULL,
	CONSTRAINT `catalog_category_links_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_catalog_category_links` UNIQUE(`organization_id`,`category_id`,`subcategory_id`)
);
--> statement-breakpoint
ALTER TABLE `catalog_category_links` ADD CONSTRAINT `fk_catalog_links_category_tenant` FOREIGN KEY (`organization_id`,`category_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `catalog_category_links` ADD CONSTRAINT `fk_catalog_links_subcategory_tenant` FOREIGN KEY (`organization_id`,`subcategory_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO `catalog_category_links` (`id`, `organization_id`, `category_id`, `subcategory_id`)
WITH RECURSIVE classification_roots AS (
  SELECT `organization_id`, `group_id`, `category_id` FROM `product_categories`
  UNION
  SELECT `organization_id`, `group_id`, `id` FROM `ticket_categories` WHERE `catalog_kind` IS NULL AND `parent_id` IS NULL
), classification_edges AS (
  SELECT `organization_id`, `group_id`, `parent_id`, `category_id` AS child_id FROM `category_parent_links`
  UNION
  SELECT `organization_id`, `group_id`, `parent_id`, `id` FROM `ticket_categories` WHERE `parent_id` IS NOT NULL
), classification_paths AS (
  SELECT `organization_id`, `group_id`, `category_id` AS root_id, `category_id` AS child_id, JSON_ARRAY(`category_id`) AS path_ids FROM classification_roots
  UNION ALL
  SELECT p.`organization_id`, p.`group_id`, p.root_id, e.child_id, JSON_ARRAY_APPEND(p.path_ids, '$', e.child_id)
  FROM classification_paths p INNER JOIN classification_edges e ON e.`organization_id` = p.`organization_id` AND (e.`group_id` <=> p.`group_id`) AND e.`parent_id` = p.child_id
  WHERE JSON_CONTAINS(p.path_ids, JSON_QUOTE(e.child_id)) = 0
)
SELECT UUID(), p.`organization_id`, p.root_id, p.child_id
FROM (SELECT DISTINCT `organization_id`, root_id, child_id FROM classification_paths WHERE root_id <> child_id) p
INNER JOIN `ticket_categories` parent ON parent.`organization_id` = p.`organization_id` AND parent.`id` = p.root_id
INNER JOIN `ticket_categories` child ON child.`organization_id` = p.`organization_id` AND child.`id` = p.child_id
WHERE (parent.`catalog_kind` = 'CATEGORY' OR (parent.`catalog_kind` IS NULL AND parent.`parent_id` IS NULL))
AND (child.`catalog_kind` = 'SUBCATEGORY' OR (child.`catalog_kind` IS NULL AND child.`parent_id` IS NOT NULL));
