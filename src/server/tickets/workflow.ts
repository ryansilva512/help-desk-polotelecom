import type { TICKET_STATUSES } from "@/db/schema/tickets";

export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const STATUS_LABELS: Record<TicketStatus, string> = {
  NOVO: "Novo",
  AGUARDANDO_TRIAGEM: "Aguardando triagem",
  A_FAZER: "A fazer",
  EM_ATENDIMENTO: "Em atendimento",
  AGUARDANDO_CLIENTE: "Aguardando cliente",
  AGUARDANDO_TERCEIRO: "Aguardando terceiro",
  PAUSADO: "Pausado",
  AGENDADO: "Agendado",
  PENDENTE_APROVACAO: "Pendente de aprovação",
  RESOLVIDO: "Resolvido",
  ENCERRADO: "Encerrado",
  CANCELADO: "Cancelado",
};

export const ALLOWED_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  NOVO: ["AGUARDANDO_TRIAGEM", "A_FAZER", "EM_ATENDIMENTO", "CANCELADO"],
  AGUARDANDO_TRIAGEM: ["A_FAZER", "EM_ATENDIMENTO", "CANCELADO"],
  A_FAZER: ["EM_ATENDIMENTO", "AGENDADO", "CANCELADO"],
  EM_ATENDIMENTO: ["AGUARDANDO_CLIENTE", "AGUARDANDO_TERCEIRO", "PAUSADO", "PENDENTE_APROVACAO", "RESOLVIDO", "CANCELADO"],
  AGUARDANDO_CLIENTE: ["EM_ATENDIMENTO", "CANCELADO"],
  AGUARDANDO_TERCEIRO: ["EM_ATENDIMENTO", "CANCELADO"],
  PAUSADO: ["EM_ATENDIMENTO", "CANCELADO"],
  AGENDADO: ["A_FAZER", "EM_ATENDIMENTO", "CANCELADO"],
  PENDENTE_APROVACAO: ["EM_ATENDIMENTO", "RESOLVIDO", "CANCELADO"],
  RESOLVIDO: ["EM_ATENDIMENTO", "ENCERRADO"],
  ENCERRADO: [],
  CANCELADO: [],
};

export function assertTransition(current: TicketStatus, next: TicketStatus) {
  if (!ALLOWED_TRANSITIONS[current].includes(next)) {
    throw new Error(`Transição de “${STATUS_LABELS[current]}” para “${STATUS_LABELS[next]}” não permitida.`);
  }
}
