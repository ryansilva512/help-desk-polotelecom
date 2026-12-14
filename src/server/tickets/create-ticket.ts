import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { businessCalendars, businessHours, categorySlaPolicies, clientSlaPolicies, holidays, organizationSlaDefaults, slaInstances, slaTargets } from "@/db/schema/sla";
import { clientUnits, clients, contacts } from "@/db/schema/clients";
import { categoryGroups, categoryParentLinks, priorities, productCategories, ticketCategories, ticketEvents, tickets, ticketTypes } from "@/db/schema/tickets";
import { teamMembers, teams } from "@/db/schema/teams";
import { organizationMembers } from "@/db/schema/organizations";
import { users } from "@/db/schema/auth";
import { availableCategories, projectProductCategories } from "@/lib/ticket-categories";
import { addBusinessMinutes } from "@/lib/business-time";
import { normalizeSearchText, plainTextDocument, sanitizeRichHtml } from "@/lib/content";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { writeAuditLog } from "@/server/audit";
import { withDeadlockRetry } from "@/server/mysql-retry";
import { allocateTicketSequence, formatTicketProtocol } from "@/server/tickets/protocol";

const createTicketSchema = z.object({
  creationKey: z.uuid().default(() => randomUUID()),
  subject: z.string().trim().min(3).max(255),
  description: z.string().trim().min(3).max(50_000),
  clientId: z.uuid(),
  unitId: z.uuid().optional(),
  requesterContactId: z.uuid(),
  categoryId: z.uuid(),
  categoryGroupId: z.uuid().optional(),
  categoryPathIds: z.array(z.uuid()).min(1).optional(),
  typeId: z.uuid(),
  priorityId: z.uuid(),
  teamId: z.uuid().optional(),
  assigneeId: z.uuid().optional(),
  origin: z.enum(["PORTAL", "MANUAL", "TELEFONE", "WHATSAPP", "EMAIL", "API", "CHAT", "MONITORAMENTO", "SISTEMA", "IMPORTACAO"]).default("MANUAL"),
});

export type CreateTicketInput = z.input<typeof createTicketSchema>;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function assertReferences(tx: Transaction, organizationId: string, input: z.output<typeof createTicketSchema>) {
  const client = await tx.query.clients.findFirst({
    columns: { id: true },
    where: and(eq(clients.organizationId, organizationId), eq(clients.id, input.clientId), eq(clients.status, "ACTIVE")),
  });
  const requester = await tx.query.contacts.findFirst({
    columns: { id: true, clientId: true },
    where: and(eq(contacts.organizationId, organizationId), eq(contacts.id, input.requesterContactId), eq(contacts.status, "ACTIVE")),
  });
  const groups = await tx.select().from(categoryGroups).where(eq(categoryGroups.organizationId, organizationId)).for("share");
  const categories = await tx.select().from(ticketCategories).where(eq(ticketCategories.organizationId, organizationId)).for("share");
  const roots = await tx.select().from(productCategories).where(eq(productCategories.organizationId, organizationId)).for("share");
  const links = await tx.select().from(categoryParentLinks).where(eq(categoryParentLinks.organizationId, organizationId)).for("share");
  const category = availableCategories(groups, projectProductCategories(categories, roots, links)).find(item => item.id === input.categoryId
    && (!input.categoryGroupId || item.groupId === input.categoryGroupId)
    && (!input.categoryPathIds || (item.pathIds.length === input.categoryPathIds.length && item.pathIds.every((id, index) => id === input.categoryPathIds![index]))));
  const type = await tx.query.ticketTypes.findFirst({
    columns: { id: true },
    where: and(eq(ticketTypes.organizationId, organizationId), eq(ticketTypes.id, input.typeId), eq(ticketTypes.status, "ACTIVE")),
  });
  const priority = await tx.query.priorities.findFirst({
    columns: { id: true },
    where: and(eq(priorities.organizationId, organizationId), eq(priorities.id, input.priorityId), eq(priorities.status, "ACTIVE")),
  });
  if (!client || !requester || requester.clientId !== input.clientId || !category || !type || !priority) {
    throw new Error("Cliente, solicitante, categoria, tipo ou prioridade inválidos.");
  }
  if (input.unitId) {
    const unit = await tx.query.clientUnits.findFirst({
      columns: { id: true },
      where: and(
        eq(clientUnits.organizationId, organizationId),
        eq(clientUnits.id, input.unitId),
        eq(clientUnits.clientId, input.clientId),
        eq(clientUnits.status, "ACTIVE"),
      ),
    });
    if (!unit) throw new Error("Unidade inválida para o cliente selecionado.");
  }

  const teamId = input.teamId ?? category.defaultTeamId ?? undefined;
  if (teamId) {
    const team = await tx.query.teams.findFirst({
      columns: { id: true },
      where: and(eq(teams.organizationId, organizationId), eq(teams.id, teamId), eq(teams.status, "ACTIVE")),
    });
    if (!team) throw new Error("Equipe inválida para a organização ativa.");
  }
  if (input.assigneeId) {
    if (!teamId) throw new Error("Selecione uma equipe antes de definir o técnico.");
    const [operator] = await tx.select({ id: organizationMembers.id }).from(teamMembers)
      .innerJoin(organizationMembers, and(eq(organizationMembers.id, teamMembers.memberId), eq(organizationMembers.organizationId, organizationId)))
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(teamMembers.organizationId, organizationId), eq(teamMembers.teamId, teamId), eq(teamMembers.memberId, input.assigneeId), eq(organizationMembers.status, "ACTIVE"), eq(users.status, "ACTIVE"))).limit(1);
    if (!operator) throw new Error("O técnico precisa estar ativo e pertencer à equipe selecionada.");
  }
  const byId = new Map(categories.map(item => [item.id, item]));
  return { teamId, categoryPath: { groupId: category.groupId, groupName: groups.find(group => group.id === category.groupId)?.name ?? null, ids: category.pathIds, names: category.pathIds.map(id => byId.get(id)!.name) } };
}

