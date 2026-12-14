"use client";

import { NewTicketDialog } from "@/components/new-ticket-dialog";

export function TicketCreationError({ reset, modal = false }: { reset: () => void; modal?: boolean }) {
  const content = <div className="panel-body"><p className="alert alert-error" role="alert">Não foi possível carregar os dados do novo chamado. Seu rascunho continua guardado nesta aba.</p><button className="button button-secondary" type="button" onClick={reset}>Tentar novamente</button></div>;
  return modal ? <NewTicketDialog>{content}</NewTicketDialog> : content;
}
