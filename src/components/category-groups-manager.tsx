"use client";

import { SearchableSelect } from "@/components/searchable-select";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { FolderTree, Package, Pencil, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { saveCategoryGroupAction, saveProductClassificationAction } from "@/app/(workspace)/admin/category-actions";
import { DeleteRecordButton } from "@/components/delete-record-button";
import { SelectionActions } from "@/components/classification-selection-actions";
import { catalogKind, type CatalogCategoryLink, type CatalogEntry, type CategoryGroup, type CategoryParentLink, type ProductCategoryLink, type ProductClassification } from "@/lib/ticket-categories";

type Status = "ACTIVE" | "DISABLED";
const statusOptions = <><option value="ACTIVE">Ativo</option><option value="DISABLED">Inativo</option></>;

function ProductDialog({ group, onSaved, onClose }: { group?: CategoryGroup; onSaved: (group: CategoryGroup) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [name, setName] = useState(group?.name ?? "");
  const [status, setStatus] = useState<Status>(group?.status ?? "ACTIVE");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    dialog.current?.querySelector<HTMLInputElement>("input[name='name']")?.focus();
  }, []);
  const close = () => { if (!pending) dialog.current?.close(); };

  function submitGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await saveCategoryGroupAction(form);
        if (result.error) { setError(result.error); return; }
        if (!result.id) { setError("Não foi possível identificar o produto salvo. Atualize a página antes de tentar novamente."); return; }
        toast.success(group ? "Produto atualizado." : "Produto criado.");
        onSaved({ id: result.id, name: name.trim(), status });
      } catch { setError("Não foi possível salvar o produto. Verifique sua conexão e tente novamente."); }
    });
  }
  return <dialog className="category-group-dialog" ref={dialog} aria-labelledby={titleId} onClose={event => { if (event.target === event.currentTarget) onClose(); }} onCancel={event => { if (pending) event.preventDefault(); }}>
    <div className="category-dialog-heading"><div><h2 id={titleId}>{group ? "Editar produto" : "Novo produto ou serviço"}</h2><p>{group ? "Atualize o nome e a disponibilidade deste produto." : "Salve o produto e selecione os cadastros que farão parte dele."}</p></div><button className="button button-secondary category-icon-button" type="button" aria-label="Fechar edição do produto" onClick={close} disabled={pending}><X size={18} aria-hidden="true" /></button></div>
    <div className="category-dialog-body">
      <form className="form-stack" onSubmit={submitGroup}>
        <input type="hidden" name="id" value={group?.id ?? ""} />
        <fieldset className="category-editor-fields form-grid compact-grid" disabled={pending}><div className="field"><label htmlFor={`${titleId}-name`}>Nome do produto ou serviço</label><input className="input" id={`${titleId}-name`} name="name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={140} placeholder="Ex.: IPPolo Omni" required /></div><div className="field"><label htmlFor={`${titleId}-status`}>Status do produto</label><SearchableSelect searchable={false} className="select" id={`${titleId}-status`} name="status" value={status} onChange={event => setStatus(event.target.value as Status)}>{statusOptions}</SearchableSelect></div></fieldset>
        <p className="field-help">Produtos inativos e suas categorias ficam indisponíveis para novos chamados. O histórico é preservado.</p>
        {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
        <div className="category-form-actions"><button className="button button-primary" type="submit" disabled={pending} aria-busy={pending}>{pending ? "Salvando..." : group ? "Salvar produto" : "Criar produto"}</button><button className="button button-secondary" type="button" onClick={close} disabled={pending}>Cancelar</button></div>
      </form>
    </div>
  </dialog>;
}

