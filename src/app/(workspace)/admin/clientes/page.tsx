import { SearchableSelect } from "@/components/searchable-select";
import Link from "next/link";
import { Building2, Search, UserRoundPlus } from "lucide-react";
import { createClientAction, createContactAction, setClientStatusAction, setContactStatusAction, updateClientAction, updateContactAction } from "@/app/(workspace)/admin/actions";
import { SubmitButton } from "@/components/submit-button";
import { DeleteRecordButton } from "@/components/delete-record-button";
import { PERMISSIONS } from "@/lib/permissions";
import { ClientAddress, ClientInformation } from "@/components/client-information";
import { ClientObservationsForm } from "@/components/client-observations-form";
import { clientObservationsVersion, getClientObservations } from "@/lib/client-observations";
import { getClientDirectory } from "@/server/admin/client-directory";
import { requireRequestContext } from "@/server/auth-context";
import "@/styles/client-directory.css";

type Query = Record<string, string | string[] | undefined>;
const parameter = (value: Query[string]) => typeof value === "string" ? value : "";
const pageNumber = (value: Query[string]) => Math.min(1_000_000, Math.max(1, Math.floor(Number(parameter(value))) || 1));

function Pagination({ total, page, pages, label, href }: { total: number; page: number; pages: number; label: string; href: (page: number) => string }) {
  return <div className="client-directory-pagination"><p>{total} registros · Página {page} de {pages}</p><nav aria-label={label}>{page > 1 ? <Link className="button button-secondary" href={href(page - 1)}>Anterior</Link> : <button className="button button-secondary" disabled>Anterior</button>}{page < pages ? <Link className="button button-secondary" href={href(page + 1)}>Próxima</Link> : <button className="button button-secondary" disabled>Próxima</button>}</nav></div>;
}

