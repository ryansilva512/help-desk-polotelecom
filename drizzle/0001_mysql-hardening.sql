-- Recursos intencionalmente específicos do MySQL que o schema Drizzle não representa integralmente.
-- Este arquivo é versionado e aplicado por `drizzle-kit migrate`; nunca por `push`.

SET NAMES utf8mb4 COLLATE utf8mb4_0900_ai_ci;
--> statement-breakpoint
SET time_zone = '+00:00';
--> statement-breakpoint
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION,ONLY_FULL_GROUP_BY';
--> statement-breakpoint

ALTER TABLE `accounts` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `audit_logs` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `business_calendars` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `business_hours` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `category_sla_policies` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `client_sla_policies` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `client_units` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `clients` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `contacts` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `holidays` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `invitation_roles` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `invitations` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `member_roles` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `organization_members` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `organization_sla_defaults` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `organizations` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `permissions` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `priorities` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `role_permissions` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `roles` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `sessions` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `sla_instances` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `sla_pauses` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `sla_policies` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `sla_targets` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `team_members` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `teams` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `ticket_attachments` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `ticket_categories` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `ticket_comments` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `ticket_counters` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `ticket_events` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `ticket_followers` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `ticket_types` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `tickets` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `users` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint
ALTER TABLE `verifications` ENGINE = InnoDB, DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
--> statement-breakpoint

ALTER TABLE `sessions`
  ADD CONSTRAINT `fk_sessions_active_organization`
  FOREIGN KEY (`active_organization_id`) REFERENCES `organizations` (`id`)
  ON DELETE SET NULL ON UPDATE NO ACTION;
--> statement-breakpoint

ALTER TABLE `business_hours`
  ADD CONSTRAINT `chk_business_hours_weekday` CHECK (`weekday` BETWEEN 1 AND 7),
  ADD CONSTRAINT `chk_business_hours_interval` CHECK (`start_time` < `end_time`);
--> statement-breakpoint
ALTER TABLE `holidays`
  ADD CONSTRAINT `chk_holidays_partial_interval` CHECK (`all_day` = 1 OR (`start_time` IS NOT NULL AND `end_time` IS NOT NULL AND `start_time` < `end_time`));
--> statement-breakpoint

ALTER TABLE `tickets` ADD FULLTEXT INDEX `ft_tickets_subject_description` (`subject`, `description_text`);
--> statement-breakpoint
ALTER TABLE `clients` ADD FULLTEXT INDEX `ft_clients_names` (`legal_name`, `trade_name`);
--> statement-breakpoint
ALTER TABLE `contacts` ADD FULLTEXT INDEX `ft_contacts_name` (`name`);
--> statement-breakpoint

CREATE TRIGGER `trg_ticket_events_no_update`
BEFORE UPDATE ON `ticket_events`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ticket_events is append-only';
--> statement-breakpoint
CREATE TRIGGER `trg_ticket_events_no_delete`
BEFORE DELETE ON `ticket_events`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ticket_events is append-only';
--> statement-breakpoint
CREATE TRIGGER `trg_audit_logs_no_update`
BEFORE UPDATE ON `audit_logs`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';
--> statement-breakpoint
CREATE TRIGGER `trg_audit_logs_no_delete`
BEFORE DELETE ON `audit_logs`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';
