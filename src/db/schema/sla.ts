import {
  boolean,
  date,
  foreignKey,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  time,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { clients } from "./clients";
import { createdAt, updatedAt, utcDateTime, uuid } from "./columns";
import { organizations } from "./organizations";
import { priorities, ticketCategories, tickets, ticketTypes } from "./tickets";

export const businessCalendars = mysqlTable(
  "business_calendars",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 140 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull().default("America/Manaus"),
    is24x7: boolean("is_24x7").notNull().default(false),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_calendars_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_calendars_org_name").on(table.organizationId, table.name),
  ],
);

export const businessHours = mysqlTable(
  "business_hours",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    calendarId: uuid("calendar_id").notNull(),
    weekday: int("weekday").notNull(),
    startTime: time("start_time", { fsp: 0 }).notNull(),
    endTime: time("end_time", { fsp: 0 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({ name: "fk_business_hours_calendar_tenant", columns: [table.organizationId, table.calendarId], foreignColumns: [businessCalendars.organizationId, businessCalendars.id] }).onDelete("cascade"),
    uniqueIndex("uq_business_hours_interval").on(table.calendarId, table.weekday, table.startTime, table.endTime),
    index("idx_business_hours_calendar_weekday").on(table.calendarId, table.weekday),
  ],
);

export const holidays = mysqlTable(
  "holidays",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    calendarId: uuid("calendar_id").notNull(),
    holidayDate: date("holiday_date", { mode: "string" }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    allDay: boolean("all_day").notNull().default(true),
    startTime: time("start_time", { fsp: 0 }),
    endTime: time("end_time", { fsp: 0 }),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({ name: "fk_holidays_calendar_tenant", columns: [table.organizationId, table.calendarId], foreignColumns: [businessCalendars.organizationId, businessCalendars.id] }).onDelete("cascade"),
    uniqueIndex("uq_holidays_calendar_date_name").on(table.calendarId, table.holidayDate, table.name),
    index("idx_holidays_calendar_date").on(table.calendarId, table.holidayDate),
  ],
);

export const slaPolicies = mysqlTable(
  "sla_policies",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    calendarId: uuid("calendar_id").notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: varchar("description", { length: 255 }),
    pauseFirstResponseStatuses: json("pause_first_response_statuses").$type<string[]>().notNull(),
    pauseResolutionStatuses: json("pause_resolution_statuses").$type<string[]>().notNull(),
    warningLevels: json("warning_levels").$type<number[]>().notNull(),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({ name: "fk_sla_policies_calendar_tenant", columns: [table.organizationId, table.calendarId], foreignColumns: [businessCalendars.organizationId, businessCalendars.id] }).onDelete("restrict"),
    uniqueIndex("uq_sla_policies_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_sla_policies_org_name").on(table.organizationId, table.name),
    index("idx_sla_policies_org_status").on(table.organizationId, table.status),
  ],
);

