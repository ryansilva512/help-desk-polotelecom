import { and, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { contacts } from "@/db/schema/clients";
import { ticketFollowers, tickets } from "@/db/schema/tickets";
import { PERMISSIONS } from "@/lib/permissions";
import type { RequestContext } from "@/server/auth-context";

export async function getAccessibleTicket(context: RequestContext, ticketId: string) {
  if (context.permissions.has(PERMISSIONS.TICKETS_VIEW_ALL)) {
    return db.query.tickets.findFirst({
      where: and(eq(tickets.organizationId, context.organizationId), eq(tickets.id, ticketId)),
    });
  }

  const requesterContacts = await db
    .select({ id: contacts.id, clientId: contacts.clientId, canViewClientTickets: contacts.canViewClientTickets })
    .from(contacts)
    .where(and(eq(contacts.organizationId, context.organizationId), eq(contacts.portalMemberId, context.memberId)));
  const contactIds = requesterContacts.map(({ id }) => id);
  const clientIds = requesterContacts.filter(({ canViewClientTickets }) => canViewClientTickets).map(({ clientId }) => clientId);

  const followedTicketIds =
    contactIds.length === 0
      ? []
      : await db
          .select({ ticketId: ticketFollowers.ticketId })
          .from(ticketFollowers)
          .where(
            and(
              eq(ticketFollowers.organizationId, context.organizationId),
              inArray(ticketFollowers.contactId, contactIds),
            ),
          );

  const clauses = [eq(tickets.assigneeId, context.memberId)];
  if (contactIds.length > 0) clauses.push(inArray(tickets.requesterContactId, contactIds));
  if (clientIds.length > 0) clauses.push(inArray(tickets.clientId, clientIds));
  if (followedTicketIds.length > 0) clauses.push(inArray(tickets.id, followedTicketIds.map(({ ticketId }) => ticketId)));

  return db.query.tickets.findFirst({
    where: and(eq(tickets.organizationId, context.organizationId), eq(tickets.id, ticketId), or(...clauses)),
  });
}

export async function requireAccessibleTicket(context: RequestContext, ticketId: string) {
  const ticket = await getAccessibleTicket(context, ticketId);
  if (!ticket) throw new Error("Chamado não encontrado ou sem permissão de acesso.");
  return ticket;
}
