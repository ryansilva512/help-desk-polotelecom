import { eq } from "drizzle-orm";
import { db } from "@/db";
import { organizations } from "@/db/schema/organizations";
import { parseBranding } from "@/lib/branding";
import type { RequestContext } from "@/server/auth-context";

export async function getOrganizationBranding(context: RequestContext) {
  const [organization] = await db.select({ settings: organizations.settings }).from(organizations).where(eq(organizations.id, context.organizationId)).limit(1);
  return parseBranding(organization?.settings ?? null);
}
