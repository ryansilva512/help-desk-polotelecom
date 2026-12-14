"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown, Inbox, RefreshCw, UserRound } from "lucide-react";
import { STATUS_LABELS, type TicketStatus } from "@/server/tickets/workflow";

type ActivityTicket = {
  id: string;
  protocol: string;
  subject: string;
  status: TicketStatus;
  clientName: string;
  assigneeName: string | null;
  updatedAt: string;
};

const filters = [
  { id: "all", label: "Todos" },
  { id: "active", label: "Em aberto" },
  { id: "resolved", label: "Concluídos" },
] as const;

export function DashboardActivity({ tickets, updatedLabel, timezone, listHref }: { tickets: ActivityTicket[]; updatedLabel: string; timezone: string; listHref: string }) {
  const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: timezone });
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const [visibleCount, setVisibleCount] = useState(6);
  const [refreshing, startTransition] = useTransition();
  const router = useRouter();
  const filtered = tickets.filter(({ status }) => filter === "all" || (filter === "resolved" ? ["RESOLVIDO", "ENCERRADO"].includes(status) : !["RESOLVIDO", "ENCERRADO", "CANCELADO"].includes(status)));
  const visible = filtered.slice(0, visibleCount);

  return (
    <section className="panel desk-activity" aria-labelledby="activity-title" aria-busy={refreshing}>
      <div className="desk-activity-heading">
        <div><h2 id="activity-title">Atividade recente</h2><p>Últimas atualizações dos chamados da sua carteira.</p></div>
        <button className="button button-secondary desk-refresh" onClick={() => startTransition(() => router.refresh())} type="button" disabled={refreshing} aria-label="Atualizar painel"><RefreshCw size={15} className={refreshing ? "animate-spin" : undefined} aria-hidden="true" /><span>{refreshing ? "Atualizando…" : "Atualizar"}</span></button>
      </div>
      <div className="desk-activity-toolbar">
        <div className="desk-activity-filters" role="group" aria-label="Filtrar atividade recente">
          {filters.map(({ id, label }) => <button type="button" key={id} aria-pressed={filter === id} onClick={() => { setFilter(id); setVisibleCount(6); }}>{label}</button>)}
        </div>
        <span className="desk-updated" role="status">{refreshing ? "Atualizando painel…" : `Atualizado às ${updatedLabel} · ${timezone}`}</span>
      </div>
      <div className="desk-activity-results" aria-live="polite" aria-atomic="true"><span className="sr-only">{filtered.length} {filtered.length === 1 ? "chamado neste recorte" : "chamados neste recorte"}.</span></div>
      {visible.length ? (
        <ul className="desk-activity-list">
          {visible.map((ticket) => <li key={ticket.id}><Link className="desk-activity-row" href={`/chamados/${ticket.id}`}>
            <span className={`desk-activity-marker${["RESOLVIDO", "ENCERRADO"].includes(ticket.status) ? " is-resolved" : ""}`} aria-hidden="true"><Inbox size={18} /></span>
            <span className="desk-activity-main"><span className="desk-activity-subject">{ticket.subject}</span><span className="desk-activity-context"><span className="ticket-protocol">{ticket.protocol}</span><span className="desk-context-separator" aria-hidden="true">·</span><span>{ticket.clientName}</span></span></span>
            <span className="desk-activity-owner"><UserRound size={13} aria-hidden="true" /><span>{ticket.assigneeName ?? "Sem responsável"}</span></span>
            <span className="desk-activity-state"><span className={`status-badge status-${ticket.status}`}>{STATUS_LABELS[ticket.status]}</span><time dateTime={ticket.updatedAt}>{dateFormat.format(new Date(ticket.updatedAt))}</time></span>
            <ArrowRight className="desk-activity-arrow" size={16} aria-hidden="true" />
          </Link></li>)}
        </ul>
      ) : (
        <div className="empty-state desk-activity-empty"><span className="empty-icon"><Inbox size={25} aria-hidden="true" /></span><h3>{tickets.length ? "Nenhum chamado neste recorte" : "Tudo pronto para começar"}</h3><p>{tickets.length ? "Não há chamados com essa situação entre os 30 atualizados mais recentemente. Consulte a central para pesquisar toda a carteira." : "Seus chamados e suas próximas atualizações aparecerão aqui."}</p><Link className="button button-secondary" href={listHref}>Consultar central<ArrowRight size={15} aria-hidden="true" /></Link></div>
      )}
      <div className="desk-activity-footer">
        <span>Recorte dos 30 chamados atualizados mais recentemente.</span>
        <div>{filtered.length > visibleCount ? <button className="desk-show-more text-link" type="button" onClick={() => setVisibleCount((count) => count + 6)}>Mostrar mais<ChevronDown size={14} aria-hidden="true" /></button> : null}<Link className="text-link" href={listHref}>Ver central<ArrowRight size={14} aria-hidden="true" /></Link></div>
      </div>
    </section>
  );
}
