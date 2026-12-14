import type { Metadata } from "next";
import { Activity, LockKeyhole, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="auth-page">
      <section className="auth-showcase" aria-label="Sobre o Polo Desk">
        <Brand className="auth-brand" />
        <div className="auth-copy">
          <p className="eyebrow">Atendimento com contexto</p>
          <h1>Chamados organizados. Pessoas bem atendidas.</h1>
          <p>Uma central única para sua equipe acompanhar solicitações, prioridades e prazos sem perder o histórico.</p>
        </div>
        <div className="auth-trust" aria-label="Características de segurança">
          <span><ShieldCheck size={14} />Acesso controlado</span>
          <span><Activity size={14} />Histórico rastreável</span>
          <span><LockKeyhole size={14} />Sessão segura</span>
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <Brand className="auth-mobile-brand auth-brand" />
          <h2>Bem-vindo de volta</h2>
          <p className="auth-subtitle">Entre com as credenciais fornecidas pelo administrador.</p>
          <LoginForm />
          <p className="field-help auth-access-note">Não possui acesso? Solicite um convite ao administrador da sua organização.</p>
        </div>
      </section>
    </main>
  );
}
