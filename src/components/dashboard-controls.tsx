"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarDays, ChevronDown, ListFilter, LoaderCircle, RefreshCw } from "lucide-react";
import { SearchableSelect } from "@/components/searchable-select";

type Option = { id: string; name: string };
const periods = [
  { id: "7", label: "7 dias" },
  { id: "30", label: "30 dias" },
  { id: "90", label: "90 dias" },
  { id: "custom", label: "Personalizado" },
];

export function DashboardControls({ profile, preset, start, end, values, options }: {
  profile: string; preset: string; start: string; end: string; values: Record<string, string | undefined>;
  options: { teams: Option[]; operators: Option[]; clients: Option[]; products: Option[]; categories: Option[] };
}) {
  const [period, setPeriod] = useState(preset);
  const [dates, setDates] = useState({ start, end });
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const fields = [
    { name: "equipe", label: "Equipe", choices: options.teams },
    { name: "tecnico", label: "Técnico", choices: options.operators },
    { name: "cliente", label: "Cliente", choices: options.clients },
    { name: "produto", label: "Produto", choices: options.products },
    { name: "categoria", label: "Categoria", choices: options.categories },
  ];
  const applied = fields.filter(field => values[field.name]).length;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const query = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value) query.set(name, value);
    }
    startTransition(() => router.push(`/?${query}`, { scroll: false }));
  }

  return (
    <form className="dashboard-controls panel" action="/" method="get" onSubmit={submit} aria-label="Filtros do dashboard" aria-busy={pending}>
      <div className="dashboard-filter-main">
        <fieldset className="dashboard-period-field">
          <legend><CalendarDays size={15} aria-hidden="true" />Período de análise</legend>
          <div className="dashboard-period-options">
            {periods.map(item => (
              <label key={item.id}>
                <input className="sr-only" type="radio" name="periodo" value={item.id} checked={period === item.id} onChange={() => setPeriod(item.id)} />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {profile === "technician" ? <div className="field dashboard-scope">
          <label htmlFor="dashboard-scope">Minha operação</label>
          <SearchableSelect searchable={false} className="select" id="dashboard-scope" name="escopo" defaultValue={values.escopo ?? "mine"}>
            <option value="mine">Atribuídos a mim</option><option value="teams">Fila das minhas equipes</option>
          </SearchableSelect>
        </div> : null}
        <div className="dashboard-filter-actions">
          <button className="button button-primary" disabled={pending} type="submit">
            {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <ListFilter size={15} aria-hidden="true" />}
            {pending ? "Aplicando…" : "Aplicar filtros"}
          </button>
          <Link className="button button-quiet" href="/" scroll={false}>Limpar</Link>
          <button className="button button-secondary dashboard-refresh" type="button" title="Atualizar dados" aria-label="Atualizar dados" disabled={pending}
            onClick={() => startTransition(() => router.refresh())}><RefreshCw size={16} aria-hidden="true" /></button>
        </div>
      </div>
      {period === "custom" ? <div className="dashboard-custom-dates">
        <div className="field"><label htmlFor="dashboard-start">De</label><input className="input" id="dashboard-start" name="de" type="date" required value={dates.start} onChange={event => setDates({ ...dates, start: event.target.value })} /></div>
        <div className="field"><label htmlFor="dashboard-end">Até</label><input className="input" id="dashboard-end" name="ate" type="date" required value={dates.end} onChange={event => setDates({ ...dates, end: event.target.value })} /></div>
      </div> : null}
      {profile === "manager" ? (
        <details className="dashboard-extra-filters" open={applied > 0 || undefined}>
          <summary>
            <ListFilter size={16} aria-hidden="true" /><span>Filtros avançados</span>
            {applied ? <span className="filter-applied-dot">{applied} {applied === 1 ? "ativo" : "ativos"}</span> : null}
            <ChevronDown size={15} className="dashboard-filter-chevron" aria-hidden="true" />
          </summary>
          <div className="dashboard-filter-grid">
            {fields.map(field => (
              <div className="field" key={field.name}>
                <label htmlFor={`dashboard-${field.name}`}>{field.label}</label>
                <SearchableSelect id={`dashboard-${field.name}`} name={field.name} className="select" defaultValue={values[field.name] ?? ""}>
                  <option value="">Todos</option>
                  {values[field.name] && !field.choices.some(choice => choice.id === values[field.name]) ? <option value={values[field.name]}>Registro selecionado</option> : null}
                  {field.choices.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
                </SearchableSelect>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </form>
  );
}
