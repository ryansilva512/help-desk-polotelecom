import { bigint, foreignKey, index, json, mysqlEnum, mysqlTable, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
import { createdAt, updatedAt, utcDateTime, uuid } from "./columns";
import { organizationMembers } from "./organizations";
import { ticketComments, tickets } from "./tickets";

export const ticketAttachments = mysqlTable(
  "ticket_attachments",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    ticketId: uuid("ticket_id"),
    commentId: uuid("comment_id"),
    uploadedByMemberId: uuid("uploaded_by_member_id").notNull(),
    originalName: varchar("original_name", { length: 255 }).notNull(),
    storageKey: varchar("storage_key", { length: 512 }).notNull(),
    declaredMime: varchar("declared_mime", { length: 160 }).notNull(),
    detectedMime: varchar("detected_mime", { length: 160 }),
    sizeBytes: bigint("size_bytes", { mode: "number", unsigned: true }).notNull(),
    sha256: varchar("sha256", { length: 64 }),
    status: mysqlEnum("status", ["PENDING", "SCANNING", "READY", "REJECTED", "DELETED"]).notNull().default("PENDING"),
    visibility: mysqlEnum("visibility", ["PUBLIC", "INTERNAL"]).notNull().default("PUBLIC"),
    scanResult: json("scan_result").$type<Record<string, unknown>>(),
    lockToken: uuid("lock_token"),
    lockedUntil: utcDateTime("locked_until"),
    expiresAt: utcDateTime("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({ name: "fk_attachments_ticket_tenant", columns: [table.organizationId, table.ticketId], foreignColumns: [tickets.organizationId, tickets.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_attachments_comment_tenant", columns: [table.organizationId, table.commentId], foreignColumns: [ticketComments.organizationId, ticketComments.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_attachments_uploader_tenant", columns: [table.organizationId, table.uploadedByMemberId], foreignColumns: [organizationMembers.organizationId, organizationMembers.id] }).onDelete("restrict"),
    uniqueIndex("uq_attachments_storage_key").on(table.storageKey),
    uniqueIndex("uq_attachments_org_id").on(table.organizationId, table.id),
    index("idx_attachments_org_ticket_status_created").on(table.organizationId, table.ticketId, table.status, table.createdAt),
    index("idx_attachments_scan_queue").on(table.status, table.lockedUntil, table.createdAt),
    index("idx_attachments_expiry").on(table.status, table.expiresAt),
  ],
);
