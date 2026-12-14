import { relations } from "drizzle-orm";
import {
  businessCalendars,
  businessHours,
  holidays,
  slaInstances,
  slaPauses,
  slaPolicies,
  slaTargets,
} from "../schema/sla";
import { tickets } from "../schema/tickets";

export const businessCalendarsRelations = relations(businessCalendars, ({ many }) => ({
  hours: many(businessHours),
  holidays: many(holidays),
  policies: many(slaPolicies),
}));

export const slaPoliciesRelations = relations(slaPolicies, ({ one, many }) => ({
  calendar: one(businessCalendars, { fields: [slaPolicies.calendarId], references: [businessCalendars.id] }),
  targets: many(slaTargets),
  instances: many(slaInstances),
}));

export const slaInstancesRelations = relations(slaInstances, ({ one, many }) => ({
  ticket: one(tickets, { fields: [slaInstances.ticketId], references: [tickets.id] }),
  policy: one(slaPolicies, { fields: [slaInstances.policyId], references: [slaPolicies.id] }),
  calendar: one(businessCalendars, { fields: [slaInstances.calendarId], references: [businessCalendars.id] }),
  pauses: many(slaPauses),
}));

export const slaPausesRelations = relations(slaPauses, ({ one }) => ({
  instance: one(slaInstances, { fields: [slaPauses.slaInstanceId], references: [slaInstances.id] }),
}));
