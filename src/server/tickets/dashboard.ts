import { DateTime } from "luxon";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { organizations, organizationMembers } from "@/db/schema/organizations";
import { users } from "@/db/schema/auth";
import { teams } from "@/db/schema/teams";
import { clients } from "@/db/schema/clients";
import { priorities, tickets, ticketCategories } from "@/db/schema/tickets";
import { slaInstances } from "@/db/schema/sla";
import { PERMISSIONS } from "@/lib/permissions";
import { dashboardBucketSeconds, dashboardPeriod, queryValue, type DashboardParams } from "@/lib/dashboard";
import type { RequestContext } from "@/server/auth-context";
import { activeTicket, analyticalConditions, breachedTicket, dueTicket, historicalProductId, historicalProductName, type AnalyticalFilters } from "./filters";

const count = sql<number>`COUNT(*)`;
const n = (value: unknown) => Number(value ?? 0);
const nullableNumber = (value: unknown) => value === null || value === undefined ? null : Number(value);

export async function getDashboard(context: RequestContext, params: DashboardParams, now = new Date()) {
  const manager = context.permissions.has(PERMISSIONS.ADMIN_ACCESS) && context.permissions.has(PERMISSIONS.TICKETS_VIEW_ALL);
  const staff = context.permissions.has(PERMISSIONS.TICKETS_VIEW_ALL);
  const profile = manager ? "manager" : staff ? "technician" : "requester";
  const [organization] = await db.select({ timezone: organizations.timezone }).from(organizations).where(eq(organizations.id, context.organizationId));
  const period = dashboardPeriod(params, organization?.timezone ?? "America/Manaus", now);
  const filters: AnalyticalFilters = manager ? {
    teamId: queryValue(params.equipe), assigneeId: queryValue(params.tecnico), clientId: queryValue(params.cliente), productId: queryValue(params.produto), categoryId: queryValue(params.categoria),
  } : profile === "technician" ? { scope: queryValue(params.escopo) === "teams" ? "teams" : "mine" } : {};
  const conditions = await analyticalConditions(context, filters, now);
  const where = and(...conditions);
  const isActive = and(where, activeTicket);
  const createdCurrent = sql`${tickets.createdAt} >= ${period.start} AND ${tickets.createdAt} < ${period.end}`;
  const createdPrevious = sql`${tickets.createdAt} >= ${period.previousStart} AND ${tickets.createdAt} < ${period.start}`;
  const resolvedCurrent = sql`${tickets.resolvedAt} >= ${period.start} AND ${tickets.resolvedAt} < ${period.end} AND ${tickets.status} IN ('RESOLVIDO', 'ENCERRADO')`;
  const resolvedPrevious = sql`${tickets.resolvedAt} >= ${period.previousStart} AND ${tickets.resolvedAt} < ${period.start} AND ${tickets.status} IN ('RESOLVIDO', 'ENCERRADO')`;
  const respondedCurrent = sql`${tickets.firstResponseAt} >= ${period.start} AND ${tickets.firstResponseAt} < ${period.end}`;
  const respondedPrevious = sql`${tickets.firstResponseAt} >= ${period.previousStart} AND ${tickets.firstResponseAt} < ${period.start}`;
  const productName = historicalProductName;
  const categoryName = sql<string>`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${tickets.categoryPath}, '$.names[0]')), ${ticketCategories.name}, 'Sem classificação')`;
  const rootId = sql<string>`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${tickets.categoryPath}, '$.ids[0]')), CONVERT(${tickets.categoryId} USING utf8mb4) COLLATE utf8mb4_bin)`;
  const bucketSeconds = dashboardBucketSeconds(period);
  const bucket = (field: SQL | typeof tickets.createdAt | typeof tickets.resolvedAt) => sql<string>`DATE_FORMAT(FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(${field}) / ${bucketSeconds}) * ${bucketSeconds}), '%Y-%m-%d %H:%i:%s')`;
  const age = sql<string>`CASE WHEN TIMESTAMPDIFF(SECOND, ${tickets.createdAt}, ${now}) < 86400 THEN 'day' WHEN TIMESTAMPDIFF(SECOND, ${tickets.createdAt}, ${now}) < 259200 THEN 'three' WHEN TIMESTAMPDIFF(SECOND, ${tickets.createdAt}, ${now}) < 604800 THEN 'week' ELSE 'older' END`;

  const [summaryRows, statuses, priorityRows, teamRows, operatorRows, ages, productRows, categoryRows, createdRows, resolvedRows, slaRows, filterOptions] = await Promise.all([
    db.select({
      total: count,
      active: sql<number>`SUM(CASE WHEN ${activeTicket} THEN 1 ELSE 0 END)`,
      unassigned: sql<number>`SUM(CASE WHEN ${activeTicket} AND ${tickets.assigneeId} IS NULL THEN 1 ELSE 0 END)`,
      breached: sql<number>`SUM(CASE WHEN ${activeTicket} AND ${breachedTicket} THEN 1 ELSE 0 END)`,
      due: sql<number>`SUM(CASE WHEN ${activeTicket} AND ${dueTicket(now)} THEN 1 ELSE 0 END)`,
      waiting: sql<number>`SUM(CASE WHEN ${tickets.status} = 'AGUARDANDO_CLIENTE' THEN 1 ELSE 0 END)`,
      created: sql<number>`SUM(CASE WHEN ${createdCurrent} THEN 1 ELSE 0 END)`,
      previousCreated: sql<number>`SUM(CASE WHEN ${createdPrevious} THEN 1 ELSE 0 END)`,
      resolved: sql<number>`SUM(CASE WHEN ${resolvedCurrent} THEN 1 ELSE 0 END)`,
      previousResolved: sql<number>`SUM(CASE WHEN ${resolvedPrevious} THEN 1 ELSE 0 END)`,
      responseSeconds: sql<number | null>`AVG(CASE WHEN ${respondedCurrent} THEN GREATEST(0, TIMESTAMPDIFF(SECOND, ${tickets.createdAt}, ${tickets.firstResponseAt})) END)`,
      previousResponseSeconds: sql<number | null>`AVG(CASE WHEN ${respondedPrevious} THEN GREATEST(0, TIMESTAMPDIFF(SECOND, ${tickets.createdAt}, ${tickets.firstResponseAt})) END)`,
      responseSample: sql<number>`SUM(CASE WHEN ${respondedCurrent} THEN 1 ELSE 0 END)`,
      resolutionSeconds: sql<number | null>`AVG(CASE WHEN ${resolvedCurrent} THEN GREATEST(0, TIMESTAMPDIFF(SECOND, ${tickets.createdAt}, ${tickets.resolvedAt})) END)`,
      previousResolutionSeconds: sql<number | null>`AVG(CASE WHEN ${resolvedPrevious} THEN GREATEST(0, TIMESTAMPDIFF(SECOND, ${tickets.createdAt}, ${tickets.resolvedAt})) END)`,
    }).from(tickets).where(where),
    db.select({ id: tickets.status, total: count }).from(tickets).where(isActive).groupBy(tickets.status),
    db.select({ id: priorities.id, name: priorities.name, total: count }).from(tickets).innerJoin(priorities, and(eq(priorities.organizationId, tickets.organizationId), eq(priorities.id, tickets.priorityId))).where(isActive).groupBy(priorities.id, priorities.name).orderBy(desc(count)),
    staff ? db.select({ id: teams.id, name: teams.name, total: count }).from(tickets).leftJoin(teams, and(eq(teams.organizationId, tickets.organizationId), eq(teams.id, tickets.teamId))).where(isActive).groupBy(teams.id, teams.name).orderBy(desc(count)).limit(10) : Promise.resolve([]),
    staff ? db.select({ id: tickets.assigneeId, name: users.name, total: count }).from(tickets).leftJoin(organizationMembers, and(eq(organizationMembers.organizationId, tickets.organizationId), eq(organizationMembers.id, tickets.assigneeId))).leftJoin(users, eq(users.id, organizationMembers.userId)).where(isActive).groupBy(tickets.assigneeId, users.name).orderBy(desc(count)).limit(10) : Promise.resolve([]),
    db.select({ id: age, total: count }).from(tickets).where(isActive).groupBy(age),
    db.select({ id: historicalProductId.as("product_key"), name: sql<string>`MIN(${productName})`, total: count }).from(tickets).where(and(where, createdCurrent)).groupBy(sql.raw("`product_key`")).orderBy(desc(count)).limit(10),
    db.select({ id: rootId.as("root_key"), name: sql<string>`MIN(${categoryName})`, total: count }).from(tickets).leftJoin(ticketCategories, and(eq(ticketCategories.organizationId, tickets.organizationId), eq(ticketCategories.id, tickets.categoryId))).where(and(where, createdCurrent)).groupBy(sql.raw("`root_key`")).orderBy(desc(count)).limit(10),
    db.select({ bucket: bucket(tickets.createdAt), total: count }).from(tickets).where(and(where, createdCurrent)).groupBy(bucket(tickets.createdAt)),
    db.select({ bucket: bucket(tickets.resolvedAt), total: count }).from(tickets).where(and(where, resolvedCurrent)).groupBy(bucket(tickets.resolvedAt)),
    staff ? db.select({ metric: slaInstances.metric, state: slaInstances.state, total: count }).from(slaInstances).innerJoin(tickets, and(eq(tickets.organizationId, slaInstances.organizationId), eq(tickets.id, slaInstances.ticketId))).where(and(where, sql`${slaInstances.completedAt} >= ${period.start} AND ${slaInstances.completedAt} < ${period.end}`, sql`${slaInstances.state} IN ('MET', 'BREACHED')`)).groupBy(slaInstances.metric, slaInstances.state) : Promise.resolve([]),
    manager ? getDashboardFilterOptions(context) : Promise.resolve({ teams: [], operators: [], clients: [], products: [], categories: [] }),
  ]);
  const raw = summaryRows[0];
  const summary = { total: n(raw?.total), active: n(raw?.active), unassigned: n(raw?.unassigned), breached: n(raw?.breached), due: n(raw?.due), waiting: n(raw?.waiting), created: n(raw?.created), previousCreated: n(raw?.previousCreated), resolved: n(raw?.resolved), previousResolved: n(raw?.previousResolved), responseSeconds: nullableNumber(raw?.responseSeconds), previousResponseSeconds: nullableNumber(raw?.previousResponseSeconds), responseSample: n(raw?.responseSample), resolutionSeconds: nullableNumber(raw?.resolutionSeconds), previousResolutionSeconds: nullableNumber(raw?.previousResolutionSeconds) };
  const trend = Array.from({ length: period.days }, (_, index) => ({ date: DateTime.fromJSDate(period.start, { zone: period.zone }).plus({ days: index }).toISODate()!, created: 0, resolved: 0 }));
  const byDay = new Map(trend.map(day => [day.date, day]));
  for (const [field, rows] of [["created", createdRows], ["resolved", resolvedRows]] as const) for (const row of rows) {
    const day = byDay.get(DateTime.fromSQL(row.bucket, { zone: "utc" }).setZone(period.zone).toISODate() ?? "");
    if (day) day[field] += n(row.total);
  }
  const sla = (["FIRST_RESPONSE", "RESOLUTION"] as const).map(metric => {
    const met = n(slaRows.find(row => row.metric === metric && row.state === "MET")?.total);
    const breached = n(slaRows.find(row => row.metric === metric && row.state === "BREACHED")?.total);
    return { metric, met, breached, rate: met + breached ? met / (met + breached) * 100 : null };
  });
  const normalized = <T extends { total: number }>(rows: T[]) => rows.map(row => ({ ...row, total: n(row.total) }));
  return { profile, filters, period, summary, statuses: normalized(statuses), priorities: normalized(priorityRows), teams: normalized(teamRows), operators: normalized(operatorRows), ages: normalized(ages), products: normalized(productRows), categories: normalized(categoryRows), trend, sla, options: filterOptions, updatedAt: now };
}

async function getDashboardFilterOptions(context: RequestContext) {
  const org = context.organizationId;
  const [teamOptions, operatorOptions, clientOptions, products, categories] = await Promise.all([
    db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.organizationId, org)).orderBy(asc(teams.name)),
    db.select({ id: organizationMembers.id, name: users.name }).from(organizationMembers).innerJoin(users, eq(users.id, organizationMembers.userId)).where(eq(organizationMembers.organizationId, org)).orderBy(asc(users.name)),
    db.select({ id: clients.id, name: clients.tradeName }).from(clients).where(eq(clients.organizationId, org)).orderBy(asc(clients.tradeName)),
    db.select({ id: historicalProductId.as("product_key"), name: sql<string>`MIN(${historicalProductName})` }).from(tickets).where(eq(tickets.organizationId, org)).groupBy(sql.raw("`product_key`")),
    db.select({ id: ticketCategories.id, name: ticketCategories.name }).from(ticketCategories).where(eq(ticketCategories.organizationId, org)).orderBy(asc(ticketCategories.name)),
  ]);
  return { teams: teamOptions, operators: operatorOptions, clients: clientOptions, products: products.filter(item => item.id && item.id !== "null"), categories };
}
