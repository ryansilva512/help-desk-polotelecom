import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleDot, Clock3, Download, FileText, LockKeyhole, MessageSquareText, Paperclip } from "lucide-react";
import { TicketComposer } from "@/components/ticket-composer";
import { AssignmentForm, StatusForm } from "@/components/ticket-controls";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { getAssignmentOptions, getTicketDetail } from "@/server/tickets/queries";
import { ALLOWED_TRANSITIONS, STATUS_LABELS } from "@/server/tickets/workflow";
import { AttachmentUpload } from "@/components/attachment-upload";

function formatDate(date: Date | null) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Manaus" }).format(date);
}

function eventPreview(data: unknown) {
  if (!data || typeof data !== "object" || !("preview" in data)) return null;
  return typeof data.preview === "string" ? data.preview : null;
}

export default async function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const context = await requireRequestContext();
  const { id } = await params;
  const canAssign = context.permissions.has(PERMISSIONS.TICKETS_ASSIGN);
  const [detail, assignmentOptions] = await Promise.all([
    getTicketDetail(context, id),
    canAssign ? getAssignmentOptions(context) : Promise.resolve({ teams: [], operators: [] }),
  ]);
  if (!detail) notFound();
  const { ticket, events, sla, attachments } = detail;
  const canChangeStatus = context.permissions.has(PERMISSIONS.TICKETS_CHANGE_STATUS);
  const canInternal = context.permissions.has(PERMISSIONS.TICKETS_NOTE_INTERNAL);
  const canReply = context.permissions.has(PERMISSIONS.TICKETS_REPLY_PUBLIC);

  return (
    <>
      <nav className="breadcrumb" aria-label="Navegação estrutural"><Link href="/chamados">Chamados</Link><span>/</span><span>{ticket.protocol}</span></nav>
      <div className="ticket-layout">
        <div style={{ display: "grid", gap: 16 }}>
          <section className="panel">
            <div className="panel-body">
              <div className="ticket-title-row"><div style={{ flex: 1 }}><div className="ticket-number">{ticket.protocol}</div><h1 className="ticket-title">{ticket.subject}</h1></div><span className={`status-badge status-${ticket.status}`}>{STATUS_LABELS[ticket.status]}</span></div>
              <div className="detail-meta"><div><div className="meta-label">Cliente</div><div className="meta-value">{ticket.clientName}</div></div><div><div className="meta-label">Solicitante</div><div className="meta-value">{ticket.requesterName}</div></div><div><div className="meta-label">Aberto em</div><div className="meta-value">{formatDate(ticket.createdAt)}</div></div></div>
            </div>
          </section>
          <section className="panel"><div className="panel-header"><h2>Descrição</h2><FileText size={17} className="muted" /></div><div className="panel-body"><div className="ticket-description">{ticket.descriptionText}</div></div></section>
          {ticket.solutionText ? <section className="panel"><div className="panel-header"><h2>Solução aplicada</h2><FileText size={17} className="muted" /></div><div className="panel-body"><div className="ticket-description">{ticket.solutionText}</div></div></section> : null}
          {canReply || canInternal ? <section className="panel"><div className="panel-header"><h2>Nova atualização</h2></div><div className="panel-body"><TicketComposer ticketId={ticket.id} canReply={canReply} canInternal={canInternal} /></div></section> : null}
          <section className="panel"><div className="panel-header"><h2>Anexos</h2><Paperclip size={17} className="muted" /></div><div className="panel-body"><div className="quick-actions" style={{ marginBottom: attachments.length ? 18 : 0 }}>{attachments.map((attachment) => <a className="quick-action" key={attachment.id} href={`/api/attachments/${attachment.id}`}><span className="quick-action-icon"><FileText size={17} /></span><span style={{ flex: 1 }}><strong>{attachment.name}</strong><span>{(attachment.sizeBytes / 1024).toFixed(1)} KB{attachment.visibility === "INTERNAL" ? " · Interno" : ""}</span></span><Download size={16} className="muted" /></a>)}</div>{context.permissions.has(PERMISSIONS.ATTACHMENTS_UPLOAD) ? <AttachmentUpload ticketId={ticket.id} canInternal={canInternal} /> : null}</div></section>
          <section className="panel"><div className="panel-header"><h2>Linha do tempo</h2><span className="muted" style={{ fontSize: 12 }}>{events.length} eventos</span></div><div className="panel-body"><div className="timeline">{events.map((event) => { const content = event.contentText ?? eventPreview(event.data); return <article className={`timeline-item${event.visibility === "INTERNAL" ? " timeline-internal" : ""}`} key={event.id}><span className="timeline-icon">{event.visibility === "INTERNAL" ? <LockKeyhole size={14} /> : event.type.includes("REPLY") ? <MessageSquareText size={14} /> : <CircleDot size={14} />}</span><div className="timeline-card"><div className="timeline-title">{event.description}</div><div className="timeline-date">{event.actorName ? `${event.actorName} · ` : ""}{formatDate(event.createdAt)}{event.visibility === "INTERNAL" ? " · Interno" : ""}</div>{content ? <div className="timeline-preview">{content}</div> : null}</div></article>; })}</div></div></section>
        </div>
        <aside className="side-stack">
          <section className="panel"><div className="panel-header"><h2>Detalhes</h2></div><div className="panel-body"><dl className="side-list">{ticket.categoryPath?.groupName ? <div className="side-row"><dt>Produto</dt><dd>{ticket.categoryPath.groupName}</dd></div> : null}<div className="side-row"><dt>Prioridade</dt><dd><span className="priority-badge" style={{ color: ticket.priorityColor, background: `${ticket.priorityColor}14` }}>{ticket.priorityName}</span></dd></div><div className="side-row"><dt>Categoria</dt><dd>{ticket.categoryPath?.names.join(" / ") ?? ticket.categoryName}</dd></div><div className="side-row"><dt>Tipo</dt><dd>{ticket.typeName}</dd></div><div className="side-row"><dt>Origem</dt><dd>{ticket.origin}</dd></div><div className="side-row"><dt>Equipe</dt><dd>{ticket.teamName ?? "Não atribuída"}</dd></div><div className="side-row"><dt>Operador</dt><dd>{ticket.assigneeName ?? "Não atribuído"}</dd></div></dl></div></section>
          {sla.length ? <section className="panel"><div className="panel-header"><h2>SLA</h2><Clock3 size={17} className="muted" /></div><div className="panel-body">{sla.map((item) => <div className="sla-row" key={item.metric}><div className="sla-top"><span>{item.metric === "FIRST_RESPONSE" ? "Primeira resposta" : "Solução"}</span><span className={`status-badge status-${item.state === "BREACHED" ? "CANCELADO" : item.state === "MET" ? "RESOLVIDO" : "EM_ATENDIMENTO"}`}>{item.state === "BREACHED" ? "Violado" : item.state === "MET" ? "Cumprido" : item.state === "PAUSED" ? "Pausado" : "Em curso"}</span></div><div className="sla-date">Prazo: {formatDate(item.dueAt)}</div></div>)}</div></section> : null}
          {canAssign ? <section className="panel"><div className="panel-header"><h2>Atribuição</h2></div><div className="panel-body"><AssignmentForm ticketId={ticket.id} teamId={ticket.teamId} assigneeId={ticket.assigneeId} teams={assignmentOptions.teams} operators={assignmentOptions.operators} /></div></section> : null}
          {canChangeStatus ? <section className="panel"><div className="panel-header"><h2>Alterar status</h2></div><div className="panel-body"><StatusForm ticketId={ticket.id} transitions={ALLOWED_TRANSITIONS[ticket.status]} /></div></section> : null}
        </aside>
      </div>
    </>
  );
}
