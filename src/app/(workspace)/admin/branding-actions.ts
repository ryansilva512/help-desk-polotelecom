"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { saveOrganizationBranding } from "@/server/admin/branding";

export async function saveBrandingAction(_state: { error?: string; success?: boolean }, form: FormData): Promise<{ error?: string; success?: boolean }> {
  try {
    await saveOrganizationBranding(form);
    revalidatePath("/", "layout");
    return { success: true };
  } catch (error) {
    return { error: error instanceof ZodError ? error.issues[0]?.message : error instanceof Error ? error.message : "Não foi possível salvar a aparência." };
  }
}
