"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createTicket } from "@/server/tickets/create-ticket";
import { addTicketComment, assignTicket, changeTicketStatus } from "@/server/tickets/mutations";

export type FormState = { error?: string };
export type CreateTicketState = { error?: string; ticketId?: string; fieldErrors?: Record<string, string> };

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Não foi possível concluir a operação.";
}

export async function createTicketAction(_state: CreateTicketState, formData: FormData): Promise<CreateTicketState> {
  let ticketId: string;
  try {
    const result = await createTicket({
      creationKey: String(formData.get("creationKey") || randomUUID()),
      subject: String(formData.get("subject") || ""),
      description: String(formData.get("description") || ""),
      clientId: String(formData.get("clientId") || ""),
      requesterContactId: String(formData.get("requesterContactId") || ""),
      categoryId: String(formData.get("categoryId") || ""),
      categoryGroupId: formData.get("categoryGroupId") === "ungrouped" ? undefined : String(formData.get("categoryGroupId") || "") || undefined,
      categoryPathIds: formData.has("categoryPathIds") ? z.array(z.string()).parse(JSON.parse(String(formData.get("categoryPathIds")))) : undefined,
      typeId: String(formData.get("typeId") || ""),
      priorityId: String(formData.get("priorityId") || ""),
      teamId: String(formData.get("teamId") || "") || undefined,
      assigneeId: String(formData.get("assigneeId") || "") || undefined,
      origin: "MANUAL",
    });
    ticketId = result.id;
  } catch (error) {
    if (error instanceof z.ZodError) return { error: "Revise os campos indicados antes de enviar.", fieldErrors: Object.fromEntries(error.issues.map(issue => [String(issue.path[0]), issue.message])) };
    return { error: errorMessage(error) };
  }
  revalidatePath("/");
  revalidatePath("/chamados");
  return { ticketId };
}

export async function addCommentAction(_state: FormState, formData: FormData): Promise<FormState> {
  const ticketId = String(formData.get("ticketId") || "");
  try {
    await addTicketComment({
      ticketId,
      content: String(formData.get("content") || ""),
      visibility: formData.get("visibility") === "INTERNAL" ? "INTERNAL" : "PUBLIC",
    });
    revalidatePath(`/chamados/${ticketId}`);
    revalidatePath("/chamados");
    return {};
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function assignTicketAction(_state: FormState, formData: FormData): Promise<FormState> {
  const ticketId = String(formData.get("ticketId") || "");
  try {
    await assignTicket({
      ticketId,
      teamId: String(formData.get("teamId") || "") || null,
      assigneeId: String(formData.get("assigneeId") || "") || null,
    });
    revalidatePath(`/chamados/${ticketId}`);
    revalidatePath("/chamados");
    return {};
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function changeStatusAction(_state: FormState, formData: FormData): Promise<FormState> {
  const ticketId = String(formData.get("ticketId") || "");
  try {
    await changeTicketStatus({
      ticketId,
      status: String(formData.get("status")) as never,
      reason: String(formData.get("reason") || "") || undefined,
      solution: String(formData.get("solution") || "") || undefined,
    });
    revalidatePath(`/chamados/${ticketId}`);
    revalidatePath("/chamados");
    return {};
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
