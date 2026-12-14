import { describe, expect, it } from "vitest";
import { assertTransition } from "@/server/tickets/workflow";
import { formatTicketProtocol } from "@/server/tickets/protocol";

describe("workflow de chamados", () => {
  it("permite transições previstas", () => expect(() => assertTransition("NOVO", "EM_ATENDIMENTO")).not.toThrow());
  it("bloqueia transições que pulam o fluxo", () => expect(() => assertTransition("NOVO", "ENCERRADO")).toThrow(/não permitida/));
  it("formata protocolo humano sem alterar o identificador interno", () => expect(formatTicketProtocol(42)).toBe("#000042"));
});
