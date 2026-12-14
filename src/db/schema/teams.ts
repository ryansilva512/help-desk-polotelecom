import {
  foreignKey,
  index,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { createdAt, updatedAt, uuid } from "./columns";
import { organizationMembers, organizations } from "./organizations";

export const teams = mysqlTable(
  "teams",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 140 }).notNull(),
    description: text("description"),
    managerMemberId: uuid("manager_member_id"),
    serviceHours: json("service_hours").$type<Record<string, unknown>>(),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: "fk_teams_manager_tenant",
      columns: [table.organizationId, table.managerMemberId],
      foreignColumns: [organizationMembers.organizationId, organizationMembers.id],
    }).onDelete("restrict"),
    uniqueIndex("uq_teams_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_teams_org_name").on(table.organizationId, table.name),
    index("idx_teams_org_status_name").on(table.organizationId, table.status, table.name),
  ],
);

export const teamMembers = mysqlTable(
  "team_members",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    teamId: uuid("team_id").notNull(),
    memberId: uuid("member_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: "fk_team_members_team_tenant",
      columns: [table.organizationId, table.teamId],
      foreignColumns: [teams.organizationId, teams.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "fk_team_members_member_tenant",
      columns: [table.organizationId, table.memberId],
      foreignColumns: [organizationMembers.organizationId, organizationMembers.id],
    }).onDelete("cascade"),
    uniqueIndex("uq_team_members_org_team_member").on(table.organizationId, table.teamId, table.memberId),
    index("idx_team_members_org_member_team").on(table.organizationId, table.memberId, table.teamId),
  ],
);
