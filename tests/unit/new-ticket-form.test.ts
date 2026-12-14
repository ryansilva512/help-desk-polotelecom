// @vitest-environment jsdom
import { createElement, type ComponentProps, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { NewTicketForm } from "@/components/new-ticket-form";

const mock = vi.hoisted(() => ({ createTicket: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mock.replace, refresh: mock.refresh, back: mock.back }) }));
vi.mock("@/app/(workspace)/chamados/actions", () => ({ createTicketAction: mock.createTicket }));
vi.mock("next/link", () => ({ default: ({ children, href }: { children: ReactNode; href: string }) => createElement("a", { href }, children) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); sessionStorage.clear(); });

it("filtra e limpa o técnico ao trocar a equipe e preserva os campos após falha no envio", async () => {
  mock.createTicket.mockResolvedValue({ error: "Falha temporária. Tente novamente." });
  const { container } = render(createElement(NewTicketForm, {
    creationKey: "qa", requesterOnly: false, canAssign: true,
    options: {
      clients: [{ id: "client", name: "Cliente" }], contacts: [{ id: "contact", clientId: "client", name: "Contato" }],
      categoryGroups: [{ id: "group", name: "Telefonia", status: "ACTIVE" }],
      categories: [{ id: "category", groupId: "group", parentId: null, name: "Login", path: "Login", pathIds: ["category"], depth: 0, description: "Quando não consegue entrar.", status: "ACTIVE", defaultTeamId: null }],
      types: [{ id: "incident", name: "Incidente" }], priorities: [{ id: "normal", name: "Normal" }],
      teams: [{ id: "support", name: "Suporte" }, { id: "sales", name: "Comercial" }],
      operators: [{ id: "tech-a", teamId: "support", name: "Técnico A" }, { id: "tech-b", teamId: "sales", name: "Técnico B" }],
    },
  }));
  expect(screen.queryByLabelText(/Técnico responsável/)).toBeNull();
  fireEvent.change(screen.getByLabelText("Produto ou serviço", { exact: true }), { target: { value: "group" } });
  fireEvent.change(screen.getByLabelText("Categoria", { exact: true }), { target: { value: "category" } });
  expect(screen.queryByText("Quando não consegue entrar.")).toBeNull();
  const team = screen.getByLabelText(/Equipe inicial/);
  fireEvent.change(team, { target: { value: "support" } });
  const operator = screen.getByLabelText(/Técnico responsável/) as HTMLSelectElement;
  expect(operator.required).toBe(false);
  expect(Array.from(operator.options).map(option => option.value)).toEqual(["", "tech-a"]);
  fireEvent.change(operator, { target: { value: "tech-a" } });
  fireEvent.change(team, { target: { value: "sales" } });
  expect(operator.value).toBe("");
  expect(Array.from(operator.options).map(option => option.value)).toEqual(["", "tech-b"]);
  fireEvent.change(team, { target: { value: "support" } });
  fireEvent.change(operator, { target: { value: "tech-a" } });
  const subject = screen.getByLabelText("Assunto", { exact: true }) as HTMLInputElement;
  const description = screen.getByLabelText("Descrição", { exact: true }) as HTMLTextAreaElement;
  fireEvent.change(subject, { target: { value: "Problema de acesso" } });
  fireEvent.change(description, { target: { value: "Não consigo acessar o sistema." } });
  fireEvent.change(screen.getByLabelText("Tipo", { exact: true }), { target: { value: "incident" } });
  fireEvent.change(screen.getByLabelText("Prioridade", { exact: true }), { target: { value: "normal" } });
  const form = container.querySelector("form")!;
  fireEvent.submit(form);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Falha temporária"));
  expect(subject.value).toBe("Problema de acesso");
  expect(description.value).toBe("Não consigo acessar o sistema.");
  expect((team as HTMLSelectElement).value).toBe("support");
  expect(operator.value).toBe("tech-a");
  const submitted = mock.createTicket.mock.calls[0]![1] as FormData;
  expect(submitted.get("assigneeId")).toBe("tech-a");
  expect(submitted.get("categoryId")).toBe("category");
}, 15000);