export default async function ClientsAdminPage({ searchParams }: { searchParams: Promise<Query> }) {
  const context = await requireRequestContext();
  const params = await searchParams;
  const search = parameter(params.busca).trim().slice(0, 160);
  const editingContact = parameter(params.editarContato);
  const data = await getClientDirectory(context.organizationId, search, pageNumber(params.paginaClientes), pageNumber(params.paginaContatos));
  const pageHref = (kind: "paginaClientes" | "paginaContatos", page: number) => {
    const query = new URLSearchParams();
    if (search) query.set("busca", search);
    query.set("paginaClientes", String(kind === "paginaClientes" ? page : data.clientPage));
    query.set("paginaContatos", String(kind === "paginaContatos" ? page : data.contactPage));
    return `/admin/clientes?${query}`;
  };
  const contactHref = (id: string, edit: boolean) => `${pageHref("paginaContatos", data.contactPage)}${edit ? `&editarContato=${encodeURIComponent(id)}` : ""}#contato-${id}`;
  return (
    <>
      <div className="page-heading"><div><h1>Clientes e contatos</h1><p>Cadastre, edite e controle os acessos dos solicitantes.</p></div></div>
      <form className="panel client-directory-search" method="get" action="/admin/clientes"><div className="field"><label htmlFor="directory-search">Buscar clientes e contatos</label><input className="input" id="directory-search" name="busca" defaultValue={search} placeholder="Nome, empresa, CPF/CNPJ, e-mail ou telefone" maxLength={160} /></div><button className="button button-primary" type="submit"><Search size={16} aria-hidden="true" />Buscar</button>{search ? <Link className="button button-secondary" href="/admin/clientes">Limpar busca</Link> : null}</form>
      <div className="dashboard-grid admin-layout">
        <div className="admin-stack">
          <section className="panel">
            <div className="panel-header"><h2>Clientes</h2><span className="muted admin-count">{data.totalClients} registros</span></div>
            <div className="panel-body admin-list">
              {data.clients.length === 0 ? <div className="compact-empty">{search ? "Nenhum cliente encontrado para esta busca." : "Nenhum cliente cadastrado."}</div> : null}
              {data.clients.map((client) => (
                <details className="admin-record" key={client.id}>
                  <summary>
                    <span><strong>{client.tradeName}</strong><small>{client.legalName}</small></span>
                    <span className={`status-badge status-${client.status === "ACTIVE" ? "RESOLVIDO" : "CANCELADO"}`}>{client.status === "ACTIVE" ? "Ativo" : "Desativado"}</span>
                  </summary>
                  <div className="admin-editor">
                    {client.documentNormalized ? <p className="client-document">{client.documentType}: {client.documentNormalized}</p> : null}
                    <ClientAddress address={client.address} />
                    {data.units.filter((unit) => unit.clientId === client.id).map((unit) => <section className="client-unit" key={unit.id}><h3>{unit.name}</h3><ClientAddress address={unit.address} />{context.permissions.has(PERMISSIONS.CLIENTS_MANAGE) ? <DeleteRecordButton kind="unit" recordId={unit.id} recordName={unit.name} /> : null}</section>)}
                    <ClientInformation notes={client.notes} hideObservations />
                    <form className="form-stack" action={updateClientAction}>
                      <input type="hidden" name="id" value={client.id} />
                      <div className="form-grid compact-grid">
                        <div className="field"><label htmlFor={`trade-${client.id}`}>Nome fantasia</label><input className="input" id={`trade-${client.id}`} name="tradeName" defaultValue={client.tradeName} required /></div>
                        <div className="field"><label htmlFor={`legal-${client.id}`}>Razão social / nome</label><input className="input" id={`legal-${client.id}`} name="legalName" defaultValue={client.legalName} required /></div>
                        <div className="field"><label htmlFor={`email-${client.id}`}>E-mail</label><input className="input" id={`email-${client.id}`} name="email" type="email" defaultValue={client.primaryEmail ?? ""} /></div>
                        <div className="field"><label htmlFor={`phone-${client.id}`}>Telefone</label><input className="input" id={`phone-${client.id}`} name="phone" inputMode="tel" defaultValue={client.phoneDigits ?? ""} /></div>
                      </div>
                      <SubmitButton className="button button-secondary" pendingText="Salvando...">Salvar alterações</SubmitButton>
                    </form>
                    <ClientObservationsForm clientId={client.id} initialValue={getClientObservations(client.notes)} version={clientObservationsVersion(client.notes)} />
                    <div className="admin-record-actions"><form action={setClientStatusAction}>
                      <input type="hidden" name="id" value={client.id} /><input type="hidden" name="status" value={client.status === "ACTIVE" ? "DISABLED" : "ACTIVE"} />
                      <SubmitButton className={client.status === "ACTIVE" ? "button button-danger" : "button button-secondary"} pendingText="Atualizando...">{client.status === "ACTIVE" ? "Desativar cliente" : "Reativar cliente"}</SubmitButton>
                    </form>{context.permissions.has(PERMISSIONS.CLIENTS_MANAGE) ? <DeleteRecordButton kind="client" recordId={client.id} recordName={client.tradeName} /> : null}</div>
                  </div>
                </details>
              ))}
            </div>
            {data.totalClients > 0 ? <Pagination total={data.totalClients} page={data.clientPage} pages={data.clientPages} label="Paginação de clientes" href={(page) => pageHref("paginaClientes", page)} /> : null}
          </section>
          <section className="panel">
            <div className="panel-header"><h2>Contatos</h2><span className="muted admin-count">{data.totalContacts} registros</span></div>
            <div className="panel-body admin-list">
              {data.contacts.length === 0 ? <div className="compact-empty">{search ? "Nenhum contato encontrado para esta busca." : "Nenhum contato cadastrado."}</div> : null}
              {data.contacts.map((contact) => (
                <details className="admin-record" key={contact.id} id={`contato-${contact.id}`} open={editingContact === contact.id}>
                  <summary>
                    <span><strong>{contact.name}</strong><small>{contact.clientName}{contact.unitName ? ` · ${contact.unitName}` : ""}</small><small>{contact.email ?? "Sem e-mail"}{contact.portalMemberId ? " · Acesso ao portal vinculado" : ""}</small></span>
                    <span className={`status-badge status-${contact.status === "ACTIVE" ? "RESOLVIDO" : "CANCELADO"}`}>{contact.status === "ACTIVE" ? "Ativo" : "Desativado"}</span>
                  </summary>
                  <div className="admin-editor">
                    <ClientInformation notes={contact.notes} />
                    {editingContact === contact.id ? <form className="form-stack" action={updateContactAction}>
                      <input type="hidden" name="id" value={contact.id} />
                      <div className="form-grid compact-grid">
                        <div className="field"><label htmlFor={`contact-client-${contact.id}`}>Cliente</label><SearchableSelect className="select" id={`contact-client-${contact.id}`} name="clientId" defaultValue={contact.clientId} required>{data.clientOptions.map((client) => <option key={client.id} value={client.id}>{client.tradeName}</option>)}</SearchableSelect></div>
                        <div className="field"><label htmlFor={`contact-name-${contact.id}`}>Nome</label><input className="input" id={`contact-name-${contact.id}`} name="name" defaultValue={contact.name} required /></div>
                        <div className="field"><label htmlFor={`contact-email-${contact.id}`}>E-mail</label><input className="input" id={`contact-email-${contact.id}`} name="email" type="email" defaultValue={contact.email ?? ""} /></div>
                        <div className="field"><label htmlFor={`contact-phone-${contact.id}`}>Telefone</label><input className="input" id={`contact-phone-${contact.id}`} name="phone" inputMode="tel" defaultValue={contact.phoneDigits ?? ""} /></div>
                      </div>
                      <SubmitButton className="button button-secondary" pendingText="Salvando...">Salvar alterações</SubmitButton>
                      <Link className="button button-secondary" href={contactHref(contact.id, false)}>Cancelar edição</Link>
                    </form> : <><dl className="client-facts"><div><dt>E-mail</dt><dd>{contact.email || "Não informado"}</dd></div><div><dt>Telefone</dt><dd>{contact.phoneDigits || "Não informado"}</dd></div></dl><Link className="button button-secondary" href={contactHref(contact.id, true)}>Editar contato</Link></>}
                    <div className="admin-record-actions"><form action={setContactStatusAction}>
                      <input type="hidden" name="id" value={contact.id} /><input type="hidden" name="status" value={contact.status === "ACTIVE" ? "DISABLED" : "ACTIVE"} />
                      <SubmitButton className={contact.status === "ACTIVE" ? "button button-danger" : "button button-secondary"} pendingText="Atualizando...">{contact.status === "ACTIVE" ? "Desativar contato" : "Reativar contato"}</SubmitButton>
                    </form>{context.permissions.has(PERMISSIONS.CLIENTS_MANAGE) ? <DeleteRecordButton kind="contact" recordId={contact.id} recordName={contact.name} /> : null}</div>
                  </div>
                </details>
              ))}
            </div>
            {data.totalContacts > 0 ? <Pagination total={data.totalContacts} page={data.contactPage} pages={data.contactPages} label="Paginação de contatos" href={(page) => pageHref("paginaContatos", page)} /> : null}
          </section>
        </div>
        <aside className="admin-stack">
          <section className="panel"><div className="panel-header"><h2><Building2 size={16} /> Novo cliente</h2></div><form className="panel-body form-stack" action={createClientAction}><div className="field"><label htmlFor="tradeName">Nome fantasia</label><input className="input" id="tradeName" name="tradeName" required /></div><div className="field"><label htmlFor="legalName">Razão social / nome</label><input className="input" id="legalName" name="legalName" required /></div><div className="field"><label htmlFor="document">CPF/CNPJ</label><input className="input" id="document" name="document" inputMode="numeric" /></div><div className="field"><label htmlFor="clientEmail">E-mail</label><input className="input" id="clientEmail" name="email" type="email" /></div><div className="field"><label htmlFor="clientPhone">Telefone</label><input className="input" id="clientPhone" name="phone" inputMode="tel" /></div><SubmitButton pendingText="Cadastrando...">Cadastrar cliente</SubmitButton></form></section>
          <section className="panel"><div className="panel-header"><h2><UserRoundPlus size={16} /> Novo contato</h2></div><form className="panel-body form-stack" action={createContactAction}><div className="field"><label htmlFor="contactClient">Cliente</label><SearchableSelect className="select" id="contactClient" name="clientId" required><option value="">Selecione</option>{data.clientOptions.filter(({ status }) => status === "ACTIVE").map((client) => <option key={client.id} value={client.id}>{client.tradeName}</option>)}</SearchableSelect></div><div className="field"><label htmlFor="contactName">Nome</label><input className="input" id="contactName" name="name" required /></div><div className="field"><label htmlFor="contactEmail">E-mail</label><input className="input" id="contactEmail" name="email" type="email" /></div><div className="field"><label htmlFor="contactPhone">Telefone</label><input className="input" id="contactPhone" name="phone" inputMode="tel" /></div><SubmitButton pendingText="Cadastrando...">Cadastrar contato</SubmitButton></form></section>
        </aside>
      </div>
    </>
  );
}
