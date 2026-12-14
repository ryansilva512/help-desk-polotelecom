import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { ChangePasswordForm } from "@/components/change-password-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { getRequestContext } from "@/server/auth-context";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const context = await getRequestContext();
  if (!context) redirect("/login");
  if (!context.mustChangePassword) redirect("/");
  return <div className="auth-layout"><div className="auth-theme-control"><ThemeToggle /></div><main className="auth-page auth-page-single"><section className="auth-panel"><div className="auth-card"><Brand className="auth-mobile-brand auth-brand" /><h2>Crie sua senha</h2><p className="auth-subtitle">Por segurança, substitua a senha provisória antes de acessar o Polo Desk.</p><ChangePasswordForm /></div></section></main></div>;
}
