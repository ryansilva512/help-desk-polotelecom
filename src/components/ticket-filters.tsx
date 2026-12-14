"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import { useRouter } from "next/navigation";
import { ListFilter, LoaderCircle, Search, X } from "lucide-react";

type TicketFiltersProps = {
  query: string;
  search: string;
  status: string;
  clientId: string;
  statuses: { value: string; label: string }[];
  clients: { id: string; name: string }[];
};

const FILTER_FIELDS = new Set(["busca", "status", "cliente", "pagina"]);

export function TicketFilters({ query, search, status, clientId, statuses, clients }: TicketFiltersProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(search);
  const searchInput = useRef<HTMLInputElement>(null);
  const preservedParams = [...new URLSearchParams(query)].filter(([name]) => !FILTER_FIELDS.has(name));

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const values = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const [name, value] of values.entries()) {
      if (typeof value !== "string") continue;
      if (FILTER_FIELDS.has(name) && (!value.trim() || value === "TODOS")) continue;
      params.append(name, value);
    }
    const nextQuery = params.toString();
    startTransition(() => router.push(`/chamados${nextQuery ? `?${nextQuery}` : ""}`, { scroll: false }));
  }

  return (
    <form action="/chamados" method="get" onSubmit={submitFilters} className="ticket-filter-form" aria-label="Filtros de chamados" aria-busy={pending}>
      {preservedParams.map(([name, value], index) => <input type="hidden" key={`${name}-${index}`} name={name} value={value} />)}
      <div className="field ticket-filter-search">
        <label htmlFor="ticket-search">Pesquisar chamados</label>
        <div className="ticket-search-input">
          <Search size={17} aria-hidden="true" />
          <input ref={searchInput} id="ticket-search" className="input" name="busca" type="search" value={text} onChange={event => setText(event.target.value)} placeholder="Protocolo, assunto, cliente…" />
          {text ? <button type="button" className="ticket-search-clear" aria-label="Limpar pesquisa" onClick={() => { setText(""); searchInput.current?.focus(); }}><X size={16} aria-hidden="true" /></button> : null}
        </div>
      </div>
      <div className="field">
        <label htmlFor="ticket-status">Status</label>
        <SearchableSelect searchable={false} id="ticket-status" className="select" name="status" defaultValue={status} aria-label="Filtrar por status">
          <option value="TODOS">Todos os status</option>
          {status !== "TODOS" && !statuses.some((option) => option.value === status) ? <option value={status}>Status não reconhecido</option> : null}
          {statuses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </SearchableSelect>
      </div>
      <div className="field">
        <label htmlFor="ticket-client">Cliente</label>
        <SearchableSelect id="ticket-client" className="select" name="cliente" defaultValue={clientId} aria-label="Filtrar por cliente">
          <option value="">Todos os clientes</option>
          {clientId && !clients.some((client) => client.id === clientId) ? <option value={clientId}>Cliente selecionado</option> : null}
          {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
        </SearchableSelect>
      </div>
      <button className="button button-primary ticket-filter-submit" type="submit" disabled={pending} aria-busy={pending}>
        {pending ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <ListFilter size={16} aria-hidden="true" />}
        {pending ? "Aplicando..." : "Aplicar filtros"}
      </button>
      <span className="sr-only" role="status">{pending ? "Aplicando filtros aos chamados" : ""}</span>
    </form>
  );
}
