"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { assignTicketAction, changeStatusAction, type FormState } from "@/app/(workspace)/chamados/actions";
import { SubmitButton } from "@/components/submit-button";
import type { TicketStatus } from "@/server/tickets/workflow";
import { STATUS_LABELS } from "@/server/tickets/workflow";

type Option = { id: string; name: string };
type OperatorOption = Option & { teamId: string };

function useSuccessToast(state: FormState, message: string) {
  const previous = useRef(state);
  useEffect(() => {
    if (state !== previous.current && !state.error) toast.success(message);
    previous.current = state;
  }, [message, state]);
}

export function AssignmentForm({ ticketId, teamId: initialTeamId, assigneeId: initialAssigneeId, teams, operators }: { ticketId: string; teamId: string | null; assigneeId: string | null; teams: Option[]; operators: OperatorOption[] }) {
  const [state, action] = useActionState<FormState, FormData>(assignTicketAction, {});
  const [teamId, setTeamId] = useState(initialTeamId ?? "");
  const [assigneeId, setAssigneeId] = useState(initialAssigneeId ?? "");
  const availableOperators = [...new Map(operators.filter((operator) => !teamId || operator.teamId === teamId).map((operator) => [operator.id, operator])).values()];
  useSuccessToast(state, "Atribuição atualizada.");
  function changeTeam(nextTeamId: string) {
    setTeamId(nextTeamId);
    if (assigneeId && !operators.some((operator) => operator.id === assigneeId && (!nextTeamId || operator.teamId === nextTeamId))) setAssigneeId("");
  }
  return <form className="form-stack" action={action}><input type="hidden" name="ticketId" value={ticketId} /><div className="field"><label htmlFor="teamId">Equipe</label><SearchableSelect className="select" id="teamId" name="teamId" value={teamId} onChange={(event) => changeTeam(event.target.value)}><option value="">Não atribuída</option>{teams.map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}</SearchableSelect></div><div className="field"><label htmlFor="assigneeId">Operador</label><SearchableSelect className="select" id="assigneeId" name="assigneeId" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}><option value="">Não atribuído</option>{availableOperators.map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}</SearchableSelect></div>{state.error ? <div className="alert alert-error" role="alert">{state.error}</div> : null}<SubmitButton className="button button-secondary button-full" pendingText="Atualizando..."><Save size={15} />Atualizar atribuição</SubmitButton></form>;
}

export function StatusForm({ ticketId, transitions }: { ticketId: string; transitions: readonly TicketStatus[] }) {
  const [state, action] = useActionState<FormState, FormData>(changeStatusAction, {});
  const [status, setStatus] = useState<TicketStatus | "">("");
  useSuccessToast(state, "Status atualizado.");
  if (!transitions.length) return <p className="field-help">Este chamado não possui novas transições disponíveis.</p>;
  return <form className="form-stack" action={action}><input type="hidden" name="ticketId" value={ticketId} /><div className="field"><label htmlFor="status">Próximo status</label><SearchableSelect searchable={false} className="select" id="status" name="status" value={status} onChange={(event) => setStatus(event.target.value as TicketStatus)} required><option value="" disabled>Selecione</option>{transitions.map((item) => <option value={item} key={item}>{STATUS_LABELS[item]}</option>)}</SearchableSelect></div>{status === "RESOLVIDO" ? <div className="field"><label htmlFor="solution">Solução aplicada</label><textarea className="textarea" id="solution" name="solution" required placeholder="Descreva como a solicitação foi resolvida..." /></div> : null}{status === "PAUSADO" || status === "CANCELADO" ? <div className="field"><label htmlFor="reason">Motivo</label><textarea className="textarea" id="reason" name="reason" required style={{ minHeight: 80 }} /></div> : null}{state.error ? <div className="alert alert-error" role="alert">{state.error}</div> : null}<SubmitButton className="button button-primary button-full" pendingText="Atualizando...">Atualizar status</SubmitButton></form>;
}
