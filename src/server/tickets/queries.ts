import { and, asc, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients, contacts } from "@/db/schema/clients";
import { organizationMembers } from "@/db/schema/organizations";
import { slaInstances } from "@/db/schema/sla";
import { teamMembers, teams } from "@/db/schema/teams";
import { categoryGroups, categoryParentLinks, priorities, productCategories, ticketCategories, ticketComments, ticketEvents, tickets, ticketTypes } from "@/db/schema/tickets";
import { availableCategories, projectProductCategories } from "@/lib/ticket-categories";
import { users } from "@/db/schema/auth";
import { ticketAttachments } from "@/db/schema/attachments";
import { PERMISSIONS } from "@/lib/permissions";
import type { RequestContext } from "@/server/auth-context";
import { analyticalConditions, requesterScope, type AnalyticalFilters } from "@/server/tickets/filters";
import { requireAccessibleTicket } from "@/server/tickets/ticket-access";

export type TicketListFilters = AnalyticalFilters & {
  search?: string;
  status?: string;
  teamId?: string;
  assigneeId?: string;
  clientId?: string;
  page?: number;
};

function escapeLikePrefix(value: string) {
  return `${value.replace(/[\\%_]/g, "\\$&")}%`;
}

function fullTextQuery(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}@.+#_-]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter((part) => part.length >= 3)
    .map((part) => `+${part}*`)
    .join(" ");
}

