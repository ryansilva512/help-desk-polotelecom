import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import { PasswordRecoveryForm } from "@/components/password-recovery-form";

export default function RecoverPasswordPage() {
  return (
    <main className="auth-page auth-page-single">
      <section className="auth-panel">
        <div className="auth-card">
          <Brand className="auth-mobile-brand auth-brand" />
          <Link className="text-link auth-back-link" href="/login"><ArrowLeft size={15} />Voltar para o login</Link>
          <h2>Recuperar senha</h2>
          <p className="auth-subtitle">Informe seu e-mail. Por segurança, a resposta será a mesma mesmo que a conta não exista.</p>
          <PasswordRecoveryForm />
        </div>
      </section>
    </main>
  );
}
