import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { ticketCounters } from "@/db/schema/tickets";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function allocateTicketSequence(tx: Transaction, organizationId: string) {
  await tx.execute(sql`
    INSERT INTO ticket_counters (organization_id, \`last_value\`, updated_at)
    VALUES (${organizationId}, 1, CURRENT_TIMESTAMP(3))
    ON DUPLICATE KEY UPDATE
      \`last_value\` = \`last_value\` + 1,
      updated_at = CURRENT_TIMESTAMP(3)
  `);
  const [counter] = await tx
    .select({ lastValue: ticketCounters.lastValue })
    .from(ticketCounters)
    .where(eq(ticketCounters.organizationId, organizationId));
  if (!counter) throw new Error("Não foi possível incrementar o contador de protocolos.");
  return counter.lastValue;
}

export function formatTicketProtocol(sequence: number) {
  if (!Number.isSafeInteger(sequence) || sequence < 1) throw new Error("Sequência de protocolo inválida.");
  return `#${String(sequence).padStart(6, "0")}`;
}
