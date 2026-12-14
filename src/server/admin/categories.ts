import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { catalogCategoryLinks, categoryGroups, categoryParentLinks, priorities, productCategories, ticketCategories, ticketTypes } from "@/db/schema/tickets";
import { organizations } from "@/db/schema/organizations";
import { teams } from "@/db/schema/teams";
import { catalogKind, categoryDescendants, projectProductCategories } from "@/lib/ticket-categories";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { writeAuditLog } from "@/server/audit";

export class CategoryError extends Error {}
export async function getCategorySettings(organizationId: string) {
  const [groups, catalog, types, priorityRows, teamRows, roots, links, catalogLinks] = await Promise.all([
    db.select({ id: categoryGroups.id, name: categoryGroups.name, status: categoryGroups.status }).from(categoryGroups).where(eq(categoryGroups.organizationId, organizationId)).orderBy(asc(categoryGroups.name)),
    db.select().from(ticketCategories).where(eq(ticketCategories.organizationId, organizationId)).orderBy(asc(ticketCategories.name)),
    db.select().from(ticketTypes).where(eq(ticketTypes.organizationId, organizationId)).orderBy(asc(ticketTypes.sortOrder), asc(ticketTypes.name)),
    db.select().from(priorities).where(eq(priorities.organizationId, organizationId)).orderBy(asc(priorities.sortOrder), asc(priorities.name)),
    db.select({ id: teams.id, name: teams.name, status: teams.status }).from(teams).where(eq(teams.organizationId, organizationId)).orderBy(asc(teams.name)),
    db.select().from(productCategories).where(eq(productCategories.organizationId, organizationId)),
    db.select().from(categoryParentLinks).where(eq(categoryParentLinks.organizationId, organizationId)),
    db.select().from(catalogCategoryLinks).where(eq(catalogCategoryLinks.organizationId, organizationId)),
  ]);
  return { groups, catalog, roots, links, catalogLinks, categories: projectProductCategories(catalog, roots, links), types, priorities: priorityRows, teams: teamRows };
}
const status = z.enum(["ACTIVE", "DISABLED"]);
const groupSchema = z.object({ id: z.uuid().optional(), name: z.string().trim().min(2).max(140), status });
const categorySchema = z.object({ id: z.uuid().optional(), groupId: z.uuid(), parentId: z.uuid().nullable(), name: z.string().trim().min(2).max(140), description: z.string().trim().max(5000), status, defaultTeamId: z.uuid().nullable() });
const slug = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

function duplicate(error: unknown) {
  let cause = error;
  for (let i = 0; i < 8 && cause && typeof cause === "object"; i++) {
    if ("errno" in cause && cause.errno === 1062) return true;
    cause = "cause" in cause ? cause.cause : undefined;
  }
  return false;
}

export async function saveCategoryGroup(input: z.input<typeof groupSchema>) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const data = groupSchema.parse(input);
  const id = data.id ?? randomUUID();
  try {
    await db.transaction(async tx => {
      if (data.id) {
        const [current] = await tx.select({ id: categoryGroups.id }).from(categoryGroups).where(and(eq(categoryGroups.organizationId, context.organizationId), eq(categoryGroups.id, id))).for("update");
        if (!current) throw new CategoryError("Grupo não encontrado nesta organização.");
        await tx.update(categoryGroups).set({ name: data.name, slug: slug(data.name) || id, status: data.status }).where(and(eq(categoryGroups.organizationId, context.organizationId), eq(categoryGroups.id, id)));
      } else {
        await tx.insert(categoryGroups).values({ id, organizationId: context.organizationId, name: data.name, slug: slug(data.name) || id, status: data.status });
      }
      await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: data.id ? "CATEGORY_GROUP_UPDATED" : "CATEGORY_GROUP_CREATED", entityType: "category_group", entityId: id, newValue: { name: data.name, status: data.status } });
    });
  } catch (error) { if (duplicate(error)) throw new CategoryError("Já existe um grupo com esse nome."); throw error; }
  return { id };
}

