import { describe, expect, it } from "vitest";
import { importedNotes, parseImportedNotes, type ImportedNotes } from "@/lib/client-import";
import { clientObservationsVersion, getClientObservations, setClientObservations } from "@/lib/client-observations";

const source = { filename: "clientes.xls", sha256: "a".repeat(64) };
const sections: ImportedNotes["sections"] = [{ name: "Informações", rows: [
  { row: 2, values: { Cliente: "Matriz", Observação: '<p>Primeira linha &amp; detalhes</p><p>Segunda<br>Terceira <a href="https://example.com">Portal</a></p>', Site: "https://example.com" } },
  { row: 3, values: { Cliente: "Filial", Observação: "<p>Orientação da filial</p>" } },
] }];

describe("observações do cliente", () => {
  it("oferece uma caixa vazia para novos cadastros e mantém texto comum literalmente", () => {
    expect(getClientObservations(null)).toBe("");
    expect(getClientObservations("Acesso <restrito> & orientações\nOutra linha")).toBe("Acesso <restrito> & orientações\nOutra linha");
    expect(setClientObservations(null, "Nova observação")).toBe("Nova observação");
  });

  it("reúne observações importadas sem tags, com linhas, links e identificação das unidades", () => {
    const text = getClientObservations(importedNotes(source, sections, "Anotação anterior"));
    expect(text).toBe("Anotação anterior\n\nMatriz\nPrimeira linha & detalhes\nSegunda\nTerceira Portal (https://example.com)\n\nFilial\nOrientação da filial");
  });

  it("salva e limpa o texto unificado sem apagar valores ou metadados da planilha", () => {
    const original = importedNotes(source, sections, "Anotação anterior");
    const changed = setClientObservations(original, "Observações atualizadas")!;
    expect(getClientObservations(changed)).toBe("Observações atualizadas");
    expect(parseImportedNotes(changed)).toMatchObject({ source, sections, previousNotes: "Anotação anterior" });
    const cleared = setClientObservations(changed, "")!;
    expect(getClientObservations(cleared)).toBe("");
    expect(parseImportedNotes(cleared)?.sections).toEqual(sections);
    expect(setClientObservations(original, getClientObservations(original))).toBe(original);
  });

  it("descarta scripts na leitura e mostra caracteres escapados como texto simples", () => {
    const notes = importedNotes(source, [{ name: "Informações", rows: [{ row: 2, values: { Observações: '<script>alert(1)</script><p>&lt;restrito&gt; &amp; &amp;lt;</p><img src=x onerror=alert(1)>' } }] }]);
    expect(getClientObservations(notes)).toBe("<restrito> & &lt;");
  });

  it("recusa excesso em bytes UTF-8 sem truncar dados e detecta versões diferentes", () => {
    expect(() => setClientObservations(null, "ç".repeat(40_000))).toThrow(/espaço disponível/);
    expect(() => setClientObservations(importedNotes(source, sections), "ç".repeat(32_000))).not.toThrow();
    expect(clientObservationsVersion("Texto anterior")).not.toBe(clientObservationsVersion("Texto novo"));
    expect(clientObservationsVersion(null)).toBe(clientObservationsVersion(""));
  });
});
