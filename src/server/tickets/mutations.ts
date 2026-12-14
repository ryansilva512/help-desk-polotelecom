import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { contacts } from "@/db/schema/clients";
import { organizationMembers } from "@/db/schema/organizations";
import { businessCalendars, businessHours, holidays, slaInstances } from "@/db/schema/sla";
import { teamMembers, teams } from "@/db/schema/teams";
import { ticketComments, ticketEvents, tickets, TICKET_STATUSES } from "@/db/schema/tickets";
import { normalizeSearchText, plainTextDocument, sanitizeRichHtml } from "@/lib/content";
import { addBusinessMinutes } from "@/lib/business-time";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { writeAuditLog } from "@/server/audit";
import { withDeadlockRetry } from "@/server/mysql-retry";
import { completeSlaMetric, syncSlaForStatus } from "@/server/sla/lifecycle";
import { requireAccessibleTicket } from "@/server/tickets/ticket-access";
import { assertTransition, STATUS_LABELS } from "@/server/tickets/workflow";

const commentSchema = z.object({
  ticketId: z.uuid(),
  content: z.string().trim().min(1).max(50_000),
  visibility: z.enum(["PUBLIC", "INTERNAL"]),
});

export async function addTicketComment(rawInput: z.input<typeof commentSchema>) {
  const context = await requireRequestContext();
  const input = commentSchema.parse(rawInput);
  const requiredPermission =
    input.visibility === "INTERNAL" ? PERMISSIONS.TICKETS_NOTE_INTERNAL : PERMISSIONS.TICKETS_REPLY_PUBLIC;
  if (!context.permissions.has(requiredPermission)) throw new Error("Você não tem permissão para publicar este conteúdo.");

  const accessibleTicket = await requireAccessibleTicket(context, input.ticketId);
  const sanitized = sanitizeRichHtml(input.content);
  const contentText = normalizeSearchText(sanitized);
  if (!contentText) throw new Error("A resposta deve conter texto válido.");

  return withDeadlockRetry(() =>
    db.transaction(async (tx) => {
      const [ticket] = await tx
        .select()
        .from(tickets)
        .where(and(eq(tickets.organizationId, context.organizationId), eq(tickets.id, accessibleTicket.id)))
        .for("update");
      if (!ticket) throw new Error("Chamado não encontrado.");

      const commentId = randomUUID();
      const now = new Date();
      await tx.insert(ticketComments).values({
        id: commentId,
        organizationId: context.organizationId,
        ticketId: ticket.id,
        authorMemberId: context.memberId,
        visibility: input.visibility,
        contentJson: plainTextDocument(contentText),
        contentText,
        createdAt: now,
      });
      await tx.insert(ticketEvents).values({
        id: randomUUID(),
        organizationId: context.organizationId,
        ticketId: ticket.id,
        actorMemberId: context.memberId,
        commentId,
        type: input.visibility === "PUBLIC" ? "PUBLIC_REPLY_ADDED" : "INTERNAL_NOTE_ADDED",
        description: input.visibility === "PUBLIC" ? "Resposta pública adicionada" : "Nota interna adicionada",
        data: { preview: contentText.slice(0, 180) },
        visibility: input.visibility,
        createdAt: now,
      });

      const isStaff = context.permissions.has(PERMISSIONS.TICKETS_VIEW_ALL);
      if (input.visibility === "PUBLIC" && isStaff && ticket.firstResponseAt === null) {
        await tx.update(tickets).set({ firstResponseAt: now }).where(eq(tickets.id, ticket.id));
        await completeSlaMetric(tx, { organizationId: context.organizationId, ticketId: ticket.id, metric: "FIRST_RESPONSE", now });
      }

      const requester = await tx.query.contacts.findFirst({
        columns: { id: true },
        where: and(
          eq(contacts.organizationId, context.organizationId),
          eq(contacts.id, ticket.requesterContactId),
          eq(contacts.portalMemberId, context.memberId),
        ),
      });
      if (input.visibility === "PUBLIC" && requester && ticket.status === "RESOLVIDO") {
        await tx
          .update(tickets)
          .set({ status: "EM_ATENDIMENTO", resolvedAt: null, reopenedCount: sql`${tickets.reopenedCount} + 1` })
          .where(eq(tickets.id, ticket.id));
        await tx.insert(ticketEvents).values({
          id: randomUUID(),
          organizationId: context.organizationId,
          ticketId: ticket.id,
          actorMemberId: context.memberId,
          type: "TICKET_REOPENED",
          description: "Chamado reaberto automaticamente após resposta do solicitante",
          previousValue: "RESOLVIDO",
          newValue: "EM_ATENDIMENTO",
          visibility: "PUBLIC",
          createdAt: now,
        });

        const [resolutionSla] = await tx
          .select({
            id: slaInstances.id,
            calendarId: slaInstances.calendarId,
            remainingSeconds: slaInstances.remainingSeconds,
            timezone: businessCalendars.timezone,
          })
          .from(slaInstances)
          .innerJoin(
            businessCalendars,
            and(
              eq(businessCalendars.organizationId, context.organizationId),
              eq(businessCalendars.id, slaInstances.calendarId),
            ),
          )
          .where(
            and(
              eq(slaInstances.organizationId, context.organizationId),
              eq(slaInstances.ticketId, ticket.id),
              eq(slaInstances.metric, "RESOLUTION"),
            ),
          )
          .limit(1);
        if (resolutionSla && resolutionSla.remainingSeconds > 0) {
          const hours = await tx
            .select({ weekday: businessHours.weekday, startTime: businessHours.startTime, endTime: businessHours.endTime })
            .from(businessHours)
            .where(
              and(
                eq(businessHours.organizationId, context.organizationId),
                eq(businessHours.calendarId, resolutionSla.calendarId),
              ),
            );
          const calendarHolidays = await tx
            .select({ date: holidays.holidayDate })
            .from(holidays)
            .where(
              and(
                eq(holidays.organizationId, context.organizationId),
                eq(holidays.calendarId, resolutionSla.calendarId),
              ),
            );
          const dueAt = addBusinessMinutes({
            start: now,
            minutes: resolutionSla.remainingSeconds / 60,
            timezone: resolutionSla.timezone,
            intervals: hours,
            holidays: new Set(calendarHolidays.map(({ date }) => date)),
          });
          await tx
            .update(slaInstances)
            .set({
              state: "RUNNING",
              completedAt: null,
              dueAt,
              nextDueAt: dueAt,
              processingState: "PENDING",
              nextProcessAt: dueAt,
              lockToken: null,
              lockedUntil: null,
            })
            .where(eq(slaInstances.id, resolutionSla.id));
        }
      }

      await writeAuditLog(tx, {
        organizationId: context.organizationId,
        actorMemberId: context.memberId,
        action: input.visibility === "PUBLIC" ? "TICKET_PUBLIC_REPLY_ADDED" : "TICKET_INTERNAL_NOTE_ADDED",
        entityType: "ticket_comment",
        entityId: commentId,
        newValue: { ticketId: ticket.id, visibility: input.visibility },
      });
      return { commentId };
    }),
  );
}

