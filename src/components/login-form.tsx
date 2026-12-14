"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, LogIn } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(undefined);
    try {
      const form = new FormData(event.currentTarget);
      const result = await authClient.signIn.email({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
        rememberMe: form.get("remember") === "on",
      });
      if (result.error) {
        setError(result.error.status === 403 ? "Esta conta está desativada." : "E-mail ou senha inválidos.");
        return;
      }
      const mustChangePassword = Boolean((result.data?.user as { mustChangePassword?: boolean } | undefined)?.mustChangePassword);
      router.replace(mustChangePassword ? "/alterar-senha" : "/");
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao serviço. Verifique sua conexão e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="form-stack auth-form" onSubmit={submit} aria-busy={loading}>
      {error ? <div className="alert alert-error" role="alert">{error}</div> : null}
      <div className="field">
        <label htmlFor="email">E-mail</label>
        <input className="input" id="email" name="email" type="email" autoComplete="username" placeholder="voce@empresa.com.br" required autoFocus />
      </div>
      <div className="field">
        <div className="field-row">
          <label htmlFor="password">Senha</label>
          <Link className="text-link" href="/recuperar-senha">Esqueci minha senha</Link>
        </div>
        <input className="input" id="password" name="password" type="password" autoComplete="current-password" placeholder="Digite sua senha" required minLength={10} />
      </div>
      <label className="checkbox-row">
        <input name="remember" type="checkbox" /> Manter conectado neste dispositivo
      </label>
      <button className="button button-primary button-full" disabled={loading} type="submit" aria-busy={loading}>
        {loading ? <LoaderCircle size={17} className="animate-spin" /> : <LogIn size={17} />}
        {loading ? "Entrando..." : "Entrar no Polo Desk"}
      </button>
    </form>
  );
}
