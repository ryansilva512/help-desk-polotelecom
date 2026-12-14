import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { clients, contacts } from "@/db/schema/clients";
import { memberRoles, organizationMembers, roles } from "@/db/schema/organizations";
import { teamMembers, teams } from "@/db/schema/teams";
import { categoryGroups, priorities, ticketCategories, ticketTypes } from "@/db/schema/tickets";
import { users } from "@/db/schema/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { writeAuditLog } from "@/server/audit";
import { ClientObservationsError, clientObservationsVersion, setClientObservations } from "@/lib/client-observations";

export async function createClient(input: { tradeName: string; legalName: string; document?: string; email?: string; phone?: string }) {
  const context = await requireRequestContext([PERMISSIONS.CLIENTS_MANAGE]);
  const data = z.object({ tradeName: z.string().trim().min(2).max(200), legalName: z.string().trim().min(2).max(200), document: z.string().optional(), email: z.union([z.email(), z.literal("")]).optional(), phone: z.string().optional() }).parse(input);
  const entityId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(clients).values({ id: entityId, organizationId: context.organizationId, tradeName: data.tradeName, legalName: data.legalName, documentType: data.document?.replace(/\D/g, "").length === 14 ? "CNPJ" : data.document ? "OTHER" : undefined, documentNormalized: data.document?.replace(/\D/g, "") || undefined, primaryEmail: data.email || undefined, phoneDigits: data.phone?.replace(/\D/g, "") || undefined, status: "ACTIVE" });
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "CLIENT_CREATED", entityType: "client", entityId, newValue: { tradeName: data.tradeName } });
  });
}

export async function createContact(input: { clientId: string; name: string; email?: string; phone?: string }) {
  const context = await requireRequestContext([PERMISSIONS.CLIENTS_MANAGE]);
  const data = z.object({ clientId: z.uuid(), name: z.string().trim().min(2).max(180), email: z.union([z.email(), z.literal("")]).optional(), phone: z.string().optional() }).parse(input);
  const client = await db.query.clients.findFirst({ columns: { id: true }, where: and(eq(clients.organizationId, context.organizationId), eq(clients.id, data.clientId)) });
  if (!client) throw new Error("Cliente inválido.");
  const entityId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(contacts).values({ id: entityId, organizationId: context.organizationId, clientId: data.clientId, name: data.name, email: data.email || undefined, phoneDigits: data.phone?.replace(/\D/g, "") || undefined, status: "ACTIVE" });
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "CONTACT_CREATED", entityType: "contact", entityId, newValue: { name: data.name, clientId: data.clientId } });
  });
}

export async function createTeam(input: { name: string; description?: string }) {
  const context = await requireRequestContext([PERMISSIONS.TEAMS_MANAGE]);
  const data = z.object({ name: z.string().trim().min(2).max(140), description: z.string().trim().max(2000).optional() }).parse(input);
  const entityId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(teams).values({ id: entityId, organizationId: context.organizationId, name: data.name, description: data.description, status: "ACTIVE" });
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "TEAM_CREATED", entityType: "team", entityId, newValue: { name: data.name } });
  });
}

export async function createTicketType(input: { name: string }) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const name = z.string().trim().min(2).max(100).parse(input.name);
  const entityId = randomUUID();
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  await db.transaction(async (tx) => { await tx.insert(ticketTypes).values({ id: entityId, organizationId: context.organizationId, name, slug, status: "ACTIVE" }); await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "TICKET_TYPE_CREATED", entityType: "ticket_type", entityId, newValue: { name } }); });
}

export async function createPriority(input: { name: string; color: string }) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const data = z.object({ name: z.string().trim().min(2).max(80), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/) }).parse(input);
  const entityId = randomUUID();
  const slug = data.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  await db.transaction(async (tx) => { await tx.insert(priorities).values({ id: entityId, organizationId: context.organizationId, name: data.name, slug, color: data.color, icon: "circle", status: "ACTIVE" }); await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "PRIORITY_CREATED", entityType: "priority", entityId, newValue: data }); });
}