function hierarchyOptions(): ComponentProps<typeof NewTicketForm>["options"] {
  const category = { groupId: "product", parentId: null, description: null, status: "ACTIVE" as const, defaultTeamId: null, depth: 0 };
  return {
    clients: [{ id: "client", name: "Cliente" }],
    contacts: [{ id: "contact", clientId: "client", name: "Contato" }],
    categoryGroups: [{ id: "product", name: "IPPolo Omni", status: "ACTIVE" }, { id: "other-product", name: "PABX", status: "ACTIVE" }],
    categories: [
      { ...category, id: "access", name: "Acesso", path: "Acesso", pathIds: ["access"], description: "Dificuldades para acessar o produto." },
      { ...category, id: "login", name: "Login", path: "Acesso / Login", pathIds: ["access", "login"], parentId: "access", depth: 1 },
      { ...category, id: "password", name: "Senha", path: "Acesso / Login / Senha", pathIds: ["access", "login", "password"], parentId: "login", depth: 2, description: "Problemas com a senha de acesso." },
      { ...category, id: "calls", name: "Ligações", path: "Ligações", pathIds: ["calls"] },
      { ...category, id: "audio", name: "Áudio", path: "Áudio", pathIds: ["audio"], groupId: "other-product" },
    ],
    types: [{ id: "incident", name: "Incidente" }], priorities: [{ id: "normal", name: "Normal" }], teams: [], operators: [],
  };
}

function renderHierarchy(options = hierarchyOptions()) {
  mock.createTicket.mockResolvedValue({ error: "Falha temporária. Tente novamente." });
  return render(createElement(NewTicketForm, { creationKey: "qa", requesterOnly: false, options }));
}

function choose(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
}

it("recupera rascunho nesta aba e limpa vínculos indisponíveis sem perder texto", async () => {
  const draftKey = "polo-ticket-draft:org:user";
  sessionStorage.setItem(draftKey, JSON.stringify({ creationKey: "12345678-1234-4234-8234-123456789012", subject: "Texto preservado", description: "Descrição preservada", clientId: "client", contactId: "contact", groupId: "removido", categoryPathIds: ["removida"], teamId: "inativa" }));
  render(createElement(NewTicketForm, { creationKey: "new", draftKey, requesterOnly: false, options: hierarchyOptions() }));
  await waitFor(() => expect((screen.getByLabelText("Assunto") as HTMLInputElement).value).toBe("Texto preservado"));
  expect((screen.getByLabelText("Descrição") as HTMLTextAreaElement).value).toBe("Descrição preservada");
  expect((screen.getByLabelText("Produto ou serviço") as HTMLSelectElement).value).toBe("");
  expect(screen.getAllByRole("status").some(element => element.textContent?.includes("Rascunho recuperado"))).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Descartar rascunho" }));
  expect((screen.getByLabelText("Assunto") as HTMLInputElement).value).toBe("");
});

it("mantém o rascunho ao desmontar e reabrir o formulário", async () => {
  const draftKey = "polo-ticket-draft:org:user";
  const props = { creationKey: "12345678-1234-4234-8234-123456789012", draftKey, requesterOnly: false, options: hierarchyOptions() };
  const first = render(createElement(NewTicketForm, props));
  await waitFor(() => expect(sessionStorage.getItem(draftKey)).not.toBeNull());
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Retomar depois" } });
  first.unmount();
  render(createElement(NewTicketForm, props));
  await waitFor(() => expect((screen.getByLabelText("Assunto") as HTMLInputElement).value).toBe("Retomar depois"));
});

it("limpa somente o rascunho atual e abre detalhes após sucesso confirmado", async () => {
  const draftKey = "polo-ticket-draft:org:user";
  sessionStorage.setItem("polo-ticket-draft:other:user", "preservar");
  mock.createTicket.mockResolvedValue({ ticketId: "created-ticket" });
  const { container } = render(createElement(NewTicketForm, { creationKey: "qa", draftKey, requesterOnly: false, options: hierarchyOptions() }));
  await waitFor(() => expect(sessionStorage.getItem(draftKey)).not.toBeNull());
  choose("Produto ou serviço", "product"); choose("Categoria", "access"); choose("Tipo", "incident"); choose("Prioridade", "normal");
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Teste de criação" } });
  fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Detalhes suficientes" } });
  fireEvent.submit(container.querySelector("form")!);
  await waitFor(() => expect(mock.replace).toHaveBeenCalledWith("/chamados/created-ticket"));
  expect(sessionStorage.getItem(draftKey)).toBeNull();
  expect(sessionStorage.getItem("polo-ticket-draft:other:user")).toBe("preservar");
});