export async function saveCategory(input: z.input<typeof categorySchema>) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const data = categorySchema.parse(input);
  const id = data.id ?? randomUUID();
  try {
    await db.transaction(async tx => {
      const [group] = await tx.select({ id: categoryGroups.id }).from(categoryGroups).where(and(eq(categoryGroups.organizationId, context.organizationId), eq(categoryGroups.id, data.groupId))).for("update");
      if (!group) throw new CategoryError("Grupo inválido para esta organização.");
      const nodes = await tx.select().from(ticketCategories).where(eq(ticketCategories.organizationId, context.organizationId)).for("update");
      const current = nodes.find(node => node.id === id);
      if (data.id && !current) throw new CategoryError("Categoria não encontrada nesta organização.");
      if (current?.groupId && current.groupId !== data.groupId) throw new CategoryError("Edite esta categoria dentro do seu grupo original.");
      if (data.parentId) {
        const parent = nodes.find(node => node.id === data.parentId && node.groupId === data.groupId);
        if (!parent) throw new CategoryError("A categoria principal precisa pertencer ao mesmo grupo.");
        if (categoryDescendants(id, nodes).has(parent.id)) throw new CategoryError("Uma categoria não pode ser filha de si mesma ou de suas subcategorias.");
      }
      if (nodes.some(node => node.id !== id && node.groupId === data.groupId && node.parentId === data.parentId && slug(node.name) === slug(data.name))) throw new CategoryError("Já existe uma categoria com esse nome neste nível do grupo.");
      if (data.defaultTeamId) {
        const [team] = await tx.select({ id: teams.id }).from(teams).where(and(eq(teams.organizationId, context.organizationId), eq(teams.id, data.defaultTeamId), eq(teams.status, "ACTIVE")));
        if (!team) throw new CategoryError("Selecione uma equipe padrão ativa desta organização.");
      }
      const values = { groupId: data.groupId, parentId: data.parentId, name: data.name, slug: slug(data.name) || id, description: data.description || null, status: data.status, defaultTeamId: data.defaultTeamId };
      if (current) await tx.update(ticketCategories).set(values).where(and(eq(ticketCategories.organizationId, context.organizationId), eq(ticketCategories.id, id)));
      else await tx.insert(ticketCategories).values({ id, organizationId: context.organizationId, ...values, customFields: [] });
      await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: current ? "CATEGORY_UPDATED" : "CATEGORY_CREATED", entityType: "ticket_category", entityId: id, newValue: { name: data.name, groupId: data.groupId, parentId: data.parentId, status: data.status } });
    });
  } catch (error) { if (duplicate(error)) throw new CategoryError("Já existe uma categoria com esse nome neste nível."); throw error; }
  return { id };
}

const catalogEntrySchema = z.object({
  id: z.uuid().optional(), kind: z.enum(["CATEGORY", "SUBCATEGORY"]),
  name: z.string().trim().min(2).max(140), description: z.string().trim().max(5000).optional(), status,
  defaultTeamId: z.uuid().nullable(),
  categoryIds: z.array(z.uuid()).default([]),
}).superRefine((data, context) => {
  if (data.kind === "SUBCATEGORY" && !data.categoryIds.length) context.addIssue({ code: "custom", path: ["categoryIds"], message: "Selecione pelo menos uma categoria para a subcategoria." });
});

