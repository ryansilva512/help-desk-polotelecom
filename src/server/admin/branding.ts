import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { fileTypeFromBuffer } from "file-type";
import { z } from "zod";
import { db } from "@/db";
import { organizations } from "@/db/schema/organizations";
import { DEFAULT_BRANDING, parseBranding } from "@/lib/branding";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { storeAttachment } from "@/server/attachments/storage";
import { getAttachmentScanner } from "@/server/attachments/scanner";
import { writeAuditLog } from "@/server/audit";

const fields = z.object({ displayName: z.string().trim().min(1, "Informe o nome exibido.").max(80), primaryColor: z.string().regex(/^#[0-9a-f]{6}$/i, "Cor principal inválida."), menuColor: z.string().regex(/^#[0-9a-f]{6}$/i, "Cor do menu inválida.") });

export async function saveOrganizationBranding(form: FormData) {
  const context = await requireRequestContext([PERMISSIONS.ADMIN_ACCESS]);
  const reset = form.get("reset") === "true";
  const values = reset ? DEFAULT_BRANDING : fields.parse(Object.fromEntries(["displayName", "primaryColor", "menuColor"].map(key => [key, form.get(key)])));
  const logo = form.get("logo");
  let uploaded: { logoKey: string; logoVersion: string } | undefined;
  if (!reset && logo instanceof File && logo.size) {
    if (logo.size > 2 * 1024 * 1024) throw new Error("A logo deve ter até 2 MB.");
    const buffer = Buffer.from(await logo.arrayBuffer());
    const detected = await fileTypeFromBuffer(buffer);
    if (!detected || !["image/png", "image/jpeg", "image/webp"].includes(detected.mime)) throw new Error("Envie uma imagem PNG, JPEG ou WebP válida.");
    const scan = await getAttachmentScanner().scan(buffer);
    if (!scan.clean) throw new Error("A imagem não passou pela inspeção de segurança.");
    const version = randomUUID();
    const logoKey = `${context.organizationId}/branding/${version}.${detected.ext}`;
    await storeAttachment({ key: logoKey, body: buffer, contentType: detected.mime });
    uploaded = { logoKey, logoVersion: version };
  }
  await db.transaction(async tx => {
    const [organization] = await tx.select().from(organizations).where(and(eq(organizations.id, context.organizationId), eq(organizations.status, "ACTIVE"))).for("update");
    if (!organization) throw new Error("Organização indisponível.");
    const previous = parseBranding(organization.settings);
    const branding = { ...values, ...(!reset && form.get("removeLogo") !== "true" && previous.logoKey ? { logoKey: previous.logoKey, logoVersion: previous.logoVersion } : {}), ...uploaded };
    await tx.update(organizations).set({ settings: { ...organization.settings, branding } }).where(eq(organizations.id, context.organizationId));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "BRANDING_UPDATED", entityType: "organization", entityId: context.organizationId, previousValue: previous, newValue: branding });
  });
}