it.each(["access", "login", "password"])("envia a categoria %s, permitindo parar em qualquer nível", async categoryId => {
  const { container } = renderHierarchy();
  expect((screen.getByLabelText("Categoria", { exact: true }) as HTMLSelectElement).disabled).toBe(true);
  choose("Produto ou serviço", "product");
  choose("Categoria", "access");
  expect(screen.queryByText("Dificuldades para acessar o produto.")).toBeNull();
  expect((screen.getByLabelText("Detalhamento (opcional)") as HTMLSelectElement).required).toBe(false);
  if (categoryId !== "access") choose("Detalhamento (opcional)", "login");
  if (categoryId === "password") {
    choose("Detalhamento adicional 1 (opcional)", "password");
    expect(screen.queryByText("Problemas com a senha de acesso.")).toBeNull();
  }
  fireEvent.change(screen.getByLabelText("Assunto", { exact: true }), { target: { value: "Problema de acesso" } });
  fireEvent.change(screen.getByLabelText("Descrição", { exact: true }), { target: { value: "Preciso de ajuda para entrar." } });
  choose("Tipo", "incident");
  choose("Prioridade", "normal");
  fireEvent.submit(container.querySelector("form")!);
  await waitFor(() => expect(mock.createTicket).toHaveBeenCalledTimes(1));
  const submitted = mock.createTicket.mock.calls[0]![1] as FormData;
  expect(submitted.getAll("categoryId")).toEqual([categoryId]);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Falha temporária"));
  expect(new FormData(container.querySelector("form")!).get("categoryId")).toBe(categoryId);
});

it("limpa somente os níveis dependentes ao trocar produto, categoria ou detalhamento", () => {
  const { container } = renderHierarchy();
  choose("Produto ou serviço", "product");
  choose("Categoria", "access");
  choose("Detalhamento (opcional)", "login");
  choose("Detalhamento adicional 1 (opcional)", "password");
  fireEvent.change(screen.getByLabelText("Assunto", { exact: true }), { target: { value: "Não consigo entrar" } });
  fireEvent.change(screen.getByLabelText("Descrição", { exact: true }), { target: { value: "Mensagem de senha inválida." } });
  choose("Tipo", "incident");
  choose("Prioridade", "normal");
  const savedCategory = () => new FormData(container.querySelector("form")!).get("categoryId");
  choose("Detalhamento (opcional)", "");
  expect(savedCategory()).toBe("access");
  expect(screen.queryByLabelText("Detalhamento adicional 1 (opcional)")).toBeNull();
  choose("Detalhamento (opcional)", "login");
  expect((screen.getByLabelText("Detalhamento adicional 1 (opcional)") as HTMLSelectElement).value).toBe("");
  choose("Categoria", "calls");
  expect(savedCategory()).toBe("calls");
  expect(screen.queryByLabelText("Detalhamento (opcional)")).toBeNull();
  choose("Produto ou serviço", "other-product");
  expect(savedCategory()).toBe("");
  expect((screen.getByLabelText("Categoria", { exact: true }) as HTMLSelectElement).value).toBe("");
  expect(screen.queryByRole("option", { name: "Acesso" })).toBeNull();
  choose("Categoria", "audio");
  expect(savedCategory()).toBe("audio");
  expect((screen.getByLabelText("Assunto", { exact: true }) as HTMLInputElement).value).toBe("Não consigo entrar");
  expect((screen.getByLabelText("Descrição", { exact: true }) as HTMLTextAreaElement).value).toBe("Mensagem de senha inválida.");
  expect((screen.getByLabelText("Tipo", { exact: true }) as HTMLSelectElement).value).toBe("incident");
  expect((screen.getByLabelText("Prioridade", { exact: true }) as HTMLSelectElement).value).toBe("normal");
});

