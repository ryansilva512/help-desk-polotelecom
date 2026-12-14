"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SearchableSelect } from "@/components/searchable-select";
import { readTicketDraft, type TicketDraft } from "@/lib/ticket-draft";
import { AlignLeft, Check, LoaderCircle, Send, SlidersHorizontal, Trash2, UserRound } from "lucide-react";
import { createTicketAction, type CreateTicketState } from "@/app/(workspace)/chamados/actions";
import { availableCategories, type CategoryChoice, type CategoryGroup } from "@/lib/ticket-categories";
import { TicketCategorySelector } from "@/components/ticket-category-selector";

type Option = { id: string; name: string };
type ContactOption = Option & { clientId: string };

export function NewTicketForm({ creationKey, draftKey, isModal = false, options, requesterOnly, canAssign = false }: { creationKey: string; draftKey?: string; isModal?: boolean; options: { clients: Option[]; contacts: ContactOption[]; categories: CategoryChoice[]; categoryGroups: CategoryGroup[]; types: Option[]; priorities: Option[]; teams: Option[]; operators: (Option & { teamId: string })[] }; requesterOnly: boolean; canAssign?: boolean }) {
  const [state, action, pending] = useActionState<CreateTicketState, FormData>(createTicketAction, {});
  const router = useRouter();
  const subjectInput = useRef<HTMLInputElement>(null);
  const errorSummary = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(!draftKey);
  const [draftNotice, setDraftNotice] = useState("");
  const [key, setKey] = useState(creationKey);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [typeId, setTypeId] = useState("");
  const [priorityId, setPriorityId] = useState("");
  const [clientId, setClientId] = useState(options.clients[0]?.id ?? "");
  const contacts = useMemo(() => options.contacts.filter((contact) => contact.clientId === clientId), [clientId, options.contacts]);
  const [contactId, setContactId] = useState(options.contacts.find((contact) => contact.clientId === clientId)?.id ?? "");
  const [groupId, setGroupId] = useState("");
  const [categoryPathIds, setCategoryPathIds] = useState<string[]>([]);
  const [teamId, setTeamId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const categories = useMemo(() => availableCategories(options.categoryGroups, options.categories), [options.categoryGroups, options.categories]);
  const groups = options.categoryGroups.filter(group => group.status === "ACTIVE" && categories.some(category => category.groupId === group.id));
  const selectedCategory = categories.find(category => (category.groupId ?? "ungrouped") === groupId && category.pathIds.length === categoryPathIds.length && category.pathIds.every((id, index) => id === categoryPathIds[index]));
  const operators = options.operators.filter(operator => operator.teamId === teamId);
  const canSubmit = Boolean(clientId && contactId && selectedCategory && options.types.length && options.priorities.length);
  useEffect(() => { if (state.error) errorSummary.current?.focus(); }, [state]);

  useEffect(() => {
    if (!draftKey) return;
    const draft = readTicketDraft(draftKey);
    const frame = requestAnimationFrame(() => {
      if (draft) {
        const validClient = options.clients.some(item => item.id === draft.clientId) ? draft.clientId! : options.clients[0]?.id ?? "";
        const validContact = options.contacts.some(item => item.id === draft.contactId && item.clientId === validClient) ? draft.contactId! : "";
        const validPath = categories.filter(item => (item.groupId ?? "ungrouped") === draft.groupId && item.pathIds.every((id, index) => id === draft.categoryPathIds?.[index])).sort((a, b) => b.pathIds.length - a.pathIds.length)[0];
        const validGroup = draft.groupId === "ungrouped" ? categories.some(item => !item.groupId) : groups.some(item => item.id === draft.groupId);
        const validTeam = options.teams.some(item => item.id === draft.teamId) ? draft.teamId! : "";
        setKey(draft.creationKey && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(draft.creationKey) ? draft.creationKey : creationKey);
        setSubject((draft.subject ?? "").slice(0, 255)); setDescription((draft.description ?? "").slice(0, 50000));
        setClientId(validClient); setContactId(validContact); setGroupId(validGroup ? draft.groupId! : ""); setCategoryPathIds(validPath?.pathIds ?? []);
        setTypeId(options.types.some(item => item.id === draft.typeId) ? draft.typeId! : "");
        setPriorityId(options.priorities.some(item => item.id === draft.priorityId) ? draft.priorityId! : "");
        setTeamId(validTeam); setAssigneeId(options.operators.some(item => item.id === draft.assigneeId && item.teamId === validTeam) ? draft.assigneeId! : "");
        setDraftNotice("Rascunho recuperado. Confira as seleções: vínculos indisponíveis foram limpos.");
      }
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
    // Restore once per mounted form; options are revalidated on every opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  useEffect(() => {
    if (!draftKey || !ready || state.ticketId) return;
    const draft: TicketDraft = { creationKey: key, subject, description, clientId, contactId, groupId, categoryPathIds, typeId, priorityId, teamId, assigneeId };
    try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* Keep the working form usable when browser storage is unavailable. */ }
  }, [draftKey, ready, state.ticketId, key, subject, description, clientId, contactId, groupId, categoryPathIds, typeId, priorityId, teamId, assigneeId]);

  useEffect(() => {
    if (!state.ticketId) return;
    if (draftKey) { try { sessionStorage.removeItem(draftKey); } catch {} }
    router.replace(`/chamados/${state.ticketId}`);
    router.refresh();
  }, [state.ticketId, draftKey, router]);

  function discardDraft() {
    setSubject(""); setDescription(""); setGroupId(""); setCategoryPathIds([]); setTypeId(""); setPriorityId(""); setTeamId(""); setAssigneeId("");
    setClientId(options.clients[0]?.id ?? ""); setContactId(options.contacts.find(item => item.clientId === options.clients[0]?.id)?.id ?? "");
    setKey(crypto.randomUUID()); setDraftNotice("Rascunho descartado. Você pode começar novamente.");
  }

  useEffect(() => { if (ready) subjectInput.current?.focus(); }, [ready]);

  function changeClient(nextClientId: string) {
    setClientId(nextClientId);
    setContactId(options.contacts.find((contact) => contact.clientId === nextClientId)?.id ?? "");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !canSubmit) return;
    const form = new FormData(event.currentTarget);
    startTransition(() => action(form));
  }

  return (
    <form className="panel form-panel ticket-create-form" onSubmit={submit} aria-busy={pending || Boolean(state.ticketId)}>
      <fieldset className="ticket-create-fields" disabled={!ready || pending || Boolean(state.ticketId)}>
      <legend className="sr-only">Dados do novo chamado</legend>
      <div className="ticket-create-frame">
      <div className="ticket-create-scroll">
      {draftNotice ? <p className="draft-notice" role="status">{draftNotice}</p> : null}
      <input type="hidden" name="creationKey" value={key} />
      <div className="ticket-create-layout">
      <div className="ticket-create-main">
      <section className="form-section">
        <div className="form-section-heading">
          <span className="ticket-form-icon"><UserRound size={17} aria-hidden="true" /></span><h2>Solicitante</h2>
        </div>
        <div className="form-grid">
          <div className="field"><label htmlFor="clientId">Cliente</label><SearchableSelect className="select" id="clientId" name="clientId" value={clientId} onChange={(event) => changeClient(event.target.value)} required disabled={requesterOnly || !options.clients.length}><option value="" disabled>Selecione um cliente</option>{options.clients.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</SearchableSelect>{requesterOnly ? <input type="hidden" name="clientId" value={clientId} /> : null}</div>
          <div className="field"><label htmlFor="requesterContactId">Contato solicitante</label><SearchableSelect className="select" id="requesterContactId" name="requesterContactId" required value={contactId} onChange={(event) => setContactId(event.target.value)} disabled={requesterOnly || !contacts.length}><option value="" disabled>{contacts.length ? "Selecione um contato" : "Nenhum contato disponível"}</option>{contacts.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</SearchableSelect>{requesterOnly ? <input type="hidden" name="requesterContactId" value={contactId} /> : null}</div>
        </div>
      </section>
      <section className="form-section">
        <div className="form-section-heading">
          <span className="ticket-form-icon"><AlignLeft size={17} aria-hidden="true" /></span><h2>Detalhes do chamado</h2>
        </div>
        <div className="form-grid">
          <div className="field field-span-2"><label htmlFor="subject">Assunto</label><input className="input" id="subject" ref={subjectInput} name="subject" aria-invalid={Boolean(state.fieldErrors?.subject)} aria-describedby={state.fieldErrors?.subject ? "subject-error" : undefined} value={subject} onChange={event => setSubject(event.target.value)} maxLength={255} minLength={3} placeholder="Resumo claro do problema ou solicitação" required />{state.fieldErrors?.subject ? <span id="subject-error" className="field-error">{state.fieldErrors.subject}</span> : null}</div>
          <div className="field field-span-2"><label htmlFor="description">Descrição</label><textarea className="textarea" id="description" name="description" aria-invalid={Boolean(state.fieldErrors?.description)} aria-describedby={state.fieldErrors?.description ? "description-error" : undefined} value={description} onChange={event => setDescription(event.target.value)} maxLength={50000} minLength={3} placeholder="Descreva o que aconteceu, o impacto e o resultado esperado..." required /><span className="field-help">Não inclua senhas ou dados sensíveis.</span>{state.fieldErrors?.description ? <span id="description-error" className="field-error">{state.fieldErrors.description}</span> : null}</div>
        </div>
      </section>
      </div>
      <section className="ticket-create-sidebar" aria-label="Classificação e atendimento">
          <TicketCategorySelector groups={groups} categories={categories} groupId={groupId} pathIds={selectedCategory?.pathIds ?? []} onGroupChange={id => { setGroupId(id); setCategoryPathIds([]); }} onPathChange={setCategoryPathIds} />
        <section className="form-section" aria-labelledby="ticket-routing-heading">
        <div className="form-section-heading">
          <span className="ticket-form-icon"><SlidersHorizontal size={17} aria-hidden="true" /></span><h2 id="ticket-routing-heading">Encaminhamento</h2>
        </div>
        <div className="form-grid">
          <div className="field"><label htmlFor="typeId">Tipo</label><SearchableSelect searchable={false} className="select" id="typeId" name="typeId" required value={typeId} onChange={event => setTypeId(event.target.value)}><option value="" disabled>Selecione</option>{options.types.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</SearchableSelect></div>
          <div className="field"><label htmlFor="priorityId">Prioridade</label><SearchableSelect searchable={false} className="select" id="priorityId" name="priorityId" required value={priorityId} onChange={event => setPriorityId(event.target.value)}><option value="" disabled>Selecione</option>{options.priorities.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</SearchableSelect></div>
          {!requesterOnly && canAssign ? <>
            <div className="field field-span-2">
              <label htmlFor="teamId">Equipe inicial <span className="muted">(opcional)</span></label>
              <SearchableSelect className="select" id="teamId" name="teamId" value={teamId} onChange={event => { setTeamId(event.target.value); setAssigneeId(""); }}>
                <option value="">Roteamento automático</option>
                {options.teams.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
              </SearchableSelect>
            </div>
            {teamId ? <div className="field field-span-2">
              <label htmlFor="assigneeId">Técnico responsável <span className="muted">(opcional)</span></label>
              <SearchableSelect className="select" id="assigneeId" name="assigneeId" value={assigneeId} onChange={event => setAssigneeId(event.target.value)} aria-describedby="assignee-help">
                <option value="">Sem técnico definido</option>
                {operators.map(operator => <option key={operator.id} value={operator.id}>{operator.name}</option>)}
              </SearchableSelect>
              <span className="field-help" id="assignee-help">{operators.length ? "Escolha um técnico ou deixe a atribuição para depois." : "Esta equipe ainda não tem operadores ativos. O chamado pode ser aberto sem técnico."}</span>
            </div> : null}
          </> : null}
        </div>
        </section>
      </section>
      </div>
      {!clientId || !contactId || !categories.length || !options.types.length || !options.priorities.length ? <div className="alert alert-error form-message" role="alert">{requesterOnly && !contactId ? "Seu usuário ainda não está associado a um contato autorizado. Solicite o vínculo a um administrador." : "Cadastre cliente, contato, produto com categoria ativa, tipo e prioridade antes de abrir o chamado."}</div> : null}
      {state.error ? <div ref={errorSummary} tabIndex={-1} className="alert alert-error form-message" role="alert">{state.error}</div> : null}
      </div>
      <div className="form-actions">
        <button className="button button-quiet" type="button" onClick={discardDraft}><Trash2 size={15} aria-hidden="true" />Descartar rascunho</button>
        {draftKey ? <span className="draft-save-hint"><Check size={14} aria-hidden="true" />Rascunho salvo nesta aba</span> : null}
        <button className="button button-secondary ticket-create-close" type="button" onClick={() => isModal ? router.back() : router.push("/chamados")}>Fechar</button>
        <button className="button button-primary" type="submit" disabled={!canSubmit || !ready || pending || Boolean(state.ticketId)} aria-busy={pending}>{pending ? <><LoaderCircle className="animate-spin" size={17} aria-hidden="true" />Abrindo chamado...</> : <><Send size={17} aria-hidden="true" />Abrir chamado</>}</button>
      </div>
      </div>
      </fieldset>
    </form>
  );
}
