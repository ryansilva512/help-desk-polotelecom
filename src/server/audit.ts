import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { auditLogs } from "@/db/schema/audit";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function writeAuditLog(
  tx: Transaction,
  input: {
    organizationId: string;
    actorMemberId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    previousValue?: unknown;
    newValue?: unknown;
    requestId?: string;
    ipAddress?: string;
    userAgent?: string;
  },
) {
  await tx.insert(auditLogs).values({
    id: randomUUID(),
    organizationId: input.organizationId,
    actorMemberId: input.actorMemberId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    previousValue: input.previousValue,
    newValue: input.newValue,
    requestId: input.requestId ?? randomUUID(),
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });
}
