import { fileTypeFromBuffer } from "file-type";

export const ALLOWED_ATTACHMENT_TYPES = new Map([
  ["application/pdf", ["pdf"]],
  ["image/jpeg", ["jpg", "jpeg"]],
  ["image/png", ["png"]],
  ["image/webp", ["webp"]],
  ["text/plain", ["txt", "log", "csv"]],
]);

const BLOCKED_EXTENSIONS = new Set([
  "bat", "cmd", "com", "dll", "exe", "html", "htm", "js", "jar", "msi", "ps1", "scr", "sh", "svg", "vbs", "zip",
]);

export function safeFileName(value: string) {
  const normalized = value.normalize("NFKC").replace(/[\\/:*?"<>|\u0000-\u001F]/g, "_").trim();
  return (normalized || "arquivo").slice(0, 255);
}

function extension(name: string) {
  const part = name.split(".").pop();
  return part && part !== name ? part.toLowerCase() : "";
}

function isPlainText(buffer: Buffer) {
  if (buffer.includes(0)) return false;
  const sample = buffer.subarray(0, Math.min(buffer.length, 16_384)).toString("utf8");
  return !sample.includes("�") && !/<\s*(?:html|script|svg|iframe|object)\b/i.test(sample);
}

export async function inspectAttachment(input: { name: string; declaredMime: string; buffer: Buffer }) {
  const ext = extension(input.name);
  if (!ext || BLOCKED_EXTENSIONS.has(ext)) throw new Error("Este tipo de arquivo não é permitido.");
  const detected = await fileTypeFromBuffer(input.buffer);
  const detectedMime = detected?.mime ?? (isPlainText(input.buffer) ? "text/plain" : undefined);
  if (!detectedMime) throw new Error("Não foi possível validar o tipo real do arquivo.");

  const extensions = ALLOWED_ATTACHMENT_TYPES.get(detectedMime);
  if (!extensions?.includes(ext)) throw new Error("A extensão não corresponde ao conteúdo ou não é permitida.");
  if (input.declaredMime && input.declaredMime !== "application/octet-stream" && input.declaredMime !== detectedMime) {
    throw new Error("O tipo declarado não corresponde ao conteúdo do arquivo.");
  }
  return { detectedMime, extension: ext };
}
