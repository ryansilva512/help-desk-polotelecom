import Link from "next/link";
import { ArrowDownWideNarrow, ArrowRight, ChevronLeft, ChevronRight, Inbox, ListFilter, SearchX, Ticket, X } from "lucide-react";
import { TicketFilters } from "@/components/ticket-filters";
import { TICKET_STATUSES } from "@/db/schema/tickets";
import { requireRequestContext } from "@/server/auth-context";
import { getTicketFormOptions, listTickets } from "@/server/tickets/queries";
import { STATUS_LABELS, type TicketStatus } from "@/server/tickets/workflow";
import "@/styles/ticket-center.css";

type QueryParams = Record<string, string | string[] | undefined>;
type SearchParams = Promise<QueryParams>;

const TICKETS_PER_PAGE = 30;
const STATUS_SHORTCUTS = [
  { value: "TODOS", label: "Todos" },
  { value: "NOVO", label: "Novos" },
  { value: "AGUARDANDO_TRIAGEM", label: "Em triagem" },
  { value: "EM_ATENDIMENTO", label: "Em atendimento" },
  { value: "AGUARDANDO_CLIENTE", label: "Aguardando cliente" },
  { value: "RESOLVIDO", label: "Resolvidos" },
] as const;

function stringParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function pageParam(value: string | string[] | undefined) {
  const parsed = Number(stringParam(value) ?? 1);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function toSearchParams(params: QueryParams) {
  const result = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((item) => result.append(key, item));
    else if (value !== undefined) result.set(key, value);
  }
  return result;
}

function ticketHref(params: QueryParams, changes: Record<string, string | null>) {
  const query = toSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) query.delete(key);
    else query.set(key, value);
  }
  const search = query.toString();
  return `/chamados${search ? `?${search}` : ""}`;
}

function formatDate(date: Date, timezone = "America/Manaus") {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: timezone,
  }).format(date);
}