export async function saveCatalogEntry(input: z.input<typeof catalogEntrySchema>) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const data = catalogEntrySchema.parse(input);
  const id = data.id ?? randomUUID();
  await db.transaction(async tx => {
    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, context.organizationId)).for("update");
    const entries = await tx.select().from(ticketCategories).where(eq(ticketCategories.organizationId, context.organizationId)).for("update");
    const current = entries.find(entry => entry.id === id);
    if (data.id && !current) throw new CategoryError("Cadastro não encontrado nesta organização.");
    if (current && catalogKind(current) !== data.kind) throw new CategoryError("Não é possível trocar uma categoria por uma subcategoria. Edite o cadastro na aba correspondente.");
    if ((!current || slug(current.name) !== slug(data.name)) && entries.some(entry => entry.id !== id && catalogKind(entry) === data.kind && slug(entry.name) === slug(data.name))) throw new CategoryError("Já existe um cadastro com esse nome nesta aba.");
    const categoryIds = [...new Set(data.categoryIds)];
    const linkScope = and(eq(catalogCategoryLinks.organizationId, context.organizationId), eq(catalogCategoryLinks.subcategoryId, id));
    const currentLinks = data.kind === "SUBCATEGORY" ? await tx.select().from(catalogCategoryLinks).where(linkScope).for("update") : [];
    if (data.kind === "SUBCATEGORY") {
      for (const categoryId of categoryIds) {
        const category = entries.find(entry => entry.id === categoryId);
        if (!category || catalogKind(category) !== "CATEGORY" || (category.status !== "ACTIVE" && !currentLinks.some(link => link.categoryId === categoryId))) throw new CategoryError("Selecione categorias ativas desta organização.");
      }
      const removed = currentLinks.filter(link => !categoryIds.includes(link.categoryId));
      if (removed.length) {
        const productLinks = await tx.select().from(categoryParentLinks).where(eq(categoryParentLinks.organizationId, context.organizationId)).for("update");
        const roots = await tx.select().from(productCategories).where(eq(productCategories.organizationId, context.organizationId)).for("update");
        const configured = projectProductCategories(entries, roots, productLinks);
        for (const link of removed) for (const groupId of new Set(configured.map(entry => entry.groupId))) {
          const descendants = categoryDescendants(link.categoryId, configured.filter(entry => entry.groupId === groupId));
          if (descendants.has(id)) throw new CategoryError("Esta associação está em uso em produtos. Remova a subcategoria desses produtos antes de desmarcar a categoria.");
        }
      }
    }
    if (data.defaultTeamId && data.defaultTeamId !== current?.defaultTeamId) {
      const [team] = await tx.select({ id: teams.id }).from(teams).where(and(eq(teams.organizationId, context.organizationId), eq(teams.id, data.defaultTeamId), eq(teams.status, "ACTIVE")));
      if (!team) throw new CategoryError("Selecione uma equipe padrão ativa desta organização.");
    }
    const values = { name: data.name, slug: slug(data.name) || id, ...(data.description !== undefined ? { description: data.description || null } : {}), status: data.status, defaultTeamId: data.defaultTeamId };
    if (current) await tx.update(ticketCategories).set(values).where(and(eq(ticketCategories.organizationId, context.organizationId), eq(ticketCategories.id, id)));
    else await tx.insert(ticketCategories).values({ id, organizationId: context.organizationId, catalogKind: data.kind, ...values, customFields: [] });
    if (data.kind === "SUBCATEGORY") {
      await tx.delete(catalogCategoryLinks).where(linkScope);
      await tx.insert(catalogCategoryLinks).values(categoryIds.map(categoryId => ({ id: randomUUID(), organizationId: context.organizationId, categoryId, subcategoryId: id })));
    }
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: current ? "CLASSIFICATION_CATALOG_UPDATED" : "CLASSIFICATION_CATALOG_CREATED", entityType: "ticket_category", entityId: id, newValue: { ...values, kind: data.kind, categoryIds } });
  });
  return { id };
}

const classificationSchema = z.object({ groupId: z.uuid(), assignments: z.array(z.object({ categoryId: z.uuid(), subcategoryIds: z.array(z.uuid()) })) });

