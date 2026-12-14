import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { accounts, users } from "@/db/schema/auth";
import { clients, contacts } from "@/db/schema/clients";
import { memberRoles, organizationMembers, organizations, permissions, rolePermissions, roles } from "@/db/schema/organizations";
import { businessCalendars, businessHours, organizationSlaDefaults, slaPolicies, slaTargets } from "@/db/schema/sla";
import { teamMembers, teams } from "@/db/schema/teams";
import { categoryGroups, priorities, productCategories, ticketCategories, ticketEvents, tickets, ticketTypes } from "@/db/schema/tickets";
import { PERMISSIONS } from "@/lib/permissions";
import { allocateTicketSequence, formatTicketProtocol } from "@/server/tickets/protocol";

if (process.env.NODE_ENV === "production") throw new Error("O seed demonstrativo não pode ser executado em produção.");

const id = (suffix: string) => `00000000-0000-4000-8000-${suffix.padStart(12, "0")}`;
const organizationId = id("1");
const calendarId = id("2");
const policyId = id("3");
const clientId = id("4");
const contactId = id("5");
const teamId = id("6");
const categoryId = id("7");
const typeIncidentId = id("8");
const typeRequestId = id("9");

const prioritySeeds = [
  { id: id("10"), name: "Baixa", slug: "baixa", color: "#667085", icon: "arrow-down", sortOrder: 1, first: 480, resolution: 2400 },
  { id: id("11"), name: "Média", slug: "media", color: "#175CD3", icon: "minus", sortOrder: 2, first: 240, resolution: 1200 },
  { id: id("12"), name: "Alta", slug: "alta", color: "#B54708", icon: "arrow-up", sortOrder: 3, first: 60, resolution: 480 },
  { id: id("13"), name: "Crítica", slug: "critica", color: "#B42318", icon: "alert-triangle", sortOrder: 4, first: 15, resolution: 240 },
] as const;

const roleSeeds = [
  { id: id("20"), name: "Administrador", slug: "administrador", description: "Acesso administrativo completo" },
  { id: id("21"), name: "Técnico", slug: "tecnico", description: "Atendimento e gestão operacional" },
  { id: id("22"), name: "Solicitante", slug: "solicitante", description: "Portal de autoatendimento" },
] as const;

const permissionKeys = Object.values(PERMISSIONS);
const technicianPermissions = new Set([
  PERMISSIONS.TICKETS_CREATE, PERMISSIONS.TICKETS_VIEW_ALL, PERMISSIONS.TICKETS_ASSIGN,
  PERMISSIONS.TICKETS_CHANGE_STATUS, PERMISSIONS.TICKETS_REPLY_PUBLIC, PERMISSIONS.TICKETS_NOTE_INTERNAL,
  PERMISSIONS.ATTACHMENTS_UPLOAD,
]);
const requesterPermissions = new Set([
  PERMISSIONS.TICKETS_CREATE, PERMISSIONS.TICKETS_VIEW_OWN, PERMISSIONS.TICKETS_REPLY_PUBLIC, PERMISSIONS.ATTACHMENTS_UPLOAD,
]);

const userSeeds = [
  { id: id("30"), memberId: id("31"), accountId: id("32"), name: "Ana Administradora", email: "admin@polo.local", password: process.env.DEMO_ADMIN_PASSWORD ?? "Admin@PoloDesk2026", roleId: roleSeeds[0].id },
  { id: id("33"), memberId: id("34"), accountId: id("35"), name: "Carlos Técnico", email: "tecnico@polo.local", password: process.env.DEMO_TECH_PASSWORD ?? "Tecnico@PoloDesk2026", roleId: roleSeeds[1].id },
  { id: id("36"), memberId: id("37"), accountId: id("38"), name: "Marina Solicitante", email: "solicitante@polo.local", password: process.env.DEMO_REQUESTER_PASSWORD ?? "Solicitante@PoloDesk2026", roleId: roleSeeds[2].id },
] as const;

