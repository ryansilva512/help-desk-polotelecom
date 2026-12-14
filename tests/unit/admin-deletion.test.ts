import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { users, sessions, verifications } from "@/db/schema/auth";
import { organizationMembers } from "@/db/schema/organizations";
import { DELETION_KINDS, DELETION_RULES } from "@/lib/admin-deletion";

const mock = vi.hoisted(() => ({ authorize: vi.fn(), transaction: vi.fn(), select: vi.fn(), read: vi.fn(), remove: vi.fn(), removeWhere: vi.fn(), update: vi.fn(), updateWhere: vi.fn(), audit: vi.fn() }));
vi.mock("@/db", () => ({ db: { transaction: mock.transaction } }));
vi.mock("@/server/auth-context", () => ({ requireRequestContext: mock.authorize }));
vi.mock("@/server/audit", () => ({ writeAuditLog: mock.audit }));

import { deleteAdminRecord } from "@/server/admin/delete-record";

const organizationId = "00000000-0000-4000-8000-000000000001";
const memberId = "00000000-0000-4000-8000-000000000002";
const id = "00000000-0000-4000-8000-000000000003";
const userId = "00000000-0000-4000-8000-000000000004";
const dialect = new MySqlDialect();
const request = (kind = "client") => ({ kind, id, confirmation: "APAGAR" });

beforeEach(() => {
  vi.resetAllMocks();
  mock.authorize.mockResolvedValue({ organizationId, memberId });
  mock.read.mockResolvedValue([{ name: "Cadastro de teste" }]);
  mock.select.mockImplementation(() => ({ from: () => ({ where: (scope: unknown) => ({
    limit: () => ({ for: () => mock.read(scope), then: (resolve: (value: unknown) => void) => mock.read(scope).then(resolve) }),
    for: () => mock.read(scope),
  }) }) }));
  mock.remove.mockReturnValue({ where: mock.removeWhere });
  mock.update.mockReturnValue({ set: () => ({ where: mock.updateWhere }) });
  mock.transaction.mockImplementation(async (callback) => callback({ select: mock.select, delete: mock.remove, update: mock.update }));
});

describe("exclusão administrativa", () => {
  it("rejeita falta de confirmação, tipos desconhecidos e IDs inválidos antes de alterar o banco", async () => {
    await expect(deleteAdminRecord({ ...request(), confirmation: "" })).rejects.toThrow();
    await expect(deleteAdminRecord(request("organization"))).rejects.toThrow();
    await expect(deleteAdminRecord({ ...request(), id: "inválido" })).rejects.toThrow();
    expect(mock.transaction).not.toHaveBeenCalled();
  });

  it.each(DELETION_KINDS)("exige a permissão correspondente a %s", async (kind) => {
    mock.authorize.mockRejectedValue(new Error("Sem permissão"));
    await expect(deleteAdminRecord(request(kind))).rejects.toThrow("Sem permissão");
    expect(mock.authorize).toHaveBeenCalledWith([DELETION_RULES[kind].permission]);
    expect(mock.transaction).not.toHaveBeenCalled();
  });

  it.each(DELETION_KINDS.filter(kind => kind !== "user"))("limita leitura e exclusão de %s à organização ativa e mantém auditoria", async (kind) => {
    await deleteAdminRecord(request(kind));
    expect(dialect.sqlToQuery(mock.read.mock.calls[0]![0]).params).toEqual([organizationId, id]);
    expect(dialect.sqlToQuery(mock.removeWhere.mock.calls[0]![0]).params).toEqual([organizationId, id]);
    expect(mock.audit.mock.calls[0]![1]).toMatchObject({ organizationId, actorMemberId: memberId, entityId: id, previousValue: { name: "Cadastro de teste" } });
  });

  it("não apaga um registro ausente ou de outra organização", async () => {
    mock.read.mockResolvedValue([]);
    await expect(deleteAdminRecord(request())).rejects.toThrow(/não encontrado nesta organização/);
    expect(mock.remove).not.toHaveBeenCalled();
    expect(mock.audit).not.toHaveBeenCalled();
  });

  it.each(DELETION_KINDS)("explica vínculos que impedem apagar %s sem ocultar outros erros", async (kind) => {
    mock.transaction.mockRejectedValue({ cause: { errno: 1451 } });
    await expect(deleteAdminRecord(request(kind))).rejects.toThrow(DELETION_RULES[kind].blocked);
    const unexpected = new Error("Falha inesperada");
    mock.transaction.mockRejectedValue(unexpected);
    await expect(deleteAdminRecord(request(kind))).rejects.toBe(unexpected);
  });

  it("impede apagar o próprio usuário", async () => {
    await expect(deleteAdminRecord({ ...request("user"), id: memberId })).rejects.toThrow(/próprio acesso/);
    expect(mock.transaction).not.toHaveBeenCalled();
  });

  it("mantém a proteção da própria conta quando o UUID usa letras maiúsculas", async () => {
    const ownId = "abcdefab-1234-4234-8234-abcdefabcdef";
    mock.authorize.mockResolvedValue({ organizationId, memberId: ownId });
    await expect(deleteAdminRecord({ ...request("user"), id: ownId.toUpperCase() })).rejects.toThrow(/próprio acesso/);
    expect(mock.transaction).not.toHaveBeenCalled();
  });

  it("apaga a identidade e seus tokens somente quando não há outra organização", async () => {
    mock.read.mockResolvedValueOnce([{ userId }]).mockResolvedValueOnce([{ id: userId, name: "Usuário de teste" }]).mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([]);
    await deleteAdminRecord(request("user"));
    expect(mock.remove.mock.calls.map(([table]) => table)).toEqual([organizationMembers, verifications, users]);
    expect(dialect.sqlToQuery(mock.removeWhere.mock.calls[0]![0]).params).toEqual([organizationId, id]);
    expect(dialect.sqlToQuery(mock.removeWhere.mock.calls[2]![0]).params).toEqual([userId]);
    expect(mock.audit.mock.calls[0]![1]).toMatchObject({ entityId: id, newValue: { identityDeleted: true } });
  });

  it("preserva a identidade, as credenciais e os outros acessos de um usuário compartilhado", async () => {
    mock.read.mockResolvedValueOnce([{ userId }]).mockResolvedValueOnce([{ id: userId, name: "Usuário compartilhado" }]).mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([{ id: "outro-vínculo" }]);
    await deleteAdminRecord(request("user"));
    expect(mock.remove.mock.calls.map(([table]) => table)).toEqual([organizationMembers]);
    expect(mock.update).toHaveBeenCalledWith(sessions);
    expect(dialect.sqlToQuery(mock.updateWhere.mock.calls[0]![0]).params).toEqual([userId, organizationId]);
    expect(mock.audit.mock.calls[0]![1]).toMatchObject({ newValue: { identityDeleted: false } });
  });

  it("propaga falhas na auditoria para que toda a transação seja revertida", async () => {
    mock.audit.mockRejectedValue(new Error("Auditoria indisponível"));
    await expect(deleteAdminRecord(request())).rejects.toThrow("Auditoria indisponível");
  });
});