async function createInitialSla(
  tx: Transaction,
  input: { organizationId: string; ticketId: string; clientId: string; categoryId: string; typeId: string; priorityId: string; startedAt: Date },
) {
  const [mapping] = await tx
    .select({
      categoryPolicyId: categorySlaPolicies.policyId,
      clientPolicyId: clientSlaPolicies.policyId,
      defaultPolicyId: organizationSlaDefaults.policyId,
    })
    .from(organizationSlaDefaults)
    .leftJoin(
      clientSlaPolicies,
      and(eq(clientSlaPolicies.organizationId, input.organizationId), eq(clientSlaPolicies.clientId, input.clientId)),
    )
    .leftJoin(
      categorySlaPolicies,
      and(eq(categorySlaPolicies.organizationId, input.organizationId), eq(categorySlaPolicies.categoryId, input.categoryId)),
    )
    .where(eq(organizationSlaDefaults.organizationId, input.organizationId));
  const policyId = mapping?.categoryPolicyId ?? mapping?.clientPolicyId ?? mapping?.defaultPolicyId;
  if (!policyId) return;

  const [target] = await tx
    .select({
      policyId: slaTargets.policyId,
      firstResponseMinutes: slaTargets.firstResponseMinutes,
      resolutionMinutes: slaTargets.resolutionMinutes,
      calendarId: businessCalendars.id,
      timezone: businessCalendars.timezone,
    })
    .from(slaTargets)
    .innerJoin(businessCalendars, and(eq(businessCalendars.organizationId, input.organizationId), eq(businessCalendars.id, sql`(SELECT calendar_id FROM sla_policies WHERE id = ${policyId})`)))
    .where(
      and(
        eq(slaTargets.organizationId, input.organizationId),
        eq(slaTargets.policyId, policyId),
        eq(slaTargets.priorityId, input.priorityId),
        or(eq(slaTargets.typeId, input.typeId), isNull(slaTargets.typeId)),
        or(eq(slaTargets.categoryId, input.categoryId), isNull(slaTargets.categoryId)),
      ),
    )
    .orderBy(desc(sql`${slaTargets.categoryId} IS NOT NULL`), desc(sql`${slaTargets.typeId} IS NOT NULL`))
    .limit(1);
  if (!target) return;

  const calendarHours = await tx
    .select({ weekday: businessHours.weekday, startTime: businessHours.startTime, endTime: businessHours.endTime })
    .from(businessHours)
    .where(and(eq(businessHours.organizationId, input.organizationId), eq(businessHours.calendarId, target.calendarId)));
  const calendarHolidays = await tx
    .select({ date: holidays.holidayDate })
    .from(holidays)
    .where(and(eq(holidays.organizationId, input.organizationId), eq(holidays.calendarId, target.calendarId)));
  const holidaySet = new Set(calendarHolidays.map(({ date }) => date));

  const metrics = [
    { metric: "FIRST_RESPONSE" as const, minutes: target.firstResponseMinutes },
    { metric: "RESOLUTION" as const, minutes: target.resolutionMinutes },
  ];
  await tx.insert(slaInstances).values(
    metrics.map(({ metric, minutes }) => {
      const dueAt = addBusinessMinutes({
        start: input.startedAt,
        minutes,
        timezone: target.timezone,
        intervals: calendarHours,
        holidays: holidaySet,
      });
      return {
        id: randomUUID(),
        organizationId: input.organizationId,
        ticketId: input.ticketId,
        policyId,
        calendarId: target.calendarId,
        metric,
        targetMinutes: minutes,
        remainingSeconds: minutes * 60,
        startedAt: input.startedAt,
        dueAt,
        nextDueAt: dueAt,
        nextProcessAt: dueAt,
      };
    }),
  );
}

