"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { deleteAdminRecord, RecordDeletionError } from "@/server/admin/delete-record";
import { AuthenticationError, AuthorizationError } from "@/server/auth-context";

export async function deleteAdminRecordAction(formData: FormData): Promise<{ error?: string; success?: boolean }> {
  try {
    await deleteAdminRecord({ kind: String(formData.get("kind") || ""), id: String(formData.get("id") || ""), confirmation: String(formData.get("confirmation") || "") });
    revalidatePath("/(workspace)/admin", "layout");
    revalidatePath("/");
    revalidatePath("/chamados/novo");
    return { success: true };
  } catch (error) {
    if (error instanceof RecordDeletionError || error instanceof AuthenticationError || error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ZodError) return { error: "Não foi possível confirmar a exclusão. Atualize a página e tente novamente." };
    return { error: "Não foi possível apagar o cadastro. Tente novamente em instantes." };
  }
}
