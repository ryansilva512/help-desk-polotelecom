import { Headphones, Users } from "lucide-react";
import { createTeamAction, setTeamStatusAction, updateTeamAction } from "@/app/(workspace)/admin/actions";
import { SubmitButton } from "@/components/submit-button";
import { DeleteRecordButton } from "@/components/delete-record-button";
import { PERMISSIONS } from "@/lib/permissions";
import { getAdminData } from "@/server/admin/catalog";
import { requireRequestContext } from "@/server/auth-context";

export default async function TeamsAdminPage() {
  const context = await requireRequestContext();
  const data = await getAdminData(context.organizationId);
  const userByMemberId = new Map(data.users.map((user) => [user.memberId, user.name]));
  return (
    <>
      <div className="page-heading"><div><h1>Equipes e operadores</h1><p>Organize a distribuição do atendimento técnico.</p></div></div>
      <div className="dashboard-grid admin-layout">
        <section className="panel">
          <div className="panel-header"><h2>Equipes</h2><span className="muted admin-count">{data.teams.length} equipes</span></div>
          <div className="panel-body admin-list">
            {data.teams.length === 0 ? <div className="compact-empty">Nenhuma equipe cadastrada.</div> : null}
            {data.teams.map((team) => {
              const memberNames = data.teamMembers.filter(({ teamId }) => teamId === team.id).map(({ memberId }) => userByMemberId.get(memberId)).filter(Boolean);
              return (
                <details className="admin-record" key={team.id}>
                  <summary>
                    <span className="record-title"><span className="quick-action-icon"><Headphones size={17} /></span><span><strong>{team.name}</strong><small>{memberNames.length ? `${memberNames.length} operador(es): ${memberNames.join(", ")}` : "Sem operadores vinculados"}</small></span></span>
                    <span className={`status-badge status-${team.status === "ACTIVE" ? "RESOLVIDO" : "CANCELADO"}`}>{team.status === "ACTIVE" ? "Ativa" : "Desativada"}</span>
                  </summary>
                  <div className="admin-editor">
                    <form className="form-stack" action={updateTeamAction}>
                      <input type="hidden" name="id" value={team.id} />
                      <div className="field"><label htmlFor={`team-name-${team.id}`}>Nome</label><input className="input" id={`team-name-${team.id}`} name="name" defaultValue={team.name} required /></div>
                      <div className="field"><label htmlFor={`team-description-${team.id}`}>Descrição</label><textarea className="textarea" id={`team-description-${team.id}`} name="description" defaultValue={team.description ?? ""} /></div>
                      <SubmitButton className="button button-secondary" pendingText="Salvando...">Salvar alterações</SubmitButton>
                    </form>
                    <div className="admin-record-actions"><form action={setTeamStatusAction}>
                      <input type="hidden" name="id" value={team.id} /><input type="hidden" name="status" value={team.status === "ACTIVE" ? "DISABLED" : "ACTIVE"} />
                      <SubmitButton className={team.status === "ACTIVE" ? "button button-danger" : "button button-secondary"} pendingText="Atualizando...">{team.status === "ACTIVE" ? "Desativar equipe" : "Reativar equipe"}</SubmitButton>
                    </form>{context.permissions.has(PERMISSIONS.TEAMS_MANAGE) ? <DeleteRecordButton kind="team" recordId={team.id} recordName={team.name} /> : null}</div>
                  </div>
                </details>
              );
            })}
          </div>
        </section>
        <aside className="panel">
          <div className="panel-header"><h2><Users size={16} /> Nova equipe</h2></div>
          <form className="panel-body form-stack" action={createTeamAction}>
            <div className="field"><label htmlFor="name">Nome</label><input className="input" id="name" name="name" required /></div>
            <div className="field"><label htmlFor="description">Descrição</label><textarea className="textarea" id="description" name="description" style={{ minHeight: 90 }} /></div>
            <SubmitButton pendingText="Criando...">Criar equipe</SubmitButton>
          </form>
        </aside>
      </div>
    </>
  );
}
