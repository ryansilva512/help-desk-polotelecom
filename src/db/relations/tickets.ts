import { relations } from "drizzle-orm";
import { clientUnits, clients, contacts } from "../schema/clients";
import { organizationMembers, organizations } from "../schema/organizations";
import { teams } from "../schema/teams";
import {
  priorities,
  ticketCategories,
  ticketComments,
  ticketEvents,
  ticketFollowers,
  tickets,
  ticketTypes,
} from "../schema/tickets";

export const ticketTypesRelations = relations(ticketTypes, ({ one, many }) => ({
  organization: one(organizations, { fields: [ticketTypes.organizationId], references: [organizations.id] }),
  tickets: many(tickets),
}));

export const prioritiesRelations = relations(priorities, ({ one, many }) => ({
  organization: one(organizations, { fields: [priorities.organizationId], references: [organizations.id] }),
  tickets: many(tickets),
}));

export const ticketCategoriesRelations = relations(ticketCategories, ({ one, many }) => ({
  organization: one(organizations, { fields: [ticketCategories.organizationId], references: [organizations.id] }),
  parent: one(ticketCategories, { fields: [ticketCategories.parentId], references: [ticketCategories.id], relationName: "category_tree" }),
  children: many(ticketCategories, { relationName: "category_tree" }),
  tickets: many(tickets),
}));

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  organization: one(organizations, { fields: [tickets.organizationId], references: [organizations.id] }),
  client: one(clients, { fields: [tickets.clientId], references: [clients.id] }),
  unit: one(clientUnits, { fields: [tickets.unitId], references: [clientUnits.id] }),
  requester: one(contacts, { fields: [tickets.requesterContactId], references: [contacts.id] }),
  category: one(ticketCategories, { fields: [tickets.categoryId], references: [ticketCategories.id] }),
  type: one(ticketTypes, { fields: [tickets.typeId], references: [ticketTypes.id] }),
  priority: one(priorities, { fields: [tickets.priorityId], references: [priorities.id] }),
  team: one(teams, { fields: [tickets.teamId], references: [teams.id] }),
  assignee: one(organizationMembers, { fields: [tickets.assigneeId], references: [organizationMembers.id], relationName: "ticket_assignee" }),
  creator: one(organizationMembers, { fields: [tickets.createdByMemberId], references: [organizationMembers.id], relationName: "ticket_creator" }),
  followers: many(ticketFollowers),
  comments: many(ticketComments),
  events: many(ticketEvents),
}));

export const ticketFollowersRelations = relations(ticketFollowers, ({ one }) => ({
  ticket: one(tickets, { fields: [ticketFollowers.ticketId], references: [tickets.id] }),
  contact: one(contacts, { fields: [ticketFollowers.contactId], references: [contacts.id] }),
}));

export const ticketCommentsRelations = relations(ticketComments, ({ one, many }) => ({
  ticket: one(tickets, { fields: [ticketComments.ticketId], references: [tickets.id] }),
  author: one(organizationMembers, { fields: [ticketComments.authorMemberId], references: [organizationMembers.id] }),
  events: many(ticketEvents),
}));

export const ticketEventsRelations = relations(ticketEvents, ({ one }) => ({
  ticket: one(tickets, { fields: [ticketEvents.ticketId], references: [tickets.id] }),
  actor: one(organizationMembers, { fields: [ticketEvents.actorMemberId], references: [organizationMembers.id] }),
  comment: one(ticketComments, { fields: [ticketEvents.commentId], references: [ticketComments.id] }),
}));
