"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { CategoryError, saveCatalogEntry, saveCategory, saveCategoryGroup, saveProductClassification } from "@/server/admin/categories";
import type { CatalogKind } from "@/lib/ticket-categories";
import { AuthenticationError, AuthorizationError } from "@/server/auth-context";

export type CategoryMutationResult = { id?: string; error?: string };
function errorResult(error: unknown): CategoryMutationResult {
  if (error instanceof CategoryError || error instanceof AuthenticationError || error instanceof AuthorizationError) return { error: error.message };
  if (error instanceof ZodError) return { error: error.issues.find(issue => issue.path[0] === "categoryIds")?.message ?? "Revise os campos obrigatórios e o tamanho dos textos antes de salvar." };
  return { error: "Não foi possível salvar. Os campos foram mantidos para você tentar novamente." };
}
function refreshCategories() { revalidatePath("/(workspace)/admin", "layout"); revalidatePath("/chamados/novo"); }

export async function saveCategoryGroupAction(form: FormData): Promise<CategoryMutationResult> {
  try {
    const result = await saveCategoryGroup({ id: String(form.get("id") || "") || undefined, name: String(form.get("name") || ""), status: String(form.get("status")) as "ACTIVE" | "DISABLED" });
    refreshCategories(); return result;
  } catch (error) { return errorResult(error); }
}

export async function saveCategoryAction(form: FormData): Promise<CategoryMutationResult> {
  try {
    const result = await saveCategory({ id: String(form.get("id") || "") || undefined, groupId: String(form.get("groupId") || ""), parentId: String(form.get("parentId") || "") || null, name: String(form.get("name") || ""), description: String(form.get("description") || ""), status: String(form.get("status")) as "ACTIVE" | "DISABLED", defaultTeamId: String(form.get("defaultTeamId") || "") || null });
    refreshCategories(); return result;
  } catch (error) { return errorResult(error); }
}

export async function saveCatalogEntryAction(form: FormData): Promise<CategoryMutationResult> {
  try {
    const result = await saveCatalogEntry({ id: String(form.get("id") || "") || undefined, kind: String(form.get("kind")) as CatalogKind, name: String(form.get("name") || ""), categoryIds: form.getAll("categoryIds").map(String), status: String(form.get("status")) as "ACTIVE" | "DISABLED", defaultTeamId: String(form.get("defaultTeamId") || "") || null });
    refreshCategories(); return result;
  } catch (error) { return errorResult(error); }
}

export async function saveProductClassificationAction(form: FormData): Promise<CategoryMutationResult> {
  try {
    const assignments: unknown = JSON.parse(String(form.get("assignments") || "[]"));
    const result = await saveProductClassification({ groupId: String(form.get("groupId") || ""), assignments });
    refreshCategories(); return result;
  } catch (error) {
    if (error instanceof SyntaxError) return { error: "Não foi possível ler os vínculos. Atualize a página e tente novamente." };
    return errorResult(error);
  }
}
