import { relations } from "drizzle-orm";
import { ticketAttachments } from "../schema/attachments";
import { organizationMembers } from "../schema/organizations";
import { ticketComments, tickets } from "../schema/tickets";

export const ticketAttachmentsRelations = relations(ticketAttachments, ({ one }) => ({
  ticket: one(tickets, { fields: [ticketAttachments.ticketId], references: [tickets.id] }),
  comment: one(ticketComments, { fields: [ticketAttachments.commentId], references: [ticketComments.id] }),
  uploader: one(organizationMembers, { fields: [ticketAttachments.uploadedByMemberId], references: [organizationMembers.id] }),
}));
