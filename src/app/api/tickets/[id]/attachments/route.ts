import { createHash, randomUUID } from "node:crypto";
import { db } from "@/db";
import { ticketAttachments } from "@/db/schema/attachments";
import { ticketEvents } from "@/db/schema/tickets";
import { getServerEnv } from "@/lib/env";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { inspectAttachment, safeFileName } from "@/server/attachments/policy";
import { getAttachmentScanner } from "@/server/attachments/scanner";
import { storeAttachment } from "@/server/attachments/storage";
import { requireAccessibleTicket } from "@/server/tickets/ticket-access";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await requireRequestContext([PERMISSIONS.ATTACHMENTS_UPLOAD]);
    const { id: ticketId } = await params;
    await requireAccessibleTicket(context, ticketId);
    const form = await request.formData();
    const visibility = form.get("visibility") === "INTERNAL" ? "INTERNAL" : "PUBLIC";
    if (visibility === "INTERNAL" && !context.permissions.has(PERMISSIONS.TICKETS_NOTE_INTERNAL)) {
      return Response.json({ error: "Você não tem permissão para enviar anexos internos." }, { status: 403 });
    }
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Selecione um arquivo." }, { status: 400 });
    const env = getServerEnv();
    if (file.size <= 0 || file.size > env.MAX_ATTACHMENT_BYTES) {
      return Response.json({ error: "O arquivo deve ter até 20 MB." }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const name = safeFileName(file.name);
    const inspection = await inspectAttachment({ name, declaredMime: file.type, buffer });
    const scan = await getAttachmentScanner().scan(buffer);
    if (!scan.clean) return Response.json({ error: "O arquivo foi rejeitado pela verificação de segurança." }, { status: 422 });

    const attachmentId = randomUUID();
    const storageKey = `${context.organizationId}/${ticketId}/${attachmentId}.${inspection.extension}`;
    await storeAttachment({ key: storageKey, body: buffer, contentType: inspection.detectedMime });
    await db.transaction(async (tx) => {
      await tx.insert(ticketAttachments).values({
        id: attachmentId,
        organizationId: context.organizationId,
        ticketId,
        uploadedByMemberId: context.memberId,
        originalName: name,
        storageKey,
        declaredMime: file.type || "application/octet-stream",
        detectedMime: inspection.detectedMime,
        sizeBytes: file.size,
        sha256: createHash("sha256").update(buffer).digest("hex"),
        status: "READY",
        visibility,
        scanResult: scan,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      await tx.insert(ticketEvents).values({
        id: randomUUID(),
        organizationId: context.organizationId,
        ticketId,
        actorMemberId: context.memberId,
        type: "ATTACHMENT_ADDED",
        description: "Anexo adicionado",
        data: { attachmentId, name, sizeBytes: file.size },
        visibility,
      });
    });
    return Response.json({ id: attachmentId, name }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Falha no upload." }, { status: 400 });
  }
}
