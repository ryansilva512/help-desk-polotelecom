import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { sessions, users, verifications } from "@/db/schema/auth";
import { clients, clientUnits, contacts } from "@/db/schema/clients";
import { organizationMembers } from "@/db/schema/organizations";
import { teams } from "@/db/schema/teams";
import { categoryGroups, priorities, ticketCategories, ticketTypes } from "@/db/schema/tickets";
import { DELETION_KINDS, DELETION_RULES } from "@/lib/admin-deletion";
import { requireRequestContext, type RequestContext } from "@/server/auth-context";
import { writeAuditLog } from "@/server/audit";

export class RecordDeletionError extends Error {}

const inputSchema = z.object({ kind: z.enum(DELETION_KINDS), id: z.uuid().transform(value => value.toLowerCase()), confirmation: z.literal("APAGAR") });
const targets = {
  category_group: { table: categoryGroups, name: categoryGroups.name, entity: "category_group" },
  client: { table: clients, name: clients.tradeName, entity: "client" },
  contact: { table: contacts, name: contacts.name, entity: "contact" },
  unit: { table: clientUnits, name: clientUnits.name, entity: "client_unit" },
  team: { table: teams, name: teams.name, entity: "team" },
  type: { table: ticketTypes, name: ticketTypes.name, entity: "ticket_type" },
  priority: { table: priorities, name: priorities.name, entity: "priority" },
  category: { table: ticketCategories, name: ticketCategories.name, entity: "ticket_category" },
};
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function mysqlErrorNumber(error: unknown) {
  let cause = error;
  for (let depth = 0; depth < 8 && cause && typeof cause === "object"; depth++) {
    if ("errno" in cause && typeof cause.errno === "number") return cause.errno;
    cause = "cause" in cause ? cause.cause : undefined;
  }
}

async function deleteUser(tx: Transaction, id: string, context: RequestContext) {
  const scope = and(eq(organizationMembers.organizationId, context.organizationId), eq(organizationMembers.id, id));
  const [candidate] = await tx.select({ userId: organizationMembers.userId }).from(organizationMembers).where(scope).limit(1);
  if (!candidate) throw new RecordDeletionError("Usuário não encontrado nesta organização.");
  // Lock the identity before its memberships to coordinate simultaneous removals.
  const [identity] = await tx.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, candidate.userId)).for("update");
  const [member] = await tx.select({ id: organizationMembers.id }).from(organizationMembers).where(scope).for("update");
  if (!identity || !member) throw new RecordDeletionError("Usuário não encontrado nesta organização.");
  await tx.delete(organizationMembers).where(scope);
  const remaining = await tx.select({ id: organizationMembers.id }).from(organizationMembers)
    .where(eq(organizationMembers.userId, identity.id)).limit(1).for("update");
  if (remaining.length) {
    await tx.update(sessions).set({ activeOrganizationId: null })
      .where(and(eq(sessions.userId, identity.id), eq(sessions.activeOrganizationId, context.organizationId)));
  } else {
    await tx.delete(verifications).where(eq(verifications.value, identity.id));
    await tx.delete(users).where(eq(users.id, identity.id));
  }
  await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "USER_DELETED", entityType: "organization_member", entityId: id, previousValue: { name: identity.name }, newValue: { identityDeleted: remaining.length === 0 } });
}

export async function deleteAdminRecord(input: { kind: string; id: string; confirmation: string }) {
  const data = inputSchema.parse(input);
  const rule = DELETION_RULES[data.kind];
  const context = await requireRequestContext([rule.permission]);
  if (data.kind === "user" && data.id === context.memberId.toLowerCase()) throw new RecordDeletionError("Você não pode apagar o próprio acesso.");
  try {
    await db.transaction(async (tx) => {
      if (data.kind === "user") return deleteUser(tx, data.id, context);
      const target = targets[data.kind];
      const scope = and(eq(target.table.organizationId, context.organizationId), eq(target.table.id, data.id));
      const [current] = await tx.select({ name: target.name }).from(target.table).where(scope).limit(1).for("update");
      if (!current) throw new RecordDeletionError("Cadastro não encontrado nesta organização. Ele pode já ter sido apagado.");
      await tx.delete(target.table).where(scope);
      await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: `${target.entity.toUpperCase()}_DELETED`, entityType: target.entity, entityId: data.id, previousValue: { name: current.name } });
    });
  } catch (error) {
    const number = mysqlErrorNumber(error);
    if (number === 1451) throw new RecordDeletionError(rule.blocked);
    if (number === 1213 || number === 1205) throw new RecordDeletionError("Outro processo está alterando este cadastro. Aguarde um instante e tente novamente.");
    throw error;
  }
}
