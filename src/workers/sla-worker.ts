import { randomUUID } from "node:crypto";
import { and, asc, eq, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { slaInstances } from "@/db/schema/sla";
import { ticketEvents } from "@/db/schema/tickets";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { withDeadlockRetry } from "@/server/mysql-retry";

const LOCK_SECONDS = 45;
const MAX_ATTEMPTS = 8;

type ClaimedInstance = { id: string; lockToken: string };

async function claimBatch() {
  const env = getServerEnv();
  const lockToken = randomUUID();
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + LOCK_SECONDS * 1000);

  return withDeadlockRetry(() =>
    db.transaction(async (tx) => {
      await tx
        .update(slaInstances)
        .set({
          processingState: "FAILED",
          lockToken: null,
          lockedUntil: null,
          lastError: "Limite de tentativas excedido após expiração do lock.",
        })
        .where(
          and(
            gte(slaInstances.attemptCount, MAX_ATTEMPTS),
            or(
              and(eq(slaInstances.processingState, "CLAIMED"), lte(slaInstances.lockedUntil, now)),
              and(eq(slaInstances.processingState, "PENDING"), lte(slaInstances.nextProcessAt, now)),
            ),
          ),
        );

      const claimable = and(
        lt(slaInstances.attemptCount, MAX_ATTEMPTS),
        or(
          and(
            eq(slaInstances.processingState, "PENDING"),
            lte(slaInstances.nextProcessAt, now),
            or(isNull(slaInstances.lockedUntil), lte(slaInstances.lockedUntil, now)),
          ),
          and(eq(slaInstances.processingState, "CLAIMED"), lte(slaInstances.lockedUntil, now)),
        ),
      );
      const candidates = await tx
        .select({ id: slaInstances.id })
        .from(slaInstances)
        .where(claimable)
        .orderBy(asc(slaInstances.nextProcessAt), asc(slaInstances.id))
        .limit(env.WORKER_BATCH_SIZE)
        .for("update", { skipLocked: true });
      if (candidates.length === 0) return [];

      const ids = candidates.map(({ id }) => id);
      await tx
        .update(slaInstances)
        .set({
          processingState: "CLAIMED",
          lockToken,
          lockedUntil,
          attemptCount: sql`${slaInstances.attemptCount} + 1`,
        })
        .where(and(inArray(slaInstances.id, ids), claimable));
      return ids.map((id): ClaimedInstance => ({ id, lockToken }));
    }),
  );
}

async function processInstance(claim: ClaimedInstance) {
  await withDeadlockRetry(() =>
    db.transaction(async (tx) => {
      const ownership = and(
        eq(slaInstances.id, claim.id),
        eq(slaInstances.processingState, "CLAIMED"),
        eq(slaInstances.lockToken, claim.lockToken),
      );
      const [instance] = await tx.select().from(slaInstances).where(ownership).for("update");
      if (!instance || instance.processingState !== "CLAIMED") return;

      const now = new Date();
      if (instance.state !== "RUNNING") {
        await tx
          .update(slaInstances)
          .set({ processingState: "DONE", lockToken: null, lockedUntil: null, lastError: null })
          .where(ownership);
        return;
      }
      if (instance.dueAt.getTime() > now.getTime()) {
        await tx
          .update(slaInstances)
          .set({
            processingState: "PENDING",
            nextProcessAt: instance.dueAt,
            lockToken: null,
            lockedUntil: null,
            lastError: null,
          })
          .where(ownership);
        return;
      }

      await tx
        .update(slaInstances)
        .set({
          state: "BREACHED",
          breachedAt: now,
          remainingSeconds: 0,
          processingState: "DONE",
          lockToken: null,
          lockedUntil: null,
          lastError: null,
        })
        .where(and(ownership, eq(slaInstances.state, "RUNNING")));
      await tx.insert(ticketEvents).values({
        id: randomUUID(),
        organizationId: instance.organizationId,
        ticketId: instance.ticketId,
        type: "SLA_BREACHED",
        description:
          instance.metric === "FIRST_RESPONSE" ? "SLA de primeira resposta violado" : "SLA de solução violado",
        data: { metric: instance.metric, dueAt: instance.dueAt.toISOString() },
        visibility: "INTERNAL",
        createdAt: now,
      });
    }),
  );
}

async function releaseAfterFailure(claim: ClaimedInstance, error: unknown) {
  const retryAt = new Date(Date.now() + 30_000);
  await withDeadlockRetry(() =>
    db.transaction(async (tx) => {
      const ownership = and(
        eq(slaInstances.id, claim.id),
        eq(slaInstances.processingState, "CLAIMED"),
        eq(slaInstances.lockToken, claim.lockToken),
      );
      const [instance] = await tx.select().from(slaInstances).where(ownership).for("update");
      if (!instance) return;
      const failedPermanently = instance.attemptCount >= MAX_ATTEMPTS;
      await tx
        .update(slaInstances)
        .set({
          processingState: failedPermanently ? "FAILED" : "PENDING",
          nextProcessAt: retryAt,
          lockToken: null,
          lockedUntil: null,
          lastError: error instanceof Error ? error.message.slice(0, 500) : "Erro desconhecido",
        })
        .where(ownership);
      if (failedPermanently) {
        await tx.insert(ticketEvents).values({
          id: randomUUID(),
          organizationId: instance.organizationId,
          ticketId: instance.ticketId,
          type: "SLA_PROCESSING_FAILED",
          description: "Processamento do SLA excedeu o limite de tentativas",
          data: { slaInstanceId: instance.id, attempts: instance.attemptCount },
          visibility: "INTERNAL",
        });
      }
    }),
  );
}

export async function runSlaBatch() {
  const claims = await claimBatch();
  for (const claim of claims) {
    try {
      await processInstance(claim);
    } catch (error) {
      logger.error({ error, slaInstanceId: claim.id }, "sla_instance_processing_failed");
      await releaseAfterFailure(claim, error);
    }
  }
  return claims.length;
}
