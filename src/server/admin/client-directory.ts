import { and, asc, count, eq, getTableColumns, inArray, like, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients, clientUnits, contacts } from "@/db/schema/clients";

export const DIRECTORY_PAGE_SIZE = 12;

export async function getClientDirectory(organizationId: string, search: string, requestedClientPage: number, requestedContactPage: number) {
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const document = /^[\d\s()+./-]+$/.test(search) ? search.replace(/\D/g, "") : "";
  const clientSearch = search ? or(
    like(clients.tradeName, pattern), like(clients.legalName, pattern), like(clients.primaryEmail, pattern),
    ...(document ? [like(clients.documentNormalized, `%${document}%`), like(clients.phoneDigits, `%${document}%`)] : []),
    sql`EXISTS (SELECT 1 FROM client_units u WHERE u.organization_id = ${organizationId} AND u.client_id = ${clients.id} AND u.name LIKE ${pattern})`,
  ) : undefined;
  const clientWhere = and(eq(clients.organizationId, organizationId), clientSearch);
  const contactWhere = and(eq(contacts.organizationId, organizationId), eq(clients.organizationId, organizationId), search ? or(
    like(contacts.name, pattern), like(contacts.email, pattern), like(clients.tradeName, pattern), like(clients.legalName, pattern), like(clientUnits.name, pattern),
    ...(document ? [like(contacts.phoneDigits, `%${document}%`), like(contacts.whatsappDigits, `%${document}%`), like(clients.documentNormalized, `%${document}%`)] : []),
  ) : undefined);
  const contactQuery = () => db.select({ ...getTableColumns(contacts), clientName: clients.tradeName, unitName: clientUnits.name })
    .from(contacts).innerJoin(clients, eq(clients.id, contacts.clientId))
    .leftJoin(clientUnits, and(eq(clientUnits.id, contacts.unitId), eq(clientUnits.organizationId, organizationId)));
  const [clientCount, contactCount, options] = await Promise.all([
    db.select({ total: count() }).from(clients).where(clientWhere),
    db.select({ total: count() }).from(contacts).innerJoin(clients, eq(clients.id, contacts.clientId))
      .leftJoin(clientUnits, and(eq(clientUnits.id, contacts.unitId), eq(clientUnits.organizationId, organizationId))).where(contactWhere),
    db.select({ id: clients.id, tradeName: clients.tradeName, status: clients.status }).from(clients).where(eq(clients.organizationId, organizationId)).orderBy(asc(clients.tradeName)),
  ]);
  const totalClients = clientCount[0]?.total ?? 0, totalContacts = contactCount[0]?.total ?? 0;
  const clientPages = Math.max(1, Math.ceil(totalClients / DIRECTORY_PAGE_SIZE)), contactPages = Math.max(1, Math.ceil(totalContacts / DIRECTORY_PAGE_SIZE));
  const clientPage = Math.min(requestedClientPage, clientPages), contactPage = Math.min(requestedContactPage, contactPages);
  const [clientRows, contactRows] = await Promise.all([
    db.select().from(clients).where(clientWhere).orderBy(asc(clients.tradeName), asc(clients.id)).limit(DIRECTORY_PAGE_SIZE).offset((clientPage - 1) * DIRECTORY_PAGE_SIZE),
    contactQuery().where(contactWhere).orderBy(asc(contacts.name), asc(contacts.id)).limit(DIRECTORY_PAGE_SIZE).offset((contactPage - 1) * DIRECTORY_PAGE_SIZE),
  ]);
  const units = clientRows.length ? await db.select().from(clientUnits).where(and(eq(clientUnits.organizationId, organizationId), inArray(clientUnits.clientId, clientRows.map(({ id }) => id)))).orderBy(asc(clientUnits.name)) : [];
  return { clients: clientRows, contacts: contactRows, clientOptions: options, units, totalClients, totalContacts, clientPage, contactPage, clientPages, contactPages };
}
