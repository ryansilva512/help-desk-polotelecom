import { foreignKey, index, json, mysqlTable, text, varchar } from "drizzle-orm/mysql-core";
import { createdAt, uuid } from "./columns";
import { organizationMembers, organizations } from "./organizations";

export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    actorMemberId: uuid("actor_member_id"),
    action: varchar("action", { length: 120 }).notNull(),
    entityType: varchar("entity_type", { length: 100 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    previousValue: json("previous_value").$type<unknown>(),
    newValue: json("new_value").$type<unknown>(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    requestId: uuid("request_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({ name: "fk_audit_actor_tenant", columns: [table.organizationId, table.actorMemberId], foreignColumns: [organizationMembers.organizationId, organizationMembers.id] }).onDelete("restrict"),
    index("idx_audit_org_created").on(table.organizationId, table.createdAt, table.id),
    index("idx_audit_org_entity_created").on(table.organizationId, table.entityType, table.entityId, table.createdAt),
    index("idx_audit_org_actor_created").on(table.organizationId, table.actorMemberId, table.createdAt),
    index("idx_audit_request").on(table.requestId),
  ],
);
