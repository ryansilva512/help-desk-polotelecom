"use client";

import { useActionState, useState } from "react";
import { saveClientObservationsAction, type ClientObservationsState } from "@/app/(workspace)/admin/actions";
import { SubmitButton } from "@/components/submit-button";

export function ClientObservationsForm({ clientId, initialValue, version }: { clientId: string; initialValue: string; version: string }) {
  const [value, setValue] = useState(initialValue);
  const [state, action] = useActionState<ClientObservationsState, FormData>(saveClientObservationsAction, { version });
  const fieldId = `observations-${clientId}`;
  return (
    <form className="form-stack client-observations-form" action={action}>
      <input type="hidden" name="id" value={clientId} />
      <input type="hidden" name="version" value={state.version} />
      <div className="field">
        <label htmlFor={fieldId}>Observações</label>
        <p className="field-help" id={`${fieldId}-help`}>Reúna aqui as informações e orientações importantes sobre este cliente.</p>
        <textarea className="textarea" id={fieldId} name="observations" rows={8} maxLength={65_535} value={value} onChange={(event) => setValue(event.target.value)} placeholder="Adicione as observações do cliente..." aria-describedby={`${fieldId}-help${state.error ? ` ${fieldId}-error` : ""}`} aria-invalid={Boolean(state.error)} />
      </div>
      {state.error ? <p className="alert alert-error" id={`${fieldId}-error`} role="alert">{state.error}</p> : null}
      {state.savedValue !== undefined && value === state.savedValue && !state.error ? <p className="client-observations-status" role="status">Observações salvas.</p> : null}
      <SubmitButton className="button button-secondary" pendingText="Salvando observações...">Salvar observações</SubmitButton>
    </form>
  );
}
