import { randomUUID } from "node:crypto";
import Link from "next/link";
import { NewTicketForm } from "@/components/new-ticket-form";
import { DRAFT_PREFIX } from "@/lib/ticket-draft";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { getTicketFormOptions } from "@/server/tickets/queries";
import "@/styles/category-groups.css";
import "@/styles/modern-workspace.css";

export async function TicketCreation({ modal = false }: { modal?: boolean }) {
  const context = await requireRequestContext();
  if (!context.permissions.has(PERMISSIONS.TICKETS_CREATE)) return <div className="panel-body"><p className="alert alert-error" role="alert">Seu perfil não tem permissão para abrir chamados.</p><Link className="button button-secondary" href="/chamados">Voltar à central</Link></div>;
  const options = await getTicketFormOptions(context);
  return <NewTicketForm isModal={modal} creationKey={randomUUID()} draftKey={`${DRAFT_PREFIX}${context.organizationId}:${context.userId}`} options={options} requesterOnly={!context.permissions.has(PERMISSIONS.TICKETS_VIEW_ALL)} canAssign={context.permissions.has(PERMISSIONS.TICKETS_ASSIGN)} />;
}
