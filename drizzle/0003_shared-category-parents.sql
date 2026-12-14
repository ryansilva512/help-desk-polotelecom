CREATE TABLE `category_parent_links` (
	`id` char(36) character set ascii collate ascii_bin NOT NULL,
	`organization_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`category_id` char(36) character set ascii collate ascii_bin NOT NULL,
	`parent_id` char(36) character set ascii collate ascii_bin NOT NULL,
	CONSTRAINT `category_parent_links_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_category_parent_links` UNIQUE(`organization_id`,`category_id`,`parent_id`)
);
--> statement-breakpoint
ALTER TABLE `tickets` ADD `category_path` json;--> statement-breakpoint
ALTER TABLE `category_parent_links` ADD CONSTRAINT `fk_category_links_child_tenant` FOREIGN KEY (`organization_id`,`category_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `category_parent_links` ADD CONSTRAINT `fk_category_links_parent_tenant` FOREIGN KEY (`organization_id`,`parent_id`) REFERENCES `ticket_categories`(`organization_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_category_parent_links_parent` ON `category_parent_links` (`organization_id`,`parent_id`);