it("mantém categorias sem grupo disponíveis sem inventar um produto", () => {
  const options = hierarchyOptions();
  options.categoryGroups = [];
  options.categories = options.categories.map(category => ({ ...category, groupId: null }));
  const { container } = renderHierarchy(options);
  expect(screen.getByRole("option", { name: "Sem produto associado" })).toBeTruthy();
  choose("Produto ou serviço", "ungrouped");
  choose("Categoria", "access");
  choose("Detalhamento (opcional)", "login");
  expect(new FormData(container.querySelector("form")!).get("categoryId")).toBe("login");
});

it("bloqueia uma seleção que ficou inativa e oculta os descendentes e produtos inativos", () => {
  const options = hierarchyOptions();
  const { container, rerender } = renderHierarchy(options);
  choose("Produto ou serviço", "product");
  choose("Categoria", "access");
  choose("Detalhamento (opcional)", "login");
  const updated = {
    ...options,
    categoryGroups: options.categoryGroups.map(group => group.id === "other-product" ? { ...group, status: "DISABLED" as const } : group),
    categories: options.categories.map(category => category.id === "access" ? { ...category, status: "DISABLED" as const } : category),
  };
  rerender(createElement(NewTicketForm, { creationKey: "qa", requesterOnly: false, options: updated }));
  expect(screen.queryByRole("option", { name: "PABX" })).toBeNull();
  expect(screen.queryByRole("option", { name: "Acesso" })).toBeNull();
  expect(screen.queryByLabelText("Detalhamento (opcional)")).toBeNull();
  expect(new FormData(container.querySelector("form")!).get("categoryId")).toBe("");
  expect((screen.getByRole("button", { name: "Abrir chamado" }) as HTMLButtonElement).disabled).toBe(true);
});

it("informa a ausência de categorias e impede abrir um chamado sem classificação", () => {
  const options = hierarchyOptions();
  options.categories = [];
  renderHierarchy(options);
  expect(screen.getByRole("alert").textContent).toContain("produto com categoria ativa");
  expect((screen.getByRole("button", { name: "Abrir chamado" }) as HTMLButtonElement).disabled).toBe(true);
});

it("envia e mantém o caminho escolhido para uma subcategoria compartilhada", async () => {
  const options = hierarchyOptions();
  options.categories = options.categories.map(category => category.id === "login" ? { ...category, parentIds: ["access", "supervisor"] } : category);
  options.categories.push({ ...options.categories[0]!, id: "supervisor", name: "Supervisor", description: null, path: "Supervisor", pathIds: ["supervisor"] });
  const { container, rerender } = renderHierarchy(options);
  choose("Produto ou serviço", "product");
  choose("Categoria", "supervisor");
  choose("Detalhamento (opcional)", "login");
  choose("Detalhamento adicional 1 (opcional)", "password");
  const form = container.querySelector("form")!;
  expect(JSON.parse(String(new FormData(form).get("categoryPathIds")))).toEqual(["supervisor", "login", "password"]);
  expect(screen.getByRole("status").textContent).toContain("Supervisor / Login / Senha");
  const updated = { ...options, categories: options.categories.map(category => category.id === "access" ? { ...category, status: "DISABLED" as const } : category) };
  rerender(createElement(NewTicketForm, { creationKey: "qa", requesterOnly: false, options: updated }));
  expect(new FormData(form).get("categoryId")).toBe("password");
  fireEvent.change(screen.getByLabelText("Assunto", { exact: true }), { target: { value: "Erro de login do supervisor" } });
  fireEvent.change(screen.getByLabelText("Descrição", { exact: true }), { target: { value: "Preciso de ajuda para acessar." } });
  choose("Tipo", "incident");
  choose("Prioridade", "normal");
  fireEvent.submit(form);
  await waitFor(() => expect(mock.createTicket).toHaveBeenCalledTimes(1));
  const submitted = mock.createTicket.mock.calls[0]![1] as FormData;
  expect(submitted.get("categoryId")).toBe("password");
  expect(JSON.parse(String(submitted.get("categoryPathIds")))).toEqual(["supervisor", "login", "password"]);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Falha temporária"));
  expect((screen.getByLabelText("Categoria", { exact: true }) as HTMLSelectElement).value).toBe("supervisor");
  choose("Detalhamento (opcional)", "");
  expect(new FormData(form).get("categoryId")).toBe("supervisor");
  expect(JSON.parse(String(new FormData(form).get("categoryPathIds")))).toEqual(["supervisor"]);
});