const assignmentSchema = z.object({
  ticketId: z.uuid(),
  teamId: z.uuid().nullable(),
  assigneeId: z.uuid().nullable(),
});

export async function assignTicket(rawInput: z.input<typeof assignmentSchema>) {
  const context = await requireRequestContext([PERMISSIONS.TICKETS_ASSIGN]);
  const input = assignmentSchema.parse(rawInput);
  await requireAccessibleTicket(context, input.ticketId);

  return db.transaction(async (tx) => {
    const [ticket] = await tx.select().from(tickets).where(and(eq(tickets.organizationId, context.organizationId), eq(tickets.id, input.ticketId))).for("update");
    if (!ticket) throw new Error("Chamado não encontrado.");
    if (input.teamId) {
      const team = await tx.query.teams.findFirst({ where: and(eq(teams.organizationId, context.organizationId), eq(teams.id, input.teamId), eq(teams.status, "ACTIVE")) });
      if (!team) throw new Error("Equipe inválida.");
    }
    if (input.assigneeId) {
      const member = await tx.query.organizationMembers.findFirst({ where: and(eq(organizationMembers.organizationId, context.organizationId), eq(organizationMembers.id, input.assigneeId), eq(organizationMembers.status, "ACTIVE")) });
      if (!member) throw new Error("Operador inválido.");
      const membership = await tx.query.teamMembers.findFirst({ where: and(eq(teamMembers.organizationId, context.organizationId), input.teamId ? eq(teamMembers.teamId, input.teamId) : undefined, eq(teamMembers.memberId, input.assigneeId)) });
      if (!membership) throw new Error(input.teamId ? "O operador não pertence à equipe selecionada." : "O usuário selecionado não está associado a uma equipe operacional.");
    }

    await tx.update(tickets).set({ teamId: input.teamId, assigneeId: input.assigneeId }).where(eq(tickets.id, ticket.id));
    await tx.insert(ticketEvents).values({
      id: randomUUID(), organizationId: context.organizationId, ticketId: ticket.id, actorMemberId: context.memberId,
      type: "ASSIGNMENT_CHANGED", description: "Atribuição do chamado alterada",
      previousValue: { teamId: ticket.teamId, assigneeId: ticket.assigneeId }, newValue: { teamId: input.teamId, assigneeId: input.assigneeId },
      visibility: "PUBLIC",
    });
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "TICKET_ASSIGNED", entityType: "ticket", entityId: ticket.id, previousValue: { teamId: ticket.teamId, assigneeId: ticket.assigneeId }, newValue: { teamId: input.teamId, assigneeId: input.assigneeId } });
    return { ticketId: ticket.id };
  });
}

