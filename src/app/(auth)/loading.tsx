export default function AuthLoading() {
  return (
    <main className="auth-page auth-page-single">
      <section className="auth-panel">
        <div className="auth-card auth-loading-card" aria-busy="true" aria-label="Carregando">
          <span className="skeleton-line auth-loading-brand" />
          <span className="skeleton-line auth-loading-title" />
          <span className="skeleton-line auth-loading-copy" />
          <span className="skeleton-panel auth-loading-form" />
        </div>
      </section>
    </main>
  );
}
