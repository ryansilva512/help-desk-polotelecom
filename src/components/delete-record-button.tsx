"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { deleteAdminRecordAction } from "@/app/(workspace)/admin/delete-actions";
import { DELETION_RULES, type DeletionKind } from "@/lib/admin-deletion";

export function DeleteRecordButton({ kind, recordId, recordName, disabled = false, label: customLabel, notice }: { kind: DeletionKind; recordId: string; recordName: string; disabled?: boolean; label?: string; notice?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const label = customLabel ?? DELETION_RULES[kind].label;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await deleteAdminRecordAction(data);
        if (result.error) { setError(result.error); return; }
        dialog.current?.close();
        toast.success("Cadastro apagado.");
        router.refresh();
      } catch {
        setError("Não foi possível concluir a exclusão. Verifique sua conexão e tente novamente.");
      }
    });
  }

  return <>
    <button className="button button-danger" type="button" disabled={disabled} title={disabled && kind === "user" ? "Você não pode apagar o próprio acesso." : undefined} onClick={() => { setError(""); dialog.current?.showModal(); cancel.current?.focus(); }}><Trash2 size={15} aria-hidden="true" />Apagar {label}</button>
    <dialog className="delete-record-dialog" ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form onSubmit={submit}>
        <h2 id={titleId}>Apagar {label}?</h2>
        <p className="delete-record-name">{recordName}</p>
        <p id={descriptionId}>{kind === "user" ? "Este usuário será removido desta organização. A conta será apagada se não tiver acesso a outras organizações." : "Este cadastro será apagado permanentemente."} Esta ação não pode ser desfeita. Cadastros com histórico ou vínculos podem ter a exclusão bloqueada.</p>
        {notice ? <p className="field-help">{notice}</p> : null}
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={recordId} />
        <input type="hidden" name="confirmation" value="APAGAR" />
        {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
        <div className="delete-record-actions">
          <button className="button button-secondary" type="button" ref={cancel} disabled={pending} onClick={() => dialog.current?.close()}>Cancelar</button>
          <button className="button button-danger" type="submit" disabled={pending} aria-busy={pending}>{pending ? <LoaderCircle className="animate-spin" size={15} aria-hidden="true" /> : <Trash2 size={15} aria-hidden="true" />}{pending ? "Apagando..." : "Apagar definitivamente"}</button>
        </div>
      </form>
    </dialog>
  </>;
}
