import { createHash } from "node:crypto";
import { z } from "zod";
import type { PostalAddress } from "@/db/schema/clients";

export const sourceRowSchema = z.object({ row: z.number().int().positive(), values: z.record(z.string(), z.string()) });
export type SourceRow = z.infer<typeof sourceRowSchema>;
export const workbookSchema = z.object({
  filename: z.string(), sha256: z.string().length(64),
  sheets: z.array(z.object({ name: z.string(), rows: z.array(sourceRowSchema) })),
});
export type ClientWorkbook = z.infer<typeof workbookSchema>;
const sourceSchema = z.object({ filename: z.string(), sha256: z.string() });
export const importedNotesSchema = z.object({
  kind: z.literal("client-spreadsheet"), version: z.literal(1), source: sourceSchema,
  previousNotes: z.string().optional(),
  observations: z.string().optional(),
  sections: z.array(z.object({ name: z.string(), rows: z.array(sourceRowSchema) })),
});
export type ImportedNotes = z.infer<typeof importedNotesSchema>;

export function normalizedName(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

export function cell(row: SourceRow, name: string) {
  const entry = Object.entries(row.values).find(([header]) => normalizedName(header) === normalizedName(name));
  const value = entry?.[1].trim() ?? "";
  return value === "-" ? "" : value;
}

export function firstEmail(value: string) {
  return value.split(/[;,\s]+/).map((part) => part.replace(/^mailto:/i, "").trim().toLowerCase()).find((part) => z.email().safeParse(part).success) ?? null;
}

export function firstPhone(value: string) {
  const candidate = value.match(/\+?\d[\d\s().-]{4,}\d/)?.[0].replace(/\D/g, "");
  return candidate && candidate.length >= 6 && candidate.length <= 20 ? candidate : null;
}

export function sourceAddress(row: SourceRow): PostalAddress {
  return Object.fromEntries(Object.entries({
    street: cell(row, "Endereço"), number: cell(row, "Número"), complement: cell(row, "Complemento"),
    district: cell(row, "Bairro"), city: cell(row, "Cidade"), state: cell(row, "Estado"), postalCode: cell(row, "CEP"),
  }).filter(([, value]) => value));
}

export function importId(organizationId: string, key: string) {
  const bytes = createHash("sha1").update(Buffer.from(organizationId.replaceAll("-", ""), "hex")).update(key).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function importedNotes(source: Pick<ClientWorkbook, "filename" | "sha256">, sections: ImportedNotes["sections"], previousNotes?: string | null) {
  const notes: ImportedNotes = { kind: "client-spreadsheet", version: 1, source: { filename: source.filename, sha256: source.sha256 }, sections, ...(previousNotes ? { previousNotes } : {}) };
  const text = JSON.stringify(notes);
  if (Buffer.byteLength(text, "utf8") > 65_535) throw new Error("As observações excedem o limite do banco; nenhum dado deve ser truncado.");
  return text;
}

export function parseImportedNotes(value: string | null) {
  if (!value) return null;
  try {
    const result = importedNotesSchema.safeParse(JSON.parse(value));
    return result.success ? result.data : null;
  } catch { return null; }
}

export function buildClientImport(workbook: ClientWorkbook, groupDocuments = true) {
  const sheet = (name: string) => {
    const found = workbook.sheets.find((item) => normalizedName(item.name) === normalizedName(name));
    if (!found) throw new Error(`Aba obrigatória ausente: ${name}`);
    return found.rows;
  };
  const information = sheet("Informações"), addresses = sheet("Endereços"), contacts = sheet("Contatos");
  const byName = new Map<string, { name: string; information: SourceRow[]; addresses: SourceRow[]; contacts: SourceRow[]; document: string }>();
  for (const row of information) {
    const name = cell(row, "Cliente"), key = normalizedName(name);
    if (!key) throw new Error(`Cliente sem nome na linha ${row.row}.`);
    const document = cell(row, "CNPJ / CPF").replace(/\D/g, "");
    if (document && ![11, 14].includes(document.length)) throw new Error(`Documento com tamanho inválido na linha ${row.row}.`);
    const existing = byName.get(key);
    if (existing && existing.document !== document) throw new Error(`Mesmo nome com documentos distintos na linha ${row.row}; é necessária revisão.`);
    if (existing) existing.information.push(row);
    else byName.set(key, { name, information: [row], addresses: [], contacts: [], document });
  }
  for (const [kind, rows] of [["addresses", addresses], ["contacts", contacts]] as const) {
    for (const row of rows) {
      const existing = byName.get(normalizedName(cell(row, "Cliente")));
      if (!existing) throw new Error(`Cliente sem cadastro de informações na linha ${row.row} de ${kind}.`);
      existing[kind].push(row);
    }
  }
  const groups = new Map<string, (typeof byName extends Map<string, infer V> ? V : never)[]>();
  for (const [name, record] of byName) {
    const key = record.document ? `document:${record.document}` : `name:${name}`;
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  const pendingGroups = [...groups.values()].filter((group) => group.length > 1);
  return {
    groups: [...groups.entries()].filter(([, group]) => groupDocuments || group.length === 1).map(([key, aliases]) => ({ key, aliases })),
    pendingGroups: groupDocuments ? 0 : pendingGroups.length,
    counts: { information: information.length, addresses: addresses.length, contacts: contacts.length, names: byName.size, sharedDocuments: pendingGroups.length },
  };
}
