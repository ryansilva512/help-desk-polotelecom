"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="feedback-page">
      <section className="panel feedback-card" role="alert">
        <span className="feedback-code">Ops</span>
        <h1>Não foi possível carregar esta página</h1>
        <p>A operação falhou com segurança. Tente novamente; se o problema persistir, informe o suporte.</p>
        <div className="feedback-actions">
          <button className="button button-primary" type="button" onClick={reset}>Tentar novamente</button>
          <Link className="button button-secondary" href="/">Ir para o início</Link>
        </div>
      </section>
    </main>
  );
}

