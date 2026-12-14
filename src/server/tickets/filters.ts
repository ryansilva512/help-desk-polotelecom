import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { contacts } from "@/db/schema/clients";
import { tickets, ticketFollowers } from "@/db/schema/tickets";
import { PERMISSIONS } from "@/lib/permissions";
import type { RequestContext } from "@/server/auth-context";

export type AnalyticalFilters = { teamId?: string; assigneeId?: string; clientId?: string; productId?: string; categoryId?: string; priorityId?: string; status?: string; queue?: string; dateFrom?: Date; dateTo?: Date; dateField?: "created" | "resolved" | "response"; age?: string; scope?: string; noTeam?: boolean; noProduct?: boolean; rootOnly?: boolean };
export const activeTicket = sql<boolean>`${tickets.status} NOT IN ('RESOLVIDO', 'ENCERRADO', 'CANCELADO')`;
// Keep correlation qualified even when Drizzle simplifies single-table SELECT fields.
const outerOrg = sql.raw("`tickets`.`organization_id`");
const outerId = sql.raw("`tickets`.`id`");
const outerCategory = sql.raw("`tickets`.`category_id`");
export const breachedTicket = sql<boolean>`EXISTS (SELECT 1 FROM sla_instances s WHERE s.organization_id = ${outerOrg} AND s.ticket_id = ${outerId} AND s.state = 'BREACHED')`;
export function dueTicket(now: Date) { return sql<boolean>`EXISTS (SELECT 1 FROM sla_instances s WHERE s.organization_id = ${outerOrg} AND s.ticket_id = ${outerId} AND s.state = 'RUNNING' AND s.completed_at IS NULL AND s.next_due_at > ${now} AND s.next_due_at <= ${new Date(now.getTime() + 4 * 3600000)})`; }
export const historicalProductId = sql<string>`CASE WHEN ${tickets.categoryPath} IS NULL THEN (SELECT CONVERT(c.group_id USING utf8mb4) COLLATE utf8mb4_bin FROM ticket_categories c WHERE c.organization_id = ${outerOrg} AND c.id = ${outerCategory}) ELSE NULLIF(JSON_UNQUOTE(JSON_EXTRACT(${tickets.categoryPath}, '$.groupId')), 'null') END`;
export const historicalProductName = sql<string>`CASE WHEN ${tickets.categoryPath} IS NULL THEN COALESCE((SELECT CONVERT(g.name USING utf8mb4) COLLATE utf8mb4_bin FROM ticket_categories c JOIN category_groups g ON g.organization_id = c.organization_id AND g.id = c.group_id WHERE c.organization_id = ${outerOrg} AND c.id = ${outerCategory}), 'Sem produto associado') ELSE COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(${tickets.categoryPath}, '$.groupName')), 'null'), 'Sem produto associado') END`;

export async function requesterScope(context: RequestContext) {
  if (context.permissions.has(PERMISSIONS.TICKETS_VIEW_ALL)) return undefined;
  const linked = await db.select({ id: contacts.id, clientId: contacts.clientId, canViewClientTickets: contacts.canViewClientTickets }).from(contacts).where(and(eq(contacts.organizationId, context.organizationId), eq(contacts.portalMemberId, context.memberId)));
  const contactIds = linked.map(item => item.id);
  const clientIds = linked.filter(item => item.canViewClientTickets).map(item => item.clientId);
  const conditions: SQL[] = [eq(tickets.assigneeId, context.memberId)];
  if (contactIds.length) {
    conditions.push(inArray(tickets.requesterContactId, contactIds));
    conditions.push(sql`EXISTS (SELECT 1 FROM ${ticketFollowers} WHERE ${ticketFollowers.organizationId} = ${tickets.organizationId} AND ${ticketFollowers.ticketId} = ${tickets.id} AND ${inArray(ticketFollowers.contactId, contactIds)})`);
  }
  if (clientIds.length) conditions.push(inArray(tickets.clientId, clientIds));
  return or(...conditions);
}

export async function analyticalConditions(context: RequestContext, filters: AnalyticalFilters, now = new Date()) {
  const conditions: SQL[] = [eq(tickets.organizationId, context.organizationId)];
  const scope = await requesterScope(context);
  if (scope) conditions.push(scope);
  if (filters.teamId) conditions.push(eq(tickets.teamId, filters.teamId));
  if (filters.assigneeId) conditions.push(eq(tickets.assigneeId, filters.assigneeId));
  if (filters.clientId) conditions.push(eq(tickets.clientId, filters.clientId));
  if (filters.priorityId) conditions.push(eq(tickets.priorityId, filters.priorityId));
  if (filters.noTeam) conditions.push(sql`${tickets.teamId} IS NULL`);
  if (filters.noProduct) conditions.push(sql`${historicalProductId} IS NULL`);
  if (filters.productId) conditions.push(eq(historicalProductId, filters.productId));
  if (filters.categoryId) conditions.push(filters.rootOnly ? sql`(JSON_UNQUOTE(JSON_EXTRACT(${tickets.categoryPath}, '$.ids[0]')) = ${filters.categoryId} OR (${tickets.categoryPath} IS NULL AND ${tickets.categoryId} = ${filters.categoryId}))` : sql`(JSON_CONTAINS(JSON_EXTRACT(${tickets.categoryPath}, '$.ids'), ${JSON.stringify(filters.categoryId)}) OR (${tickets.categoryPath} IS NULL AND ${tickets.categoryId} = ${filters.categoryId}))`);
  if (filters.scope === "mine") conditions.push(eq(tickets.assigneeId, context.memberId));
  if (filters.scope === "teams") conditions.push(sql`EXISTS (SELECT 1 FROM team_members m WHERE m.organization_id = ${tickets.organizationId} AND m.team_id = ${tickets.teamId} AND m.member_id = ${context.memberId})`);
  if (filters.queue === "active" || filters.queue === "unassigned" || filters.queue === "breached" || filters.queue === "due") conditions.push(activeTicket);
  if (filters.queue === "unassigned") conditions.push(sql`${tickets.assigneeId} IS NULL`);
  if (filters.queue === "breached") conditions.push(breachedTicket);
  if (filters.queue === "due") conditions.push(dueTicket(now));
  const ageDays: Record<string, [number, number | null]> = { day: [0, 1], three: [1, 3], week: [3, 7], older: [7, null] };
  if (filters.age && ageDays[filters.age]) {
    const [min, max] = ageDays[filters.age]!;
    conditions.push(activeTicket, sql`${tickets.createdAt} <= ${new Date(now.getTime() - min * 86400000)}`);
    if (max !== null) conditions.push(sql`${tickets.createdAt} > ${new Date(now.getTime() - max * 86400000)}`);
  }
  const dateColumn = filters.dateField === "resolved" ? tickets.resolvedAt : filters.dateField === "response" ? tickets.firstResponseAt : tickets.createdAt;
  if (filters.dateField === "resolved") conditions.push(sql`${tickets.status} IN ('RESOLVIDO', 'ENCERRADO')`);
  if (filters.dateFrom) conditions.push(sql`${dateColumn} >= ${filters.dateFrom}`);
  if (filters.dateTo) conditions.push(sql`${dateColumn} < ${filters.dateTo}`);
  return conditions;
}
