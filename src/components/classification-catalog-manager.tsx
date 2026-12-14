"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { FolderTree, Pencil, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { saveCatalogEntryAction } from "@/app/(workspace)/admin/category-actions";
import { DeleteRecordButton } from "@/components/delete-record-button";
import { SearchableSelect } from "@/components/searchable-select";
import { SelectionActions } from "@/components/classification-selection-actions";
import { catalogKind, type CatalogCategoryLink, type CatalogEntry, type CatalogKind } from "@/lib/ticket-categories";

type Team = { id: string; name: string; status: "ACTIVE" | "DISABLED" };

function CatalogEntryDialog({ kind, entry, teams, categories, categoryIds: initialCategoryIds, onClose }: { kind: CatalogKind; entry?: CatalogEntry; teams: Team[]; categories: CatalogEntry[]; categoryIds: string[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const prefix = useId();
  const label = kind === "CATEGORY" ? "categoria" : "subcategoria";
  const [name, setName] = useState(entry?.name ?? "");
  const [categoryIds, setCategoryIds] = useState(initialCategoryIds);
  const [categorySearch, setCategorySearch] = useState("");
  const [status, setStatus] = useState(entry?.status ?? "ACTIVE");
  const [teamId, setTeamId] = useState(entry?.defaultTeamId ?? "");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const visibleCategories = categories.filter(category => category.name.toLocaleLowerCase("pt-BR").includes(categorySearch.trim().toLocaleLowerCase("pt-BR")));
  const unselected = visibleCategories.filter(category => category.status === "ACTIVE" && !categoryIds.includes(category.id));
  const visibleIds = new Set(visibleCategories.map(category => category.id));
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); nameInput.current?.focus(); }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    if (kind === "SUBCATEGORY" && !categoryIds.length) { setError("Selecione pelo menos uma categoria para a subcategoria."); return; }
    setError("");
    startTransition(async () => {
      try {
        const result = await saveCatalogEntryAction(form);
        if (result.error) { setError(result.error); return; }
        toast.success(entry ? "Cadastro atualizado em todos os produtos vinculados." : "Cadastro criado. Agora você pode vinculá-lo nos produtos.");
        dialog.current?.close();
      } catch { setError("Não foi possível salvar. Seus dados foram mantidos para tentar novamente."); }
    });
  }

  return <dialog className="category-group-dialog" ref={dialog} aria-labelledby={`${prefix}-title`} onClose={event => { if (event.target === event.currentTarget) onClose(); }} onCancel={event => { if (pending) event.preventDefault(); }}>
    <div className="category-dialog-heading"><div><h2 id={`${prefix}-title`}>{entry ? "Editar" : "Nova"} {label}</h2><p>Um único cadastro, reutilizável nos produtos que você escolher.</p></div><button className="button button-secondary category-icon-button" type="button" aria-label={`Fechar edição de ${label}`} disabled={pending} onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button></div>
    <form className="form-stack category-dialog-body" onSubmit={submit}>
      <input type="hidden" name="id" value={entry?.id ?? ""} /><input type="hidden" name="kind" value={kind} />
      {categoryIds.map(id => <input key={id} type="hidden" name="categoryIds" value={id} />)}
      <fieldset className="category-editor-fields form-grid compact-grid" disabled={pending}>
        <div className="field field-span-2"><label htmlFor={`${prefix}-name`}>Nome da {label}</label><input className="input" ref={nameInput} id={`${prefix}-name`} name="name" value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={140} placeholder={kind === "CATEGORY" ? "Ex.: Agente ou Supervisor" : "Ex.: Erro de login ou Treinamento"} /></div>
        {kind === "SUBCATEGORY" ? <fieldset className="catalog-category-picker field-span-2" aria-describedby={`${prefix}-categories-help`}>
          <legend>Categorias desta subcategoria</legend>
          <p className="field-help" id={`${prefix}-categories-help`}>Selecione uma ou mais categorias às quais esta subcategoria pertence.</p>
          <div className="field"><label htmlFor={`${prefix}-category-search`}>Buscar categorias para vincular</label><input className="input" id={`${prefix}-category-search`} value={categorySearch} onChange={event => setCategorySearch(event.target.value)} placeholder="Nome da categoria" /></div>
          <SelectionActions scope="categorias da subcategoria" filtered={Boolean(categorySearch.trim())} canSelect={unselected.length > 0} canClear={categoryIds.some(id => visibleIds.has(id))} onSelect={() => setCategoryIds(current => [...current, ...unselected.map(category => category.id)])} onClear={() => setCategoryIds(current => current.filter(id => !visibleIds.has(id)))} />
          <div className="category-parent-options">
            {visibleCategories.map(category => <label className="category-parent-option" key={category.id}><input type="checkbox" checked={categoryIds.includes(category.id)} disabled={category.status === "DISABLED" && !categoryIds.includes(category.id)} onChange={event => setCategoryIds(current => event.target.checked ? [...current, category.id] : current.filter(id => id !== category.id))} /><span>{category.name}{category.status === "DISABLED" ? " (inativa)" : ""}</span></label>)}
            {!visibleCategories.length ? <p className="field-help">{categories.length ? "Nenhuma categoria encontrada para esta busca." : "Cadastre uma categoria na aba Categorias antes de criar subcategorias."}</p> : null}
          </div>
          <p className="field-help" role="status">{categoryIds.length} categoria(s) selecionada(s).</p>
        </fieldset> : null}
        <div className="field"><label htmlFor={`${prefix}-status`}>Status</label><SearchableSelect searchable={false} className="select" id={`${prefix}-status`} name="status" value={status} onChange={event => setStatus(event.target.value as "ACTIVE" | "DISABLED")}><option value="ACTIVE">Ativo</option><option value="DISABLED">Inativo</option></SearchableSelect></div>
        <div className="field"><label htmlFor={`${prefix}-team`}>Equipe padrão (opcional)</label><SearchableSelect className="select" id={`${prefix}-team`} name="defaultTeamId" value={teamId} onChange={event => setTeamId(event.target.value)}><option value="">Sem equipe padrão</option>{teams.filter(team => team.status === "ACTIVE" || team.id === teamId).map(team => <option key={team.id} value={team.id}>{team.name}{team.status === "DISABLED" ? " (inativa)" : ""}</option>)}</SearchableSelect></div>
      </fieldset>
      <p className="category-notice">Nome, status e equipe padrão valem em todos os produtos e categorias que usam este cadastro.</p>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <div className="category-form-actions"><button className="button button-primary" type="submit" disabled={pending} aria-busy={pending}>{pending ? "Salvando..." : `Salvar ${label}`}</button><button className="button button-secondary" type="button" disabled={pending} onClick={() => dialog.current?.close()}>Cancelar</button></div>
    </form>
  </dialog>;
}

