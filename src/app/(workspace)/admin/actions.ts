"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { ClientObservationsError } from "@/lib/client-observations";
import { AuthenticationError, AuthorizationError } from "@/server/auth-context";
import { createCategory, createClient, createContact, createPriority, createTeam, createTicketType, setClientStatus, setContactStatus, setTeamStatus, updateCategory, updateClient, updateClientObservations, updateContact, updatePriority, updateTeam, updateTicketType } from "@/server/admin/catalog";
import { provisionUser } from "@/server/users/provision-user";
import { setMembershipStatus, setTemporaryPassword, updateMembershipAssignments } from "@/server/users/manage-user";

export async function createClientAction(formData: FormData) { await createClient({ tradeName: String(formData.get("tradeName") || ""), legalName: String(formData.get("legalName") || ""), document: String(formData.get("document") || ""), email: String(formData.get("email") || ""), phone: String(formData.get("phone") || "") }); revalidatePath("/admin/clientes"); }
export async function createContactAction(formData: FormData) { await createContact({ clientId: String(formData.get("clientId") || ""), name: String(formData.get("name") || ""), email: String(formData.get("email") || ""), phone: String(formData.get("phone") || "") }); revalidatePath("/admin/clientes"); }
export async function createTeamAction(formData: FormData) { await createTeam({ name: String(formData.get("name") || ""), description: String(formData.get("description") || "") }); revalidatePath("/admin/equipes"); }
export async function createUserAction(formData: FormData) { await provisionUser({ name: String(formData.get("name") || ""), email: String(formData.get("email") || ""), temporaryPassword: String(formData.get("temporaryPassword") || ""), roleIds: [String(formData.get("roleId") || "")], teamIds: String(formData.get("teamId") || "") ? [String(formData.get("teamId"))] : [], contactId: String(formData.get("contactId") || "") || undefined }); revalidatePath("/admin/usuarios"); }
export async function createTypeAction(formData: FormData) { await createTicketType({ name: String(formData.get("name") || "") }); revalidatePath("/admin/configuracoes"); }
export async function createPriorityAction(formData: FormData) { await createPriority({ name: String(formData.get("name") || ""), color: String(formData.get("color") || "#175CD3") }); revalidatePath("/admin/configuracoes"); }
export async function createCategoryAction(formData: FormData) { await createCategory({ name: String(formData.get("name") || ""), defaultTeamId: String(formData.get("defaultTeamId") || "") }); revalidatePath("/admin/configuracoes"); }
export async function setUserStatusAction(formData: FormData) { await setMembershipStatus(String(formData.get("memberId") || ""), formData.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED"); revalidatePath("/admin/usuarios"); }
export async function setTemporaryPasswordAction(formData: FormData) { await setTemporaryPassword(String(formData.get("memberId") || ""), String(formData.get("temporaryPassword") || "")); revalidatePath("/admin/usuarios"); }
export async function updateUserAssignmentsAction(formData: FormData) { await updateMembershipAssignments({ memberId: String(formData.get("memberId") || ""), roleId: String(formData.get("roleId") || ""), teamId: String(formData.get("teamId") || "") }); revalidatePath("/admin/usuarios"); }
export async function updateClientAction(formData: FormData) { await updateClient({ id: String(formData.get("id") || ""), tradeName: String(formData.get("tradeName") || ""), legalName: String(formData.get("legalName") || ""), email: String(formData.get("email") || ""), phone: String(formData.get("phone") || "") }); revalidatePath("/admin/clientes"); }
export type ClientObservationsState = { version: string; error?: string; savedValue?: string };

export async function saveClientObservationsAction(state: ClientObservationsState, formData: FormData): Promise<ClientObservationsState> {
  const version = String(formData.get("version") || "");
  const observations = String(formData.get("observations") ?? "");
  try {
    const result = await updateClientObservations({ id: String(formData.get("id") || ""), observations, version });
    revalidatePath("/admin/clientes");
    return { version: result.version, savedValue: observations };
  } catch (error) {
    const message = error instanceof ZodError ? "Os dados das observações são inválidos ou o texto é muito longo. Revise antes de salvar."
      : error instanceof ClientObservationsError || error instanceof AuthenticationError || error instanceof AuthorizationError ? error.message
      : "Não foi possível salvar as observações. Seu texto foi mantido; tente novamente.";
    return { version: version || state.version, error: message };
  }
}
export async function setClientStatusAction(formData: FormData) { await setClientStatus(String(formData.get("id") || ""), formData.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED"); revalidatePath("/admin/clientes"); }
export async function updateContactAction(formData: FormData) { await updateContact({ id: String(formData.get("id") || ""), clientId: String(formData.get("clientId") || ""), name: String(formData.get("name") || ""), email: String(formData.get("email") || ""), phone: String(formData.get("phone") || "") }); revalidatePath("/admin/clientes"); }
export async function setContactStatusAction(formData: FormData) { await setContactStatus(String(formData.get("id") || ""), formData.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED"); revalidatePath("/admin/clientes"); }
export async function updateTeamAction(formData: FormData) { await updateTeam({ id: String(formData.get("id") || ""), name: String(formData.get("name") || ""), description: String(formData.get("description") || "") }); revalidatePath("/admin/equipes"); }
export async function setTeamStatusAction(formData: FormData) { await setTeamStatus(String(formData.get("id") || ""), formData.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED"); revalidatePath("/admin/equipes"); }
export async function updateTypeAction(formData: FormData) { await updateTicketType({ id: String(formData.get("id") || ""), name: String(formData.get("name") || ""), status: formData.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED" }); revalidatePath("/admin/configuracoes"); }
export async function updatePriorityAction(formData: FormData) { await updatePriority({ id: String(formData.get("id") || ""), name: String(formData.get("name") || ""), color: String(formData.get("color") || ""), status: formData.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED" }); revalidatePath("/admin/configuracoes"); }
export async function updateCategoryAction(formData: FormData) { await updateCategory({ id: String(formData.get("id") || ""), name: String(formData.get("name") || ""), defaultTeamId: String(formData.get("defaultTeamId") || ""), status: formData.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED" }); revalidatePath("/admin/configuracoes"); }