async function upsertBaseData() {
  await db.insert(organizations).values({ id: organizationId, name: "Polo Telecom Demonstração", slug: "polo-demo", timezone: "America/Manaus", status: "ACTIVE", settings: { locale: "pt-BR" } }).onDuplicateKeyUpdate({ set: { name: "Polo Telecom Demonstração", status: "ACTIVE" } });

  await db.insert(permissions).values(permissionKeys.map((key, index) => ({ id: id(String(100 + index)), key, module: key.split(":")[0]!, description: key }))).onDuplicateKeyUpdate({ set: { description: "Permissão do sistema" } });
  await db.insert(roles).values(roleSeeds.map((role) => ({ ...role, organizationId, isSystem: true, status: "ACTIVE" as const }))).onDuplicateKeyUpdate({ set: { status: "ACTIVE" } });

  const permissionRows = await db.select({ id: permissions.id, key: permissions.key }).from(permissions);
  for (const role of roleSeeds) {
    const allowed = role.slug === "administrador" ? permissionRows : role.slug === "tecnico" ? permissionRows.filter(({ key }) => technicianPermissions.has(key as never)) : permissionRows.filter(({ key }) => requesterPermissions.has(key as never));
    for (const permission of allowed) {
      const existing = await db.query.rolePermissions.findFirst({ where: and(eq(rolePermissions.roleId, role.id), eq(rolePermissions.permissionId, permission.id)) });
      if (!existing) await db.insert(rolePermissions).values({ id: randomUUID(), roleId: role.id, permissionId: permission.id });
    }
  }

  for (const user of userSeeds) {
    const password = await hashPassword(user.password);
    await db.insert(users).values({ id: user.id, name: user.name, email: user.email, emailVerified: true, status: "ACTIVE", mustChangePassword: false }).onDuplicateKeyUpdate({ set: { name: user.name, status: "ACTIVE" } });
    await db.insert(accounts).values({ id: user.accountId, accountId: user.id, providerId: "credential", issuer: "local:credential", userId: user.id, password }).onDuplicateKeyUpdate({ set: { password } });
    await db.insert(organizationMembers).values({ id: user.memberId, organizationId, userId: user.id, status: "ACTIVE" }).onDuplicateKeyUpdate({ set: { status: "ACTIVE" } });
    await db.insert(memberRoles).values({ id: randomUUID(), organizationId, memberId: user.memberId, roleId: user.roleId }).onDuplicateKeyUpdate({ set: { organizationId } });
  }

  await db.insert(clients).values({ id: clientId, organizationId, legalName: "Empresa Exemplo Comércio Ltda.", tradeName: "Empresa Exemplo", documentType: "CNPJ", documentNormalized: "12345678000190", primaryEmail: "contato@empresaexemplo.local", phoneDigits: "92999990000", status: "ACTIVE" }).onDuplicateKeyUpdate({ set: { tradeName: "Empresa Exemplo", status: "ACTIVE" } });
  await db.insert(contacts).values({ id: contactId, organizationId, clientId, portalMemberId: userSeeds[2].memberId, name: userSeeds[2].name, email: userSeeds[2].email, phoneDigits: "92999991111", canOpenTickets: true, canViewClientTickets: true, status: "ACTIVE" }).onDuplicateKeyUpdate({ set: { portalMemberId: userSeeds[2].memberId, status: "ACTIVE" } });
  await db.insert(teams).values({ id: teamId, organizationId, name: "NOC e Suporte", description: "Equipe de atendimento técnico", managerMemberId: userSeeds[1].memberId, status: "ACTIVE" }).onDuplicateKeyUpdate({ set: { status: "ACTIVE" } });
  await db.insert(teamMembers).values({ id: id("39"), organizationId, teamId, memberId: userSeeds[1].memberId }).onDuplicateKeyUpdate({ set: { organizationId } });

  await db.insert(ticketTypes).values([
    { id: typeIncidentId, organizationId, name: "Incidente", slug: "incidente", description: "Interrupção ou degradação", sortOrder: 1, status: "ACTIVE" },
    { id: typeRequestId, organizationId, name: "Solicitação", slug: "solicitacao", description: "Pedido de serviço ou informação", sortOrder: 2, status: "ACTIVE" },
  ]).onDuplicateKeyUpdate({ set: { status: "ACTIVE" } });
  await db.insert(priorities).values(prioritySeeds.map((priority) => ({
    id: priority.id,
    name: priority.name,
    slug: priority.slug,
    color: priority.color,
    icon: priority.icon,
    sortOrder: priority.sortOrder,
    organizationId,
    status: "ACTIVE" as const,
  }))).onDuplicateKeyUpdate({ set: { status: "ACTIVE" } });
  await db.insert(categoryGroups).values({ id: id("14"), organizationId, name: "Geral", slug: "geral" }).onDuplicateKeyUpdate({ set: { slug: "geral" } });
  const [defaultGroup] = await db.select({ id: categoryGroups.id }).from(categoryGroups).where(and(eq(categoryGroups.organizationId, organizationId), eq(categoryGroups.slug, "geral")));
  if (!defaultGroup) throw new Error("Grupo demonstrativo não encontrado.");
  const existingCategory = await db.query.ticketCategories.findFirst({ columns: { id: true }, where: eq(ticketCategories.id, categoryId) });
  await db.insert(ticketCategories).values({ id: categoryId, organizationId, catalogKind: "CATEGORY", name: "Conectividade", slug: "conectividade", description: "Links, latência e indisponibilidade", defaultTeamId: teamId, defaultPriorityId: prioritySeeds[1].id, defaultTypeId: typeIncidentId, customFields: [], status: "ACTIVE" }).onDuplicateKeyUpdate({ set: { status: "ACTIVE", defaultTeamId: teamId } });
  if (!existingCategory) await db.insert(productCategories).values({ id: randomUUID(), organizationId, groupId: defaultGroup.id, categoryId });

  await db.insert(businessCalendars).values({ id: calendarId, organizationId, name: "Comercial Manaus", timezone: "America/Manaus", is24x7: false, status: "ACTIVE" }).onDuplicateKeyUpdate({ set: { timezone: "America/Manaus", status: "ACTIVE" } });
  for (let weekday = 1; weekday <= 5; weekday += 1) {
    await db.insert(businessHours).values({ id: id(String(200 + weekday)), organizationId, calendarId, weekday, startTime: "08:00:00", endTime: "18:00:00" }).onDuplicateKeyUpdate({ set: { startTime: "08:00:00", endTime: "18:00:00" } });
  }
  await db.insert(slaPolicies).values({ id: policyId, organizationId, calendarId, name: "SLA padrão", description: "Política inicial do MVP", pauseFirstResponseStatuses: ["AGUARDANDO_CLIENTE", "PAUSADO"], pauseResolutionStatuses: ["AGUARDANDO_CLIENTE", "AGUARDANDO_TERCEIRO", "PAUSADO"], warningLevels: [75, 90], status: "ACTIVE" }).onDuplicateKeyUpdate({ set: { status: "ACTIVE" } });
  await db.insert(organizationSlaDefaults).values({ organizationId, policyId }).onDuplicateKeyUpdate({ set: { policyId } });
  for (const priority of prioritySeeds) {
    await db.insert(slaTargets).values({ id: id(String(300 + priority.sortOrder)), organizationId, policyId, priorityId: priority.id, firstResponseMinutes: priority.first, resolutionMinutes: priority.resolution }).onDuplicateKeyUpdate({ set: { firstResponseMinutes: priority.first, resolutionMinutes: priority.resolution } });
  }
}