export async function listTickets(context: RequestContext, filters: TicketListFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = 30;
  const conditions = await analyticalConditions(context, filters);
  if (filters.status && filters.status !== "TODOS") conditions.push(eq(tickets.status, filters.status as typeof tickets.$inferSelect.status));

  const search = filters.search?.trim();
  if (search) {
    const prefix = escapeLikePrefix(search.replace(/^#/, ""));
    const normalizedProtocol = search.startsWith("#") ? search : `#${search}`;
    const match = fullTextQuery(search);
    const searchConditions = [
      like(tickets.protocol, escapeLikePrefix(normalizedProtocol)),
      like(contacts.email, escapeLikePrefix(search)),
      like(contacts.phoneDigits, prefix),
      like(clients.primaryEmail, escapeLikePrefix(search)),
      like(clients.phoneDigits, prefix),
      like(users.name, escapeLikePrefix(search)),
    ];
    if (match) {
      searchConditions.push(sql<boolean>`MATCH(${tickets.subject}, ${tickets.descriptionText}) AGAINST (${match} IN BOOLEAN MODE)`);
      searchConditions.push(sql<boolean>`MATCH(${clients.legalName}, ${clients.tradeName}) AGAINST (${match} IN BOOLEAN MODE)`);
      searchConditions.push(sql<boolean>`MATCH(${contacts.name}) AGAINST (${match} IN BOOLEAN MODE)`);
    } else {
      searchConditions.push(like(tickets.subject, escapeLikePrefix(search)));
      searchConditions.push(like(clients.tradeName, escapeLikePrefix(search)));
      searchConditions.push(like(contacts.name, escapeLikePrefix(search)));
    }
    conditions.push(or(...searchConditions)!);
  }

  return db
    .select({
      id: tickets.id,
      protocol: tickets.protocol,
      subject: tickets.subject,
      status: tickets.status,
      createdAt: tickets.createdAt,
      updatedAt: tickets.updatedAt,
      clientName: clients.tradeName,
      requesterName: contacts.name,
      priorityName: priorities.name,
      priorityColor: priorities.color,
      teamName: teams.name,
      assigneeName: users.name,
    })
    .from(tickets)
    .innerJoin(clients, and(eq(clients.organizationId, context.organizationId), eq(clients.id, tickets.clientId)))
    .innerJoin(contacts, and(eq(contacts.organizationId, context.organizationId), eq(contacts.id, tickets.requesterContactId)))
    .innerJoin(priorities, and(eq(priorities.organizationId, context.organizationId), eq(priorities.id, tickets.priorityId)))
    .leftJoin(teams, and(eq(teams.organizationId, context.organizationId), eq(teams.id, tickets.teamId)))
    .leftJoin(organizationMembers, and(eq(organizationMembers.organizationId, context.organizationId), eq(organizationMembers.id, tickets.assigneeId)))
    .leftJoin(users, eq(users.id, organizationMembers.userId))
    .where(and(...conditions))
    .orderBy(desc(tickets.updatedAt), desc(tickets.id))
    .limit(perPage)
    .offset((page - 1) * perPage);
}

export async function getTicketDetail(context: RequestContext, ticketId: string) {
  await requireAccessibleTicket(context, ticketId);
  const [ticket] = await db
    .select({
      id: tickets.id,
      protocol: tickets.protocol,
      subject: tickets.subject,
      descriptionText: tickets.descriptionText,
      status: tickets.status,
      origin: tickets.origin,
      teamId: tickets.teamId,
      assigneeId: tickets.assigneeId,
      createdAt: tickets.createdAt,
      updatedAt: tickets.updatedAt,
      firstResponseAt: tickets.firstResponseAt,
      resolvedAt: tickets.resolvedAt,
      solutionText: tickets.solutionText,
      clientName: clients.tradeName,
      requesterName: contacts.name,
      requesterEmail: contacts.email,
      requesterPhone: contacts.phoneDigits,
      priorityName: priorities.name,
      priorityColor: priorities.color,
      categoryName: ticketCategories.name,
      categoryPath: tickets.categoryPath,
      typeName: ticketTypes.name,
      teamName: teams.name,
      assigneeName: users.name,
    })
    .from(tickets)
    .innerJoin(clients, and(eq(clients.organizationId, context.organizationId), eq(clients.id, tickets.clientId)))
    .innerJoin(contacts, and(eq(contacts.organizationId, context.organizationId), eq(contacts.id, tickets.requesterContactId)))
    .innerJoin(priorities, and(eq(priorities.organizationId, context.organizationId), eq(priorities.id, tickets.priorityId)))
    .innerJoin(ticketCategories, and(eq(ticketCategories.organizationId, context.organizationId), eq(ticketCategories.id, tickets.categoryId)))
    .innerJoin(ticketTypes, and(eq(ticketTypes.organizationId, context.organizationId), eq(ticketTypes.id, tickets.typeId)))
    .leftJoin(teams, and(eq(teams.organizationId, context.organizationId), eq(teams.id, tickets.teamId)))
    .leftJoin(organizationMembers, and(eq(organizationMembers.organizationId, context.organizationId), eq(organizationMembers.id, tickets.assigneeId)))
    .leftJoin(users, eq(users.id, organizationMembers.userId))
    .where(and(eq(tickets.organizationId, context.organizationId), eq(tickets.id, ticketId)))
    .limit(1);
  if (!ticket) return null;

  const eventFilter = context.permissions.has(PERMISSIONS.TICKETS_NOTE_INTERNAL)
    ? and(eq(ticketEvents.organizationId, context.organizationId), eq(ticketEvents.ticketId, ticketId))
    : and(eq(ticketEvents.organizationId, context.organizationId), eq(ticketEvents.ticketId, ticketId), eq(ticketEvents.visibility, "PUBLIC"));
  const [rawEvents, sla, attachments] = await Promise.all([
    db.select().from(ticketEvents).where(eventFilter).orderBy(desc(ticketEvents.createdAt), desc(ticketEvents.id)),
    db
      .select({ metric: slaInstances.metric, state: slaInstances.state, dueAt: slaInstances.dueAt, completedAt: slaInstances.completedAt })
      .from(slaInstances)
      .where(and(eq(slaInstances.organizationId, context.organizationId), eq(slaInstances.ticketId, ticketId)))
      .orderBy(asc(slaInstances.metric)),
    db
      .select({ id: ticketAttachments.id, name: ticketAttachments.originalName, sizeBytes: ticketAttachments.sizeBytes, mime: ticketAttachments.detectedMime, visibility: ticketAttachments.visibility, createdAt: ticketAttachments.createdAt })
      .from(ticketAttachments)
      .where(
        and(
          eq(ticketAttachments.organizationId, context.organizationId),
          eq(ticketAttachments.ticketId, ticketId),
          eq(ticketAttachments.status, "READY"),
          context.permissions.has(PERMISSIONS.TICKETS_NOTE_INTERNAL) ? undefined : eq(ticketAttachments.visibility, "PUBLIC"),
        ),
      )
      .orderBy(desc(ticketAttachments.createdAt)),
  ]);
  const commentIds = rawEvents.flatMap(({ commentId }) => commentId ? [commentId] : []);
  const actorIds = [...new Set(rawEvents.flatMap(({ actorMemberId }) => actorMemberId ? [actorMemberId] : []))];
  const [eventComments, eventActors] = await Promise.all([
    commentIds.length
      ? db.select({ id: ticketComments.id, contentText: ticketComments.contentText }).from(ticketComments).where(and(eq(ticketComments.organizationId, context.organizationId), inArray(ticketComments.id, commentIds)))
      : Promise.resolve([]),
    actorIds.length
      ? db.select({ id: organizationMembers.id, name: users.name }).from(organizationMembers).innerJoin(users, eq(users.id, organizationMembers.userId)).where(and(eq(organizationMembers.organizationId, context.organizationId), inArray(organizationMembers.id, actorIds)))
      : Promise.resolve([]),
  ]);
  const commentTextById = new Map(eventComments.map(({ id, contentText }) => [id, contentText]));
  const actorNameById = new Map(eventActors.map(({ id, name }) => [id, name]));
  const events = rawEvents.map((event) => ({
    ...event,
    contentText: event.commentId ? commentTextById.get(event.commentId) ?? null : null,
    actorName: event.actorMemberId ? actorNameById.get(event.actorMemberId) ?? null : null,
  }));
  return { ticket, events, sla, attachments };
}

export async function getTicketFormOptions(context: RequestContext) {
  const canChooseRequester = context.permissions.has(PERMISSIONS.TICKETS_VIEW_ALL);
  const contactOptions = await db
    .select({ id: contacts.id, name: contacts.name, clientId: contacts.clientId })
    .from(contacts)
    .where(
      and(
        eq(contacts.organizationId, context.organizationId),
        eq(contacts.status, "ACTIVE"),
        canChooseRequester ? undefined : eq(contacts.portalMemberId, context.memberId),
        canChooseRequester ? undefined : eq(contacts.canOpenTickets, true),
      ),
    )
    .orderBy(asc(contacts.name));
  const scopedClientIds = [...new Set(contactOptions.map(({ clientId }) => clientId))];
  const [clientOptions, categoryOptions, typeOptions, priorityOptions, assignmentOptions, groupOptions, roots, links] = await Promise.all([
    canChooseRequester
      ? db.select({ id: clients.id, name: clients.tradeName }).from(clients).where(and(eq(clients.organizationId, context.organizationId), eq(clients.status, "ACTIVE"))).orderBy(asc(clients.tradeName))
      : scopedClientIds.length
        ? db.select({ id: clients.id, name: clients.tradeName }).from(clients).where(and(eq(clients.organizationId, context.organizationId), eq(clients.status, "ACTIVE"), inArray(clients.id, scopedClientIds))).orderBy(asc(clients.tradeName))
        : Promise.resolve([]),
    db.select().from(ticketCategories).where(eq(ticketCategories.organizationId, context.organizationId)).orderBy(asc(ticketCategories.sortOrder), asc(ticketCategories.name)),
    db.select({ id: ticketTypes.id, name: ticketTypes.name }).from(ticketTypes).where(and(eq(ticketTypes.organizationId, context.organizationId), eq(ticketTypes.status, "ACTIVE"))).orderBy(asc(ticketTypes.sortOrder)),
    db.select({ id: priorities.id, name: priorities.name }).from(priorities).where(and(eq(priorities.organizationId, context.organizationId), eq(priorities.status, "ACTIVE"))).orderBy(asc(priorities.sortOrder)),
    context.permissions.has(PERMISSIONS.TICKETS_ASSIGN) && canChooseRequester
      ? getAssignmentOptions(context)
      : Promise.resolve({ teams: [], operators: [] }),
    db.select({ id: categoryGroups.id, name: categoryGroups.name, status: categoryGroups.status }).from(categoryGroups).where(eq(categoryGroups.organizationId, context.organizationId)).orderBy(asc(categoryGroups.name)),
    db.select().from(productCategories).where(eq(productCategories.organizationId, context.organizationId)),
    db.select().from(categoryParentLinks).where(eq(categoryParentLinks.organizationId, context.organizationId)),
  ]);
  const categories = availableCategories(groupOptions, projectProductCategories(categoryOptions, roots, links));
  return { clients: clientOptions, contacts: contactOptions, categories, categoryGroups: groupOptions.filter(group => group.status === "ACTIVE" && categories.some(category => category.groupId === group.id)), types: typeOptions, priorities: priorityOptions, teams: assignmentOptions.teams, operators: assignmentOptions.operators };
}

export async function getAssignmentOptions(context: RequestContext) {
  const teamOptions = await db.select({ id: teams.id, name: teams.name }).from(teams).where(and(eq(teams.organizationId, context.organizationId), eq(teams.status, "ACTIVE"))).orderBy(asc(teams.name));
  const operatorOptions = await db
    .select({ id: organizationMembers.id, name: users.name, teamId: teamMembers.teamId })
    .from(teamMembers)
    .innerJoin(organizationMembers, and(eq(organizationMembers.organizationId, context.organizationId), eq(organizationMembers.id, teamMembers.memberId)))
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .innerJoin(teams, and(eq(teams.id, teamMembers.teamId), eq(teams.organizationId, context.organizationId)))
    .where(and(eq(teamMembers.organizationId, context.organizationId), eq(teams.status, "ACTIVE"), eq(organizationMembers.status, "ACTIVE"), eq(users.status, "ACTIVE")))
    .orderBy(asc(users.name));
  return { teams: teamOptions, operators: operatorOptions };
}

export async function getDashboardMetrics(context: RequestContext) {
  const conditions = [eq(tickets.organizationId, context.organizationId)];
  const scope = await requesterScope(context);
  if (scope) conditions.push(scope);
  const [byStatus, breached] = await Promise.all([
    db.select({ status: tickets.status, total: sql<number>`COUNT(*)` }).from(tickets).where(and(...conditions)).groupBy(tickets.status),
    context.permissions.has(PERMISSIONS.TICKETS_VIEW_ALL)
      ? db.select({ total: sql<number>`COUNT(DISTINCT ${slaInstances.ticketId})` }).from(slaInstances).where(and(eq(slaInstances.organizationId, context.organizationId), eq(slaInstances.state, "BREACHED")))
      : Promise.resolve([{ total: 0 }]),
  ]);
  const total = byStatus.reduce((sum, row) => sum + Number(row.total), 0);
  const active = byStatus.filter(({ status }) => !["RESOLVIDO", "ENCERRADO", "CANCELADO"].includes(status)).reduce((sum, row) => sum + Number(row.total), 0);
  const resolved = byStatus.filter(({ status }) => ["RESOLVIDO", "ENCERRADO"].includes(status)).reduce((sum, row) => sum + Number(row.total), 0);
  return { total, active, resolved, breached: Number(breached[0]?.total ?? 0) };
}