export async function saveProductClassification(input: { groupId: string; assignments: unknown }) {
  const context = await requireRequestContext([PERMISSIONS.CATALOG_MANAGE]);
  const data = classificationSchema.parse(input);
  if (new Set(data.assignments.map(assignment => assignment.categoryId)).size !== data.assignments.length) throw new CategoryError("Uma categoria foi selecionada mais de uma vez.");
  await db.transaction(async tx => {
    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, context.organizationId)).for("update");
    const [group] = await tx.select({ id: categoryGroups.id }).from(categoryGroups).where(and(eq(categoryGroups.organizationId, context.organizationId), eq(categoryGroups.id, data.groupId))).for("update");
    if (!group) throw new CategoryError("Produto não encontrado nesta organização.");
    const catalog = await tx.select().from(ticketCategories).where(eq(ticketCategories.organizationId, context.organizationId)).for("update");
    const allowedLinks = await tx.select().from(catalogCategoryLinks).where(eq(catalogCategoryLinks.organizationId, context.organizationId)).for("update");
    const rootScope = and(eq(productCategories.organizationId, context.organizationId), eq(productCategories.groupId, data.groupId));
    const linkScope = and(eq(categoryParentLinks.organizationId, context.organizationId), eq(categoryParentLinks.groupId, data.groupId));
    const roots = await tx.select().from(productCategories).where(rootScope).for("update");
    const links = await tx.select().from(categoryParentLinks).where(linkScope).for("update");
    const legacy = catalog.filter(entry => !entry.catalogKind && entry.groupId === data.groupId);
    const previousRoots = new Set([...roots.map(root => root.categoryId), ...legacy.filter(entry => !entry.parentId).map(entry => entry.id)]);
    const previousLinks = [...links, ...legacy.flatMap(entry => entry.parentId ? [{ groupId: data.groupId, categoryId: entry.id, parentId: entry.parentId }] : [])];
    const byId = new Map(catalog.map(entry => [entry.id, entry]));
    const nextLinks: { groupId: string; categoryId: string; parentId: string }[] = [];
    for (const assignment of data.assignments) {
      const category = byId.get(assignment.categoryId);
      if (!category || catalogKind(category) !== "CATEGORY" || (category.status !== "ACTIVE" && !previousRoots.has(category.id))) throw new CategoryError("Selecione categorias ativas desta organização.");
      for (const id of new Set(assignment.subcategoryIds)) {
        const subcategory = byId.get(id);
        const alreadyLinked = previousLinks.some(link => link.parentId === category.id && link.categoryId === id);
        if (!subcategory || catalogKind(subcategory) !== "SUBCATEGORY" || (subcategory.status !== "ACTIVE" && !alreadyLinked)) throw new CategoryError("Selecione subcategorias ativas desta organização.");
        if (!allowedLinks.some(link => link.categoryId === category.id && link.subcategoryId === id) && !alreadyLinked) throw new CategoryError("Esta subcategoria não pertence à categoria selecionada. Atualize seu cadastro na aba Subcategorias.");
        nextLinks.push({ groupId: data.groupId, parentId: category.id, categoryId: id });
      }
    }
    const reachable = new Set([...data.assignments.map(assignment => assignment.categoryId), ...nextLinks.map(link => link.categoryId)]);
    const nested = previousLinks.filter(link => { const parent = byId.get(link.parentId); return parent && catalogKind(parent) === "SUBCATEGORY"; });
    let added = true;
    const retained = new Set<string>();
    while (added) {
      added = false;
      for (const link of nested) {
        const key = `${link.parentId}:${link.categoryId}`;
        if (reachable.has(link.parentId) && !retained.has(key)) {
          retained.add(key); reachable.add(link.categoryId); nextLinks.push({ groupId: data.groupId, parentId: link.parentId, categoryId: link.categoryId }); added = true;
        }
      }
    }
    for (const kind of ["CATEGORY", "SUBCATEGORY"] as const) {
      const ids = legacy.filter(entry => catalogKind(entry) === kind).map(entry => entry.id);
      if (ids.length) await tx.update(ticketCategories).set({ catalogKind: kind, groupId: null, parentId: null }).where(and(eq(ticketCategories.organizationId, context.organizationId), inArray(ticketCategories.id, ids)));
    }
    const inferredLinks = nextLinks.filter(link => byId.has(link.parentId) && catalogKind(byId.get(link.parentId)!) === "CATEGORY" && !allowedLinks.some(allowed => allowed.categoryId === link.parentId && allowed.subcategoryId === link.categoryId));
    if (inferredLinks.length) await tx.insert(catalogCategoryLinks).values(inferredLinks.map(link => ({ id: randomUUID(), organizationId: context.organizationId, categoryId: link.parentId, subcategoryId: link.categoryId })));
    await tx.delete(categoryParentLinks).where(linkScope);
    await tx.delete(productCategories).where(rootScope);
    if (data.assignments.length) await tx.insert(productCategories).values(data.assignments.map(assignment => ({ id: randomUUID(), organizationId: context.organizationId, groupId: data.groupId, categoryId: assignment.categoryId })));
    if (nextLinks.length) await tx.insert(categoryParentLinks).values(nextLinks.map(link => ({ ...link, id: randomUUID(), organizationId: context.organizationId })));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "PRODUCT_CLASSIFICATION_UPDATED", entityType: "category_group", entityId: data.groupId, newValue: { assignments: data.assignments, retainedNestedLinks: retained.size } });
  });
  return { id: data.groupId };
}