async function seedTicket() {
  const ticketId = id("400");
  const existing = await db.query.tickets.findFirst({ columns: { id: true }, where: eq(tickets.id, ticketId) });
  if (existing) return;
  const now = new Date();
  await db.transaction(async (tx) => {
    const sequenceNumber = await allocateTicketSequence(tx, organizationId);
    const protocol = formatTicketProtocol(sequenceNumber);
    await tx.insert(tickets).values({ id: ticketId, organizationId, sequenceNumber, protocol, creationKey: id("401"), subject: "Oscilação no link principal", descriptionJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "O link principal apresenta perda de pacotes desde as 14h." }] }] }, descriptionText: "O link principal apresenta perda de pacotes desde as 14h.", clientId, requesterContactId: contactId, categoryId, typeId: typeIncidentId, priorityId: prioritySeeds[2].id, status: "EM_ATENDIMENTO", origin: "PORTAL", teamId, assigneeId: userSeeds[1].memberId, createdByMemberId: userSeeds[2].memberId, serviceStartedAt: now, createdAt: now, updatedAt: now });
    await tx.insert(ticketEvents).values({ id: id("402"), organizationId, ticketId, actorMemberId: userSeeds[2].memberId, type: "TICKET_CREATED", description: `Chamado ${protocol} aberto`, data: { seeded: true }, visibility: "PUBLIC", createdAt: now });
  });
}

async function main() {
  await upsertBaseData();
  await seedTicket();
  process.stdout.write("Seed demonstrativo aplicado.\n");
}

void main()
  .catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
