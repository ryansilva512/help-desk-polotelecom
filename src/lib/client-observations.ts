import { createHash } from "node:crypto";
import sanitizeHtml from "sanitize-html";
import { cell, normalizedName, parseImportedNotes } from "@/lib/client-import";
import { sanitizeRichHtml } from "@/lib/content";

export const isObservationField = (name: string) => ["observacao", "observacoes"].includes(normalizedName(name));
export class ClientObservationsError extends Error {}

function observationText(value: string) {
  const html = sanitizeRichHtml(value
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/(?:p|div|li|h[1-6]|tr|blockquote|pre)>/gi, "\n")
    .replace(/<li(?:\s[^>]*)?>/gi, "• "));
  const links = html.replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_match, href: string, label: string) => label === href ? label : `${label} (${href})`);
  // This returns plain text for a textarea, never HTML for insertion into the DOM.
  return sanitizeHtml(links, {
    allowedTags: [], allowedAttributes: {},
    textFilter: (text) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"),
  }).replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function getClientObservations(notes: string | null) {
  const imported = parseImportedNotes(notes);
  if (!imported) return notes ?? "";
  if (imported.observations !== undefined) return imported.observations;
  const entries = imported.sections.flatMap((section) => section.rows.flatMap((row) =>
    Object.entries(row.values).filter(([name, value]) => isObservationField(name) && value.trim() && value.trim() !== "-")
      .map(([, value]) => ({ client: cell(row, "Cliente"), text: observationText(value) })),
  )).filter(({ text }) => text);
  const observations = entries.map(({ client, text }) => entries.length > 1 && client ? `${client}\n${text}` : text);
  return [imported.previousNotes, ...observations].filter(Boolean).join("\n\n");
}

export function clientObservationsVersion(notes: string | null) {
  return createHash("sha256").update(notes ?? "").digest("hex");
}

export function setClientObservations(notes: string | null, observations: string) {
  if (observations === getClientObservations(notes)) return notes;
  const imported = parseImportedNotes(notes);
  const next = imported ? JSON.stringify({ ...imported, observations }) : observations.trim() ? observations : null;
  if (next && Buffer.byteLength(next, "utf8") > 65_535) {
    throw new ClientObservationsError("As observações excedem o espaço disponível neste cadastro. Reduza o texto antes de salvar.");
  }
  return next;
}
