import {
  boolean,
  foreignKey,
  index,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { users } from "./auth";
import { createdAt, updatedAt, utcDateTime, uuid } from "./columns";

export const organizations = mysqlTable(
  "organizations",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 180 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull().default("America/Manaus"),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    settings: json("settings").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("uq_organizations_slug").on(table.slug), index("idx_organizations_status").on(table.status)],
);

export const organizationMembers = mysqlTable(
  "organization_members",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: mysqlEnum("status", ["INVITED", "ACTIVE", "DISABLED"]).notNull().default("INVITED"),
    lastActiveAt: utcDateTime("last_active_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_members_org_user").on(table.organizationId, table.userId),
    uniqueIndex("uq_members_org_id").on(table.organizationId, table.id),
    index("idx_members_user_status").on(table.userId, table.status),
    index("idx_members_org_status").on(table.organizationId, table.status),
  ],
);

export const permissions = mysqlTable(
  "permissions",
  {
    id: uuid("id").primaryKey(),
    key: varchar("key", { length: 100 }).notNull(),
    description: varchar("description", { length: 255 }).notNull(),
    module: varchar("module", { length: 80 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("uq_permissions_key").on(table.key), index("idx_permissions_module").on(table.module)],
);

export const roles = mysqlTable(
  "roles",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    description: text("description"),
    isSystem: boolean("is_system").notNull().default(false),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_roles_org_slug").on(table.organizationId, table.slug),
    uniqueIndex("uq_roles_org_id").on(table.organizationId, table.id),
    index("idx_roles_org_status").on(table.organizationId, table.status),
  ],
);

export const memberRoles = mysqlTable(
  "member_roles",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    memberId: uuid("member_id").notNull(),
    roleId: uuid("role_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: "fk_member_roles_member_tenant",
      columns: [table.organizationId, table.memberId],
      foreignColumns: [organizationMembers.organizationId, organizationMembers.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "fk_member_roles_role_tenant",
      columns: [table.organizationId, table.roleId],
      foreignColumns: [roles.organizationId, roles.id],
    }).onDelete("cascade"),
    uniqueIndex("uq_member_roles_member_role").on(table.memberId, table.roleId),
    index("idx_member_roles_role").on(table.roleId, table.memberId),
  ],
);

export const rolePermissions = mysqlTable(
  "role_permissions",
  {
    id: uuid("id").primaryKey(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("uq_role_permissions_role_permission").on(table.roleId, table.permissionId),
    index("idx_role_permissions_permission").on(table.permissionId, table.roleId),
  ],
);

export const invitations = mysqlTable(
  "invitations",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    status: mysqlEnum("status", ["PENDING", "ACCEPTED", "EXPIRED", "REVOKED"]).notNull().default("PENDING"),
    invitedByMemberId: uuid("invited_by_member_id").notNull(),
    expiresAt: utcDateTime("expires_at").notNull(),
    acceptedAt: utcDateTime("accepted_at"),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: "fk_invitations_inviter_tenant",
      columns: [table.organizationId, table.invitedByMemberId],
      foreignColumns: [organizationMembers.organizationId, organizationMembers.id],
    }).onDelete("restrict"),
    uniqueIndex("uq_invitations_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_invitations_token_hash").on(table.tokenHash),
    index("idx_invitations_org_email_status").on(table.organizationId, table.email, table.status),
    index("idx_invitations_expires").on(table.status, table.expiresAt),
  ],
);

export const invitationRoles = mysqlTable(
  "invitation_roles",
  {
    organizationId: uuid("organization_id").notNull(),
    invitationId: uuid("invitation_id").notNull(),
    roleId: uuid("role_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: "fk_invitation_roles_invitation_tenant",
      columns: [table.organizationId, table.invitationId],
      foreignColumns: [invitations.organizationId, invitations.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "fk_invitation_roles_role_tenant",
      columns: [table.organizationId, table.roleId],
      foreignColumns: [roles.organizationId, roles.id],
    }).onDelete("cascade"),
    uniqueIndex("uq_invitation_roles").on(table.organizationId, table.invitationId, table.roleId),
  ],
);