export async function createCategory(input: { name: string; defaultTeamId?: string }) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const data = z.object({ name: z.string().trim().min(2).max(140), defaultTeamId: z.union([z.uuid(), z.literal("")]).optional() }).parse(input);
  const entityId = randomUUID();
  const slug = data.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  await db.transaction(async (tx) => {
    const groupId = randomUUID();
    await tx.insert(categoryGroups).values({ id: groupId, organizationId: context.organizationId, name: "Geral", slug: "geral" }).onDuplicateKeyUpdate({ set: { slug: "geral" } });
    const [group] = await tx.select({ id: categoryGroups.id }).from(categoryGroups).where(and(eq(categoryGroups.organizationId, context.organizationId), eq(categoryGroups.slug, "geral")));
    if (!group) throw new Error("Não foi possível localizar o grupo padrão.");
    if (group.id === groupId) await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "CATEGORY_GROUP_CREATED", entityType: "category_group", entityId: groupId, newValue: { name: "Geral" } });
    await tx.insert(ticketCategories).values({ id: entityId, organizationId: context.organizationId, groupId: group.id, name: data.name, slug, defaultTeamId: data.defaultTeamId || undefined, customFields: [], status: "ACTIVE" });
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "CATEGORY_CREATED", entityType: "ticket_category", entityId, newValue: data });
  });
}

export async function getAdminData(organizationId: string) {
  const [clientRows, contactRows, teamRows, teamMemberRows, memberRoleRows, userRows, roleRows, typeRows, priorityRows, categoryRows] = await Promise.all([
    db.select().from(clients).where(eq(clients.organizationId, organizationId)).orderBy(asc(clients.tradeName)),
    db.select({ id: contacts.id, name: contacts.name, email: contacts.email, phoneDigits: contacts.phoneDigits, clientId: contacts.clientId, portalMemberId: contacts.portalMemberId, status: contacts.status }).from(contacts).where(eq(contacts.organizationId, organizationId)).orderBy(asc(contacts.name)),
    db.select().from(teams).where(eq(teams.organizationId, organizationId)).orderBy(asc(teams.name)),
    db.select({ teamId: teamMembers.teamId, memberId: teamMembers.memberId }).from(teamMembers).where(eq(teamMembers.organizationId, organizationId)),
    db.select({ roleId: memberRoles.roleId, memberId: memberRoles.memberId }).from(memberRoles).where(eq(memberRoles.organizationId, organizationId)),
    db.select({ memberId: organizationMembers.id, name: users.name, email: users.email, status: organizationMembers.status }).from(organizationMembers).innerJoin(users, eq(users.id, organizationMembers.userId)).where(eq(organizationMembers.organizationId, organizationId)).orderBy(asc(users.name)),
    db.select({ id: roles.id, name: roles.name }).from(roles).where(and(eq(roles.organizationId, organizationId), eq(roles.status, "ACTIVE"))).orderBy(asc(roles.name)),
    db.select().from(ticketTypes).where(eq(ticketTypes.organizationId, organizationId)).orderBy(asc(ticketTypes.sortOrder), asc(ticketTypes.name)),
    db.select().from(priorities).where(eq(priorities.organizationId, organizationId)).orderBy(asc(priorities.sortOrder), asc(priorities.name)),
    db.select().from(ticketCategories).where(eq(ticketCategories.organizationId, organizationId)).orderBy(asc(ticketCategories.sortOrder), asc(ticketCategories.name)),
  ]);
  return { clients: clientRows, contacts: contactRows, teams: teamRows, teamMembers: teamMemberRows, memberRoles: memberRoleRows, users: userRows, roles: roleRows, types: typeRows, priorities: priorityRows, categories: categoryRows };
}

const statusSchema = z.enum(["ACTIVE", "DISABLED"]);
const slugify = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export async function updateClient(input: { id: string; tradeName: string; legalName: string; email?: string; phone?: string }) {
  const context = await requireRequestContext([PERMISSIONS.CLIENTS_MANAGE]);
  const data = z.object({ id: z.uuid(), tradeName: z.string().trim().min(2).max(200), legalName: z.string().trim().min(2).max(200), email: z.union([z.email(), z.literal("")]).optional(), phone: z.string().optional() }).parse(input);
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(clients).where(and(eq(clients.organizationId, context.organizationId), eq(clients.id, data.id))).for("update");
    if (!current) throw new Error("Cliente não encontrado.");
    await tx.update(clients).set({ tradeName: data.tradeName, legalName: data.legalName, primaryEmail: data.email || null, phoneDigits: data.phone?.replace(/\D/g, "") || null }).where(and(eq(clients.organizationId, context.organizationId), eq(clients.id, data.id)));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "CLIENT_UPDATED", entityType: "client", entityId: data.id, previousValue: { tradeName: current.tradeName, legalName: current.legalName }, newValue: { tradeName: data.tradeName, legalName: data.legalName } });
  });
}

