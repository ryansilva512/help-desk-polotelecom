import Link from "next/link";

type Bar = { label: string; value: number; href?: string };
export function DashboardBars({ title, eyebrow, bars, note }: { title: string; eyebrow: string; bars: Bar[]; note?: string }) {
  const max = Math.max(1, ...bars.map(bar => bar.value));
  return <section className="panel analytics-panel"><div className="analytics-panel-heading"><span className="desk-eyebrow">{eyebrow}</span><h2>{title}</h2></div>{bars.length ? <ul className="analytics-bars">{bars.map((bar, index) => { const content = <><span className="analytics-bar-label">{bar.label}</span><strong>{bar.value.toLocaleString("pt-BR")}</strong><span className="analytics-bar-track" aria-hidden="true"><span style={{ width: `${bar.value / max * 100}%` }} /></span></>; return <li key={`${bar.label}:${index}`}>{bar.href ? <Link href={bar.href} className="analytics-bar-link">{content}</Link> : <div className="analytics-bar-link">{content}</div>}</li>; })}</ul> : <div className="analytics-empty">Sem chamados neste recorte.</div>}{note ? <p className="analytics-note">{note}</p> : null}</section>;
}

export function TicketTrend({ days, createdHref, resolvedHref }: { days: { date: string; created: number; resolved: number }[]; createdHref: string; resolvedHref: string }) {
  const max = Math.max(1, ...days.flatMap(day => [day.created, day.resolved]));
  const point = (index: number, value: number) => `${35 + index / Math.max(1, days.length - 1) * 690},${160 - value / max * 130}`;
  const hasData = days.some(day => day.created || day.resolved);
  return <section className="panel analytics-panel analytics-trend"><div className="analytics-panel-heading"><span className="desk-eyebrow">Resultados do período</span><h2>Entrada e resolução</h2><p>Acompanhe o ritmo do atendimento, dia a dia.</p></div><div className="trend-legend"><Link href={createdHref}><span className="trend-dot" />Criados</Link><Link href={resolvedHref}><span className="trend-dot resolved" />Resolvidos</Link></div>{hasData ? <svg viewBox="0 0 760 195" role="img" aria-label="Evolução diária de chamados criados e resolvidos. Valores disponíveis na tabela abaixo.">
    {[0, .5, 1].map(fraction => <g key={fraction}><line x1="35" x2="725" y1={160 - fraction * 130} y2={160 - fraction * 130} className="trend-gridline" /><text x="25" y={164 - fraction * 130} textAnchor="end">{Math.round(max * fraction)}</text></g>)}
    <polyline points={days.map((day, index) => point(index, day.created)).join(" ")} className="trend-line" /><polyline points={days.map((day, index) => point(index, day.resolved)).join(" ")} className="trend-line resolved" />
    {days.map((day, index) => (
      <g key={day.date}>
        {(["created", "resolved"] as const).map(kind => {
          const [cx, cy] = point(index, day[kind]).split(",");
          const label = kind === "created" ? "criados" : "resolvidos";
          return (
            <circle key={kind} cx={cx} cy={cy} r={days.length > 90 ? 1.5 : 3} className={`trend-point ${kind === "resolved" ? "resolved" : ""}`}>
              <title>{`${day.date}: ${day[kind]} ${label}`}</title>
            </circle>
          );
        })}
      </g>
    ))}
    <text x="35" y="187">{days[0]?.date.split("-").reverse().join("/")}</text><text x="725" y="187" textAnchor="end">{days.at(-1)?.date.split("-").reverse().join("/")}</text>
  </svg> : <div className="analytics-empty">Nenhum chamado criado ou resolvido no período.</div>}<details className="trend-data"><summary>Consultar valores por dia</summary><div className="table-scroll"><table className="data-table"><caption className="sr-only">Chamados criados e resolvidos por dia</caption><thead><tr><th>Data</th><th>Criados</th><th>Resolvidos</th></tr></thead><tbody>{days.map(day => <tr key={day.date}><th scope="row">{day.date.split("-").reverse().join("/")}</th><td>{day.created}</td><td>{day.resolved}</td></tr>)}</tbody></table></div></details><p className="analytics-note">Resoluções consideram o registro atual; chamados reabertos saem dessa série até serem resolvidos novamente.</p></section>;
}
