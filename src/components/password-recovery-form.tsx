"use client";

import { useState } from "react";
import { LoaderCircle, Send } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function PasswordRecoveryForm() {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(undefined);
    try {
      const form = new FormData(event.currentTarget);
      const result = await authClient.requestPasswordReset({
        email: String(form.get("email") ?? ""),
        redirectTo: "/redefinir-senha",
      });
      if (result.error) setError("Não foi possível enviar a solicitação. Tente novamente.");
      else setSent(true);
    } catch {
      setError("Não foi possível conectar ao serviço. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) return <div className="alert alert-success" role="status">Se o e-mail estiver cadastrado, você receberá as instruções em instantes.</div>;
  return (
    <form className="form-stack" onSubmit={submit} aria-busy={loading}>
      {error ? <div className="alert alert-error" role="alert">{error}</div> : null}
      <div className="field">
        <label htmlFor="email">E-mail da conta</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </div>
      <button className="button button-primary button-full" disabled={loading} type="submit" aria-busy={loading}>
        {loading ? <LoaderCircle size={17} className="animate-spin" /> : <Send size={17} />}
        {loading ? "Enviando..." : "Enviar instruções"}
      </button>
    </form>
  );
}
