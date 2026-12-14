"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, LoaderCircle } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function ResetPasswordForm({ token }: { token?: string }) {
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState<string>();
  if (!token) return <div className="alert alert-error">O link de recuperação é inválido ou está incompleto.</div>;
  if (complete) return <div className="form-stack success-stack"><CheckCircle2 size={38} /><div className="alert alert-success" role="status">Senha redefinida com sucesso.</div><Link className="button button-primary" href="/login">Entrar</Link></div>;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== form.get("confirmation")) { setError("As senhas não coincidem."); return; }
    setLoading(true); setError(undefined);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token: token! });
      if (result.error) setError("O link expirou ou a nova senha não atende aos requisitos.");
      else setComplete(true);
    } catch {
      setError("Não foi possível conectar ao serviço. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return <form className="form-stack" onSubmit={submit} aria-busy={loading}><div className="field"><label htmlFor="password">Nova senha</label><input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required /></div><div className="field"><label htmlFor="confirmation">Confirmar senha</label><input className="input" id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={10} required /></div>{error ? <div className="alert alert-error" role="alert">{error}</div> : null}<button className="button button-primary button-full" disabled={loading} type="submit" aria-busy={loading}>{loading ? <LoaderCircle className="animate-spin" size={17} /> : <KeyRound size={17} />}{loading ? "Redefinindo..." : "Redefinir senha"}</button></form>;
}
