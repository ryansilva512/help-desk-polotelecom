import { SearchableSelect } from "@/components/searchable-select";
import { ShieldCheck, UserPlus } from "lucide-react";
import {
  createUserAction,
  setTemporaryPasswordAction,
  setUserStatusAction,
  updateUserAssignmentsAction,
} from "@/app/(workspace)/admin/actions";
import { SubmitButton } from "@/components/submit-button";
import { DeleteRecordButton } from "@/components/delete-record-button";
import { PERMISSIONS } from "@/lib/permissions";
import { getAdminData } from "@/server/admin/catalog";
import { requireRequestContext } from "@/server/auth-context";

export default async function UsersAdminPage() {
  const context = await requireRequestContext();
  const data = await getAdminData(context.organizationId);
  const availableContacts = data.contacts.filter((contact) => !contact.portalMemberId);
  const activeTeams = data.teams.filter((team) => team.status === "ACTIVE");

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Usuários e acessos</h1>
          <p>Crie contas internas, defina o perfil e associe equipe ou contato.</p>
        </div>
      </div>
      <div className="dashboard-grid admin-layout">
        <section className="panel">
          <div className="panel-header">
            <h2>Usuários</h2>
            <span className="muted admin-count">{data.users.length} contas</span>
          </div>
          <div className="panel-body admin-list">
            {data.users.length === 0 ? <p className="compact-empty">Nenhum usuário cadastrado.</p> : null}
            {data.users.map((user) => {
              const roleId = data.memberRoles.find((assignment) => assignment.memberId === user.memberId)?.roleId ?? "";
              const teamId = data.teamMembers.find((assignment) => assignment.memberId === user.memberId)?.teamId ?? "";
              const roleName = data.roles.find((role) => role.id === roleId)?.name ?? "Sem perfil";
              const teamName = data.teams.find((team) => team.id === teamId)?.name;
              const isCurrentUser = user.memberId === context.memberId;

              return (
                <details className="admin-record" key={user.memberId}>
                  <summary>
                    <span className="record-title">
                      <span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span>
                      <span>
                        <strong>{user.name}</strong>
                        <small>{roleName}{teamName ? ` · ${teamName}` : ""} · {user.email}</small>
                      </span>
                    </span>
                    <span className={`status-badge status-${user.status === "ACTIVE" ? "RESOLVIDO" : "CANCELADO"}`}>
                      {user.status === "ACTIVE" ? "Ativo" : "Desativado"}
                    </span>
                  </summary>
                  <div className="admin-editor">
                    <form className="form-stack" action={updateUserAssignmentsAction}>
                      <input type="hidden" name="memberId" value={user.memberId} />
                      <div className="form-grid compact-grid">
                        <div className="field">
                          <label htmlFor={`role-${user.memberId}`}>Perfil</label>
                          <SearchableSelect searchable={false} className="select" id={`role-${user.memberId}`} name="roleId" defaultValue={roleId} disabled={isCurrentUser} required>
                            <option value="">Selecione</option>
                            {data.roles.map((role) => <option value={role.id} key={role.id}>{role.name}</option>)}
                          </SearchableSelect>
                        </div>
                        <div className="field">
                          <label htmlFor={`team-${user.memberId}`}>Equipe</label>
                          <SearchableSelect className="select" id={`team-${user.memberId}`} name="teamId" defaultValue={teamId} disabled={isCurrentUser}>
                            <option value="">Sem equipe</option>
                            {activeTeams.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}
                          </SearchableSelect>
                        </div>
                      </div>
                      <SubmitButton className="button button-secondary" disabled={isCurrentUser} pendingText="Salvando...">Salvar atribuições</SubmitButton>
                      {isCurrentUser ? <span className="field-help">Outro administrador deve alterar o perfil da sua própria conta.</span> : null}
                    </form>
                    <div className="admin-actions">
                      <form action={setUserStatusAction}>
                        <input type="hidden" name="memberId" value={user.memberId} />
                        <input type="hidden" name="status" value={user.status === "ACTIVE" ? "DISABLED" : "ACTIVE"} />
                        <SubmitButton className={user.status === "ACTIVE" ? "button button-danger" : "button button-secondary"} disabled={isCurrentUser}>
                          {user.status === "ACTIVE" ? "Desativar acesso" : "Ativar acesso"}
                        </SubmitButton>
                      </form>
                      {context.permissions.has(PERMISSIONS.USERS_MANAGE) ? <DeleteRecordButton kind="user" recordId={user.memberId} recordName={user.name} disabled={isCurrentUser} /> : null}
                      <form className="temporary-password" action={setTemporaryPasswordAction}>
                        <input type="hidden" name="memberId" value={user.memberId} />
                        <label className="sr-only" htmlFor={`password-${user.memberId}`}>Nova senha provisória</label>
                        <input className="input" id={`password-${user.memberId}`} name="temporaryPassword" type="password" minLength={10} placeholder="Nova senha provisória" autoComplete="new-password" required />
                        <SubmitButton className="button button-secondary" pendingText="Redefinindo...">Redefinir senha</SubmitButton>
                      </form>
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        </section>
        <aside className="panel">
          <div className="panel-header"><h2><UserPlus size={16} /> Novo usuário</h2></div>
          <form className="panel-body form-stack" action={createUserAction}>
            <div className="field"><label htmlFor="name">Nome completo</label><input className="input" id="name" name="name" autoComplete="name" required /></div>
            <div className="field"><label htmlFor="email">E-mail</label><input className="input" id="email" name="email" type="email" autoComplete="email" required /></div>
            <div className="field"><label htmlFor="temporaryPassword">Senha provisória</label><input className="input" id="temporaryPassword" name="temporaryPassword" type="password" autoComplete="new-password" minLength={10} required /><span className="field-help">O usuário deverá trocá-la no primeiro acesso.</span></div>
            <div className="field"><label htmlFor="roleId">Perfil</label><SearchableSelect searchable={false} className="select" id="roleId" name="roleId" required><option value="">Selecione</option>{data.roles.map((role) => <option value={role.id} key={role.id}>{role.name}</option>)}</SearchableSelect></div>
            <div className="field"><label htmlFor="teamId">Equipe <span className="muted">(opcional)</span></label><SearchableSelect className="select" id="teamId" name="teamId"><option value="">Sem equipe</option>{activeTeams.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</SearchableSelect></div>
            <div className="field">
              <label htmlFor="contactId">Contato do portal <span className="muted">(opcional)</span></label>
              <SearchableSelect className="select" id="contactId" name="contactId">
                <option value="">Sem vínculo de solicitante</option>
                {availableContacts.map((contact) => <option value={contact.id} key={contact.id}>{contact.name}{contact.email ? ` · ${contact.email}` : ""}</option>)}
              </SearchableSelect>
              <span className="field-help">Vincule contas de solicitante ao contato correspondente.</span>
            </div>
            <SubmitButton pendingText="Criando acesso..."><ShieldCheck size={16} /> Criar usuário</SubmitButton>
          </form>
        </aside>
      </div>
    </>
  );
}
