import {
  bigint,
  boolean,
  foreignKey,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { clientUnits, clients, contacts } from "./clients";
import { createdAt, updatedAt, utcDateTime, uuid } from "./columns";
import { organizationMembers, organizations } from "./organizations";
import { teams } from "./teams";

export const TICKET_STATUSES = [
  "NOVO",
  "AGUARDANDO_TRIAGEM",
  "A_FAZER",
  "EM_ATENDIMENTO",
  "AGUARDANDO_CLIENTE",
  "AGUARDANDO_TERCEIRO",
  "PAUSADO",
  "AGENDADO",
  "PENDENTE_APROVACAO",
  "RESOLVIDO",
  "ENCERRADO",
  "CANCELADO",
] as const;

export const TICKET_ORIGINS = [
  "PORTAL",
  "MANUAL",
  "TELEFONE",
  "WHATSAPP",
  "EMAIL",
  "API",
  "CHAT",
  "MONITORAMENTO",
  "SISTEMA",
  "IMPORTACAO",
] as const;

export type RichContent = Record<string, unknown>;

export const ticketTypes = mysqlTable(
  "ticket_types",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    description: text("description"),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    sortOrder: int("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_ticket_types_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_ticket_types_org_slug").on(table.organizationId, table.slug),
    index("idx_ticket_types_org_status_order").on(table.organizationId, table.status, table.sortOrder),
  ],
);

export const priorities = mysqlTable(
  "priorities",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 80 }).notNull(),
    slug: varchar("slug", { length: 80 }).notNull(),
    color: varchar("color", { length: 9 }).notNull(),
    icon: varchar("icon", { length: 80 }).notNull(),
    sortOrder: int("sort_order").notNull().default(0),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_priorities_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_priorities_org_slug").on(table.organizationId, table.slug),
    index("idx_priorities_org_status_order").on(table.organizationId, table.status, table.sortOrder),
  ],
);

export const categoryGroups = mysqlTable(
  "category_groups",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 140 }).notNull(),
    slug: varchar("slug", { length: 140 }).notNull(),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_category_groups_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_category_groups_org_slug").on(table.organizationId, table.slug),
    index("idx_category_groups_org_status").on(table.organizationId, table.status),
  ],
);