export function ClassificationCatalogManager({ kind, entries, teams, usage, catalogLinks, canManage }: { kind: CatalogKind; entries: CatalogEntry[]; teams: Team[]; usage: Record<string, number>; catalogLinks: CatalogCategoryLink[]; canManage: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const prefix = useId();
  const label = kind === "CATEGORY" ? "categoria" : "subcategoria";
  const title = kind === "CATEGORY" ? "Categorias" : "Subcategorias";
  const records = entries.filter(entry => catalogKind(entry) === kind);
  const categories = entries.filter(entry => catalogKind(entry) === "CATEGORY");
  const categoryNames = (id: string) => catalogLinks.filter(link => link.subcategoryId === id).map(link => categories.find(category => category.id === link.categoryId)?.name).filter(Boolean).join(", ");
  const visible = records.filter(entry => (!status || entry.status === status) && `${entry.name} ${kind === "SUBCATEGORY" ? categoryNames(entry.id) : ""}`.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")));
  useEffect(() => { if (!editing) trigger.current?.focus(); }, [editing]);
  const open = (id: string, button: HTMLButtonElement) => { trigger.current = button; setEditing(id); };

  return <section className="panel category-groups-panel">
    <div className="panel-header"><div><h2><FolderTree size={18} aria-hidden="true" />{title}</h2><p className="field-help">{kind === "SUBCATEGORY" ? "Defina as categorias de cada subcategoria. Depois, escolha onde usá-la na aba Produtos." : "Cadastre uma vez. Faça os vínculos na aba Produtos."}</p></div>{canManage ? <button className="button button-primary" type="button" onClick={event => open("new", event.currentTarget)}><Plus size={16} aria-hidden="true" />Nova {label}</button> : null}</div>
    <div className="category-group-filters"><div className="field"><label htmlFor={`${prefix}-search`}><Search size={14} aria-hidden="true" />Buscar {title.toLocaleLowerCase("pt-BR")}</label><input className="input" id={`${prefix}-search`} value={search} onChange={event => setSearch(event.target.value)} placeholder={kind === "SUBCATEGORY" ? "Nome da subcategoria ou categoria" : "Nome da categoria"} /></div><div className="field"><label htmlFor={`${prefix}-status`}>Status</label><SearchableSelect searchable={false} className="select" id={`${prefix}-status`} value={status} onChange={event => setStatus(event.target.value)}><option value="">Todos os status</option><option value="ACTIVE">Ativo</option><option value="DISABLED">Inativo</option></SearchableSelect></div></div>
    <ul className="classification-catalog-list">
      {visible.map(entry => <li key={entry.id} className="classification-catalog-record">
        <div className="category-tree-copy"><strong>{entry.name}</strong>{kind === "SUBCATEGORY" ? <p>{categoryNames(entry.id) || "Sem categoria associada. Edite para definir as categorias."}</p> : null}<small className="muted">{usage[entry.id] ? `Usada em ${usage[entry.id]} produto(s)` : "Ainda sem vínculos com produtos"}</small></div>
        <span className={`status-badge status-${entry.status === "ACTIVE" ? "RESOLVIDO" : "CANCELADO"}`}>{entry.status === "ACTIVE" ? "Ativo" : "Inativo"}</span>
        {canManage ? <div className="category-row-actions"><button className="button button-secondary" type="button" aria-label={`Editar ${label} ${entry.name}`} onClick={event => open(entry.id, event.currentTarget)}><Pencil size={15} aria-hidden="true" />Editar</button><DeleteRecordButton kind="category" label={label} recordId={entry.id} recordName={entry.name} notice="Cadastros vinculados a produtos ou chamados precisam ser preservados. Você pode deixá-los inativos." /></div> : <span className="muted">Somente consulta</span>}
      </li>)}
    </ul>
    {!visible.length ? <p className="compact-empty">{records.length ? "Nenhum cadastro encontrado para os filtros." : `Nenhuma ${label} cadastrada. Crie os cadastros antes de configurar os produtos.`}</p> : null}
    <p className="category-group-count">{visible.length} de {records.length} {title.toLocaleLowerCase("pt-BR")}</p>
    {canManage && editing ? <CatalogEntryDialog key={editing} kind={kind} entry={records.find(entry => entry.id === editing)} teams={teams} categories={categories} categoryIds={catalogLinks.filter(link => link.subcategoryId === editing).map(link => link.categoryId)} onClose={() => setEditing(null)} /> : null}
  </section>;
}
