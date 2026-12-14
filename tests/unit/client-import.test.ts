import { describe, expect, it } from "vitest";
import { buildClientImport, firstEmail, firstPhone, importedNotes, importId, parseImportedNotes, sourceAddress, type ClientWorkbook, type SourceRow } from "@/lib/client-import";

const row = (values: Record<string, string>, number = 2): SourceRow => ({ row: number, values });
const source = { filename: "clientes.xls", sha256: "a".repeat(64) };
const workbook = (information: SourceRow[], addresses: SourceRow[] = [], contacts: SourceRow[] = []): ClientWorkbook => ({
  ...source, sheets: [{ name: "Informações", rows: information }, { name: "Endereços", rows: addresses }, { name: "Contatos", rows: contacts }],
});

describe("importação de clientes", () => {
  it("vincula as três abas ignorando espaços e acentos e preserva cada linha original", () => {
    const input = workbook([row({ Cliente: "  Empresa Árvore ", "CNPJ / CPF": "01.234.567/0001-89" })], [row({ Cliente: "Empresa Arvore", CEP: "01234000", Número: "0" })], [row({ Cliente: "EMPRESA ÁRVORE", Email: "a@example.com" })]);
    const plan = buildClientImport(input);
    expect(plan.counts).toEqual({ information: 1, addresses: 1, contacts: 1, names: 1, sharedDocuments: 0 });
    expect(plan.groups[0]?.aliases[0]?.addresses).toEqual(input.sheets[1]?.rows);
    expect(sourceAddress(input.sheets[1]!.rows[0]!)).toEqual({ postalCode: "01234000", number: "0" });
  });

  it("mantém nomes distintos do mesmo documento como unidades e permite revisão pendente", () => {
    const input = workbook([row({ Cliente: "Matriz", "CNPJ / CPF": "01234567000189" }), row({ Cliente: "Filial", "CNPJ / CPF": "01234567000189" }, 3)]);
    expect(buildClientImport(input).groups[0]?.aliases).toHaveLength(2);
    expect(buildClientImport(input, false)).toMatchObject({ groups: [], pendingGroups: 1 });
  });

  it("interrompe nomes ambíguos e contatos sem cliente em vez de descartar dados", () => {
    expect(() => buildClientImport(workbook([row({ Cliente: "Empresa", "CNPJ / CPF": "01234567000189" }), row({ Cliente: "Empresa", "CNPJ / CPF": "01234567000260" }, 3)]))).toThrow(/documentos distintos/);
    expect(() => buildClientImport(workbook([], [], [row({ Cliente: "Sem cadastro" })]))).toThrow(/sem cadastro/);
  });

  it("não junta vários telefones nem envia e-mails inválidos aos campos de cadastro", () => {
    expect(firstPhone("(92) 99999-1234 / (92) 3333-0000")).toBe("92999991234");
    expect(firstPhone("não informado")).toBeNull();
    expect(firstEmail("inválido; FINANCEIRO@example.com; outro@example.com")).toBe("financeiro@example.com");
  });

  it("preserva todas as colunas e o HTML original nas observações sem embutir o workbook", () => {
    const records = [row({ Cliente: "Empresa", Observação: "<p>Informação original & endereço</p>", Site: "https://example.com", Campo: "-" })];
    const notes = importedNotes(workbook(records), [{ name: "Informações", rows: records }]);
    expect(parseImportedNotes(notes)?.sections[0]?.rows).toEqual(records);
    expect(JSON.parse(notes).source).toEqual(source);
    expect(() => importedNotes(source, [{ name: "Informações", rows: [row({ Observação: "ç".repeat(40_000) })] }])).toThrow(/limite/);
  });

  it("gera identificadores estáveis e separados por organização para reimportar sem duplicação", () => {
    const organization = "00000000-0000-4000-8000-000000000001";
    expect(importId(organization, "client:1")).toBe(importId(organization, "client:1"));
    expect(importId(organization, "client:1")).not.toBe(importId("00000000-0000-4000-8000-000000000002", "client:1"));
  });
});
