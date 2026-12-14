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
import { createdAt, updatedAt, utcDateTime, uuid } from "./columns";
import { organizationMembers, organizations } from "./organizations";

export type PostalAddress = {
  street?: string;
  number?: string;
  complement?: string;
  district?: string;
  city?: string;
  state?: string;
  postalCode?: string;
};

export const clients = mysqlTable(
  "clients",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    legalName: varchar("legal_name", { length: 200 }).notNull(),
    tradeName: varchar("trade_name", { length: 200 }).notNull(),
    documentType: mysqlEnum("document_type", ["CPF", "CNPJ", "OTHER"]),
    documentNormalized: varchar("document_normalized", { length: 32 }),
    primaryEmail: varchar("primary_email", { length: 255 }),
    phoneDigits: varchar("phone_digits", { length: 20 }),
    address: json("address").$type<PostalAddress>(),
    notes: text("notes"),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    disabledAt: utcDateTime("disabled_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_clients_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_clients_org_document").on(table.organizationId, table.documentNormalized),
    index("idx_clients_org_status_name").on(table.organizationId, table.status, table.tradeName),
    index("idx_clients_org_email").on(table.organizationId, table.primaryEmail),
    index("idx_clients_org_phone").on(table.organizationId, table.phoneDigits),
  ],
);

export const clientUnits = mysqlTable(
  "client_units",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    clientId: uuid("client_id").notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    code: varchar("code", { length: 60 }),
    email: varchar("email", { length: 255 }),
    phoneDigits: varchar("phone_digits", { length: 20 }),
    address: json("address").$type<PostalAddress>(),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: "fk_client_units_client_tenant",
      columns: [table.organizationId, table.clientId],
      foreignColumns: [clients.organizationId, clients.id],
    }).onDelete("restrict"),
    uniqueIndex("uq_client_units_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_client_units_client_name").on(table.clientId, table.name),
    index("idx_client_units_org_client_status").on(table.organizationId, table.clientId, table.status),
  ],
);

export const contacts = mysqlTable(
  "contacts",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    clientId: uuid("client_id").notNull(),
    unitId: uuid("unit_id"),
    portalMemberId: uuid("portal_member_id"),
    name: varchar("name", { length: 180 }).notNull(),
    cpfNormalized: varchar("cpf_normalized", { length: 11 }),
    jobTitle: varchar("job_title", { length: 120 }),
    email: varchar("email", { length: 255 }),
    phoneDigits: varchar("phone_digits", { length: 20 }),
    whatsappDigits: varchar("whatsapp_digits", { length: 20 }),
    notes: text("notes"),
    canOpenTickets: boolean("can_open_tickets").notNull().default(true),
    canViewClientTickets: boolean("can_view_client_tickets").notNull().default(false),
    canReceiveNotifications: boolean("can_receive_notifications").notNull().default(true),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: "fk_contacts_client_tenant",
      columns: [table.organizationId, table.clientId],
      foreignColumns: [clients.organizationId, clients.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_contacts_unit_tenant",
      columns: [table.organizationId, table.unitId],
      foreignColumns: [clientUnits.organizationId, clientUnits.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_contacts_member_tenant",
      columns: [table.organizationId, table.portalMemberId],
      foreignColumns: [organizationMembers.organizationId, organizationMembers.id],
    }).onDelete("restrict"),
    uniqueIndex("uq_contacts_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_contacts_portal_member").on(table.portalMemberId),
    index("idx_contacts_org_client_status_name").on(
      table.organizationId,
      table.clientId,
      table.status,
      table.name,
    ),
    index("idx_contacts_org_email").on(table.organizationId, table.email),
    index("idx_contacts_org_phone").on(table.organizationId, table.phoneDigits),
    index("idx_contacts_org_whatsapp").on(table.organizationId, table.whatsappDigits),
  ],
);
