import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ticketAttachments } from "@/db/schema/attachments";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { getAttachmentDownloadUrl } from "@/server/attachments/storage";
import { requireAccessibleTicket } from "@/server/tickets/ticket-access";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await requireRequestContext();
    const { id } = await params;
    const attachment = await db.query.ticketAttachments.findFirst({
      where: and(eq(ticketAttachments.organizationId, context.organizationId), eq(ticketAttachments.id, id), eq(ticketAttachments.status, "READY")),
    });
    if (!attachment?.ticketId) return new Response("Não encontrado", { status: 404 });
    await requireAccessibleTicket(context, attachment.ticketId);
    if (attachment.visibility === "INTERNAL" && !context.permissions.has(PERMISSIONS.TICKETS_NOTE_INTERNAL)) {
      return new Response("Não encontrado", { status: 404 });
    }
    const url = await getAttachmentDownloadUrl(attachment.storageKey, attachment.originalName);
    return Response.redirect(url, 302);
  } catch {
    return new Response("Não encontrado", { status: 404 });
  }
}