export async function createTicket(rawInput: CreateTicketInput) {
  const context = await requireRequestContext([PERMISSIONS.TICKETS_CREATE]);
  const submittedInput = createTicketSchema.parse(rawInput);

  return withDeadlockRetry(() =>
    db.transaction(async (tx) => {
      let input = submittedInput;
      if (!context.permissions.has(PERMISSIONS.TICKETS_VIEW_ALL)) {
        const requester = await tx.query.contacts.findFirst({
          columns: { id: true, clientId: true, unitId: true },
          where: and(
            eq(contacts.organizationId, context.organizationId),
            eq(contacts.portalMemberId, context.memberId),
            eq(contacts.canOpenTickets, true),
            eq(contacts.status, "ACTIVE"),
          ),
        });
        if (!requester) throw new Error("Seu acesso não está associado a um contato autorizado a abrir chamados.");
        input = {
          ...submittedInput,
          clientId: requester.clientId,
          requesterContactId: requester.id,
          unitId: requester.unitId ?? undefined,
          teamId: undefined,
          assigneeId: undefined,
          origin: "PORTAL",
        };
      } else if (!context.permissions.has(PERMISSIONS.TICKETS_ASSIGN)) {
        input = { ...submittedInput, teamId: undefined, assigneeId: undefined };
      }

      const existing = await tx.query.tickets.findFirst({
        columns: { id: true, protocol: true },
        where: and(eq(tickets.organizationId, context.organizationId), eq(tickets.creationKey, input.creationKey)),
      });
      if (existing) return existing;

      const references = await assertReferences(tx, context.organizationId, input);
      const sequenceNumber = await allocateTicketSequence(tx, context.organizationId);
      const protocol = formatTicketProtocol(sequenceNumber);
      const ticketId = randomUUID();
      const now = new Date();
      const sanitizedDescription = sanitizeRichHtml(input.description);
      const descriptionText = normalizeSearchText(sanitizedDescription);
      if (!descriptionText) throw new Error("A descrição deve conter texto válido.");

      await tx.insert(tickets).values({
        id: ticketId,
        organizationId: context.organizationId,
        sequenceNumber,
        protocol,
        creationKey: input.creationKey,
        subject: input.subject,
        descriptionJson: plainTextDocument(descriptionText),
        descriptionText,
        clientId: input.clientId,
        unitId: input.unitId,
        requesterContactId: input.requesterContactId,
        categoryId: input.categoryId,
        categoryPath: references.categoryPath,
        typeId: input.typeId,
        priorityId: input.priorityId,
        teamId: references.teamId,
        assigneeId: input.assigneeId,
        status: "NOVO",
        origin: input.origin,
        createdByMemberId: context.memberId,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(ticketEvents).values({
        id: randomUUID(),
        organizationId: context.organizationId,
        ticketId,
        actorMemberId: context.memberId,
        type: "TICKET_CREATED",
        description: `Chamado ${protocol} aberto`,
        data: { subject: input.subject, origin: input.origin, categoryPath: references.categoryPath, teamId: references.teamId ?? null, assigneeId: input.assigneeId ?? null },
        visibility: "PUBLIC",
        createdAt: now,
      });
      await createInitialSla(tx, {
        organizationId: context.organizationId,
        ticketId,
        clientId: input.clientId,
        categoryId: input.categoryId,
        typeId: input.typeId,
        priorityId: input.priorityId,
        startedAt: now,
      });
      await writeAuditLog(tx, {
        organizationId: context.organizationId,
        actorMemberId: context.memberId,
        action: "TICKET_CREATED",
        entityType: "ticket",
        entityId: ticketId,
        newValue: { protocol, subject: input.subject, status: "NOVO", categoryPath: references.categoryPath, teamId: references.teamId ?? null, assigneeId: input.assigneeId ?? null },
      });

      return { id: ticketId, protocol };
    }),
  );
}