export async function setClientStatus(id: string, status: "ACTIVE" | "DISABLED") {
  const context = await requireRequestContext([PERMISSIONS.CLIENTS_MANAGE]);
  const entityId = z.uuid().parse(id); const nextStatus = statusSchema.parse(status);
  await db.transaction(async (tx) => {
    const [current] = await tx.select({ status: clients.status }).from(clients).where(and(eq(clients.organizationId, context.organizationId), eq(clients.id, entityId))).for("update");
    if (!current) throw new Error("Cliente não encontrado.");
    await tx.update(clients).set({ status: nextStatus, disabledAt: nextStatus === "DISABLED" ? new Date() : null }).where(and(eq(clients.organizationId, context.organizationId), eq(clients.id, entityId)));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: `CLIENT_${nextStatus}`, entityType: "client", entityId, previousValue: { status: current.status }, newValue: { status: nextStatus } });
  });
}

export async function updateClientObservations(input: { id: string; observations: string; version: string }) {
  const context = await requireRequestContext([PERMISSIONS.CLIENTS_MANAGE]);
  const data = z.object({ id: z.uuid(), observations: z.string().max(65_535), version: z.string().regex(/^[a-f0-9]{64}$/) }).parse(input);
  return db.transaction(async (tx) => {
    const [current] = await tx.select({ notes: clients.notes }).from(clients)
      .where(and(eq(clients.organizationId, context.organizationId), eq(clients.id, data.id))).for("update");
    if (!current) throw new ClientObservationsError("Cliente não encontrado.");
    if (clientObservationsVersion(current.notes) !== data.version) {
      throw new ClientObservationsError("As observações foram alteradas em outra aba. Copie seu texto e atualize a página antes de salvar novamente.");
    }
    const notes = setClientObservations(current.notes, data.observations);
    if (notes !== current.notes) {
      await tx.update(clients).set({ notes }).where(and(eq(clients.organizationId, context.organizationId), eq(clients.id, data.id)));
      await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "CLIENT_OBSERVATIONS_UPDATED", entityType: "client", entityId: data.id });
    }
    return { version: clientObservationsVersion(notes) };
  });
}

export async function updateContact(input: { id: string; clientId: string; name: string; email?: string; phone?: string }) {
  const context = await requireRequestContext([PERMISSIONS.CLIENTS_MANAGE]);
  const data = z.object({ id: z.uuid(), clientId: z.uuid(), name: z.string().trim().min(2).max(180), email: z.union([z.email(), z.literal("")]).optional(), phone: z.string().optional() }).parse(input);
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(contacts).where(and(eq(contacts.organizationId, context.organizationId), eq(contacts.id, data.id))).for("update");
    const client = await tx.query.clients.findFirst({ columns: { id: true }, where: and(eq(clients.organizationId, context.organizationId), eq(clients.id, data.clientId)) });
    if (!current || !client) throw new Error("Contato ou cliente não encontrado.");
    await tx.update(contacts).set({ clientId: data.clientId, name: data.name, email: data.email || null, phoneDigits: data.phone?.replace(/\D/g, "") || null }).where(and(eq(contacts.organizationId, context.organizationId), eq(contacts.id, data.id)));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "CONTACT_UPDATED", entityType: "contact", entityId: data.id, previousValue: { name: current.name, clientId: current.clientId }, newValue: { name: data.name, clientId: data.clientId } });
  });
}

export async function setContactStatus(id: string, status: "ACTIVE" | "DISABLED") {
  const context = await requireRequestContext([PERMISSIONS.CLIENTS_MANAGE]);
  const entityId = z.uuid().parse(id); const nextStatus = statusSchema.parse(status);
  await db.transaction(async (tx) => {
    const [current] = await tx.select({ status: contacts.status }).from(contacts).where(and(eq(contacts.organizationId, context.organizationId), eq(contacts.id, entityId))).for("update");
    if (!current) throw new Error("Contato não encontrado.");
    await tx.update(contacts).set({ status: nextStatus }).where(and(eq(contacts.organizationId, context.organizationId), eq(contacts.id, entityId)));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: `CONTACT_${nextStatus}`, entityType: "contact", entityId, previousValue: { status: current.status }, newValue: { status: nextStatus } });
  });
}

