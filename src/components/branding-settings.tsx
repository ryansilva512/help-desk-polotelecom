"use client";

import Image from "next/image";
import { useActionState, useEffect, useRef, useState } from "react";
import { ImagePlus, RotateCcw, Save } from "lucide-react";
import { saveBrandingAction } from "@/app/(workspace)/admin/branding-actions";
import { brandingStyle, DEFAULT_BRANDING, type Branding } from "@/lib/branding";

export function BrandingSettings({ initial }: { initial: Branding }) {
  const [ready, setReady] = useState(false);
  const [value, setValue] = useState(initial);
  const [preview, setPreview] = useState("");
  const [removeLogo, setRemoveLogo] = useState(false);
  const [reset, setReset] = useState(false);
  const [fileError, setFileError] = useState("");
  const [state, action, pending] = useActionState(saveBrandingAction, {});
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setValue(initial); setPreview(""); setRemoveLogo(false); setReset(false);
      if (fileInput.current) fileInput.current.value = "";
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [initial]);
  function cancel() { setValue(initial); setPreview(""); setRemoveLogo(false); setReset(false); setFileError(""); if (fileInput.current) fileInput.current.value = ""; }
  const logo = preview || (!removeLogo && value.logoKey ? `/api/organization/branding/logo?v=${value.logoVersion ?? ""}` : "");
  return <section className="panel appearance-panel" aria-labelledby="appearance-title">
    <div className="panel-header"><div><span className="desk-eyebrow">Identidade da organização</span><h2 id="appearance-title">Sua marca, em cada atendimento</h2><p className="field-help">Uma identidade compartilhada. Cada pessoa continua escolhendo seu tema.</p></div><ImagePlus size={24} aria-hidden="true" /></div>
    <div className="appearance-layout"><form action={action} className="form-stack">
      <fieldset className="appearance-fields form-stack" disabled={!ready || pending} aria-busy={!ready || pending}>
        <legend className="sr-only">Configuração de aparência</legend>
        <input type="hidden" name="removeLogo" value={String(removeLogo)} /><input type="hidden" name="reset" value={String(reset)} />
        <div className="field"><label htmlFor="brand-name">Nome exibido</label><input id="brand-name" name="displayName" className="input" required maxLength={80} value={value.displayName} onChange={event => { setReset(false); setValue({ ...value, displayName: event.target.value }); }} /></div>
        <div className="field"><label htmlFor="brand-logo">Logo da organização</label><input ref={fileInput} id="brand-logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="input logo-file" onChange={event => { const file = event.target.files?.[0]; setFileError(""); setReset(false); if (!file) { setPreview(""); return; } if (file.size > 2 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) { setFileError("Use PNG, JPEG ou WebP de até 2 MB."); event.target.value = ""; setPreview(""); return; } setRemoveLogo(false); setPreview(URL.createObjectURL(file)); }} aria-describedby="logo-help" /><span className="field-help" id="logo-help">PNG, JPEG ou WebP, até 2 MB. Imagens transparentes funcionam bem nos dois temas.</span>{logo ? <button className="button button-secondary" type="button" onClick={() => { setPreview(""); setRemoveLogo(true); setReset(false); setFileError(""); if (fileInput.current) fileInput.current.value = ""; }}>Remover logo</button> : null}</div>
        <div className="form-grid"><div className="field"><label htmlFor="brand-primary">Cor principal</label><input id="brand-primary" name="primaryColor" type="color" className="input color-control" value={value.primaryColor} onChange={event => { setReset(false); setValue({ ...value, primaryColor: event.target.value }); }} /><span className="field-help">{value.primaryColor.toUpperCase()}</span></div><div className="field"><label htmlFor="brand-menu">Cor do menu</label><input id="brand-menu" name="menuColor" type="color" className="input color-control" value={value.menuColor} onChange={event => { setReset(false); setValue({ ...value, menuColor: event.target.value }); }} /><span className="field-help">{value.menuColor.toUpperCase()}</span></div></div>
        <button className="button button-quiet" type="button" onClick={() => { setValue(DEFAULT_BRANDING); setPreview(""); setRemoveLogo(true); setReset(true); setFileError(""); if (fileInput.current) fileInput.current.value = ""; }}><RotateCcw size={16} />Restaurar padrão na prévia</button>
        {fileError || state.error ? <p role="alert" className="alert alert-error">{fileError || state.error}</p> : null}
        {state.success ? <p role="status" className="alert alert-success">Aparência salva para toda a organização.</p> : null}
        <div className="appearance-actions"><button className="button button-primary" disabled={pending || Boolean(fileError)} aria-busy={pending}><Save size={16} />{pending ? "Salvando…" : "Salvar alterações"}</button><button className="button button-secondary" type="button" onClick={cancel}>Cancelar alterações</button></div>
      </fieldset>
    </form><div className="appearance-previews"><span className="desk-eyebrow">Prévia · alterações ainda não publicadas</span>{(["light", "dark"] as const).map(theme => <div key={theme} className={`brand-preview preview-${theme}`} style={brandingStyle(value)}><div className="brand-preview-menu">{logo ? <Image src={logo} width={38} height={34} unoptimized alt="Logo na prévia" /> : <ImagePlus size={22} />}<strong>{value.displayName}</strong><span className="brand-preview-nav">Visão geral</span><span>Central de chamados</span></div><div className="brand-preview-content"><span className="brand-preview-theme">Tema {theme === "light" ? "claro" : "escuro"}</span><strong>Atendimento em foco</strong><div className="brand-preview-metric"><span>Fila de atendimento</span><span className="preview-skeleton" /></div><span className="brand-preview-button">+ Novo chamado</span></div></div>)}<p className="field-help">A prévia não altera a interface das outras pessoas. Publique quando estiver tudo certo.</p></div></div>
  </section>;
}
