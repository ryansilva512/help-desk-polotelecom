import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { businessCalendars, businessHours, holidays, slaInstances, slaPauses, slaPolicies } from "@/db/schema/sla";
import { ticketEvents } from "@/db/schema/tickets";
import { addBusinessMinutes, businessSecondsBetween } from "@/lib/business-time";
import type { TicketStatus } from "@/server/tickets/workflow";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type SlaMetric = "FIRST_RESPONSE" | "RESOLUTION";

async function loadCalendar(tx: Transaction, organizationId: string, calendarId: string) {
  const [calendar, intervals, holidayRows] = await Promise.all([
    tx.query.businessCalendars.findFirst({
      columns: { timezone: true },
      where: and(eq(businessCalendars.organizationId, organizationId), eq(businessCalendars.id, calendarId)),
    }),
    tx.select({ weekday: businessHours.weekday, startTime: businessHours.startTime, endTime: businessHours.endTime }).from(businessHours).where(and(eq(businessHours.organizationId, organizationId), eq(businessHours.calendarId, calendarId))),
    tx.select({ date: holidays.holidayDate }).from(holidays).where(and(eq(holidays.organizationId, organizationId), eq(holidays.calendarId, calendarId))),
  ]);
  if (!calendar) throw new Error("Calendário do SLA não encontrado.");
  return { timezone: calendar.timezone, intervals, holidays: new Set(holidayRows.map(({ date }) => date)) };
}

async function remainingAt(tx: Transaction, instance: typeof slaInstances.$inferSelect, now: Date) {
  if (instance.state === "PAUSED") return instance.remainingSeconds;
  const calendar = await loadCalendar(tx, instance.organizationId, instance.calendarId);
  return Math.min(
    instance.remainingSeconds,
    businessSecondsBetween({ start: now, end: instance.dueAt, ...calendar }),
  );
}

async function recordBreach(tx: Transaction, instance: typeof slaInstances.$inferSelect, now: Date) {
  await tx.insert(ticketEvents).values({
    id: randomUUID(),
    organizationId: instance.organizationId,
    ticketId: instance.ticketId,
    type: "SLA_BREACHED",
    description: instance.metric === "FIRST_RESPONSE" ? "SLA de primeira resposta violado" : "SLA de solução violado",
    data: { metric: instance.metric, dueAt: instance.dueAt.toISOString() },
    visibility: "INTERNAL",
    createdAt: now,
  });
}

export async function completeSlaMetric(tx: Transaction, input: { organizationId: string; ticketId: string; metric: SlaMetric; now: Date }) {
  const [instance] = await tx.select().from(slaInstances).where(and(eq(slaInstances.organizationId, input.organizationId), eq(slaInstances.ticketId, input.ticketId), eq(slaInstances.metric, input.metric))).for("update");
  if (!instance || !["RUNNING", "PAUSED"].includes(instance.state)) return;
  const remainingSeconds = await remainingAt(tx, instance, input.now);
  const breached = remainingSeconds <= 0;
  await tx.update(slaInstances).set({
    state: breached ? "BREACHED" : "MET",
    consumedSeconds: instance.targetMinutes * 60 - remainingSeconds,
    remainingSeconds,
    completedAt: input.now,
    breachedAt: breached ? input.now : instance.breachedAt,
    pausedAt: null,
    processingState: "DONE",
    nextProcessAt: input.now,
    lockToken: null,
    lockedUntil: null,
  }).where(eq(slaInstances.id, instance.id));
  if (instance.state === "PAUSED") {
    await tx.update(slaPauses).set({ endedAt: input.now }).where(and(eq(slaPauses.organizationId, input.organizationId), eq(slaPauses.slaInstanceId, instance.id), isNull(slaPauses.endedAt)));
  }
  if (breached) await recordBreach(tx, instance, input.now);
}

