"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { MessageSquareText, Send } from "lucide-react";
import { toast } from "sonner";
import { addCommentAction, type FormState } from "@/app/(workspace)/chamados/actions";
import { SubmitButton } from "@/components/submit-button";

export function TicketComposer({ ticketId, canReply, canInternal }: { ticketId: string; canReply: boolean; canInternal: boolean }) {
  const [visibility, setVisibility] = useState<"PUBLIC" | "INTERNAL">(canReply ? "PUBLIC" : "INTERNAL");
  const [state, action] = useActionState<FormState, FormData>(addCommentAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  const previousState = useRef(state);

  useEffect(() => {
    if (state !== previousState.current && !state.error) {
      formRef.current?.reset();
      toast.success(visibility === "PUBLIC" ? "Resposta publicada." : "Nota interna registrada.");
    }
    previousState.current = state;
  }, [state, visibility]);

  return (
    <form ref={formRef} action={action}>
      <input type="hidden" name="ticketId" value={ticketId} />
      <input type="hidden" name="visibility" value={visibility} />
      {canInternal && canReply ? <div className="composer-tabs" role="tablist" aria-label="Tipo de mensagem"><button className={`composer-tab${visibility === "PUBLIC" ? " active" : ""}`} type="button" role="tab" aria-selected={visibility === "PUBLIC"} onClick={() => setVisibility("PUBLIC")}>Resposta pública</button><button className={`composer-tab${visibility === "INTERNAL" ? " active" : ""}`} type="button" role="tab" aria-selected={visibility === "INTERNAL"} onClick={() => setVisibility("INTERNAL")}>Nota interna</button></div> : null}
      <div className="field"><label className="field-label" htmlFor="content">{visibility === "PUBLIC" ? "Responder ao solicitante" : "Adicionar contexto para a equipe"}</label><textarea className="textarea" id="content" name="content" placeholder={visibility === "PUBLIC" ? "Escreva uma atualização clara para o solicitante..." : "Esta nota ficará visível apenas para a equipe..."} required /></div>
      {state.error ? <div className="alert alert-error composer-error" role="alert">{state.error}</div> : null}
      <div className="composer-footer"><span className="field-help composer-help"><MessageSquareText size={14} />{visibility === "PUBLIC" ? "O solicitante verá esta mensagem." : "Somente a equipe interna verá esta nota."}</span><SubmitButton pendingText="Publicando..."><Send size={16} />Publicar</SubmitButton></div>
    </form>
  );
}
