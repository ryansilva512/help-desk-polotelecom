import { redirect } from "next/navigation";
import { getOrganizationBranding } from "@/server/branding";
import { WorkspaceShell } from "@/components/workspace-shell";
import { PERMISSIONS } from "@/lib/permissions";
import { getRequestContext } from "@/server/auth-context";

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({ children, modal }: { children: React.ReactNode; modal?: React.ReactNode }) {
  const context = await getRequestContext();
  if (!context) redirect("/login");
  if (context.mustChangePassword) redirect("/alterar-senha");

  const branding = await getOrganizationBranding(context);
  return (
    <WorkspaceShell
      branding={branding}
      user={{ name: context.userName, email: context.userEmail }}
      showAdmin={context.permissions.has(PERMISSIONS.ADMIN_ACCESS)}
      canCreateTicket={context.permissions.has(PERMISSIONS.TICKETS_CREATE)}
    >
      {children}
      {modal}
    </WorkspaceShell>
  );
}