const statusSchema = z.object({
  ticketId: z.uuid(),
  status: z.enum(TICKET_STATUSES),
  reason: z.string().trim().max(500).optional(),
  solution: z.string().trim().max(50_000).optional(),
});

export async function changeTicketStatus(rawInput: z.input<typeof statusSchema>) {
  const context = await requireRequestContext([PERMISSIONS.TICKETS_CHANGE_STATUS]);
  const input = statusSchema.parse(rawInput);
  await requireAccessibleTicket(context, input.ticketId);

  return withDeadlockRetry(() => db.transaction(async (tx) => {
    const [ticket] = await tx.select().from(tickets).where(and(eq(tickets.organizationId, context.organizationId), eq(tickets.id, input.ticketId))).for("update");
    if (!ticket) throw new Error("Chamado não encontrado.");
    assertTransition(ticket.status, input.status);
    if (input.status === "RESOLVIDO" && !input.solution) throw new Error("Informe a solução antes de resolver o chamado.");
    if (["PAUSADO", "CANCELADO"].includes(input.status) && !input.reason) throw new Error("Informe o motivo da alteração.");

    const now = new Date();
    const solutionText = input.solution ? normalizeSearchText(sanitizeRichHtml(input.solution)) : undefined;
    await tx.update(tickets).set({
      status: input.status,
      serviceStartedAt: input.status === "EM_ATENDIMENTO" && !ticket.serviceStartedAt ? now : ticket.serviceStartedAt,
      firstResponseAt: input.status === "RESOLVIDO" && !ticket.firstResponseAt ? now : ticket.firstResponseAt,
      resolvedAt: input.status === "RESOLVIDO" ? now : ticket.status === "RESOLVIDO" && input.status === "EM_ATENDIMENTO" ? null : ticket.resolvedAt,
      reopenedCount: ticket.status === "RESOLVIDO" && input.status === "EM_ATENDIMENTO" ? sql`${tickets.reopenedCount} + 1` : ticket.reopenedCount,
      closedAt: input.status === "ENCERRADO" ? now : ticket.closedAt,
      cancelledAt: input.status === "CANCELADO" ? now : ticket.cancelledAt,
      pauseReason: input.status === "PAUSADO" ? input.reason : null,
      resolutionReason: input.status === "RESOLVIDO" ? input.reason : ticket.resolutionReason,
      solutionJson: solutionText ? plainTextDocument(solutionText) : ticket.solutionJson,
      solutionText: solutionText ?? ticket.solutionText,
    }).where(eq(tickets.id, ticket.id));

    await syncSlaForStatus(tx, { organizationId: context.organizationId, ticketId: ticket.id, previousStatus: ticket.status, nextStatus: input.status, now, reason: input.reason });

    await tx.insert(ticketEvents).values({
      id: randomUUID(), organizationId: context.organizationId, ticketId: ticket.id, actorMemberId: context.memberId,
      type: "STATUS_CHANGED", description: `Status alterado para ${STATUS_LABELS[input.status]}`,
      data: input.reason ? { reason: input.reason } : undefined, previousValue: ticket.status, newValue: input.status,
      visibility: "PUBLIC", createdAt: now,
    });
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "TICKET_STATUS_CHANGED", entityType: "ticket", entityId: ticket.id, previousValue: { status: ticket.status }, newValue: { status: input.status, reason: input.reason } });
    return { ticketId: ticket.id, status: input.status };
  }));
}