export const slaTargets = mysqlTable(
  "sla_targets",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    policyId: uuid("policy_id").notNull(),
    priorityId: uuid("priority_id").notNull(),
    typeId: uuid("type_id"),
    categoryId: uuid("category_id"),
    firstResponseMinutes: int("first_response_minutes", { unsigned: true }).notNull(),
    resolutionMinutes: int("resolution_minutes", { unsigned: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({ name: "fk_sla_targets_policy_tenant", columns: [table.organizationId, table.policyId], foreignColumns: [slaPolicies.organizationId, slaPolicies.id] }).onDelete("cascade"),
    foreignKey({ name: "fk_sla_targets_priority_tenant", columns: [table.organizationId, table.priorityId], foreignColumns: [priorities.organizationId, priorities.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_sla_targets_type_tenant", columns: [table.organizationId, table.typeId], foreignColumns: [ticketTypes.organizationId, ticketTypes.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_sla_targets_category_tenant", columns: [table.organizationId, table.categoryId], foreignColumns: [ticketCategories.organizationId, ticketCategories.id] }).onDelete("restrict"),
    index("idx_sla_targets_policy_priority").on(table.policyId, table.priorityId, table.typeId, table.categoryId),
  ],
);

export const organizationSlaDefaults = mysqlTable(
  "organization_sla_defaults",
  {
    organizationId: uuid("organization_id").primaryKey(),
    policyId: uuid("policy_id").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({ name: "fk_org_sla_default_policy", columns: [table.organizationId, table.policyId], foreignColumns: [slaPolicies.organizationId, slaPolicies.id] }).onDelete("restrict"),
  ],
);

export const clientSlaPolicies = mysqlTable(
  "client_sla_policies",
  {
    organizationId: uuid("organization_id").notNull(),
    clientId: uuid("client_id").notNull(),
    policyId: uuid("policy_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({ name: "fk_client_sla_client_tenant", columns: [table.organizationId, table.clientId], foreignColumns: [clients.organizationId, clients.id] }).onDelete("cascade"),
    foreignKey({ name: "fk_client_sla_policy_tenant", columns: [table.organizationId, table.policyId], foreignColumns: [slaPolicies.organizationId, slaPolicies.id] }).onDelete("restrict"),
    uniqueIndex("uq_client_sla_policy").on(table.organizationId, table.clientId),
  ],
);

export const categorySlaPolicies = mysqlTable(
  "category_sla_policies",
  {
    organizationId: uuid("organization_id").notNull(),
    categoryId: uuid("category_id").notNull(),
    policyId: uuid("policy_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({ name: "fk_category_sla_category_tenant", columns: [table.organizationId, table.categoryId], foreignColumns: [ticketCategories.organizationId, ticketCategories.id] }).onDelete("cascade"),
    foreignKey({ name: "fk_category_sla_policy_tenant", columns: [table.organizationId, table.policyId], foreignColumns: [slaPolicies.organizationId, slaPolicies.id] }).onDelete("restrict"),
    uniqueIndex("uq_category_sla_policy").on(table.organizationId, table.categoryId),
  ],
);

export const slaInstances = mysqlTable(
  "sla_instances",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    ticketId: uuid("ticket_id").notNull(),
    policyId: uuid("policy_id").notNull(),
    calendarId: uuid("calendar_id").notNull(),
    metric: mysqlEnum("metric", ["FIRST_RESPONSE", "RESOLUTION"]).notNull(),
    state: mysqlEnum("state", ["RUNNING", "PAUSED", "MET", "BREACHED", "CANCELLED"]).notNull().default("RUNNING"),
    targetMinutes: int("target_minutes", { unsigned: true }).notNull(),
    consumedSeconds: int("consumed_seconds", { unsigned: true }).notNull().default(0),
    remainingSeconds: int("remaining_seconds", { unsigned: true }).notNull(),
    startedAt: utcDateTime("started_at").notNull(),
    dueAt: utcDateTime("due_at").notNull(),
    nextDueAt: utcDateTime("next_due_at").notNull(),
    pausedAt: utcDateTime("paused_at"),
    completedAt: utcDateTime("completed_at"),
    breachedAt: utcDateTime("breached_at"),
    processingState: mysqlEnum("processing_state", ["PENDING", "CLAIMED", "DONE", "FAILED"]).notNull().default("PENDING"),
    nextProcessAt: utcDateTime("next_process_at").notNull(),
    lockToken: uuid("lock_token"),
    lockedUntil: utcDateTime("locked_until"),
    attemptCount: int("attempt_count", { unsigned: true }).notNull().default(0),
    lastError: varchar("last_error", { length: 500 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_sla_instances_org_id").on(table.organizationId, table.id),
    foreignKey({ name: "fk_sla_instances_ticket_tenant", columns: [table.organizationId, table.ticketId], foreignColumns: [tickets.organizationId, tickets.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_sla_instances_policy_tenant", columns: [table.organizationId, table.policyId], foreignColumns: [slaPolicies.organizationId, slaPolicies.id] }).onDelete("restrict"),
    foreignKey({ name: "fk_sla_instances_calendar_tenant", columns: [table.organizationId, table.calendarId], foreignColumns: [businessCalendars.organizationId, businessCalendars.id] }).onDelete("restrict"),
    uniqueIndex("uq_sla_instances_ticket_metric").on(table.organizationId, table.ticketId, table.metric),
    index("idx_sla_worker").on(table.processingState, table.nextProcessAt, table.lockedUntil, table.organizationId, table.id),
    index("idx_sla_org_state_due_ticket").on(table.organizationId, table.state, table.nextDueAt, table.ticketId),
  ],
);

export const slaPauses = mysqlTable(
  "sla_pauses",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    slaInstanceId: uuid("sla_instance_id").notNull(),
    reason: varchar("reason", { length: 255 }).notNull(),
    startedAt: utcDateTime("started_at").notNull(),
    endedAt: utcDateTime("ended_at"),
    remainingSecondsAtStart: int("remaining_seconds_at_start", { unsigned: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({ name: "fk_sla_pauses_instance_tenant", columns: [table.organizationId, table.slaInstanceId], foreignColumns: [slaInstances.organizationId, slaInstances.id] }).onDelete("restrict"),
    index("idx_sla_pauses_instance_started").on(table.slaInstanceId, table.startedAt),
  ],
);
