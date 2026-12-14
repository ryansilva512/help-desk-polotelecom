import { SearchableSelect } from "@/components/searchable-select";
import { BrandingSettings } from "@/components/branding-settings";
import { getOrganizationBranding } from "@/server/branding";
import Link from "next/link";
import { FolderTree, GitBranch, Layers3, Package, Palette, Zap } from "lucide-react";
import { createPriorityAction, createTypeAction, updatePriorityAction, updateTypeAction } from "@/app/(workspace)/admin/actions";
import { SubmitButton } from "@/components/submit-button";
import { DeleteRecordButton } from "@/components/delete-record-button";
import { PERMISSIONS } from "@/lib/permissions";
import { getCategorySettings } from "@/server/admin/categories";
import { CategoryGroupsManager } from "@/components/category-groups-manager";
import { ClassificationCatalogManager } from "@/components/classification-catalog-manager";
import { requireRequestContext } from "@/server/auth-context";
import "@/styles/category-groups.css";

const statusOptions = <><option value="ACTIVE">Ativo</option><option value="DISABLED">Desativado</option></>;

export default async function SettingsAdminPage({ searchParams }: { searchParams: Promise<{ aba?: string | string[] }> }) {
  const context = await requireRequestContext();
  const data = await getCategorySettings(context.organizationId);
  const { aba } = await searchParams;
  const activeTab = aba === "aparencia" || aba === "categorias" || aba === "subcategorias" || aba === "tipos" || aba === "prioridades" ? aba : "produtos";
  const canManage = context.permissions.has(PERMISSIONS.CATALOG_MANAGE);
  const branding = aba === "aparencia" ? await getOrganizationBranding(context) : null;
  const tabs = [
    { id: "produtos", label: "Produtos", icon: Package },
    { id: "categorias", label: "Categorias", icon: FolderTree },
    { id: "subcategorias", label: "Subcategorias", icon: GitBranch },
    { id: "tipos", label: "Tipos de chamado", icon: Layers3 },
    { id: "prioridades", label: "Prioridades", icon: Zap },
    { id: "aparencia", label: "Aparência", icon: Palette },
  ];
  const usageGroups = new Map<string, Set<string>>();
  for (const link of [...data.roots, ...data.links]) {
    const products = usageGroups.get(link.categoryId) ?? new Set<string>();
    products.add(link.groupId); usageGroups.set(link.categoryId, products);
  }
  const usage = Object.fromEntries([...usageGroups].map(([id, products]) => [id, products.size]));
  return (
    <>
      <div className="page-heading"><div><h1>Configurações</h1><p>Defina e mantenha a classificação usada nos chamados.</p></div></div>
      <nav className="settings-tabs" aria-label="Seções de configurações">
        {tabs.map(({ id, label, icon: Icon }) => <Link key={id} href={`/admin/configuracoes?aba=${id}`} aria-current={activeTab === id ? "page" : undefined}><Icon size={17} aria-hidden="true" />{label}</Link>)}
      </nav>
      {activeTab === "aparencia" && branding ? <BrandingSettings initial={branding} /> : null}
      {activeTab === "produtos" ? <CategoryGroupsManager groups={data.groups} catalog={data.catalog} roots={data.roots} links={data.links} catalogLinks={data.catalogLinks} canManage={canManage} /> : null}
      {activeTab === "categorias" || activeTab === "subcategorias" ? <ClassificationCatalogManager key={activeTab} kind={activeTab === "categorias" ? "CATEGORY" : "SUBCATEGORY"} entries={data.catalog} teams={data.teams} usage={usage} catalogLinks={data.catalogLinks} canManage={canManage} /> : null}
      <div className="settings-catalog-content">
        {activeTab === "tipos" ?
        <section className="panel">
          <div className="panel-header"><div><h2><Layers3 size={16} aria-hidden="true" /> Tipos de chamado</h2><p className="field-help">Defina a natureza do atendimento, independentemente do produto ou categoria.</p></div></div>
          <div className="panel-body admin-list">
            {!data.types.length ? <p className="compact-empty">Nenhum tipo de chamado cadastrado.</p> : null}
            <fieldset className="settings-catalog-fields" disabled={!canManage}>
            {data.types.map((item) => <details className="admin-record" key={item.id}><summary><span><strong>{item.name}</strong><small>{item.status === "ACTIVE" ? "Ativo" : "Desativado"}</small></span></summary><div className="admin-editor"><form className="form-stack" action={updateTypeAction}><input type="hidden" name="id" value={item.id} /><div className="field"><label htmlFor={`type-${item.id}`}>Nome</label><input className="input" id={`type-${item.id}`} name="name" defaultValue={item.name} required /></div><div className="field"><label htmlFor={`type-status-${item.id}`}>Status</label><SearchableSelect searchable={false} className="select" id={`type-status-${item.id}`} name="status" defaultValue={item.status}>{statusOptions}</SearchableSelect></div><SubmitButton className="button button-secondary">Salvar</SubmitButton></form>{context.permissions.has(PERMISSIONS.CATALOG_MANAGE) ? <div className="admin-delete-action"><DeleteRecordButton kind="type" recordId={item.id} recordName={item.name} /></div> : null}</div></details>)}
            <form className="form-stack create-block" action={createTypeAction}><div className="field"><label htmlFor="typeName">Novo tipo</label><input className="input" id="typeName" name="name" required /></div><SubmitButton className="button button-secondary button-full">Adicionar tipo</SubmitButton></form>
            </fieldset>
            {!canManage ? <p className="field-help">Somente consulta. Você não tem permissão para alterar o catálogo.</p> : null}
          </div>
        </section> : null}
        {activeTab === "prioridades" ?
        <section className="panel">
          <div className="panel-header"><div><h2><Zap size={16} aria-hidden="true" /> Prioridades</h2><p className="field-help">Mantenha os níveis de prioridade disponíveis para os chamados.</p></div></div>
          <div className="panel-body admin-list">
            {!data.priorities.length ? <p className="compact-empty">Nenhuma prioridade cadastrada.</p> : null}
            <fieldset className="settings-catalog-fields" disabled={!canManage}>
            {data.priorities.map((item) => <details className="admin-record" key={item.id}><summary><span className="record-title"><span className="color-dot" style={{ background: item.color }} /><span><strong>{item.name}</strong><small>{item.status === "ACTIVE" ? "Ativa" : "Desativada"}</small></span></span></summary><div className="admin-editor"><form className="form-stack" action={updatePriorityAction}><input type="hidden" name="id" value={item.id} /><div className="field"><label htmlFor={`priority-${item.id}`}>Nome</label><input className="input" id={`priority-${item.id}`} name="name" defaultValue={item.name} required /></div><div className="form-grid compact-grid"><div className="field"><label htmlFor={`priority-color-${item.id}`}>Cor</label><input className="input" id={`priority-color-${item.id}`} name="color" type="color" defaultValue={item.color} /></div><div className="field"><label htmlFor={`priority-status-${item.id}`}>Status</label><SearchableSelect searchable={false} className="select" id={`priority-status-${item.id}`} name="status" defaultValue={item.status}>{statusOptions}</SearchableSelect></div></div><SubmitButton className="button button-secondary">Salvar</SubmitButton></form>{context.permissions.has(PERMISSIONS.CATALOG_MANAGE) ? <div className="admin-delete-action"><DeleteRecordButton kind="priority" recordId={item.id} recordName={item.name} /></div> : null}</div></details>)}
            <form className="form-stack create-block" action={createPriorityAction}><div className="field"><label htmlFor="priorityName">Nova prioridade</label><input className="input" id="priorityName" name="name" required /></div><div className="field"><label htmlFor="color">Cor</label><input className="input" id="color" name="color" type="color" defaultValue="#175CD3" /></div><SubmitButton className="button button-secondary button-full">Adicionar prioridade</SubmitButton></form>
            </fieldset>
            {!canManage ? <p className="field-help">Somente consulta. Você não tem permissão para alterar o catálogo.</p> : null}
          </div>
        </section> : null}
      </div>
    </>
  );
}
