import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MySqlContainer, type StartedMySqlContainer } from "@testcontainers/mysql";
import mysql, { type Pool } from "mysql2/promise";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { configureMySqlSessions } from "@/db/session";
import { PERMISSIONS } from "@/lib/permissions";
import type { RequestContext } from "@/server/auth-context";

const mock = vi.hoisted(() => ({ transaction: vi.fn(), select: vi.fn(), authorize: vi.fn() }));
vi.mock("@/db", () => ({ db: { transaction: mock.transaction, select: mock.select } }));
vi.mock("@/server/auth-context", () => ({ requireRequestContext: mock.authorize }));
import { saveCategory, saveCategoryGroup, saveCatalogEntry, saveProductClassification } from "@/server/admin/categories";
import { deleteAdminRecord } from "@/server/admin/delete-record";
import { createTicket } from "@/server/tickets/create-ticket";
import { getTicketFormOptions } from "@/server/tickets/queries";

describe("grupos de categorias e técnico inicial no MySQL", () => {
  let pool: Pool;
  let database: MySql2Database<typeof schema>;
  let container: StartedMySqlContainer | undefined;
  const upgrade = { org: randomUUID(), group: randomUUID(), root: randomUUID(), child: randomUUID(), leaf: randomUUID(), ticket: randomUUID() };
  beforeAll(async () => {
    let uri = process.env.TEST_DATABASE_URL;
    if (!uri) {
      container = await new MySqlContainer("container-registry.oracle.com/mysql/community-server:8.4.12@sha256:7dcc4add9183664de3a214daf85a50c3ba6cccfd7534f700b6561bf5b41885be")
        .withDatabase("polo_categories_test").withUsername("polo_test").withUserPassword("polo_test_password").withRootPassword("polo_root_password")
        .withCommand(["--log-bin-trust-function-creators=1"]).withStartupTimeout(360_000).start();
      uri = container.getConnectionUri();
    }
    pool = configureMySqlSessions(mysql.createPool({ uri, connectionLimit: 4, timezone: "Z" }));
    database = drizzle(pool, { schema, mode: "default" });
    if (container) {
      const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));
      const temporary = await mkdtemp(join(tmpdir(), "polo-migration-test-"));
      try {
        await mkdir(join(temporary, "meta"));
        const journal = JSON.parse(await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8")) as { entries: { idx: number; tag: string }[] };
        journal.entries = journal.entries.filter(entry => entry.idx <= 3);
        await writeFile(join(temporary, "meta/_journal.json"), JSON.stringify(journal));
        for (const entry of journal.entries) await copyFile(join(migrationsFolder, `${entry.tag}.sql`), join(temporary, `${entry.tag}.sql`));
        await migrate(database, { migrationsFolder: temporary });
        const user = randomUUID(), member = randomUUID(), client = randomUUID(), contact = randomUUID(), type = randomUUID(), priority = randomUUID();
        await database.insert(schema.organizations).values({ id: upgrade.org, name: "Upgrade", slug: upgrade.org });
        await database.insert(schema.users).values({ id: user, name: "Upgrade", email: `${user}@example.invalid` });
        await database.insert(schema.organizationMembers).values({ id: member, organizationId: upgrade.org, userId: user });
        await database.insert(schema.clients).values({ id: client, organizationId: upgrade.org, tradeName: "Upgrade", legalName: "Upgrade" });
        await database.insert(schema.contacts).values({ id: contact, organizationId: upgrade.org, clientId: client, name: "Upgrade" });
        await database.insert(schema.ticketTypes).values({ id: type, organizationId: upgrade.org, name: "Upgrade", slug: "upgrade" });
        await database.insert(schema.priorities).values({ id: priority, organizationId: upgrade.org, name: "Upgrade", slug: "upgrade", color: "#175CD3", icon: "circle" });
        await database.insert(schema.categoryGroups).values({ id: upgrade.group, organizationId: upgrade.org, name: "Produto anterior", slug: "anterior" });
        for (const [id, parent, name] of [[upgrade.root, null, "Agente"], [upgrade.child, upgrade.root, "Login"], [upgrade.leaf, upgrade.child, "Senha"]] as const) {
          await pool.execute("INSERT INTO ticket_categories (id, organization_id, group_id, parent_id, name, slug, custom_fields) VALUES (?, ?, ?, ?, ?, ?, JSON_ARRAY())", [id, upgrade.org, upgrade.group, parent, name, id]);
        }
        await database.insert(schema.tickets).values({ id: upgrade.ticket, organizationId: upgrade.org, sequenceNumber: 1, protocol: "UPGRADE-1", creationKey: randomUUID(), subject: "Chamado anterior", descriptionJson: { type: "doc", content: [] }, descriptionText: "Anterior", clientId: client, requesterContactId: contact, categoryId: upgrade.leaf, typeId: type, priorityId: priority, createdByMemberId: member, updatedAt: new Date("2026-01-01T00:00:00Z") });
        await migrate(database, { migrationsFolder });
      } finally { await rm(temporary, { recursive: true, force: true }); }
    }
  });
  afterAll(async () => { await pool?.end(); await container?.stop(); });

  it.skipIf(Boolean(process.env.TEST_DATABASE_URL))("converte árvore existente mantendo IDs, níveis e histórico do chamado", async () => {
    if (!container) return;
    const entries = await database.select().from(schema.ticketCategories).where(eq(schema.ticketCategories.organizationId, upgrade.org));
    expect(entries).toHaveLength(3);
    expect(entries.find(entry => entry.id === upgrade.root)).toMatchObject({ catalogKind: "CATEGORY", groupId: null, parentId: null });
    expect(entries.find(entry => entry.id === upgrade.leaf)?.catalogKind).toBe("SUBCATEGORY");
    expect(await database.select().from(schema.productCategories).where(eq(schema.productCategories.groupId, upgrade.group))).toMatchObject([{ categoryId: upgrade.root }]);
    expect(await database.select().from(schema.categoryParentLinks).where(eq(schema.categoryParentLinks.groupId, upgrade.group))).toHaveLength(2);
    const catalogLinks = await database.select().from(schema.catalogCategoryLinks).where(eq(schema.catalogCategoryLinks.organizationId, upgrade.org));
    expect(catalogLinks.map(link => [link.categoryId, link.subcategoryId])).toEqual(expect.arrayContaining([[upgrade.root, upgrade.child], [upgrade.root, upgrade.leaf]]));
    expect(catalogLinks).toHaveLength(2);
    const [ticket] = await database.select().from(schema.tickets).where(eq(schema.tickets.id, upgrade.ticket));
    expect(ticket).toMatchObject({ categoryId: upgrade.leaf, categoryPath: { groupId: upgrade.group, groupName: "Produto anterior", ids: [upgrade.root, upgrade.child, upgrade.leaf], names: ["Agente", "Login", "Senha"] } });
    expect(ticket?.updatedAt.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("aproveita associações de três níveis e deduplica categorias usadas em vários produtos", async () => {
    const org = randomUUID(), firstProduct = randomUUID(), secondProduct = randomUUID(), root = randomUUID(), child = randomUUID(), leaf = randomUUID();
    const rollback = new Error("Reverter exclusivamente os dados temporários da migração");
    let verified = false;
    await expect(database.transaction(async tx => {
      await tx.insert(schema.organizations).values({ id: org, name: "QA Migração de associações", slug: org });
      await tx.insert(schema.categoryGroups).values([{ id: firstProduct, organizationId: org, name: "Primeiro", slug: "primeiro" }, { id: secondProduct, organizationId: org, name: "Segundo", slug: "segundo" }]);
      await tx.insert(schema.ticketCategories).values([
        { id: root, organizationId: org, name: "Categoria", slug: "categoria", catalogKind: "CATEGORY", customFields: [] },
        { id: child, organizationId: org, name: "Subcategoria", slug: "subcategoria", catalogKind: "SUBCATEGORY", customFields: [] },
        { id: leaf, organizationId: org, name: "Detalhamento", slug: "detalhamento", catalogKind: "SUBCATEGORY", customFields: [] },
      ]);
      await tx.insert(schema.productCategories).values([firstProduct, secondProduct].map(groupId => ({ id: randomUUID(), organizationId: org, groupId, categoryId: root })));
      await tx.insert(schema.categoryParentLinks).values([
        { id: randomUUID(), organizationId: org, groupId: firstProduct, parentId: root, categoryId: child },
        { id: randomUUID(), organizationId: org, groupId: firstProduct, parentId: child, categoryId: leaf },
        { id: randomUUID(), organizationId: org, groupId: secondProduct, parentId: root, categoryId: child },
      ]);
      const before = await tx.select().from(schema.ticketCategories).where(eq(schema.ticketCategories.organizationId, org));
      const migration = await readFile(fileURLToPath(new URL("../../drizzle/0005_subcategory-categories.sql", import.meta.url)), "utf8");
      const backfill = migration.slice(migration.indexOf("INSERT INTO `catalog_category_links`")).trim().replace(/;$/, "");
      await tx.execute(sql`${sql.raw(backfill)} AND p.organization_id = ${org}`);
      const associations = await tx.select().from(schema.catalogCategoryLinks).where(eq(schema.catalogCategoryLinks.organizationId, org));
      expect(associations.map(link => [link.categoryId, link.subcategoryId])).toEqual(expect.arrayContaining([[root, child], [root, leaf]]));
      expect(associations).toHaveLength(2);
      expect(await tx.select().from(schema.ticketCategories).where(eq(schema.ticketCategories.organizationId, org))).toEqual(before);
      verified = true;
      throw rollback;
    })).rejects.toBe(rollback);
    expect(verified).toBe(true);
    expect(await database.select().from(schema.organizations).where(eq(schema.organizations.id, org))).toHaveLength(0);
  });

  it("valida grupos, hierarquia, descrições, permissões e atribuição por equipe sem deixar dados de teste", async () => {
    const org = randomUUID(), otherOrg = randomUUID(), actorUser = randomUUID(), actor = randomUUID(), techUser = randomUUID(), tech = randomUUID(), anotherTech = randomUUID(), anotherUser = randomUUID();
    const client = randomUUID(), contact = randomUUID(), support = randomUUID(), sales = randomUUID(), type = randomUUID(), priority = randomUUID();
    const rollback = new Error("Reverter os dados temporários de categorias");
    let verified = false;
    await expect(database.transaction(async tx => {
      mock.transaction.mockImplementation(callback => tx.transaction(callback));
      mock.select.mockImplementation(fields => fields ? tx.select(fields) : tx.select());
      const context: RequestContext = { userId: actorUser, userName: "QA Admin", userEmail: `${actorUser}@example.invalid`, mustChangePassword: false, organizationId: org, memberId: actor, permissions: new Set(Object.values(PERMISSIONS)) };
      mock.authorize.mockImplementation(async (required: string[] = []) => { if (required.some(permission => !context.permissions.has(permission))) throw new Error("Sem permissão"); return context; });
      await tx.insert(schema.organizations).values([{ id: org, name: "QA Categorias", slug: `qa-categories-${org}` }, { id: otherOrg, name: "QA Outra", slug: `qa-categories-${otherOrg}` }]);
      await tx.insert(schema.users).values([{ id: actorUser, name: "QA Admin", email: `${actorUser}@example.invalid` }, { id: techUser, name: "QA Técnico", email: `${techUser}@example.invalid` }, { id: anotherUser, name: "QA Outro", email: `${anotherUser}@example.invalid` }]);
      await tx.insert(schema.organizationMembers).values([{ id: actor, organizationId: org, userId: actorUser, status: "ACTIVE" }, { id: tech, organizationId: org, userId: techUser, status: "ACTIVE" }, { id: anotherTech, organizationId: org, userId: anotherUser, status: "ACTIVE" }]);
      await tx.insert(schema.teams).values([{ id: support, organizationId: org, name: "Suporte" }, { id: sales, organizationId: org, name: "Comercial" }]);
      await tx.insert(schema.teamMembers).values([{ id: randomUUID(), organizationId: org, teamId: support, memberId: tech }, { id: randomUUID(), organizationId: org, teamId: sales, memberId: anotherTech }]);
      await tx.insert(schema.clients).values({ id: client, organizationId: org, tradeName: "QA Cliente", legalName: "QA Cliente" });
      await tx.insert(schema.contacts).values({ id: contact, organizationId: org, clientId: client, portalMemberId: actor, name: "QA Solicitante" });
      await tx.insert(schema.ticketTypes).values({ id: type, organizationId: org, name: "Incidente", slug: "incident" });
      await tx.insert(schema.priorities).values({ id: priority, organizationId: org, name: "Normal", slug: "normal", color: "#175CD3", icon: "circle" });

      const group = await saveCategoryGroup({ name: "Telefonia", status: "ACTIVE" });
      const secondGroup = await saveCategoryGroup({ name: "Conectividade", status: "ACTIVE" });
      const root = await saveCategory({ groupId: group.id, parentId: null, name: "Agente", description: "Problemas com o agente.", status: "ACTIVE", defaultTeamId: null });
      const childData = { groupId: group.id, parentId: root.id, name: "Erro de login", description: "Quando o agente não consegue acessar o sistema.", status: "ACTIVE" as const, defaultTeamId: support };
      const child = await saveCategory(childData);
      let options = await getTicketFormOptions(context);
      expect(options.categories.find(category => category.id === child.id)).toMatchObject({ groupId: group.id, path: "Agente / Erro de login", description: childData.description });
      expect(options.operators.filter(operator => operator.teamId === support).map(operator => operator.id)).toEqual([tech]);
      await expect(saveCategory({ ...childData, name: "Repetida", groupId: secondGroup.id })).rejects.toThrow(/mesmo grupo/);
      await expect(saveCategory({ ...childData, id: root.id, parentId: child.id })).rejects.toThrow(/subcategorias/);
      await expect(saveCategory({ ...childData, name: "Erro de login" })).rejects.toThrow(/Já existe/);
      await expect(deleteAdminRecord({ kind: "category_group", id: group.id, confirmation: "APAGAR" })).rejects.toThrow(/ainda possui categorias/);

      const payload = { subject: "QA Chamado", description: "Descrição para validação do chamado.", clientId: client, requesterContactId: contact, categoryId: child.id, typeId: type, priorityId: priority, teamId: support };
      const assigned = await createTicket({ ...payload, creationKey: randomUUID(), assigneeId: tech });
      const [saved] = await tx.select().from(schema.tickets).where(eq(schema.tickets.id, assigned.id));
      expect(saved).toMatchObject({ teamId: support, assigneeId: tech, categoryId: child.id });
      const unassigned = await createTicket({ ...payload, creationKey: randomUUID() });
      expect((await tx.select().from(schema.tickets).where(eq(schema.tickets.id, unassigned.id)))[0]?.assigneeId).toBeNull();
      await expect(createTicket({ ...payload, creationKey: randomUUID(), assigneeId: anotherTech })).rejects.toThrow(/pertencer à equipe/);
      await tx.update(schema.users).set({ status: "DISABLED" }).where(eq(schema.users.id, techUser));
      await expect(createTicket({ ...payload, creationKey: randomUUID(), assigneeId: tech })).rejects.toThrow(/estar ativo/);
      expect((await getTicketFormOptions(context)).operators.some(operator => operator.id === tech)).toBe(false);
      await tx.update(schema.users).set({ status: "ACTIVE" }).where(eq(schema.users.id, techUser));

      await saveCategoryGroup({ id: group.id, name: "Telefonia", status: "DISABLED" });
      expect((await getTicketFormOptions(context)).categories.some(category => category.id === child.id)).toBe(false);
      await expect(createTicket({ ...payload, creationKey: randomUUID() })).rejects.toThrow(/inválidos/);
      expect((await tx.select().from(schema.tickets).where(eq(schema.tickets.id, assigned.id)))[0]?.categoryId).toBe(child.id);
      await saveCategoryGroup({ id: group.id, name: "Telefonia", status: "ACTIVE" });
      await saveCategory({ groupId: group.id, id: root.id, parentId: null, name: "Agente", description: "", status: "DISABLED", defaultTeamId: null });
      expect((await getTicketFormOptions(context)).categories.some(category => category.id === child.id)).toBe(false);
      await expect(createTicket({ ...payload, creationKey: randomUUID() })).rejects.toThrow(/inválidos/);
      await saveCategory({ groupId: group.id, id: root.id, parentId: null, name: "Agente", description: "", status: "ACTIVE", defaultTeamId: null });

      context.permissions.delete(PERMISSIONS.TICKETS_ASSIGN);
      const noAssignment = await createTicket({ ...payload, creationKey: randomUUID(), assigneeId: anotherTech });
      expect((await tx.select().from(schema.tickets).where(eq(schema.tickets.id, noAssignment.id)))[0]?.assigneeId).toBeNull();
      expect((await getTicketFormOptions(context)).operators).toEqual([]);
      context.permissions.delete(PERMISSIONS.TICKETS_VIEW_ALL);
      const portal = await createTicket({ ...payload, creationKey: randomUUID(), assigneeId: anotherTech, teamId: sales });
      expect((await tx.select().from(schema.tickets).where(eq(schema.tickets.id, portal.id)))[0]).toMatchObject({ requesterContactId: contact, teamId: support, assigneeId: null, origin: "PORTAL" });
      context.permissions.delete(PERMISSIONS.CATALOG_MANAGE);
      await expect(saveCategoryGroup({ name: "Negado", status: "ACTIVE" })).rejects.toThrow(/Sem permissão/);
      context.permissions.add(PERMISSIONS.CATALOG_MANAGE);
      const foreignGroup = randomUUID();
      await tx.insert(schema.categoryGroups).values({ id: foreignGroup, organizationId: otherOrg, name: "Outro", slug: "outro" });
      await expect(saveCategory({ ...childData, groupId: foreignGroup })).rejects.toThrow(/Grupo inválido/);
      await expect(saveCategoryGroup({ id: foreignGroup, name: "Ataque", status: "ACTIVE" })).rejects.toThrow(/não encontrado/);
      options = await getTicketFormOptions(context);
      expect(options.categoryGroups.some(item => item.id === foreignGroup)).toBe(false);
      const catalogRoot = await saveCatalogEntry({ kind: "CATEGORY", name: "Supervisor", description: "Perfil supervisor", status: "ACTIVE", defaultTeamId: null });
      const shared = await saveCatalogEntry({ kind: "SUBCATEGORY", name: "Treinamento", categoryIds: [root.id, catalogRoot.id], description: "Descrição global", status: "ACTIVE", defaultTeamId: support });
      await expect(saveCatalogEntry({ kind: "SUBCATEGORY", name: "Sem categoria", categoryIds: [], status: "ACTIVE", defaultTeamId: null })).rejects.toThrow(/Selecione pelo menos uma categoria/);
      await expect(saveCatalogEntry({ kind: "SUBCATEGORY", name: "Tipo inválido", categoryIds: [shared.id], status: "ACTIVE", defaultTeamId: null })).rejects.toThrow(/categorias ativas/);
      const otherCategory = randomUUID();
      await tx.insert(schema.ticketCategories).values({ id: otherCategory, organizationId: otherOrg, catalogKind: "CATEGORY", name: "Outra organização", slug: "outra", customFields: [] });
      await expect(saveCatalogEntry({ kind: "SUBCATEGORY", name: "Outra organização", categoryIds: [otherCategory], status: "ACTIVE", defaultTeamId: null })).rejects.toThrow(/categorias ativas/);
      const unrelated = await saveCatalogEntry({ kind: "SUBCATEGORY", name: "Apenas Agente", categoryIds: [root.id], status: "ACTIVE", defaultTeamId: null });
      await expect(saveProductClassification({ groupId: secondGroup.id, assignments: [{ categoryId: catalogRoot.id, subcategoryIds: [unrelated.id] }] })).rejects.toThrow(/não pertence/);
      const unusedCategory = await saveCatalogEntry({ kind: "CATEGORY", name: "Categoria livre", status: "ACTIVE", defaultTeamId: null });
      const unusedSubcategory = await saveCatalogEntry({ kind: "SUBCATEGORY", name: "Subcategoria livre", categoryIds: [unusedCategory.id], status: "ACTIVE", defaultTeamId: null });
      await expect(deleteAdminRecord({ kind: "category", id: unusedCategory.id, confirmation: "APAGAR" })).rejects.toThrow(/vinculados/);
      await deleteAdminRecord({ kind: "category", id: unusedSubcategory.id, confirmation: "APAGAR" });
      await deleteAdminRecord({ kind: "category", id: unusedCategory.id, confirmation: "APAGAR" });
      await saveProductClassification({ groupId: group.id, assignments: [{ categoryId: root.id, subcategoryIds: [child.id, shared.id] }, { categoryId: catalogRoot.id, subcategoryIds: [shared.id] }] });
      expect((await tx.select().from(schema.ticketCategories).where(eq(schema.ticketCategories.id, child.id)))[0]).toMatchObject({ catalogKind: "SUBCATEGORY", groupId: null, parentId: null });
      await saveProductClassification({ groupId: secondGroup.id, assignments: [{ categoryId: catalogRoot.id, subcategoryIds: [shared.id] }] });
      options = await getTicketFormOptions(context);
      expect(options.categories.filter(item => item.id === shared.id)).toHaveLength(3);
      const sharedPayload = { ...payload, categoryId: shared.id, categoryGroupId: secondGroup.id, categoryPathIds: [catalogRoot.id, shared.id] };
      const sharedTicket = await createTicket({ ...sharedPayload, creationKey: randomUUID() });
      expect((await tx.select().from(schema.tickets).where(eq(schema.tickets.id, sharedTicket.id)))[0]).toMatchObject({ categoryId: shared.id, teamId: support, categoryPath: { groupId: secondGroup.id, names: ["Supervisor", "Treinamento"], ids: [catalogRoot.id, shared.id] } });
      const rootTicket = await createTicket({ ...payload, categoryId: catalogRoot.id, categoryGroupId: group.id, categoryPathIds: [catalogRoot.id], creationKey: randomUUID() });
      expect((await tx.select().from(schema.tickets).where(eq(schema.tickets.id, rootTicket.id)))[0]?.categoryId).toBe(catalogRoot.id);
      const nested = await saveCatalogEntry({ kind: "SUBCATEGORY", name: "Detalhe anterior", categoryIds: [catalogRoot.id], description: "", status: "ACTIVE", defaultTeamId: null });
      await tx.insert(schema.categoryParentLinks).values({ id: randomUUID(), organizationId: org, groupId: secondGroup.id, parentId: shared.id, categoryId: nested.id });
      await saveProductClassification({ groupId: secondGroup.id, assignments: [{ categoryId: catalogRoot.id, subcategoryIds: [shared.id] }] });
      expect((await getTicketFormOptions(context)).categories.find(item => item.id === nested.id)?.pathIds).toEqual([catalogRoot.id, shared.id, nested.id]);
      const deepTicket = await createTicket({ ...sharedPayload, categoryId: nested.id, categoryPathIds: [catalogRoot.id, shared.id, nested.id], creationKey: randomUUID() });
      expect((await tx.select().from(schema.tickets).where(eq(schema.tickets.id, deepTicket.id)))[0]?.categoryPath?.ids).toEqual([catalogRoot.id, shared.id, nested.id]);
      await expect(createTicket({ ...sharedPayload, categoryPathIds: [root.id, shared.id], creationKey: randomUUID() })).rejects.toThrow(/inválidos/);
      await expect(saveProductClassification({ groupId: foreignGroup, assignments: [] })).rejects.toThrow(/não encontrado/);
      await expect(saveProductClassification({ groupId: group.id, assignments: [{ categoryId: shared.id, subcategoryIds: [] }] })).rejects.toThrow(/categorias ativas/);
      await expect(deleteAdminRecord({ kind: "category", id: shared.id, confirmation: "APAGAR" })).rejects.toThrow(/vinculados/);
      await expect(deleteAdminRecord({ kind: "category_group", id: secondGroup.id, confirmation: "APAGAR" })).rejects.toThrow(/ainda possui categorias/);
      await expect(saveCatalogEntry({ id: shared.id, kind: "SUBCATEGORY", name: "Treinamento", categoryIds: [root.id], status: "ACTIVE", defaultTeamId: support })).rejects.toThrow(/em uso em produtos/);
      await saveCatalogEntry({ id: shared.id, kind: "SUBCATEGORY", name: "Treinamento atualizado", categoryIds: [root.id, catalogRoot.id], status: "ACTIVE", defaultTeamId: support });
      expect((await tx.select().from(schema.ticketCategories).where(eq(schema.ticketCategories.id, shared.id)))[0]?.description).toBe("Descrição global");
      expect((await getTicketFormOptions(context)).categories.filter(item => item.id === shared.id).every(item => item.name === "Treinamento atualizado")).toBe(true);
      await saveCatalogEntry({ id: catalogRoot.id, kind: "CATEGORY", name: "Supervisor", description: "", status: "DISABLED", defaultTeamId: null });
      expect((await getTicketFormOptions(context)).categories.filter(item => item.id === shared.id)).toHaveLength(1);
      await expect(createTicket({ ...sharedPayload, creationKey: randomUUID() })).rejects.toThrow(/inválidos/);
      await expect(saveProductClassification({ groupId: group.id, assignments: [{ categoryId: root.id, subcategoryIds: [catalogRoot.id] }] })).rejects.toThrow(/subcategorias ativas/);
      await saveProductClassification({ groupId: secondGroup.id, assignments: [] });
      await saveProductClassification({ groupId: group.id, assignments: [{ categoryId: root.id, subcategoryIds: [child.id, shared.id] }] });
      await saveCatalogEntry({ id: shared.id, kind: "SUBCATEGORY", name: "Treinamento atualizado", categoryIds: [root.id], status: "ACTIVE", defaultTeamId: support });
      expect((await tx.select().from(schema.catalogCategoryLinks).where(eq(schema.catalogCategoryLinks.subcategoryId, shared.id))).map(link => link.categoryId)).toEqual([root.id]);
      expect((await tx.select().from(schema.tickets).where(eq(schema.tickets.id, sharedTicket.id)))[0]?.categoryPath?.names).toEqual(["Supervisor", "Treinamento"]);
      context.permissions.delete(PERMISSIONS.CATALOG_MANAGE);
      await expect(saveCatalogEntry({ kind: "CATEGORY", name: "Negado", description: "", status: "ACTIVE", defaultTeamId: null })).rejects.toThrow(/Sem permissão/);
      await expect(saveProductClassification({ groupId: group.id, assignments: [] })).rejects.toThrow(/Sem permissão/);
      verified = true;
      throw rollback;
    })).rejects.toBe(rollback);
    expect(verified).toBe(true);
    expect(await database.select().from(schema.organizations).where(eq(schema.organizations.id, org))).toHaveLength(0);
    expect(await database.select().from(schema.organizations).where(eq(schema.organizations.id, otherOrg))).toHaveLength(0);
  });
});
