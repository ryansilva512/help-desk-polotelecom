import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { MySqlContainer, type StartedMySqlContainer } from "@testcontainers/mysql";
import mysql, { type Pool } from "mysql2/promise";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { configureMySqlSessions } from "@/db/session";

const mock = vi.hoisted(() => ({ transaction: vi.fn(), authorize: vi.fn() }));
vi.mock("@/db", () => ({ db: { transaction: mock.transaction } }));
vi.mock("@/server/auth-context", () => ({ requireRequestContext: mock.authorize }));
import { deleteAdminRecord } from "@/server/admin/delete-record";

describe("exclusão administrativa no MySQL", () => {
  let pool: Pool;
  let database: MySql2Database<typeof schema>;
  let container: StartedMySqlContainer | undefined;

  beforeAll(async () => {
    let uri = process.env.TEST_DATABASE_URL;
    if (!uri) {
      container = await new MySqlContainer("container-registry.oracle.com/mysql/community-server:8.4.12@sha256:7dcc4add9183664de3a214daf85a50c3ba6cccfd7534f700b6561bf5b41885be")
        .withDatabase("polo_deletion_test").withUsername("polo_test").withUserPassword("polo_test_password").withRootPassword("polo_root_password")
        .withCommand(["--log-bin-trust-function-creators=1"]).withStartupTimeout(360_000).start();
      uri = container.getConnectionUri();
    }
    pool = configureMySqlSessions(mysql.createPool({ uri, connectionLimit: 4, timezone: "Z" }));
    database = drizzle(pool, { schema, mode: "default" });
    if (container) await migrate(database, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
  });
  afterAll(async () => { await pool?.end(); await container?.stop(); });

  it("apaga cadastros livres, mantém histórico e outros acessos, e reverte todos os dados temporários", async () => {
    const org = randomUUID(), otherOrg = randomUUID(), actorUser = randomUUID(), actor = randomUUID();
    const client = randomUUID(), unit = randomUUID(), contact = randomUUID(), team = randomUUID(), type = randomUUID(), priority = randomUUID(), category = randomUUID(), ticket = randomUUID();
    const user = randomUUID(), member = randomUUID(), role = randomUUID();
    const rollback = new Error("Reverter exclusivamente os dados temporários do teste");
    let verified = false;
    await expect(database.transaction(async (tx) => {
      mock.transaction.mockImplementation((callback) => tx.transaction(callback));
      mock.authorize.mockResolvedValue({ organizationId: org, memberId: actor });
      const remove = (kind: string, id: string) => deleteAdminRecord({ kind, id, confirmation: "APAGAR" });
      await tx.insert(schema.organizations).values([{ id: org, name: "QA Exclusão", slug: `qa-delete-${org}` }, { id: otherOrg, name: "QA Outra organização", slug: `qa-delete-${otherOrg}` }]);
      await tx.insert(schema.users).values([{ id: actorUser, name: "QA Operador", email: `${actorUser}@example.invalid` }, { id: user, name: "QA Usuário", email: `${user}@example.invalid` }]);
      await tx.insert(schema.organizationMembers).values([{ id: actor, organizationId: org, userId: actorUser, status: "ACTIVE" }, { id: member, organizationId: org, userId: user, status: "ACTIVE" }]);
      await tx.insert(schema.roles).values({ id: role, organizationId: org, name: "QA Perfil", slug: "qa-role" });
      await tx.insert(schema.memberRoles).values({ id: randomUUID(), organizationId: org, memberId: member, roleId: role });
      await tx.insert(schema.accounts).values({ id: randomUUID(), userId: user, accountId: user, issuer: "local:credential", providerId: "credential", password: "qa-not-a-real-credential" });
      await tx.insert(schema.sessions).values({ id: randomUUID(), userId: user, activeOrganizationId: org, expiresAt: new Date(Date.now() + 3600_000), token: randomUUID() });
      await tx.insert(schema.teams).values({ id: team, organizationId: org, name: "QA Equipe" });
      await tx.insert(schema.teamMembers).values({ id: randomUUID(), organizationId: org, memberId: member, teamId: team });
      await tx.insert(schema.clients).values({ id: client, organizationId: org, tradeName: "QA Cliente", legalName: "QA Cliente" });
      await tx.insert(schema.clientUnits).values({ id: unit, organizationId: org, clientId: client, name: "QA Unidade" });
      await tx.insert(schema.contacts).values({ id: contact, organizationId: org, clientId: client, unitId: unit, name: "QA Contato" });
      await tx.insert(schema.ticketTypes).values({ id: type, organizationId: org, name: "QA Tipo", slug: "qa-type" });
      await tx.insert(schema.priorities).values({ id: priority, organizationId: org, name: "QA Prioridade", slug: "qa-priority", color: "#175CD3", icon: "circle" });
      await tx.insert(schema.ticketCategories).values({ id: category, organizationId: org, name: "QA Categoria", slug: "qa-category", customFields: [] });
      await tx.insert(schema.tickets).values({ id: ticket, organizationId: org, sequenceNumber: 1, protocol: "QA-0001", creationKey: randomUUID(), subject: "QA Histórico", descriptionJson: {}, descriptionText: "QA", clientId: client, unitId: unit, requesterContactId: contact, categoryId: category, typeId: type, priorityId: priority, teamId: team, assigneeId: member, createdByMemberId: member });

      for (const [kind, id] of [["client", client], ["unit", unit], ["contact", contact], ["user", member], ["team", team], ["type", type], ["priority", priority], ["category", category]]) {
        await expect(remove(kind!, id!)).rejects.toThrow(/vinculad|histórico|em uso/);
      }
      expect(await tx.select().from(schema.auditLogs).where(eq(schema.auditLogs.organizationId, org))).toHaveLength(0);
      expect(await tx.select().from(schema.memberRoles).where(eq(schema.memberRoles.memberId, member))).toHaveLength(1);
      expect(await tx.select().from(schema.teamMembers).where(eq(schema.teamMembers.memberId, member))).toHaveLength(1);
      expect(await tx.select().from(schema.users).where(eq(schema.users.id, user))).toHaveLength(1);
      await expect(remove("user", actor)).rejects.toThrow(/próprio acesso/);

      const otherClient = randomUUID();
      await tx.insert(schema.clients).values({ id: otherClient, organizationId: otherOrg, tradeName: "QA Outro cliente", legalName: "QA Outro cliente" });
      await expect(remove("client", otherClient)).rejects.toThrow(/não encontrado nesta organização/);
      expect(await tx.select().from(schema.clients).where(eq(schema.clients.id, otherClient))).toHaveLength(1);

      await tx.delete(schema.tickets).where(and(eq(schema.tickets.organizationId, org), eq(schema.tickets.id, ticket)));
      for (const [kind, id] of [["contact", contact], ["unit", unit], ["client", client], ["user", member], ["team", team], ["type", type], ["priority", priority], ["category", category]]) await remove(kind!, id!);
      for (const [table, id] of [[schema.contacts, contact], [schema.clientUnits, unit], [schema.clients, client], [schema.organizationMembers, member], [schema.users, user], [schema.teams, team], [schema.ticketTypes, type], [schema.priorities, priority], [schema.ticketCategories, category]] as const) {
        expect(await tx.select({ id: table.id }).from(table).where(eq(table.id, id))).toHaveLength(0);
      }
      expect(await tx.select().from(schema.sessions).where(eq(schema.sessions.userId, user))).toHaveLength(0);
      expect(await tx.select().from(schema.accounts).where(eq(schema.accounts.userId, user))).toHaveLength(0);
      expect(await tx.select().from(schema.auditLogs).where(eq(schema.auditLogs.organizationId, org))).toHaveLength(8);

      const sharedUser = randomUUID(), firstMember = randomUUID(), secondMember = randomUUID();
      await tx.insert(schema.users).values({ id: sharedUser, name: "QA Compartilhado", email: `${sharedUser}@example.invalid` });
      await tx.insert(schema.organizationMembers).values([{ id: firstMember, organizationId: org, userId: sharedUser, status: "ACTIVE" }, { id: secondMember, organizationId: otherOrg, userId: sharedUser, status: "ACTIVE" }]);
      await tx.insert(schema.accounts).values({ id: randomUUID(), userId: sharedUser, accountId: sharedUser, providerId: "credential", issuer: "local:credential" });
      const sessionA = randomUUID(), sessionB = randomUUID();
      await tx.insert(schema.sessions).values([{ id: sessionA, userId: sharedUser, activeOrganizationId: org, token: randomUUID(), expiresAt: new Date(Date.now() + 3600_000) }, { id: sessionB, userId: sharedUser, activeOrganizationId: otherOrg, token: randomUUID(), expiresAt: new Date(Date.now() + 3600_000) }]);
      await remove("user", firstMember);
      expect(await tx.select().from(schema.users).where(eq(schema.users.id, sharedUser))).toHaveLength(1);
      expect(await tx.select().from(schema.accounts).where(eq(schema.accounts.userId, sharedUser))).toHaveLength(1);
      expect(await tx.select().from(schema.organizationMembers).where(eq(schema.organizationMembers.id, secondMember))).toHaveLength(1);
      const remainingSessions = await tx.select().from(schema.sessions).where(eq(schema.sessions.userId, sharedUser));
      expect(remainingSessions.find(({ id }) => id === sessionA)?.activeOrganizationId).toBeNull();
      expect(remainingSessions.find(({ id }) => id === sessionB)?.activeOrganizationId).toBe(otherOrg);
      verified = true;
      throw rollback;
    })).rejects.toBe(rollback);
    expect(verified).toBe(true);
    expect(await database.select().from(schema.organizations).where(eq(schema.organizations.id, org))).toHaveLength(0);
    expect(await database.select().from(schema.organizations).where(eq(schema.organizations.id, otherOrg))).toHaveLength(0);
  });
});
