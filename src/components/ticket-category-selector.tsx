"use client";

import { SearchableSelect } from "@/components/searchable-select";
import { FolderTree, GitBranch } from "lucide-react";
import type { CategoryChoice, CategoryGroup } from "@/lib/ticket-categories";

type Props = {
  groups: CategoryGroup[];
  categories: CategoryChoice[];
  groupId: string;
  pathIds: string[];
  onGroupChange: (id: string) => void;
  onPathChange: (ids: string[]) => void;
};

export function TicketCategorySelector({ groups, categories, groupId, pathIds, onGroupChange, onPathChange }: Props) {
  const nodes = categories.filter(category => (category.groupId ?? "ungrouped") === groupId);
  const selected = nodes.find(category => category.pathIds.length === pathIds.length && category.pathIds.every((id, index) => id === pathIds[index]));
  const branch = selected?.pathIds ?? [];
  const levels: { parentId: string | null; choices: CategoryChoice[] }[] = [];
  for (let depth = 0; depth <= branch.length; depth++) {
    const parentId = depth ? branch[depth - 1]! : null;
    const choices = nodes.filter(category => category.pathIds.length === depth + 1 && branch.slice(0, depth).every((id, index) => category.pathIds[index] === id));
    if (depth && !choices.length) break;
    levels.push({ parentId, choices });
  }
  const productName = groups.find(group => group.id === groupId)?.name ?? "Sem produto associado";

  return (
    <fieldset className="ticket-classification field-span-2">
      <legend className="sr-only">Classificação do chamado</legend>
      <div className="form-section-heading">
        <span className="ticket-form-icon"><FolderTree size={17} aria-hidden="true" /></span>
        <div><h2 aria-hidden="true">Classificação do chamado</h2><p>Produto, categoria e detalhamento.</p></div>
      </div>
      <input type="hidden" name="categoryId" value={selected?.id ?? ""} />
      <input type="hidden" name="categoryPathIds" value={JSON.stringify(selected?.pathIds ?? [])} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="categoryGroupId">Produto ou serviço</label>
          <SearchableSelect className="select" id="categoryGroupId" name="categoryGroupId" value={groupId} onChange={event => onGroupChange(event.target.value)} required>
            <option value="" disabled>Selecione o produto ou serviço</option>
            {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
            {categories.some(category => !category.groupId) ? <option value="ungrouped">Sem produto associado</option> : null}
          </SearchableSelect>
        </div>
        {levels.map(({ parentId, choices }, depth) => {
          const id = depth ? `category-detail-${depth}` : "categoryId";
          const choice = choices.find(category => category.id === branch[depth]);
          const label = depth === 0 ? "Categoria" : depth === 1 ? "Detalhamento (opcional)" : `Detalhamento adicional ${depth - 1} (opcional)`;
          return <div className="field" key={parentId ?? "root"}>
            <label htmlFor={id}>{label}</label>
            <SearchableSelect className="select" id={id} value={choice?.id ?? ""} required={depth === 0} disabled={!choices.length} onChange={event => onPathChange(event.target.value ? [...branch.slice(0, depth), event.target.value] : branch.slice(0, depth))}>
              <option value="" disabled={depth === 0}>{depth ? "Não sei detalhar / Manter categoria anterior" : !groupId ? "Escolha primeiro o produto" : choices.length ? "Selecione o problema ou solicitação" : "Nenhuma categoria disponível"}</option>
              {choices.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
            </SearchableSelect>
          </div>;
        })}
      </div>
      <p className="classification-summary" role="status">
        <GitBranch size={15} aria-hidden="true" />
        <span>{selected ? <><strong>Classificação:</strong> {productName} / {selected.path}</> : "Selecione um produto e uma categoria."}</span>
      </p>
    </fieldset>
  );
}
