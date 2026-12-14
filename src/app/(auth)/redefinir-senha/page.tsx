import { Brand } from "@/components/brand";
import { ResetPasswordForm } from "@/components/reset-password-form";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <main className="auth-page auth-page-single"><section className="auth-panel"><div className="auth-card"><Brand className="auth-mobile-brand auth-brand" /><h2>Definir nova senha</h2><p className="auth-subtitle">Escolha uma senha forte e exclusiva para sua conta.</p><ResetPasswordForm token={token} /></div></section></main>;
}