export async function updateTeam(input: { id: string; name: string; description?: string }) {
  const context = await requireRequestContext([PERMISSIONS.TEAMS_MANAGE]);
  const data = z.object({ id: z.uuid(), name: z.string().trim().min(2).max(140), description: z.string().trim().max(2000).optional() }).parse(input);
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(teams).where(and(eq(teams.organizationId, context.organizationId), eq(teams.id, data.id))).for("update");
    if (!current) throw new Error("Equipe não encontrada.");
    await tx.update(teams).set({ name: data.name, description: data.description || null }).where(and(eq(teams.organizationId, context.organizationId), eq(teams.id, data.id)));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "TEAM_UPDATED", entityType: "team", entityId: data.id, previousValue: { name: current.name }, newValue: { name: data.name } });
  });
}

export async function setTeamStatus(id: string, status: "ACTIVE" | "DISABLED") {
  const context = await requireRequestContext([PERMISSIONS.TEAMS_MANAGE]);
  const entityId = z.uuid().parse(id); const nextStatus = statusSchema.parse(status);
  await db.transaction(async (tx) => {
    const [current] = await tx.select({ status: teams.status }).from(teams).where(and(eq(teams.organizationId, context.organizationId), eq(teams.id, entityId))).for("update");
    if (!current) throw new Error("Equipe não encontrada.");
    await tx.update(teams).set({ status: nextStatus }).where(and(eq(teams.organizationId, context.organizationId), eq(teams.id, entityId)));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: `TEAM_${nextStatus}`, entityType: "team", entityId, previousValue: { status: current.status }, newValue: { status: nextStatus } });
  });
}

export async function updateTicketType(input: { id: string; name: string; status: "ACTIVE" | "DISABLED" }) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const data = z.object({ id: z.uuid(), name: z.string().trim().min(2).max(100), status: statusSchema }).parse(input);
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(ticketTypes).where(and(eq(ticketTypes.organizationId, context.organizationId), eq(ticketTypes.id, data.id))).for("update");
    if (!current) throw new Error("Tipo não encontrado.");
    await tx.update(ticketTypes).set({ name: data.name, slug: slugify(data.name), status: data.status }).where(and(eq(ticketTypes.organizationId, context.organizationId), eq(ticketTypes.id, data.id)));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "TICKET_TYPE_UPDATED", entityType: "ticket_type", entityId: data.id, previousValue: { name: current.name, status: current.status }, newValue: { name: data.name, status: data.status } });
  });
}

export async function updatePriority(input: { id: string; name: string; color: string; status: "ACTIVE" | "DISABLED" }) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const data = z.object({ id: z.uuid(), name: z.string().trim().min(2).max(80), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/), status: statusSchema }).parse(input);
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(priorities).where(and(eq(priorities.organizationId, context.organizationId), eq(priorities.id, data.id))).for("update");
    if (!current) throw new Error("Prioridade não encontrada.");
    await tx.update(priorities).set({ name: data.name, slug: slugify(data.name), color: data.color, status: data.status }).where(and(eq(priorities.organizationId, context.organizationId), eq(priorities.id, data.id)));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "PRIORITY_UPDATED", entityType: "priority", entityId: data.id, previousValue: { name: current.name, status: current.status }, newValue: { name: data.name, color: data.color, status: data.status } });
  });
}

export async function updateCategory(input: { id: string; name: string; defaultTeamId?: string; status: "ACTIVE" | "DISABLED" }) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const data = z.object({ id: z.uuid(), name: z.string().trim().min(2).max(140), defaultTeamId: z.union([z.uuid(), z.literal("")]).optional(), status: statusSchema }).parse(input);
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(ticketCategories).where(and(eq(ticketCategories.organizationId, context.organizationId), eq(ticketCategories.id, data.id))).for("update");
    if (!current) throw new Error("Categoria não encontrada.");
    if (data.defaultTeamId) {
      const team = await tx.query.teams.findFirst({ columns: { id: true }, where: and(eq(teams.organizationId, context.organizationId), eq(teams.id, data.defaultTeamId), eq(teams.status, "ACTIVE")) });
      if (!team) throw new Error("Equipe padrão inválida.");
    }
    await tx.update(ticketCategories).set({ name: data.name, slug: slugify(data.name), defaultTeamId: data.defaultTeamId || null, status: data.status }).where(and(eq(ticketCategories.organizationId, context.organizationId), eq(ticketCategories.id, data.id)));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "CATEGORY_UPDATED", entityType: "ticket_category", entityId: data.id, previousValue: { name: current.name, status: current.status }, newValue: { name: data.name, defaultTeamId: data.defaultTeamId || null, status: data.status } });
  });
}
