import { describe, expect, it } from "vitest";
import { inspectAttachment, safeFileName } from "@/server/attachments/policy";

describe("política de anexos", () => {
  it("aceita texto simples seguro", async () => {
    await expect(inspectAttachment({ name: "evidencia.log", declaredMime: "text/plain", buffer: Buffer.from("ping 10.0.0.1\nlatencia=20ms") })).resolves.toMatchObject({ detectedMime: "text/plain" });
  });

  it("rejeita extensões compactadas e conteúdo HTML", async () => {
    await expect(inspectAttachment({ name: "arquivo.zip", declaredMime: "application/zip", buffer: Buffer.from("PK") })).rejects.toThrow(/não é permitido/);
    await expect(inspectAttachment({ name: "pagina.txt", declaredMime: "text/plain", buffer: Buffer.from("<script>alert(1)</script>") })).rejects.toThrow();
  });

  it("neutraliza separadores e caracteres de controle no nome", () => {
    expect(safeFileName("../../relatório\u0000.pdf")).toBe(".._.._relatório_.pdf");
  });
});
