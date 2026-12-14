export function PageSkeleton({ variant = "dashboard" }: { variant?: "dashboard" | "list" | "detail" | "form" }) {
  const cards = variant === "dashboard" ? 4 : variant === "detail" ? 2 : 1;
  return (
    <div className={`page-skeleton skeleton-${variant}`} role="status" aria-live="polite" aria-label="Carregando conteúdo">
      <div className="skeleton-heading"><span className="skeleton-line skeleton-title" /><span className="skeleton-line skeleton-subtitle" /></div>
      {variant === "dashboard" ? <div className="skeleton-metrics">{Array.from({ length: cards }, (_, index) => <span className="skeleton-card" key={index} />)}</div> : null}
      <div className="skeleton-layout">
        <span className="skeleton-panel skeleton-panel-main" />
        {variant === "detail" || variant === "dashboard" ? <span className="skeleton-panel skeleton-panel-side" /> : null}
      </div>
      <span className="sr-only">Carregando o Polo Desk…</span>
    </div>
  );
}
