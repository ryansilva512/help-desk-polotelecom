export type CategoryGroup = { id: string; name: string; status: "ACTIVE" | "DISABLED" };
export type CatalogKind = "CATEGORY" | "SUBCATEGORY";
export type CategoryNode = { id: string; name: string; groupId: string | null; parentId: string | null; parentIds?: string[]; description: string | null; status: "ACTIVE" | "DISABLED"; defaultTeamId: string | null };
export type CatalogEntry = CategoryNode & { catalogKind: CatalogKind | null };
export type CatalogCategoryLink = { categoryId: string; subcategoryId: string };
export type ProductCategoryLink = { groupId: string; categoryId: string };
export type CategoryParentLink = ProductCategoryLink & { parentId: string };
export type ProductClassification = { categoryId: string; subcategoryIds: string[] };
export type CategoryChoice = CategoryNode & { path: string; depth: number; pathIds: string[] };

export function catalogKind(entry: CatalogEntry): CatalogKind {
  return entry.catalogKind ?? (entry.parentId ? "SUBCATEGORY" : "CATEGORY");
}

export function projectProductCategories(entries: CatalogEntry[], roots: ProductCategoryLink[], links: CategoryParentLink[]): CategoryNode[] {
  const result: CategoryNode[] = entries.filter(entry => !entry.catalogKind);
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const groupIds = new Set([...roots.map(root => root.groupId), ...links.map(link => link.groupId)]);
  for (const groupId of groupIds) {
    const rootIds = new Set(roots.filter(root => root.groupId === groupId).map(root => root.categoryId));
    const groupLinks = links.filter(link => link.groupId === groupId);
    const reachable = new Set(rootIds);
    let added = true;
    while (added) {
      added = false;
      for (const link of groupLinks) if (reachable.has(link.parentId) && !reachable.has(link.categoryId)) { reachable.add(link.categoryId); added = true; }
    }
    const parents = new Map<string, string[]>();
    for (const link of groupLinks.filter(link => reachable.has(link.parentId))) parents.set(link.categoryId, [...(parents.get(link.categoryId) ?? []), link.parentId]);
    for (const id of reachable) {
      const entry = byId.get(id);
      if (!entry) continue;
      const parentIds = rootIds.has(id) ? [] : [...new Set(parents.get(id) ?? [])];
      result.push({ ...entry, groupId, parentId: parentIds[0] ?? null, parentIds });
    }
  }
  return result;
}

export function categoryParentIds(category: CategoryNode): string[] {
  return [...new Set([...(category.parentId ? [category.parentId] : []), ...(category.parentIds ?? [])])];
}

function pathsFor(category: CategoryNode, byId: Map<string, CategoryNode>, visited: Set<string>, activeOnly: boolean): CategoryChoice[] {
  if (visited.has(category.id) || (activeOnly && category.status !== "ACTIVE")) return [];
  const parentIds = categoryParentIds(category);
  if (!parentIds.length) return [{ ...category, path: category.name, depth: 0, pathIds: [category.id] }];
  const ancestors = new Set(visited).add(category.id);
  return parentIds.flatMap(parentId => {
    const parent = byId.get(parentId);
    if (!parent || parent.groupId !== category.groupId) return [];
    return pathsFor(parent, byId, ancestors, activeOnly).map(path => ({ ...category, path: `${path.path} / ${category.name}`, depth: path.depth + 1, pathIds: [...path.pathIds, category.id] }));
  });
}

export function categoryPaths(category: CategoryNode, categories: CategoryNode[]): CategoryChoice[] {
  return pathsFor(category, new Map(categories.map(item => [item.id, item])), new Set(), false);
}

export function categoryPath(category: CategoryNode, categories: CategoryNode[]): CategoryChoice | null {
  return categoryPaths(category, categories)[0] ?? null;
}

export function availableCategories(groups: CategoryGroup[], categories: CategoryNode[]) {
  const activeGroups = new Set(groups.filter(group => group.status === "ACTIVE").map(group => group.id));
  const choices: CategoryChoice[] = [];
  for (const groupId of new Set(categories.map(category => category.groupId))) {
    if (groupId && !activeGroups.has(groupId)) continue;
    const byId = new Map(categories.filter(category => category.groupId === groupId).map(category => [category.id, category]));
    for (const category of byId.values()) choices.push(...pathsFor(category, byId, new Set(), true));
  }
  return choices.sort((a, b) => a.path.localeCompare(b.path, "pt-BR"));
}

export function categoryDescendants(id: string, categories: CategoryNode[]) {
  const result = new Set([id]);
  let added = true;
  while (added) {
    added = false;
    for (const node of categories) if (categoryParentIds(node).some(parentId => result.has(parentId)) && !result.has(node.id)) { result.add(node.id); added = true; }
  }
  return result;
}