export default async function TicketsPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await requireRequestContext();
  const params = await searchParams;
  const dateFrom = stringParam(params.de) ? new Date(stringParam(params.de)!) : undefined;
  const dateTo = stringParam(params.ate) ? new Date(stringParam(params.ate)!) : undefined;
  const validDates = dateFrom && dateTo && Number.isFinite(dateFrom.getTime()) && Number.isFinite(dateTo.getTime()) && dateTo > dateFrom && dateTo.getTime() - dateFrom.getTime() <= 367 * 86400000;
  const dateField = stringParam(params.data) === "resolved" ? "resolved" as const : stringParam(params.data) === "response" ? "response" as const : "created" as const;
  const filters = {
    search: stringParam(params.busca),
    status: stringParam(params.status),
    clientId: stringParam(params.cliente),
    page: pageParam(params.pagina),
    teamId: stringParam(params.equipe), assigneeId: stringParam(params.tecnico), productId: stringParam(params.produto), categoryId: stringParam(params.categoria), priorityId: stringParam(params.prioridade),
    queue: stringParam(params.fila), age: stringParam(params.idade), scope: stringParam(params.escopo), noTeam: params.semEquipe === "1", noProduct: params.semProduto === "1", rootOnly: params.raiz === "1",
    dateFrom: validDates ? dateFrom : undefined, dateTo: validDates ? dateTo : undefined, dateField,

  };
  const [items, options] = await Promise.all([listTickets(context, filters), getTicketFormOptions(context)]);
  const hasNextPage = items.length === TICKETS_PER_PAGE
    && (await listTickets(context, { ...filters, page: filters.page + 1 })).length > 0;
  const currentStatus = filters.status || "TODOS";
  const extraFilterNames: Record<string, string> = { equipe: "Equipe", tecnico: "Responsável", produto: "Produto", categoria: "Categoria", prioridade: "Prioridade", fila: "Fila", idade: "Idade das pendências", escopo: "Minha operação", de: "A partir de", ate: "Antes de", data: "Data de referência", semEquipe: "Sem equipe", semProduto: "Sem produto", raiz: "Categoria principal" };
  const clearHref = ticketHref(params, Object.fromEntries(["busca", "status", "cliente", "pagina", ...Object.keys(extraFilterNames)].map(key => [key, null])));
  const recordLabels: Record<string, string | undefined> = {
    equipe: options.teams.find(item => item.id === filters.teamId)?.name ?? "Equipe selecionada",
    tecnico: options.operators.find(item => item.id === filters.assigneeId)?.name ?? "Responsável selecionado",
    produto: options.categoryGroups.find(item => item.id === filters.productId)?.name ?? "Produto histórico",
    categoria: options.categories.find(item => item.id === filters.categoryId)?.name ?? "Categoria selecionada",
    prioridade: options.priorities.find(item => item.id === filters.priorityId)?.name ?? "Prioridade selecionada",
    semEquipe: "Sim", semProduto: "Sim", raiz: "Sim",
  };
  const activeFilters = [
    ...Object.entries(extraFilterNames).filter(([key]) => stringParam(params[key])).map(([key, label]) => ({ key, label: `${label}: ${["de", "ate"].includes(key) && validDates ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: context.organizationTimezone ?? "America/Manaus" }).format(new Date(stringParam(params[key])!)) : ({ active: "Ativos", unassigned: "Sem responsável", breached: "SLA violado", due: "Prazo nas próximas 4 h", mine: "Atribuídos a mim", teams: "Minhas equipes", created: "Criação", resolved: "Resolução", response: "Primeira resposta", day: "Menos de 24 h", three: "1 a 3 dias", week: "3 a 7 dias", older: "7 dias ou mais" } as Record<string, string>)[stringParam(params[key])!] ?? recordLabels[key] ?? "Recorte selecionado"}`, accessibleName: `Remover filtro de ${label.toLowerCase()}` })),
    ...(filters.search?.trim() ? [{ key: "busca", label: `Busca: ${filters.search}`, accessibleName: "Remover filtro de busca" }] : []),
    ...(currentStatus !== "TODOS" ? [{ key: "status", label: STATUS_LABELS[currentStatus as TicketStatus] ?? "Status não reconhecido", accessibleName: "Remover filtro de status" }] : []),
    ...(filters.clientId ? [{ key: "cliente", label: options.clients.find((client) => client.id === filters.clientId)?.name ?? "Cliente selecionado", accessibleName: "Remover filtro de cliente" }] : []),
  ];
  const firstItem = (filters.page - 1) * TICKETS_PER_PAGE + 1;
  const lastItem = firstItem + items.length - 1;

  return (
    <div className="ticket-center">
      <div className="page-heading">
        <div>
          <span className="ticket-center-eyebrow">Atendimento</span>
          <h1>Central de chamados</h1>
          <p>Encontre a próxima demanda e acompanhe cada atendimento.</p>
        </div>
      </div>

      <section className="panel ticket-center-panel" aria-labelledby="ticket-list-title">
        <div className="ticket-center-header">
          <div className="ticket-center-title">
            <span className="ticket-center-icon"><Ticket size={19} aria-hidden="true" /></span>
            <div><h2 id="ticket-list-title">Fila de atendimento</h2><p>Chamados disponíveis no seu escopo de acesso</p></div>
          </div>
          <span className="ticket-center-order"><ArrowDownWideNarrow size={15} aria-hidden="true" />Mais recentes primeiro</span>
        </div>

        <nav className="ticket-status-shortcuts" aria-label="Atalhos de status">
          {STATUS_SHORTCUTS.map((shortcut) => (
            <Link
              key={shortcut.value}
              href={ticketHref(params, { status: shortcut.value === "TODOS" ? null : shortcut.value, pagina: null })}
              className={`ticket-status-shortcut${currentStatus === shortcut.value ? " is-active" : ""}`}
              aria-current={currentStatus === shortcut.value ? "page" : undefined}
              scroll={false}
            >
              <span className={`ticket-shortcut-dot shortcut-${shortcut.value}`} aria-hidden="true" />{shortcut.label}
            </Link>
          ))}
        </nav>

        <TicketFilters
          key={`${filters.search ?? ""}:${currentStatus}:${filters.clientId ?? ""}`}
          query={toSearchParams(params).toString()}
          search={filters.search ?? ""}
          status={currentStatus}
          clientId={filters.clientId ?? ""}
          statuses={TICKET_STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] }))}
          clients={options.clients}
        />

        <div className="ticket-result-toolbar">
          <p className="ticket-result-count" role="status">
            <strong>{items.length}</strong> {items.length === 1 ? "chamado nesta página" : "chamados nesta página"}
          </p>
          {activeFilters.length ? (
            <div className="ticket-active-filters" aria-label="Filtros ativos">
              <ListFilter size={14} className="ticket-active-icon" aria-hidden="true" />
              {activeFilters.map((filter) => (
                <Link
                  className="ticket-filter-chip"
                  key={filter.key}
                  href={ticketHref(params, { [filter.key]: null, pagina: null })}
                  aria-label={filter.accessibleName}
                  title={filter.label}
                  scroll={false}
                >
                  <span>{filter.label}</span><X size={12} aria-hidden="true" />
                </Link>
              ))}
              <Link href={clearHref} className="ticket-clear-filters" scroll={false}>Limpar filtros</Link>
            </div>
          ) : <span className="ticket-result-hint">Todos os status e clientes</span>}
        </div>

        {items.length ? (
          <>
            <div className="table-wrap">
              <table className="data-table ticket-center-table">
                <caption className="sr-only">Chamados da página {filters.page}, ordenados pela atualização mais recente</caption>
                <thead><tr><th scope="col">Chamado</th><th scope="col">Status</th><th scope="col">Cliente</th><th scope="col">Prioridade</th><th scope="col">Atribuição</th><th scope="col">Atualizado</th></tr></thead>
                <tbody>
                  {items.map((ticket) => (
                    <tr key={ticket.id}>
                      <td className="ticket-main">
                        <span className="ticket-protocol">{ticket.protocol}</span>
                        <Link className="ticket-subject" href={`/chamados/${ticket.id}`}>{ticket.subject}</Link>
                        <span className="muted ticket-requester">{ticket.requesterName}</span>
                      </td>
                      <td><span className={`status-badge status-${ticket.status}`}>{STATUS_LABELS[ticket.status]}</span></td>
                      <td><span className="ticket-client-name">{ticket.clientName}</span></td>
                      <td><span className="priority-badge" style={{ color: ticket.priorityColor, background: `${ticket.priorityColor}14` }}>{ticket.priorityName}</span></td>
                      <td><span className={ticket.assigneeName || ticket.teamName ? "ticket-assignment" : "ticket-unassigned"}>{ticket.assigneeName ?? ticket.teamName ?? "Não atribuído"}</span></td>
                      <td className="ticket-updated"><time dateTime={ticket.updatedAt.toISOString()}>{formatDate(ticket.updatedAt, context.organizationTimezone)}</time></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ticket-card-list">
              {items.map((ticket) => (
                <Link className="ticket-mobile-card" href={`/chamados/${ticket.id}`} key={ticket.id}>
                  <div className="ticket-mobile-top"><span className="ticket-protocol">{ticket.protocol}</span><span className={`status-badge status-${ticket.status}`}>{STATUS_LABELS[ticket.status]}</span></div>
                  <div><div className="ticket-mobile-title">{ticket.subject}</div><div className="ticket-mobile-subtitle">{ticket.clientName} · {ticket.requesterName}</div></div>
                  <div className="ticket-mobile-priority"><span className="priority-badge" style={{ color: ticket.priorityColor, background: `${ticket.priorityColor}14` }}>{ticket.priorityName}</span><span>{ticket.assigneeName ?? ticket.teamName ?? "Não atribuído"}</span></div>
                  <div className="ticket-mobile-meta"><time dateTime={ticket.updatedAt.toISOString()}>Atualizado {formatDate(ticket.updatedAt, context.organizationTimezone)}</time><span className="ticket-mobile-open">Ver chamado<ArrowRight size={13} aria-hidden="true" /></span></div>
                </Link>
              ))}
            </div>
          </>
        ) : (
          <div className="empty-state ticket-center-empty">
            <span className="empty-icon">{activeFilters.length ? <SearchX size={26} aria-hidden="true" /> : <Inbox size={26} aria-hidden="true" />}</span>
            <h3>{filters.page > 1 ? "Nenhum chamado nesta página" : activeFilters.length ? "Nenhum chamado com estes filtros" : "Sua fila começa aqui"}</h3>
            <p>{filters.page > 1 ? "Volte à primeira página para conferir os chamados disponíveis com os filtros atuais." : activeFilters.length ? "Tente outro termo de busca ou remova um filtro para ampliar os resultados." : "Os chamados disponíveis para você aparecerão aqui, com status, prioridade e responsável."}</p>
            <div className="ticket-empty-actions">
              {filters.page > 1 ? <Link className="button button-secondary" href={ticketHref(params, { pagina: null })}><ChevronLeft size={16} aria-hidden="true" />Voltar à primeira página</Link> : activeFilters.length ? <Link className="button button-secondary" href={clearHref}>Limpar filtros e ver chamados</Link> : <span className="field-help">Use “Novo chamado” no cabeçalho para registrar uma solicitação.</span>}
            </div>
          </div>
        )}

        {items.length > 0 || filters.page > 1 ? (
          <div className="ticket-pagination">
            <p>{items.length ? <>Exibindo <strong>{firstItem}–{lastItem}</strong><span> · Até {TICKETS_PER_PAGE} por página</span></> : "Nenhum resultado nesta página"}</p>
            <nav aria-label="Paginação dos chamados">
              {filters.page > 1 ? <Link className="button button-secondary" href={ticketHref(params, { pagina: filters.page === 2 ? null : String(filters.page - 1) })} rel="prev"><ChevronLeft size={15} aria-hidden="true" />Anterior</Link> : <button className="button button-secondary" disabled><ChevronLeft size={15} aria-hidden="true" />Anterior</button>}
              <span className="ticket-current-page" aria-current="page"><span className="sr-only">Página </span>{filters.page}</span>
              {hasNextPage ? <Link className="button button-secondary" href={ticketHref(params, { pagina: String(filters.page + 1) })} rel="next">Próxima<ChevronRight size={15} aria-hidden="true" /></Link> : <button className="button button-secondary" disabled>Próxima<ChevronRight size={15} aria-hidden="true" /></button>}
            </nav>
          </div>
        ) : null}
      </section>
    </div>
  );
}
