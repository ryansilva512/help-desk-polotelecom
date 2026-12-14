import { randomUUID } from "node:crypto";
import mysql, { type Pool } from "mysql2/promise";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { configureMySqlSessions } from "@/db/session";
import { PERMISSIONS } from "@/lib/permissions";
import type { RequestContext } from "@/server/auth-context";

const mock = vi.hoisted(() => ({ select: vi.fn(), selectDistinct: vi.fn(), transaction: vi.fn(), authorize: vi.fn(), store: vi.fn(), scan: vi.fn() }));
vi.mock("@/db", () => ({ db: { select: mock.select, selectDistinct: mock.selectDistinct, transaction: mock.transaction } }));
vi.mock("@/server/auth-context", () => ({ requireRequestContext: mock.authorize }));
vi.mock("@/server/attachments/storage", () => ({ storeAttachment: mock.store }));
vi.mock("@/server/attachments/scanner", () => ({ getAttachmentScanner: () => ({ scan: mock.scan }) }));
import { getDashboard } from "@/server/tickets/dashboard";
import { listTickets } from "@/server/tickets/queries";
import { saveOrganizationBranding } from "@/server/admin/branding";
import { getOrganizationBranding } from "@/server/branding";

describe.skipIf(!process.env.TEST_DATABASE_URL)("dashboards e marca no MySQL, com rollback", () => {
  let pool: Pool;
  let database: MySql2Database<typeof schema>;
  beforeAll(() => {
    pool = configureMySqlSessions(mysql.createPool({ uri: process.env.TEST_DATABASE_URL!, connectionLimit: 2, timezone: "Z", decimalNumbers: true }));
    database = drizzle(pool, { schema, mode: "default" });
  });
  afterAll(async () => { await pool?.end(); });
  it("agrega sem duplicar SLA, preserva snapshots e respeita perfis, filtros e isolamento", async () => {
    const rollback = new Error("fixture rollback");
    await database.transaction(async tx => {
      mock.select.mockImplementation((fields?: Parameters<typeof tx.select>[0]) => fields ? tx.select(fields) : tx.select());
      mock.selectDistinct.mockImplementation((fields?: Parameters<typeof tx.selectDistinct>[0]) => fields ? tx.selectDistinct(fields) : tx.selectDistinct());
      mock.transaction.mockImplementation(callback => tx.transaction(callback));
      const org = randomUUID(), otherOrg = randomUUID(), user = randomUUID(), member = randomUUID(), client = randomUUID(), contact = randomUUID(), category = randomUUID(), type = randomUUID(), priority = randomUUID(), team = randomUUID(), product = randomUUID(), calendar = randomUUID(), policy = randomUUID();
      let context: RequestContext = { organizationId: org, memberId: member, userId: user, userName: "QA", userEmail: "qa@example.invalid", mustChangePassword: false, permissions: new Set(Object.values(PERMISSIONS)) };
      mock.authorize.mockImplementation(async (required: string[] = []) => { if (required.some(permission => !context.permissions.has(permission))) throw new Error("Sem permissão"); return context; });
      await tx.insert(schema.organizations).values([{ id: org, name: "QA Analytics", slug: org, settings: { locale: "pt-BR", unrelated: true } }, { id: otherOrg, name: "QA Other", slug: otherOrg }]);
      await tx.insert(schema.users).values({ id: user, name: "QA", email: `${user}@example.invalid` });
      await tx.insert(schema.organizationMembers).values({ id: member, organizationId: org, userId: user, status: "ACTIVE" });
      await tx.insert(schema.clients).values({ id: client, organizationId: org, tradeName: "QA", legalName: "QA" });
      await tx.insert(schema.contacts).values({ id: contact, organizationId: org, clientId: client, portalMemberId: member, name: "QA" });
      await tx.insert(schema.ticketCategories).values({ id: category, organizationId: org, name: "Nome atual", slug: "qa", customFields: [], catalogKind: "CATEGORY" });
      await tx.insert(schema.ticketTypes).values({ id: type, organizationId: org, name: "QA", slug: "qa" });
      await tx.insert(schema.priorities).values({ id: priority, organizationId: org, name: "QA", slug: "qa", color: "#000000", icon: "circle" });
      await tx.insert(schema.teams).values({ id: team, organizationId: org, name: "QA" });
      await tx.insert(schema.teamMembers).values({ id: randomUUID(), organizationId: org, teamId: team, memberId: member });
      await tx.insert(schema.businessCalendars).values({ id: calendar, organizationId: org, name: "QA", is24x7: true });
      await tx.insert(schema.slaPolicies).values({ id: policy, organizationId: org, calendarId: calendar, name: "QA", pauseFirstResponseStatuses: [], pauseResolutionStatuses: [], warningLevels: [] });
      const now = new Date("2026-11-27T14:00:00Z");
      const active = randomUUID(), resolved = randomUUID(), paused = randomUUID(), due = randomUUID(), reopened = randomUUID(), cancelled = randomUUID(), boundary = randomUUID();
      const base = { organizationId: org, createdByMemberId: member, clientId: client, requesterContactId: contact, categoryId: category, typeId: type, priorityId: priority, descriptionJson: { type: "doc" as const, content: [] }, descriptionText: "QA", subject: "QA", categoryPath: { groupId: product, groupName: "Produto histórico", ids: [category], names: ["Categoria histórica"] }, createdAt: new Date("2026-11-26T14:00:00Z") };
      await tx.insert(schema.tickets).values([
        { ...base, id: active, protocol: "#1", sequenceNumber: 1, creationKey: randomUUID(), status: "EM_ATENDIMENTO", teamId: team, assigneeId: member },
        { ...base, categoryPath: { ...base.categoryPath, groupName: "ZZ Nome anterior", names: ["ZZ Categoria anterior"] }, id: resolved, protocol: "#2", sequenceNumber: 2, creationKey: randomUUID(), status: "RESOLVIDO", firstResponseAt: new Date("2026-11-26T15:00:00Z"), resolvedAt: now, solutionText: "QA" },
        { ...base, id: paused, protocol: "#3", sequenceNumber: 3, creationKey: randomUUID(), status: "PAUSADO" },
        { ...base, id: due, protocol: "#4", sequenceNumber: 4, creationKey: randomUUID(), status: "NOVO" },
        { ...base, id: reopened, protocol: "#5", sequenceNumber: 5, creationKey: randomUUID(), status: "EM_ATENDIMENTO", reopenedCount: 1, resolvedAt: null },
        { ...base, id: cancelled, protocol: "#6", sequenceNumber: 6, creationKey: randomUUID(), status: "CANCELADO" },
        { ...base, id: boundary, protocol: "#7", sequenceNumber: 7, creationKey: randomUUID(), status: "ENCERRADO", createdAt: new Date("2026-10-29T03:59:59Z") },
      ]);
      for (const [ticketId, metric, state, completedAt] of [[active, "FIRST_RESPONSE", "BREACHED", null], [active, "RESOLUTION", "BREACHED", null], [paused, "RESOLUTION", "PAUSED", null], [due, "RESOLUTION", "RUNNING", null], [resolved, "RESOLUTION", "MET", now]] as const) {
        await tx.insert(schema.slaInstances).values({ id: randomUUID(), organizationId: org, ticketId, policyId: policy, calendarId: calendar, metric, state, targetMinutes: 60, remainingSeconds: 3600, startedAt: base.createdAt, dueAt: new Date(now.getTime() + 3600000), nextDueAt: new Date(now.getTime() + 3600000), nextProcessAt: now, completedAt });
      }
      const dashboard = await getDashboard(context, {}, now);
      expect(dashboard.profile).toBe("manager");
      expect(dashboard.summary).toMatchObject({ total: 7, active: 4, unassigned: 3, breached: 1, due: 1, created: 6, resolved: 1, responseSeconds: 3600 });
      expect(dashboard.products[0]).toMatchObject({ name: "Produto histórico", total: 6 });
      expect(dashboard.categories[0]).toMatchObject({ name: "Categoria histórica", total: 6 });
      expect(dashboard.products).toHaveLength(1); expect(dashboard.categories).toHaveLength(1);
      expect(dashboard.trend.reduce((sum, row) => sum + row.created, 0)).toBe(6);
      const clockEdge = randomUUID();
      await tx.update(schema.organizations).set({ timezone: "Asia/Kathmandu" }).where(eq(schema.organizations.id, org));
      await tx.insert(schema.tickets).values({ ...base, id: clockEdge, protocol: "#8", sequenceNumber: 8, creationKey: randomUUID(), status: "NOVO", createdAt: new Date("2026-10-28T18:20:00Z") });
      const nepal = await getDashboard(context, {}, now);
      expect(nepal.summary.created).toBe(8);
      expect(nepal.trend.reduce((sum, row) => sum + row.created, 0)).toBe(nepal.summary.created);
      expect(nepal.trend[0]?.created).toBe(2);
      await tx.delete(schema.tickets).where(eq(schema.tickets.id, clockEdge));
      await tx.update(schema.organizations).set({ timezone: "America/Manaus" }).where(eq(schema.organizations.id, org));
      expect(dashboard.sla.find(row => row.metric === "RESOLUTION")).toMatchObject({ met: 1, rate: 100 });
      expect((await listTickets(context, { queue: "breached" })).map(ticket => ticket.id)).toEqual([active]);
      expect((await listTickets(context, { queue: "due" })).map(ticket => ticket.id)).not.toContain(paused);
      expect((await getDashboard({ ...context, organizationId: otherOrg }, {}, now)).summary.total).toBe(0);
      context = { ...context, permissions: new Set([PERMISSIONS.TICKETS_VIEW_ALL]) };
      expect((await getDashboard(context, {}, now)).summary.total).toBe(1);
      expect((await getDashboard(context, { escopo: "teams" }, now)).summary.total).toBe(1);
      context = { ...context, permissions: new Set([PERMISSIONS.TICKETS_VIEW_OWN]) };
      expect((await getDashboard(context, {}, now)).profile).toBe("requester");
      expect((await getDashboard(context, {}, now)).summary.total).toBe(7);
      context = { ...context, memberId: randomUUID() };
      expect((await getDashboard(context, {}, now)).summary.total).toBe(0);
      context = { ...context, memberId: member, permissions: new Set(Object.values(PERMISSIONS)) };
      const form = new FormData(); form.set("displayName", "Minha Central"); form.set("primaryColor", "#ffcc00"); form.set("menuColor", "#ffffff");
      await saveOrganizationBranding(form);
      expect(await getOrganizationBranding(context)).toMatchObject({ displayName: "Minha Central", primaryColor: "#ffcc00" });
      const [organization] = await tx.select().from(schema.organizations).where(eq(schema.organizations.id, org));
      expect(organization?.settings?.unrelated).toBe(true);
      expect((await getOrganizationBranding({ ...context, organizationId: otherOrg })).displayName).toBe("Polo Desk");
      context = { ...context, permissions: new Set([PERMISSIONS.CATALOG_MANAGE]) };
      await expect(saveOrganizationBranding(form)).rejects.toThrow("Sem permissão");
      context = { ...context, permissions: new Set(Object.values(PERMISSIONS)) };
      form.set("logo", new File(["invalid"], "logo.png", { type: "image/png" }));
      await expect(saveOrganizationBranding(form)).rejects.toThrow(/válida/);
      expect((await getOrganizationBranding(context)).displayName).toBe("Minha Central");
      const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9gAAAABJRU5ErkJggg==", "base64");
      form.set("logo", new File([image], "logo.png", { type: "image/png" }));
      mock.scan.mockResolvedValue({ clean: true, engine: "test" });
      mock.store.mockRejectedValueOnce(new Error("Storage indisponível"));
      await expect(saveOrganizationBranding(form)).rejects.toThrow("Storage indisponível");
      expect((await getOrganizationBranding(context)).logoKey).toBeUndefined();
      mock.store.mockResolvedValue(undefined);
      await saveOrganizationBranding(form);
      expect((await getOrganizationBranding(context)).logoKey).toMatch(new RegExp(`^${org}/branding/`));
      form.delete("logo"); form.set("reset", "true"); await saveOrganizationBranding(form);
      expect((await getOrganizationBranding(context)).displayName).toBe("Polo Desk");
      expect((await tx.select().from(schema.auditLogs).where(and(eq(schema.auditLogs.organizationId, org), eq(schema.auditLogs.action, "BRANDING_UPDATED")))).length).toBe(3);
      throw rollback;
    }).catch(error => { if (error !== rollback) throw error; });
  }, 120000);
});
