"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Paperclip, Upload } from "lucide-react";
import { toast } from "sonner";

export function AttachmentUpload({ ticketId, canInternal }: { ticketId: string; canInternal: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function upload() {
    const file = inputRef.current?.files?.[0];
    if (!file || uploading) return;
    setUploading(true);
    const form = new FormData();
    form.set("file", file);
    const visibility = document.querySelector<HTMLInputElement>("input[name=attachmentVisibility]:checked")?.value;
    form.set("visibility", canInternal && visibility === "INTERNAL" ? "INTERNAL" : "PUBLIC");
    try {
      const response = await fetch(`/api/tickets/${ticketId}/attachments`, { method: "POST", body: form });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) { toast.error(result.error ?? "Não foi possível enviar o arquivo."); return; }
      if (inputRef.current) inputRef.current.value = "";
      toast.success("Arquivo verificado e anexado.");
      router.refresh();
    } catch {
      toast.error("Falha de conexão durante o envio. O arquivo não foi anexado.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="form-stack" aria-busy={uploading}>
      <div className="field">
        <label className="label-with-icon" htmlFor="attachment"><Paperclip size={14} />Selecionar arquivo</label>
        <input className="input" ref={inputRef} id="attachment" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.log,.csv" disabled={uploading} />
        <span className="field-help">PDF, imagens ou texto. Máximo de 20 MB. Arquivos executáveis, compactados e HTML não são aceitos.</span>
      </div>
      {canInternal ? <div className="radio-group"><label><input type="radio" name="attachmentVisibility" value="PUBLIC" defaultChecked /> Público</label><label><input type="radio" name="attachmentVisibility" value="INTERNAL" /> Interno</label></div> : null}
      <button className="button button-secondary" type="button" disabled={uploading} onClick={upload} aria-busy={uploading}>{uploading ? <LoaderCircle className="animate-spin" size={16} /> : <Upload size={16} />}{uploading ? "Verificando..." : "Enviar anexo"}</button>
    </div>
  );
}