function SubcategoryChoices({ category, subcategories, selected, onChange }: { category: CatalogEntry; subcategories: CatalogEntry[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const [search, setSearch] = useState("");
  const prefix = useId();
  const visible = subcategories.filter(entry => entry.name.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")));
  const unselected = visible.filter(entry => entry.status === "ACTIVE" && !selected.includes(entry.id));
  const visibleIds = new Set(visible.map(entry => entry.id));
  return <fieldset className="product-subcategory-choices">
    <legend>Subcategorias de {category.name}</legend>
    <div className="field"><label htmlFor={`${prefix}-search`}>Buscar subcategorias em {category.name}</label><input className="input" id={`${prefix}-search`} value={search} onChange={event => setSearch(event.target.value)} placeholder="Nome da subcategoria" /></div>
    <SelectionActions scope={`subcategorias de ${category.name}`} filtered={Boolean(search.trim())} canSelect={unselected.length > 0} canClear={selected.some(id => visibleIds.has(id))} onSelect={() => onChange([...selected, ...unselected.map(entry => entry.id)])} onClear={() => onChange(selected.filter(id => !visibleIds.has(id)))} />
    <div className="category-parent-options">
      {visible.map(entry => <label className="category-parent-option" key={entry.id}>
        <input type="checkbox" checked={selected.includes(entry.id)} disabled={entry.status === "DISABLED" && !selected.includes(entry.id)} onChange={event => onChange(event.target.checked ? [...selected, entry.id] : selected.filter(id => id !== entry.id))} />
        <span>{entry.name}{entry.status === "DISABLED" ? " (inativa)" : ""}</span>
      </label>)}
      {!visible.length ? <p className="field-help">{subcategories.length ? "Nenhuma subcategoria encontrada para esta busca." : "Nenhuma subcategoria vinculada a esta categoria. Configure os vínculos na aba Subcategorias."}</p> : null}
    </div>
    <p className="field-help">{selected.length} selecionada(s). O detalhamento continua opcional na abertura do chamado.</p>
  </fieldset>;
}

function ProductClassificationDialog({ group, catalog, roots, links, catalogLinks, onClose }: { group: CategoryGroup; catalog: CatalogEntry[]; roots: ProductCategoryLink[]; links: CategoryParentLink[]; catalogLinks: CatalogCategoryLink[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const prefix = useId();
  const categories = catalog.filter(entry => catalogKind(entry) === "CATEGORY");
  const subcategories = catalog.filter(entry => catalogKind(entry) === "SUBCATEGORY");
  const [assignments, setAssignments] = useState<ProductClassification[]>(() => roots.filter(root => root.groupId === group.id).map(root => ({ categoryId: root.categoryId, subcategoryIds: links.filter(link => link.groupId === group.id && link.parentId === root.categoryId).map(link => link.categoryId) })));
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  const visible = categories.filter(entry => entry.name.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")));
  const unselected = visible.filter(entry => entry.status === "ACTIVE" && !assignments.some(assignment => assignment.categoryId === entry.id));
  const visibleIds = new Set(visible.map(entry => entry.id));
  const nestedCount = links.filter(link => link.groupId === group.id && subcategories.some(entry => entry.id === link.parentId)).length;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await saveProductClassificationAction(form);
        if (result.error) { setError(result.error); return; }
        toast.success("Classificação do produto atualizada.");
        dialog.current?.close();
      } catch { setError("Não foi possível salvar os vínculos. Suas escolhas foram mantidas para tentar novamente."); }
    });
  }

  return <dialog className="category-group-dialog category-group-dialog-wide" ref={dialog} aria-labelledby={`${prefix}-title`} onClose={event => { if (event.target === event.currentTarget) onClose(); }} onCancel={event => { if (pending) event.preventDefault(); }}>
    <div className="category-dialog-heading"><div><span className="category-product-label">Produto ou serviço</span><h2 id={`${prefix}-title`}>Classificação de {group.name}</h2><p>Escolha as categorias e as subcategorias que estarão disponíveis neste produto.</p></div><button className="button button-secondary category-icon-button" type="button" aria-label="Fechar gestão do produto" disabled={pending} onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button></div>
    <form className="category-dialog-body form-stack" onSubmit={submit}>
      <input type="hidden" name="groupId" value={group.id} /><input type="hidden" name="assignments" value={JSON.stringify(assignments)} />
      {group.status === "DISABLED" ? <p className="category-notice">Este produto está inativo. Sua classificação não aparece em novos chamados.</p> : null}
      <fieldset className="category-editor-fields form-stack" disabled={pending}>
        <div className="field"><label htmlFor={`${prefix}-search`}><Search size={14} aria-hidden="true" />Buscar categorias</label><input className="input" id={`${prefix}-search`} value={search} onChange={event => setSearch(event.target.value)} placeholder="Nome da categoria" /></div>
        <SelectionActions scope="categorias" filtered={Boolean(search.trim())} canSelect={unselected.length > 0} canClear={assignments.some(assignment => visibleIds.has(assignment.categoryId))} onSelect={() => setAssignments(current => [...current, ...unselected.map(entry => ({ categoryId: entry.id, subcategoryIds: [] }))])} onClear={() => setAssignments(current => current.filter(assignment => !visibleIds.has(assignment.categoryId)))} />
        <div className="product-classification-list">
          {visible.map(category => {
            const assignment = assignments.find(item => item.categoryId === category.id);
            return <section className={`product-classification-category${assignment ? " is-selected" : ""}`} key={category.id}>
              <label className="product-category-toggle"><input type="checkbox" checked={Boolean(assignment)} disabled={category.status === "DISABLED" && !assignment} onChange={event => setAssignments(current => event.target.checked ? [...current, { categoryId: category.id, subcategoryIds: [] }] : current.filter(item => item.categoryId !== category.id))} /><span><strong>{category.name}{category.status === "DISABLED" ? " (inativa)" : ""}</strong></span></label>
              {assignment ? <SubcategoryChoices category={category} subcategories={subcategories.filter(entry => catalogLinks.some(link => link.categoryId === category.id && link.subcategoryId === entry.id) || assignment.subcategoryIds.includes(entry.id))} selected={assignment.subcategoryIds} onChange={ids => setAssignments(current => current.map(item => item.categoryId === category.id ? { ...item, subcategoryIds: ids } : item))} /> : null}
            </section>;
          })}
          {!visible.length ? <p className="compact-empty">Nenhuma categoria encontrada para esta busca.</p> : null}
        </div>
      </fieldset>
      {nestedCount ? <p className="field-help">Os detalhamentos adicionais já existentes serão preservados enquanto suas categorias e subcategorias continuarem selecionadas.</p> : null}
      <p className="field-help" role="status">{assignments.length ? `${assignments.length} categoria(s) selecionada(s). Estes vínculos valem apenas neste produto.` : "Nenhuma categoria selecionada. O produto ficará indisponível para novos chamados."}</p>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <div className="category-form-actions"><button className="button button-primary" type="submit" disabled={pending} aria-busy={pending}>{pending ? "Salvando..." : "Salvar classificação"}</button><button className="button button-secondary" type="button" disabled={pending} onClick={() => dialog.current?.close()}>Cancelar</button></div>
    </form>
  </dialog>;
}

type ManagerView = { mode: "create" } | { mode: "edit" | "classification"; group: CategoryGroup };

export function CategoryGroupsManager({ groups, catalog, roots, links, catalogLinks, canManage }: { groups: CategoryGroup[]; catalog: CatalogEntry[]; roots: ProductCategoryLink[]; links: CategoryParentLink[]; catalogLinks: CatalogCategoryLink[]; canManage: boolean }) {
  const [view, setView] = useState<ManagerView | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => { if (!view) trigger.current?.focus(); }, [view]);
  const visible = useMemo(() => groups.filter(group => group.name.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")) && (!status || group.status === status)), [groups, search, status]);
  const activeGroup = view && view.mode !== "create" ? groups.find(group => group.id === view.group.id) ?? view.group : undefined;
  const categoriesReady = catalog.some(entry => catalogKind(entry) === "CATEGORY");
  const subcategoriesReady = catalog.some(entry => catalogKind(entry) === "SUBCATEGORY");
  const canConfigure = categoriesReady && subcategoriesReady;
  const close = () => { setView(null); };
  const open = (next: ManagerView, button: HTMLButtonElement) => { trigger.current = button; setView(next); };

  return <section className="panel category-groups-panel">
    <div className="panel-header"><div><h2><Package size={18} aria-hidden="true" />Produtos</h2><p className="field-help">Monte a classificação usando os cadastros de categorias e subcategorias.</p></div>{canManage ? <button className="button button-primary" type="button" onClick={event => open({ mode: "create" }, event.currentTarget)}><Plus size={16} aria-hidden="true" />Novo produto</button> : null}</div>
    {!canConfigure ? <div className="product-classification-prerequisites"><strong>Prepare os cadastros para gerenciar os produtos</strong><p>Crie pelo menos uma categoria e uma subcategoria nas abas correspondentes. Depois, selecione os vínculos em cada produto.</p><div className="category-row-actions">{!categoriesReady ? <Link className="button button-secondary" href="/admin/configuracoes?aba=categorias">Cadastrar categorias</Link> : null}{!subcategoriesReady ? <Link className="button button-secondary" href="/admin/configuracoes?aba=subcategorias">Cadastrar subcategorias</Link> : null}</div></div> : null}
    <div className="category-group-filters"><div className="field"><label htmlFor="category-group-search"><Search size={14} aria-hidden="true" />Buscar produtos</label><input className="input" id="category-group-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nome do produto ou serviço" /></div><div className="field"><label htmlFor="category-group-status">Status</label><SearchableSelect searchable={false} className="select" id="category-group-status" value={status} onChange={event => setStatus(event.target.value)}><option value="">Todos os status</option>{statusOptions}</SearchableSelect></div></div>
    <div className="category-groups-table-wrap"><table className="category-groups-table"><caption className="sr-only">Produtos cadastrados</caption><thead><tr><th scope="col">Produto ou serviço</th><th scope="col">Classificação</th><th scope="col">Status</th><th scope="col">Ações</th></tr></thead><tbody>
      {visible.map(group => <tr key={group.id}>
        <td><strong>{group.name}</strong></td><td data-label="Classificação"><span>{roots.filter(root => root.groupId === group.id).length} categoria(s)</span><small className="product-classification-count">{new Set(links.filter(link => link.groupId === group.id).map(link => link.categoryId)).size} subcategoria(s)</small></td>
        <td><span className={`status-badge status-${group.status === "ACTIVE" ? "RESOLVIDO" : "CANCELADO"}`}>{group.status === "ACTIVE" ? "Ativo" : "Inativo"}</span></td>
        <td>{canManage ? <div className="category-row-actions"><button className="button button-secondary" type="button" aria-label={`Editar produto ${group.name}`} onClick={event => open({ mode: "edit", group }, event.currentTarget)}><Pencil size={15} aria-hidden="true" />Editar produto</button><button className="button button-secondary" type="button" aria-label={`Gerenciar classificação de ${group.name}`} disabled={!canConfigure} onClick={event => open({ mode: "classification", group }, event.currentTarget)}><FolderTree size={15} aria-hidden="true" />Gerenciar classificação</button><DeleteRecordButton kind="category_group" label="produto" recordId={group.id} recordName={group.name} /></div> : <span className="muted">Somente consulta</span>}</td>
      </tr>)}
    </tbody></table></div>
    {!visible.length ? <p className="compact-empty">{groups.length ? "Nenhum produto encontrado para os filtros." : "Nenhum produto cadastrado."}</p> : null}
    <p className="category-group-count">{visible.length} de {groups.length} produtos</p>
    {canManage && view && view.mode !== "classification" ? <ProductDialog key={view.mode === "edit" ? view.group.id : "new"} group={activeGroup} onClose={close} onSaved={group => { if (view.mode === "create" && canConfigure) setView({ mode: "classification", group }); else close(); }} /> : null}
    {canManage && view?.mode === "classification" && activeGroup ? <ProductClassificationDialog key={activeGroup.id} group={activeGroup} catalog={catalog} roots={roots} links={links} catalogLinks={catalogLinks} onClose={close} /> : null}
  </section>;
}
