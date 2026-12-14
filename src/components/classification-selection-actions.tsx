"use client";

export function SelectionActions({ scope, filtered, canSelect, canClear, onSelect, onClear }: { scope: string; filtered: boolean; canSelect: boolean; canClear: boolean; onSelect: () => void; onClear: () => void }) {
  return <div className="classification-selection-actions" role="group" aria-label={`Seleção de ${scope}`}>
    <button className="button button-secondary" type="button" disabled={!canSelect} onClick={onSelect} aria-label={`Selecionar todas as ${scope}${filtered ? " exibidas" : ""}`}>Selecionar todas</button>
    <button className="button button-secondary" type="button" disabled={!canClear} onClick={onClear} aria-label={`Desmarcar todas as ${scope}${filtered ? " exibidas" : ""}`}>Desmarcar todas</button>
    {filtered ? <span className="field-help">Apenas os resultados da busca.</span> : null}
  </div>;
}
