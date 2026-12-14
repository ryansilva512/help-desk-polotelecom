import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="feedback-page">
      <section className="panel feedback-card">
        <span className="feedback-code">404</span>
        <h1>Página não encontrada</h1>
        <p>O endereço pode estar incorreto ou o recurso não está disponível para a sua conta.</p>
        <Link className="button button-primary" href="/">Voltar ao início</Link>
      </section>
    </main>
  );
}

