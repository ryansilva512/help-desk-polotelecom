import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { clientObservationsVersion, getClientObservations } from "@/lib/client-observations";
import { importedNotes, parseImportedNotes } from "@/lib/client-import";
import { PERMISSIONS } from "@/lib/permissions";

const mock = vi.hoisted(() => ({
  authorize: vi.fn(), transaction: vi.fn(), read: vi.fn(), readWhere: vi.fn(), write: vi.fn(), writeWhere: vi.fn(), audit: vi.fn(),
}));
vi.mock("@/db", () => ({ db: { transaction: mock.transaction } }));
vi.mock("@/server/auth-context", () => ({ requireRequestContext: mock.authorize }));
vi.mock("@/server/audit", () => ({ writeAuditLog: mock.audit }));

import { updateClientObservations } from "@/server/admin/catalog";

const organizationId = "00000000-0000-4000-8000-000000000001";
const clientId = "00000000-0000-4000-8000-000000000002";
const memberId = "00000000-0000-4000-8000-000000000003";
const dialect = new MySqlDialect();

beforeEach(() => {
  vi.resetAllMocks();
  mock.authorize.mockResolvedValue({ organizationId, memberId });
  mock.read.mockResolvedValue([{ notes: null }]);
  mock.readWhere.mockReturnValue({ for: mock.read });
  mock.write.mockReturnValue({ where: mock.writeWhere });
  mock.transaction.mockImplementation(async (callback) => callback({
    select: () => ({ from: () => ({ where: mock.readWhere }) }),
    update: () => ({ set: mock.write }),
  }));
});

describe("salvamento de observações", () => {
  it("exige permissão antes de consultar ou alterar dados", async () => {
    mock.authorize.mockRejectedValue(new Error("Sem permissão"));
    await expect(updateClientObservations({ id: clientId, observations: "Texto", version: clientObservationsVersion(null) })).rejects.toThrow("Sem permissão");
    expect(mock.authorize).toHaveBeenCalledWith([PERMISSIONS.CLIENTS_MANAGE]);
    expect(mock.transaction).not.toHaveBeenCalled();
  });

  it("grava no cliente da organização atual e audita sem copiar observações para o log", async () => {
    const result = await updateClientObservations({ id: clientId, observations: "Observações do cliente", version: clientObservationsVersion(null) });
    expect(mock.write).toHaveBeenCalledWith({ notes: "Observações do cliente" });
    expect(mock.read).toHaveBeenCalledWith("update");
    expect(dialect.sqlToQuery(mock.readWhere.mock.calls[0]![0]).params).toEqual([organizationId, clientId]);
    expect(dialect.sqlToQuery(mock.writeWhere.mock.calls[0]![0]).params).toEqual([organizationId, clientId]);
    expect(mock.audit.mock.calls[0]![1]).toEqual({ organizationId, actorMemberId: memberId, action: "CLIENT_OBSERVATIONS_UPDATED", entityType: "client", entityId: clientId });
    expect(result.version).toBe(clientObservationsVersion("Observações do cliente"));
  });

  it("não sobrescreve alterações de outra aba nem um cliente fora da organização", async () => {
    mock.read.mockResolvedValueOnce([{ notes: "Outra aba alterou" }]);
    await expect(updateClientObservations({ id: clientId, observations: "Texto antigo", version: clientObservationsVersion(null) })).rejects.toThrow(/outra aba/);
    mock.read.mockResolvedValueOnce([]);
    await expect(updateClientObservations({ id: clientId, observations: "Texto", version: clientObservationsVersion(null) })).rejects.toThrow(/não encontrado/);
    expect(mock.write).not.toHaveBeenCalled();
    expect(mock.audit).not.toHaveBeenCalled();
  });

  it("preserva a planilha importada ao salvar e evita novas escritas quando nada mudou", async () => {
    const sections = [{ name: "Informações", rows: [{ row: 2, values: { Cliente: "Empresa", Observação: "<p>Original</p>", Site: "https://example.com" } }] }];
    const notes = importedNotes({ filename: "clientes.xls", sha256: "a".repeat(64) }, sections);
    mock.read.mockResolvedValueOnce([{ notes }]);
    await updateClientObservations({ id: clientId, observations: "Texto novo", version: clientObservationsVersion(notes) });
    const saved = mock.write.mock.calls[0]![0].notes;
    expect(parseImportedNotes(saved)?.sections).toEqual(sections);
    expect(getClientObservations(saved)).toBe("Texto novo");
    mock.write.mockClear();
    mock.audit.mockClear();
    mock.read.mockResolvedValueOnce([{ notes: saved }]);
    await updateClientObservations({ id: clientId, observations: "Texto novo", version: clientObservationsVersion(saved) });
    expect(mock.write).not.toHaveBeenCalled();
    expect(mock.audit).not.toHaveBeenCalled();
  });
});
