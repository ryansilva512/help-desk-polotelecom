"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { TicketPlus, X } from "lucide-react";

export function NewTicketDialog({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    const origin = active && active !== document.body && !dialog.current?.contains(active) ? active : document.querySelector<HTMLElement>(".topbar-create");
    const previousOverflow = document.body.style.overflow;
    dialog.current?.showModal();
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; requestAnimationFrame(() => origin?.isConnected && origin.focus()); };
  }, []);
  function close() {
    if (dialog.current?.querySelector('[aria-busy="true"]')) return;
    router.back();
  }
  return <dialog ref={dialog} className="new-ticket-dialog" aria-labelledby="new-ticket-title" onCancel={event => { event.preventDefault(); close(); }}>
    <header className="new-ticket-dialog-header">
      <span className="ticket-form-icon"><TicketPlus size={23} aria-hidden="true" /></span>
      <div><h1 id="new-ticket-title">Novo chamado</h1><p>Informe quem precisa de atendimento e descreva a solicitação.</p></div>
      <button type="button" className="icon-button" aria-label="Fechar novo chamado" onClick={close}><X size={20} aria-hidden="true" /></button>
    </header>
    {children}
  </dialog>;
}
