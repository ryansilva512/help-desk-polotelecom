import { requireRequestContext } from "@/server/auth-context";
import { getOrganizationBranding } from "@/server/branding";
import { readStorageObject } from "@/server/attachments/storage";

export async function GET() {
  try {
    const context = await requireRequestContext();
    const brand = await getOrganizationBranding(context);
    if (!brand.logoKey?.startsWith(`${context.organizationId}/branding/`)) return new Response(null, { status: 404 });
    const object = await readStorageObject(brand.logoKey);
    if (!["image/png", "image/jpeg", "image/webp"].includes(object.contentType) || object.body.length > 2 * 1024 * 1024) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(object.body), { headers: { "Content-Type": object.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return new Response(null, { status: 404 }); }
}