export async function syncSlaForStatus(tx: Transaction, input: { organizationId: string; ticketId: string; previousStatus: TicketStatus; nextStatus: TicketStatus; now: Date; reason?: string }) {
  const instances = await tx
    .select({ instance: slaInstances, pauseFirst: slaPolicies.pauseFirstResponseStatuses, pauseResolution: slaPolicies.pauseResolutionStatuses })
    .from(slaInstances)
    .innerJoin(slaPolicies, and(eq(slaPolicies.organizationId, input.organizationId), eq(slaPolicies.id, slaInstances.policyId)))
    .where(and(eq(slaInstances.organizationId, input.organizationId), eq(slaInstances.ticketId, input.ticketId)))
    .for("update");

  for (const { instance, pauseFirst, pauseResolution } of instances) {
    if (input.nextStatus === "CANCELADO" && ["RUNNING", "PAUSED"].includes(instance.state)) {
      await tx.update(slaInstances).set({ state: "CANCELLED", completedAt: input.now, processingState: "DONE", nextProcessAt: input.now, pausedAt: null, lockToken: null, lockedUntil: null }).where(eq(slaInstances.id, instance.id));
      await tx.update(slaPauses).set({ endedAt: input.now }).where(and(eq(slaPauses.organizationId, input.organizationId), eq(slaPauses.slaInstanceId, instance.id), isNull(slaPauses.endedAt)));
      continue;
    }

    if (input.nextStatus === "RESOLVIDO" && ["RUNNING", "PAUSED"].includes(instance.state)) {
      await completeSlaMetric(tx, { organizationId: input.organizationId, ticketId: input.ticketId, metric: instance.metric, now: input.now });
      continue;
    }

    if (input.previousStatus === "RESOLVIDO" && input.nextStatus === "EM_ATENDIMENTO" && instance.metric === "RESOLUTION" && instance.state === "MET" && instance.remainingSeconds > 0) {
      const calendar = await loadCalendar(tx, input.organizationId, instance.calendarId);
      const dueAt = addBusinessMinutes({ start: input.now, minutes: instance.remainingSeconds / 60, ...calendar });
      await tx.update(slaInstances).set({ state: "RUNNING", completedAt: null, dueAt, nextDueAt: dueAt, processingState: "PENDING", nextProcessAt: dueAt, lockToken: null, lockedUntil: null }).where(eq(slaInstances.id, instance.id));
      continue;
    }

    const pauseStatuses = instance.metric === "FIRST_RESPONSE" ? pauseFirst : pauseResolution;
    const shouldPause = pauseStatuses.includes(input.nextStatus);
    if (instance.state === "RUNNING" && shouldPause) {
      const remainingSeconds = await remainingAt(tx, instance, input.now);
      if (remainingSeconds <= 0) {
        await tx.update(slaInstances).set({ state: "BREACHED", remainingSeconds: 0, consumedSeconds: instance.targetMinutes * 60, breachedAt: input.now, processingState: "DONE", nextProcessAt: input.now, lockToken: null, lockedUntil: null }).where(eq(slaInstances.id, instance.id));
        await recordBreach(tx, instance, input.now);
        continue;
      }
      await tx.update(slaInstances).set({ state: "PAUSED", consumedSeconds: instance.targetMinutes * 60 - remainingSeconds, remainingSeconds, pausedAt: input.now, processingState: "DONE", nextProcessAt: input.now, lockToken: null, lockedUntil: null }).where(eq(slaInstances.id, instance.id));
      await tx.insert(slaPauses).values({ id: randomUUID(), organizationId: input.organizationId, slaInstanceId: instance.id, reason: input.reason ?? `Status ${input.nextStatus}`, startedAt: input.now, remainingSecondsAtStart: remainingSeconds });
      continue;
    }

    if (instance.state === "PAUSED" && !shouldPause) {
      const calendar = await loadCalendar(tx, input.organizationId, instance.calendarId);
      const dueAt = addBusinessMinutes({ start: input.now, minutes: instance.remainingSeconds / 60, ...calendar });
      await tx.update(slaInstances).set({ state: "RUNNING", pausedAt: null, dueAt, nextDueAt: dueAt, processingState: "PENDING", nextProcessAt: dueAt, lockToken: null, lockedUntil: null }).where(eq(slaInstances.id, instance.id));
      await tx.update(slaPauses).set({ endedAt: input.now }).where(and(eq(slaPauses.organizationId, input.organizationId), eq(slaPauses.slaInstanceId, instance.id), isNull(slaPauses.endedAt)));
    }
  }
}

