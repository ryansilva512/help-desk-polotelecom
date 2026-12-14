import { relations } from "drizzle-orm";
import { clientUnits, clients, contacts } from "../schema/clients";
import { organizationMembers, organizations } from "../schema/organizations";
import { tickets } from "../schema/tickets";

export const clientsRelations = relations(clients, ({ one, many }) => ({
  organization: one(organizations, { fields: [clients.organizationId], references: [organizations.id] }),
  units: many(clientUnits),
  contacts: many(contacts),
  tickets: many(tickets),
}));

export const clientUnitsRelations = relations(clientUnits, ({ one, many }) => ({
  client: one(clients, { fields: [clientUnits.clientId], references: [clients.id] }),
  contacts: many(contacts),
  tickets: many(tickets),
}));

export const contactsRelations = relations(contacts, ({ one, many }) => ({
  client: one(clients, { fields: [contacts.clientId], references: [clients.id] }),
  unit: one(clientUnits, { fields: [contacts.unitId], references: [clientUnits.id] }),
  portalMember: one(organizationMembers, { fields: [contacts.portalMemberId], references: [organizationMembers.id] }),
  requestedTickets: many(tickets),
}));