export const ticketCategories = mysqlTable(
  "ticket_categories",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    parentId: uuid("parent_id"),
    groupId: uuid("group_id"),
    catalogKind: mysqlEnum("catalog_kind", ["CATEGORY", "SUBCATEGORY"]),
    name: varchar("name", { length: 140 }).notNull(),
    slug: varchar("slug", { length: 140 }).notNull(),
    description: text("description"),
    defaultTeamId: uuid("default_team_id"),
    defaultAssigneeId: uuid("default_assignee_id"),
    defaultPriorityId: uuid("default_priority_id"),
    defaultTypeId: uuid("default_type_id"),
    sortOrder: int("sort_order").notNull().default(0),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    customFields: json("custom_fields").$type<Record<string, unknown>[]>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({ name: "fk_categories_group_tenant", columns: [table.organizationId, table.groupId], foreignColumns: [categoryGroups.organizationId, categoryGroups.id] }).onDelete("restrict"),
    foreignKey({
      name: "fk_categories_parent_tenant",
      columns: [table.organizationId, table.parentId],
      foreignColumns: [table.organizationId, table.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_categories_team_tenant",
      columns: [table.organizationId, table.defaultTeamId],
      foreignColumns: [teams.organizationId, teams.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_categories_assignee_tenant",
      columns: [table.organizationId, table.defaultAssigneeId],
      foreignColumns: [organizationMembers.organizationId, organizationMembers.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_categories_priority_tenant",
      columns: [table.organizationId, table.defaultPriorityId],
      foreignColumns: [priorities.organizationId, priorities.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_categories_type_tenant",
      columns: [table.organizationId, table.defaultTypeId],
      foreignColumns: [ticketTypes.organizationId, ticketTypes.id],
    }).onDelete("restrict"),
    uniqueIndex("uq_categories_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_categories_org_parent_slug").on(table.organizationId, table.parentId, table.slug),
    index("idx_categories_org_parent_status_order").on(
      table.organizationId,
      table.parentId,
      table.status,
      table.sortOrder,
    ),
  ],
);

export const categoryParentLinks = mysqlTable(
  "category_parent_links",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    groupId: uuid("group_id").notNull(),
    categoryId: uuid("category_id").notNull(),
    parentId: uuid("parent_id").notNull(),
  },
  table => [
    uniqueIndex("uq_category_parent_links").on(table.organizationId, table.groupId, table.categoryId, table.parentId),
    index("idx_category_parent_links_parent").on(table.organizationId, table.parentId),
    foreignKey({ name: "fk_category_links_child_tenant", columns: [table.organizationId, table.categoryId], foreignColumns: [ticketCategories.organizationId, ticketCategories.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_category_links_parent_tenant", columns: [table.organizationId, table.parentId], foreignColumns: [ticketCategories.organizationId, ticketCategories.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_category_links_group_tenant", columns: [table.organizationId, table.groupId], foreignColumns: [categoryGroups.organizationId, categoryGroups.id] }).onDelete("restrict"),
  ],
);

export const catalogCategoryLinks = mysqlTable(
  "catalog_category_links",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    categoryId: uuid("category_id").notNull(),
    subcategoryId: uuid("subcategory_id").notNull(),
  },
  table => [
    uniqueIndex("uq_catalog_category_links").on(table.organizationId, table.categoryId, table.subcategoryId),
    foreignKey({ name: "fk_catalog_links_category_tenant", columns: [table.organizationId, table.categoryId], foreignColumns: [ticketCategories.organizationId, ticketCategories.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_catalog_links_subcategory_tenant", columns: [table.organizationId, table.subcategoryId], foreignColumns: [ticketCategories.organizationId, ticketCategories.id] }).onDelete("cascade"),
  ],
);

export const productCategories = mysqlTable(
  "product_categories",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    groupId: uuid("group_id").notNull(),
    categoryId: uuid("category_id").notNull(),
  },
  table => [
    uniqueIndex("uq_product_categories").on(table.organizationId, table.groupId, table.categoryId),
    foreignKey({ name: "fk_product_categories_group_tenant", columns: [table.organizationId, table.groupId], foreignColumns: [categoryGroups.organizationId, categoryGroups.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_product_categories_category_tenant", columns: [table.organizationId, table.categoryId], foreignColumns: [ticketCategories.organizationId, ticketCategories.id] }).onDelete("restrict"),
  ],
);

export const ticketCounters = mysqlTable("ticket_counters", {
  organizationId: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  lastValue: bigint("last_value", { mode: "number", unsigned: true }).notNull().default(0),
  updatedAt: updatedAt(),
});

export const tickets = mysqlTable(
  "tickets",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    sequenceNumber: bigint("sequence_number", { mode: "number", unsigned: true }).notNull(),
    protocol: varchar("protocol", { length: 32 }).notNull(),
    creationKey: uuid("creation_key").notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    descriptionJson: json("description_json").$type<RichContent>().notNull(),
    descriptionText: text("description_text").notNull(),
    clientId: uuid("client_id").notNull(),
    unitId: uuid("unit_id"),
    requesterContactId: uuid("requester_contact_id").notNull(),
    categoryId: uuid("category_id").notNull(),
    categoryPath: json("category_path").$type<{ groupId: string | null; groupName: string | null; ids: string[]; names: string[] }>(),
    typeId: uuid("type_id").notNull(),
    priorityId: uuid("priority_id").notNull(),
    status: mysqlEnum("status", TICKET_STATUSES).notNull().default("NOVO"),
    origin: mysqlEnum("origin", TICKET_ORIGINS).notNull().default("MANUAL"),
    impact: mysqlEnum("impact", ["INDIVIDUAL", "PEQUENO_GRUPO", "DEPARTAMENTO", "EMPRESA", "VARIOS_CLIENTES"]),
    urgency: mysqlEnum("urgency", ["BAIXA", "MEDIA", "ALTA", "IMEDIATA"]),
    teamId: uuid("team_id"),
    assigneeId: uuid("assignee_id"),
    externalChannel: varchar("external_channel", { length: 80 }),
    externalId: varchar("external_id", { length: 160 }),
    customFieldValues: json("custom_field_values").$type<Record<string, unknown>>(),
    firstResponseAt: utcDateTime("first_response_at"),
    serviceStartedAt: utcDateTime("service_started_at"),
    resolvedAt: utcDateTime("resolved_at"),
    closedAt: utcDateTime("closed_at"),
    cancelledAt: utcDateTime("cancelled_at"),
    pauseReason: text("pause_reason"),
    resolutionReason: varchar("resolution_reason", { length: 160 }),
    solutionJson: json("solution_json").$type<RichContent>(),
    solutionText: text("solution_text"),
    reopenedCount: int("reopened_count").notNull().default(0),
    createdByMemberId: uuid("created_by_member_id").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({ name: "fk_tickets_client_tenant", columns: [table.organizationId, table.clientId], foreignColumns: [clients.organizationId, clients.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_tickets_unit_tenant", columns: [table.organizationId, table.unitId], foreignColumns: [clientUnits.organizationId, clientUnits.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_tickets_requester_tenant", columns: [table.organizationId, table.requesterContactId], foreignColumns: [contacts.organizationId, contacts.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_tickets_category_tenant", columns: [table.organizationId, table.categoryId], foreignColumns: [ticketCategories.organizationId, ticketCategories.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_tickets_type_tenant", columns: [table.organizationId, table.typeId], foreignColumns: [ticketTypes.organizationId, ticketTypes.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_tickets_priority_tenant", columns: [table.organizationId, table.priorityId], foreignColumns: [priorities.organizationId, priorities.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_tickets_team_tenant", columns: [table.organizationId, table.teamId], foreignColumns: [teams.organizationId, teams.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_tickets_assignee_tenant", columns: [table.organizationId, table.assigneeId], foreignColumns: [organizationMembers.organizationId, organizationMembers.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_tickets_creator_tenant", columns: [table.organizationId, table.createdByMemberId], foreignColumns: [organizationMembers.organizationId, organizationMembers.id] }).onDelete("restrict"),
    uniqueIndex("uq_tickets_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_tickets_org_sequence").on(table.organizationId, table.sequenceNumber),
    uniqueIndex("uq_tickets_org_protocol").on(table.organizationId, table.protocol),
    uniqueIndex("uq_tickets_org_creation_key").on(table.organizationId, table.creationKey),
    index("idx_tickets_org_status_updated").on(table.organizationId, table.status, table.updatedAt, table.id),
    index("idx_tickets_org_team_status_updated").on(table.organizationId, table.teamId, table.status, table.updatedAt, table.id),
    index("idx_tickets_org_assignee_status_updated").on(table.organizationId, table.assigneeId, table.status, table.updatedAt, table.id),
    index("idx_tickets_org_client_created").on(table.organizationId, table.clientId, table.createdAt, table.id),
    index("idx_tickets_org_requester_created").on(table.organizationId, table.requesterContactId, table.createdAt, table.id),
    index("idx_tickets_org_category_status_created").on(table.organizationId, table.categoryId, table.status, table.createdAt, table.id),
    index("idx_tickets_org_priority_status_created").on(table.organizationId, table.priorityId, table.status, table.createdAt, table.id),
    index("idx_tickets_org_origin_created").on(table.organizationId, table.origin, table.createdAt, table.id),
  ],
);

export const ticketFollowers = mysqlTable(
  "ticket_followers",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    ticketId: uuid("ticket_id").notNull(),
    contactId: uuid("contact_id").notNull(),
    notify: boolean("notify").notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({ name: "fk_followers_ticket_tenant", columns: [table.organizationId, table.ticketId], foreignColumns: [tickets.organizationId, tickets.id] }).onDelete("cascade"),
    foreignKey({ name: "fk_followers_contact_tenant", columns: [table.organizationId, table.contactId], foreignColumns: [contacts.organizationId, contacts.id] }).onDelete("cascade"),
    uniqueIndex("uq_followers_ticket_contact").on(table.ticketId, table.contactId),
  ],
);

export const ticketComments = mysqlTable(
  "ticket_comments",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    ticketId: uuid("ticket_id").notNull(),
    authorMemberId: uuid("author_member_id").notNull(),
    visibility: mysqlEnum("visibility", ["PUBLIC", "INTERNAL"]).notNull(),
    contentJson: json("content_json").$type<RichContent>().notNull(),
    contentText: text("content_text").notNull(),
    editedAt: utcDateTime("edited_at"),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({ name: "fk_comments_ticket_tenant", columns: [table.organizationId, table.ticketId], foreignColumns: [tickets.organizationId, tickets.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_comments_author_tenant", columns: [table.organizationId, table.authorMemberId], foreignColumns: [organizationMembers.organizationId, organizationMembers.id] }).onDelete("restrict"),
    uniqueIndex("uq_comments_org_id").on(table.organizationId, table.id),
    index("idx_comments_org_ticket_visibility_created").on(table.organizationId, table.ticketId, table.visibility, table.createdAt, table.id),
  ],
);

export const ticketEvents = mysqlTable(
  "ticket_events",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    ticketId: uuid("ticket_id").notNull(),
    actorMemberId: uuid("actor_member_id"),
    commentId: uuid("comment_id"),
    type: varchar("type", { length: 100 }).notNull(),
    description: text("description").notNull(),
    data: json("data").$type<Record<string, unknown>>(),
    previousValue: json("previous_value").$type<unknown>(),
    newValue: json("new_value").$type<unknown>(),
    visibility: mysqlEnum("visibility", ["PUBLIC", "INTERNAL"]).notNull().default("PUBLIC"),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({ name: "fk_events_ticket_tenant", columns: [table.organizationId, table.ticketId], foreignColumns: [tickets.organizationId, tickets.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_events_actor_tenant", columns: [table.organizationId, table.actorMemberId], foreignColumns: [organizationMembers.organizationId, organizationMembers.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_events_comment_tenant", columns: [table.organizationId, table.commentId], foreignColumns: [ticketComments.organizationId, ticketComments.id] }).onDelete("restrict"),
    index("idx_events_org_ticket_created").on(table.organizationId, table.ticketId, table.createdAt, table.id),
    index("idx_events_org_type_created").on(table.organizationId, table.type, table.createdAt),
  ],
);
