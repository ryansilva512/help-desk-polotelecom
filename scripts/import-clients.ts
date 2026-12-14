import "dotenv/config";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { and, eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { clients, clientUnits, contacts } from "@/db/schema/clients";
import { users } from "@/db/schema/auth";
import { organizations, organizationMembers, memberRoles, roles, rolePermissions, permissions } from "@/db/schema/organizations";
import { buildClientImport, cell, firstEmail, firstPhone, importedNotes, importId, normalizedName, parseImportedNotes, sourceAddress, workbookSchema } from "@/lib/client-import";
import { PERMISSIONS } from "@/lib/permissions";
import { writeAuditLog } from "@/server/audit";

async function main() {
  const { values } = parseArgs({ options: {
    file: { type: "string" }, organization: { type: "string" }, "actor-email": { type: "string" },
    apply: { type: "boolean", default: false }, duplicates: { type: "string", default: "group" },
  } });
  if (!values.file || !values.organization || !values["actor-email"] || !["group", "pending"].includes(values.duplicates)) {
    throw new Error("Uso: pnpm exec tsx scripts/import-clients.ts --file arquivo.xls --organization UUID --actor-email email [--duplicates group|pending] [--apply]");
  }
  const organizationId = values.organization;
  const workbook = workbookSchema.parse(JSON.parse(execFileSync("python", [fileURLToPath(new URL("./read-client-spreadsheet.py", import.meta.url)), values.file], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, windowsHide: true })));
  const plan = buildClientImport(workbook, values.duplicates === "group");
  const [actor] = await db.select({ id: organizationMembers.id }).from(organizationMembers)
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .innerJoin(memberRoles, and(eq(memberRoles.memberId, organizationMembers.id), eq(memberRoles.organizationId, organizationId)))
    .innerJoin(roles, and(eq(roles.id, memberRoles.roleId), eq(roles.organizationId, organizationId)))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(and(eq(users.email, values["actor-email"]), eq(users.status, "ACTIVE"), eq(organizations.id, organizationId), eq(organizations.status, "ACTIVE"), eq(organizationMembers.status, "ACTIVE"), eq(roles.status, "ACTIVE"), eq(permissions.key, PERMISSIONS.CLIENTS_MANAGE))).limit(1);
  if (!actor) throw new Error("Operador ativo com permissão de gerenciar clientes não encontrado na organização informada.");
  const result = await db.transaction(async (tx) => {
    const existingClients = await tx.select().from(clients).where(eq(clients.organizationId, organizationId));
    const existingUnits = await tx.select().from(clientUnits).where(eq(clientUnits.organizationId, organizationId));
    const existingContacts = await tx.select().from(contacts).where(eq(contacts.organizationId, organizationId));
    const existingBySourceRow = new Map<number, typeof existingContacts>();
    for (const contact of existingContacts) {
      const imported = parseImportedNotes(contact.notes);
      if (imported?.source.sha256 !== workbook.sha256) continue;
      for (const section of imported.sections.filter(({ name }) => normalizedName(name) === "contatos")) {
        for (const row of section.rows) existingBySourceRow.set(row.row, [...(existingBySourceRow.get(row.row) ?? []), contact]);
      }
    }
    const claimedContactIds = new Set<string>();
    const stats = { clientsCreated: 0, clientsReused: 0, unitsCreated: 0, contactsCreated: 0, contactsReused: 0, sourceContactRows: 0, notesUpdated: 0 };
    const audit = async (action: string, entityType: string, entityId: string) => {
      if (values.apply) await writeAuditLog(tx, { organizationId, actorMemberId: actor.id, action, entityType, entityId, newValue: { source: workbook.filename, sha256: workbook.sha256 } });
    };
    for (const group of plan.groups) {
      const primary = group.aliases[0]!;
      const rows = group.aliases.flatMap((alias) => alias.contacts);
      const document = primary.document || null;
      const clientId = existingClients.find((item) => document ? item.documentNormalized === document : normalizedName(item.tradeName) === normalizedName(primary.name))?.id ?? importId(organizationId, `client:${group.key}`);
      const existing = existingClients.find((item) => item.id === clientId);
      const sections = [
        { name: "Informações", rows: group.aliases.flatMap((alias) => alias.information) },
        { name: "Endereços", rows: group.aliases.flatMap((alias) => alias.addresses) },
      ];
      const clientNotes = importedNotes(workbook, sections, existing?.notes && parseImportedNotes(existing.notes)?.source.sha256 !== workbook.sha256 ? existing.notes : undefined);
      const status = cell(primary.information[0]!, "Status");
      if (!["ativo", "inativo", "desativado"].includes(normalizedName(status))) throw new Error(`Status desconhecido na linha ${primary.information[0]!.row}.`);
      const clientData: typeof clients.$inferInsert = {
        id: clientId, organizationId, tradeName: primary.name,
        legalName: cell(primary.information[0]!, "Razão social") || primary.name,
        documentType: document?.length === 11 ? "CPF" : document ? "CNPJ" : null, documentNormalized: document,
        primaryEmail: rows.map((row) => firstEmail(cell(row, "Email"))).find(Boolean) ?? null,
        phoneDigits: rows.map((row) => firstPhone(cell(row, "Telefone")) ?? firstPhone(cell(row, "Celular"))).find(Boolean) ?? null,
        address: primary.addresses[0] ? sourceAddress(primary.addresses[0]) : null,
        notes: clientNotes, status: normalizedName(status) === "ativo" ? "ACTIVE" : "DISABLED",
      };
      if (clientData.tradeName.length > 200 || clientData.legalName.length > 200) throw new Error("Nome de cliente excede o limite do cadastro.");
      if (!existing) {
        if (values.apply) await tx.insert(clients).values(clientData);
        await audit("CLIENT_IMPORTED", "client", clientId);
        stats.clientsCreated++;
      } else {
        stats.clientsReused++;
        if (parseImportedNotes(existing.notes)?.source.sha256 !== workbook.sha256) {
          if (values.apply) await tx.update(clients).set({ notes: clientNotes }).where(and(eq(clients.id, clientId), eq(clients.organizationId, organizationId)));
          await audit("CLIENT_IMPORT_INFORMATION_ADDED", "client", clientId);
          stats.notesUpdated++;
        }
      }
      for (const alias of group.aliases) {
        let unitId: string | null = null;
        if (group.aliases.length > 1) {
          if (alias.name.length > 160) throw new Error("Nome de unidade excede o limite do cadastro.");
          const unit = existingUnits.find((item) => item.clientId === clientId && normalizedName(item.name) === normalizedName(alias.name));
          unitId = unit?.id ?? importId(organizationId, `unit:${group.key}:${normalizedName(alias.name)}`);
          if (!unit) {
            if (values.apply) await tx.insert(clientUnits).values({ id: unitId, organizationId, clientId, name: alias.name, address: alias.addresses[0] ? sourceAddress(alias.addresses[0]) : null });
            await audit("CLIENT_UNIT_IMPORTED", "client_unit", unitId);
            stats.unitsCreated++;
          }
        }
        for (const row of alias.contacts) {
          stats.sourceContactRows++;
          const name = cell(row, "Descrição") || alias.name;
          if (name.length > 180) throw new Error(`Nome de contato excede o limite na linha ${row.row}.`);
          const generatedId = importId(organizationId, `contact:${group.key}:${normalizedName(alias.name)}:${workbook.sha256}:row:${row.row}`);
          const previous = (existingBySourceRow.get(row.row) ?? []).find((contact) => !claimedContactIds.has(contact.id)) ?? existingContacts.find((contact) => contact.id === generatedId);
          const id = previous?.id ?? generatedId;
          claimedContactIds.add(id);
          const notes = importedNotes(workbook, [{ name: "Contatos", rows: [row] }], previous?.notes && parseImportedNotes(previous.notes)?.source.sha256 !== workbook.sha256 ? previous.notes : undefined);
          if (previous) {
            stats.contactsReused++;
            if (previous.notes !== notes) {
              if (values.apply) await tx.update(contacts).set({ notes }).where(and(eq(contacts.id, id), eq(contacts.organizationId, organizationId)));
              await audit("CONTACT_IMPORT_INFORMATION_UPDATED", "contact", id);
              stats.notesUpdated++;
            }
            continue;
          }
          if (values.apply) await tx.insert(contacts).values({ id, organizationId, clientId, unitId, name, email: firstEmail(cell(row, "Email")), phoneDigits: firstPhone(cell(row, "Telefone")) ?? firstPhone(cell(row, "Celular")), notes });
          await audit("CONTACT_IMPORTED", "contact", id);
          stats.contactsCreated++;
        }
      }
    }
    return stats;
  });
  console.log(JSON.stringify({ mode: values.apply ? "applied" : "dry-run", source: workbook.filename, sourceCounts: plan.counts, pendingGroups: plan.pendingGroups, ...result }, null, 2));
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha na importação.");
  process.exitCode = 1;
}).finally(() => pool.end());
