"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LoaderCircle } from "lucide-react";

export function ChangePasswordForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword") ?? "");
    if (newPassword !== form.get("confirmation")) {
      setError("A confirmação não corresponde à nova senha.");
      return;
    }
    setLoading(true);
    setError(undefined);
    try {
      const response = await fetch("/api/account/change-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword: form.get("currentPassword"), newPassword }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Não foi possível alterar a senha.");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Falha de conexão. Sua senha não foi alterada.");
    } finally {
      setLoading(false);
    }
  }

  return <form className="form-stack" onSubmit={submit} aria-busy={loading}><div className="field"><label htmlFor="currentPassword">Senha provisória</label><input className="input" id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required /></div><div className="field"><label htmlFor="newPassword">Nova senha</label><input className="input" id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={10} maxLength={128} required /><span className="field-help">Use ao menos 10 caracteres e evite senhas reutilizadas.</span></div><div className="field"><label htmlFor="confirmation">Confirmar nova senha</label><input className="input" id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={10} required /></div>{error ? <div className="alert alert-error" role="alert">{error}</div> : null}<button className="button button-primary button-full" disabled={loading} type="submit" aria-busy={loading}>{loading ? <LoaderCircle className="animate-spin" size={17} /> : <KeyRound size={17} />}{loading ? "Alterando..." : "Definir nova senha"}</button></form>;
}
