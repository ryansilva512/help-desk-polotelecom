import { DashboardActivity } from "@/components/dashboard-activity";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Clock3, Inbox, Layers3, UserRoundCheck } from "lucide-react";
import { DashboardControls } from "@/components/dashboard-controls";
import { DashboardBars, TicketTrend } from "@/components/dashboard-charts";
import { durationLabel, periodChange, queryValue, type DashboardParams } from "@/lib/dashboard";
import { requireRequestContext } from "@/server/auth-context";
import { getDashboard } from "@/server/tickets/dashboard";
import { listTickets } from "@/server/tickets/queries";
import { STATUS_LABELS } from "@/server/tickets/workflow";
import "@/styles/dashboard.css";
import "@/styles/analytics.css";

export default async function DashboardView({ searchParams }: { searchParams: Promise<DashboardParams> }) {
  const context = await requireRequestContext();
  const params = await searchParams;
  const data = await getDashboard(context, params);
  const { summary: m, period, profile } = data;
  const manager = profile === "manager";
  const staff = profile !== "requester";
  const recent = await listTickets(context, { ...data.filters, page: 1 });
  function href(changes: Record<string, string | undefined> = {}, dated = false) {
    const query = new URLSearchParams();
    const mappings = { teamId: "equipe", assigneeId: "tecnico", clientId: "cliente", productId: "produto", categoryId: "categoria", scope: "escopo" };
    for (const [key, target] of Object.entries(mappings)) { const value = data.filters[key as keyof typeof data.filters]; if (typeof value === "string" && value) query.set(target, value); }
    if (dated) { query.set("de", period.start.toISOString()); query.set("ate", period.end.toISOString()); }
    for (const [key, value] of Object.entries(changes)) { if (value) query.set(key, value); else query.delete(key); }
    return `/chamados?${query}`;
  }
  const cards = staff ? [
    { label: manager ? "Chamados ativos" : "Na minha operação", value: m.active, note: "Pendências em acompanhamento", icon: Layers3, tone: "blue", href: href({ fila: "active" }) },
    { label: "Sem responsável", value: m.unassigned, note: "Distribuição precisa de atenção", icon: UserRoundCheck, tone: "violet", href: href({ fila: "unassigned" }) },
    { label: "Com SLA violado", value: m.breached, note: "Chamados distintos na fila ativa", icon: AlertTriangle, tone: "amber", href: href({ fila: "breached" }) },
    { label: "Prazo nas próximas 4\u00a0h", value: m.due, note: "SLAs em execução, sem pausados", icon: Clock3, tone: "green", href: href({ fila: "due" }) },
  ] : [
    { label: "Em acompanhamento", value: m.active, note: "Seus chamados em aberto", icon: Layers3, tone: "blue", href: href({ fila: "active" }) },
    { label: "Aguardando sua resposta", value: m.waiting, note: "Sua participação faz a diferença", icon: Inbox, tone: "amber", href: href({ status: "AGUARDANDO_CLIENTE" }) },
    { label: "Criados no período", value: m.created, note: periodChange(m.created, m.previousCreated), icon: Layers3, tone: "violet", href: href({}, true) },
    { label: "Resolvidos no período", value: m.resolved, note: periodChange(m.resolved, m.previousResolved), icon: Clock3, tone: "green", href: href({ data: "resolved" }, true) },
  ];
  const values = { equipe: queryValue(params.equipe), tecnico: queryValue(params.tecnico), cliente: queryValue(params.cliente), produto: queryValue(params.produto), categoria: queryValue(params.categoria), escopo: queryValue(params.escopo) };
  const ageNames: Record<string, string> = { day: "Menos de 24 horas", three: "De 1 a 3 dias", week: "De 3 a 7 dias", older: "7 dias ou mais" };
  const updated = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: period.zone }).format(data.updatedAt);
  return <div className="desk-dashboard analytics-dashboard">
    <div className="page-heading analytics-heading"><div><span className="desk-eyebrow">{manager ? "Panorama da operação" : staff ? "Seu atendimento, em foco" : "Seu espaço de atendimento"}</span><h1>Olá, {context.userName.trim().split(/\s+/)[0]}<span className="desk-greeting-dot">.</span></h1><p>{manager ? "Enxergue a fila. Equilibre a equipe. Antecipe os prazos." : staff ? "As prioridades certas para o seu próximo atendimento." : "Acompanhe suas solicitações e mantenha a conversa em dia."}</p></div><span className="dashboard-update"><span />Atualizado às {updated}</span></div>
    <DashboardControls key={JSON.stringify(params)} profile={profile} preset={period.preset} start={period.startISO} end={period.endISO} values={values} options={data.options} />
    {period.error ? <p role="alert" className="alert alert-error">{period.error}</p> : null}
    <div className="analytics-section-label"><h2>{staff ? "A operação agora" : "Seus chamados"}</h2><span>{staff ? "Fila atual · independente do período selecionado" : "Somente chamados que você pode consultar"}</span></div>
    <section className="metric-grid desk-metrics" aria-label="Resumo dos chamados">{cards.map(({ label, value, note, icon: Icon, tone, href: link }) => <Link href={link} className={`metric-card metric-${tone} analytics-metric-link`} key={label}><div className="metric-top"><span className="metric-label">{label}</span><span className="metric-icon"><Icon size={18} aria-hidden="true" /></span></div><div className="metric-value">{value.toLocaleString("pt-BR")}</div><div className="metric-note">{note}</div><ArrowRight size={14} className="metric-arrow" aria-hidden="true" /></Link>)}</section>
    <div className="analytics-grid">
      <DashboardBars title="Etapas da fila" eyebrow="Agora" bars={data.statuses.map(row => ({ label: STATUS_LABELS[row.id], value: row.total, href: href({ status: row.id, fila: "active" }) }))} />
      <DashboardBars title="Idade das pendências" eyebrow="Agora" bars={Object.entries(ageNames).map(([id, label]) => ({ label, value: data.ages.find(row => row.id === id)?.total ?? 0, href: href({ idade: id }) }))} note="Tempo corrido desde a abertura dos chamados ativos." />
      {staff ? <><DashboardBars title="Carga por equipe" eyebrow="Agora · até 10 equipes" bars={data.teams.map(row => ({ label: row.name ?? "Sem equipe", value: row.total, href: row.id ? href({ equipe: row.id, fila: "active" }) : href({ fila: "active", semEquipe: "1" }) }))} /><DashboardBars title="Carga por técnico" eyebrow="Agora · até 10 responsáveis" bars={data.operators.map(row => ({ label: row.name ?? "Sem responsável", value: row.total, href: row.id ? href({ tecnico: row.id, fila: "active" }) : href({ fila: "unassigned" }) }))} /></> : null}
      <DashboardBars title="Prioridade das demandas" eyebrow="Agora" bars={data.priorities.map(row => ({ label: row.name, value: row.total, href: href({ prioridade: row.id, fila: "active" }) }))} />
      <section className="panel analytics-panel next-action-panel"><div className="analytics-panel-heading"><span className="desk-eyebrow">Próximo passo</span><h2>{staff ? "Onde agir primeiro" : "A conversa continua"}</h2></div><Link className="next-action" href={href({ status: "AGUARDANDO_CLIENTE" })}><span><strong>Aguardando {staff ? "o cliente" : "sua resposta"}</strong><small>{m.waiting} chamado(s) aguardam retorno</small></span><ArrowRight size={18} /></Link>{staff ? <Link className="next-action" href={href({ fila: "breached" })}><span><strong>Revisar prazos excedidos</strong><small>Concentre a atenção nos atendimentos críticos</small></span><ArrowRight size={18} /></Link> : null}<Link className="next-action" href={href()}><span><strong>Consultar todos os chamados</strong><small>Histórico e detalhes de cada atendimento</small></span><ArrowRight size={18} /></Link></section>
    </div>
    <div className="analytics-section-label"><h2>Resultados do período</h2><span>{period.startISO.split("-").reverse().join("/")} a {period.endISO.split("-").reverse().join("/")} · {period.zone}</span></div>
    <div className="analytics-period-metrics"><Link href={href({}, true)}><span>Criados</span><strong>{m.created}</strong><small>{periodChange(m.created, m.previousCreated)}</small></Link><Link href={href({ data: "resolved" }, true)}><span>Resolvidos</span><strong>{m.resolved}</strong><small>{periodChange(m.resolved, m.previousResolved)}</small></Link><Link href={href({ data: "response" }, true)}><span>Primeira resposta registrada</span><strong>{durationLabel(m.responseSeconds)}</strong><small>{m.responseSample ? `${m.responseSample} registro(s) · tempo corrido` : "Sem respostas registradas no período"}{m.responseSeconds !== null && m.previousResponseSeconds !== null ? ` · ${periodChange(m.responseSeconds, m.previousResponseSeconds)}` : ""}</small></Link><Link href={href({ data: "resolved" }, true)}><span>Tempo médio de resolução</span><strong>{durationLabel(m.resolutionSeconds)}</strong><small>{m.resolved ? `${m.resolved} resolução(ões) · tempo corrido` : "Sem resoluções no período"}{m.resolutionSeconds !== null && m.previousResolutionSeconds !== null ? ` · ${periodChange(m.resolutionSeconds, m.previousResolutionSeconds)}` : ""}</small></Link></div>
    <TicketTrend days={data.trend} createdHref={href({}, true)} resolvedHref={href({ data: "resolved" }, true)} />
    {staff ? <section className="panel analytics-panel"><div className="analytics-panel-heading"><span className="desk-eyebrow">Resultados do período · calendários e metas existentes</span><h2>Cumprimento de SLA</h2></div><div className="sla-performance">{data.sla.map(row => <article key={row.metric}><span>{row.metric === "FIRST_RESPONSE" ? "Primeira resposta" : "Resolução"}</span><strong>{row.rate === null ? "—" : `${row.rate.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</strong><p>{row.met} cumprido(s) · {row.breached} violado(s)</p><small>{row.rate === null ? "Nenhuma medição concluída no período." : "Medições concluídas; cada métrica é avaliada separadamente."}</small></article>)}</div></section> : null}
    <div className="analytics-grid"><DashboardBars title="Demanda por produto" eyebrow="Criados no período · até 10 produtos" bars={data.products.map(row => ({ label: row.name, value: row.total, href: row.id && row.id !== "null" ? href({ produto: row.id }, true) : href({ semProduto: "1" }, true) }))} note="Considera a classificação registrada no chamado." /><DashboardBars title="Demanda por categoria" eyebrow="Criados no período · até 10 categorias" bars={data.categories.map(row => ({ label: row.name, value: row.total, href: href({ categoria: row.id, raiz: "1" }, true) }))} /></div>
    <DashboardActivity tickets={recent.map(ticket => ({ ...ticket, updatedAt: ticket.updatedAt.toISOString() }))} updatedLabel={updated} timezone={period.zone} listHref={href()} />
  </div>;
}
