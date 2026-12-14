// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { CategoryGroupsManager } from "@/components/category-groups-manager";
import { ClassificationCatalogManager } from "@/components/classification-catalog-manager";
import type { CatalogCategoryLink, CatalogEntry, CatalogKind, CategoryGroup } from "@/lib/ticket-categories";
const mock = vi.hoisted(() => ({ saveGroup: vi.fn(), saveCatalog: vi.fn(), saveClassification: vi.fn(), deleteRecord: vi.fn(), refresh: vi.fn() }));
vi.mock("@/app/(workspace)/admin/category-actions", () => ({ saveCategoryGroupAction: mock.saveGroup, saveCatalogEntryAction: mock.saveCatalog, saveProductClassificationAction: mock.saveClassification }));
vi.mock("@/app/(workspace)/admin/delete-actions", () => ({ deleteAdminRecordAction: mock.deleteRecord }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mock.refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const product: CategoryGroup = { id: "product", name: "IPPolo Omni", status: "ACTIVE" };
const base = { groupId: null, parentId: null, description: null, status: "ACTIVE" as const, defaultTeamId: null };
const catalog: CatalogEntry[] = [
  { ...base, id: "agent", name: "Agente", catalogKind: "CATEGORY" },
  { ...base, id: "supervisor", name: "Supervisor", catalogKind: "CATEGORY" },
  { ...base, id: "login", name: "Login", description: "Quando não consegue entrar.", defaultTeamId: "support", catalogKind: "SUBCATEGORY" },
  { ...base, id: "old", name: "Antiga", status: "DISABLED", catalogKind: "SUBCATEGORY" },
];
function manager(canManage = true, groups = [product], entries = catalog, links = [{ groupId: "product", parentId: "agent", categoryId: "login" }], catalogLinks: CatalogCategoryLink[] = entries.filter(entry => entry.catalogKind === "CATEGORY").flatMap(category => entries.filter(entry => entry.catalogKind === "SUBCATEGORY").map(entry => ({ categoryId: category.id, subcategoryId: entry.id })))) {
  return render(createElement(CategoryGroupsManager, { groups, catalog: entries, roots: [{ groupId: "product", categoryId: "agent" }], links, catalogLinks, canManage }));
}
function catalogManager(canManage = true, kind: CatalogKind = "SUBCATEGORY", entries = catalog) {
  return render(createElement(ClassificationCatalogManager, { kind, entries, teams: [{ id: "support", name: "Suporte", status: "ACTIVE" }], usage: { login: 2 }, catalogLinks: [{ categoryId: "agent", subcategoryId: "login" }], canManage }));
}
it("preserva os dados do produto após erro e restaura o foco após salvar", async () => {
  mock.saveGroup.mockResolvedValueOnce({ error: "Já existe um grupo com esse nome." }).mockResolvedValueOnce({ id: product.id });
  manager();
  const trigger = screen.getByRole("button", { name: "Editar produto IPPolo Omni" });
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Editar produto" });
  const name = within(dialog).getByLabelText("Nome do produto ou serviço") as HTMLInputElement;
  fireEvent.change(name, { target: { value: "IPPolo Atualizado" } });
  fireEvent.change(within(dialog).getByLabelText("Status do produto"), { target: { value: "DISABLED" } });
  fireEvent.submit(dialog.querySelector("form")!);
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toContain("Já existe"));
  expect(name.value).toBe("IPPolo Atualizado");
  expect((mock.saveGroup.mock.calls[0]![0] as FormData).get("status")).toBe("DISABLED");
  await waitFor(() => expect((within(dialog).getByRole("button", { name: "Salvar produto" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.submit(dialog.querySelector("form")!);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(trigger);
});
it("abre os vínculos ao criar produto usando apenas cadastros existentes", async () => {
  mock.saveGroup.mockResolvedValue({ id: "new-product" });
  manager(true, []);
  fireEvent.click(screen.getByRole("button", { name: "Novo produto" }));
  fireEvent.change(screen.getByLabelText("Nome do produto ou serviço"), { target: { value: "Novo serviço" } });
  fireEvent.submit(screen.getByRole("dialog").querySelector("form")!);
  const dialog = await screen.findByRole("dialog", { name: "Classificação de Novo serviço" });
  expect(within(dialog).getByRole("checkbox", { name: "Agente" })).toBeTruthy();
  expect(within(dialog).queryByLabelText("Nome da categoria")).toBeNull();
});
it("compartilha subcategoria entre categorias e mantém escolhas durante buscas e erros", async () => {
  mock.saveClassification.mockResolvedValue({ error: "Falha temporária." });
  manager();
  fireEvent.click(screen.getByRole("button", { name: "Gerenciar classificação de IPPolo Omni" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Supervisor" }));
  const supervisor = within(dialog).getByRole("group", { name: "Subcategorias de Supervisor" });
  fireEvent.click(within(supervisor).getByRole("checkbox", { name: /Login/ }));
  expect((within(supervisor).getByRole("checkbox", { name: "Antiga (inativa)" }) as HTMLInputElement).disabled).toBe(true);
  fireEvent.change(within(dialog).getByLabelText("Buscar categorias"), { target: { value: "Supervisor" } });
  expect(within(dialog).queryByRole("checkbox", { name: "Agente" })).toBeNull();
  fireEvent.submit(dialog.querySelector("form")!);
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toBe("Falha temporária."));
  const form = mock.saveClassification.mock.calls[0]![0] as FormData;
  expect(form.get("groupId")).toBe("product");
  expect(JSON.parse(String(form.get("assignments")))).toEqual([{ categoryId: "agent", subcategoryIds: ["login"] }, { categoryId: "supervisor", subcategoryIds: ["login"] }]);
  fireEvent.change(within(dialog).getByLabelText("Buscar categorias"), { target: { value: "" } });
  const agent = within(dialog).getByRole("group", { name: "Subcategorias de Agente" });
  expect((within(agent).getByRole("checkbox", { name: /Login/ }) as HTMLInputElement).checked).toBe(true);
  expect((dialog as HTMLDialogElement).open).toBe(true);
});
it("bloqueia gestão até ambos os catálogos existirem", () => {
  manager(true, [product], [catalog[0]!]);
  expect((screen.getByRole("button", { name: "Gerenciar classificação de IPPolo Omni" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole("link", { name: "Cadastrar subcategorias" }).getAttribute("href")).toContain("aba=subcategorias");
});
it("seleciona categorias ativas sem trocar subcategorias existentes e desmarca apenas os resultados da busca", () => {
  manager(true, [product], [...catalog, { ...base, id: "disabled-category", name: "Arquivada", status: "DISABLED", catalogKind: "CATEGORY" }]);
  fireEvent.click(screen.getByRole("button", { name: "Gerenciar classificação de IPPolo Omni" }));
  const dialog = screen.getByRole("dialog");
  const actions = within(dialog).getByRole("group", { name: "Seleção de categorias" });
  fireEvent.click(within(actions).getByRole("button", { name: "Selecionar todas as categorias" }));
  const assignments = () => JSON.parse(String(new FormData(dialog.querySelector("form")!).get("assignments")));
  expect(assignments()).toEqual([{ categoryId: "agent", subcategoryIds: ["login"] }, { categoryId: "supervisor", subcategoryIds: [] }]);
  expect((within(actions).getByRole("button", { name: "Selecionar todas as categorias" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(within(dialog).getByLabelText("Buscar categorias"), { target: { value: "Supervisor" } });
  fireEvent.click(within(actions).getByRole("button", { name: "Desmarcar todas as categorias exibidas" }));
  expect(assignments()).toEqual([{ categoryId: "agent", subcategoryIds: ["login"] }]);
  fireEvent.change(within(dialog).getByLabelText("Buscar categorias"), { target: { value: "não existe" } });
  expect(within(actions).getAllByRole("button").every(button => (button as HTMLButtonElement).disabled)).toBe(true);
  fireEvent.change(within(dialog).getByLabelText("Buscar categorias"), { target: { value: "" } });
  fireEvent.click(within(actions).getByRole("button", { name: "Desmarcar todas as categorias" }));
  expect(assignments()).toEqual([]);
});
it("seleciona subcategorias por categoria, respeita filtros e inativos e permite remover vínculos inativos", () => {
  const entries: CatalogEntry[] = [...catalog, { ...base, id: "training", name: "Treinamento", catalogKind: "SUBCATEGORY" }];
  manager(true, [product], entries, [{ groupId: "product", parentId: "agent", categoryId: "login" }, { groupId: "product", parentId: "agent", categoryId: "old" }]);
  fireEvent.click(screen.getByRole("button", { name: "Gerenciar classificação de IPPolo Omni" }));
  const dialog = screen.getByRole("dialog");
  const agent = within(dialog).getByRole("group", { name: "Subcategorias de Agente" });
  fireEvent.click(within(agent).getByRole("button", { name: "Selecionar todas as subcategorias de Agente" }));
  const assignments = () => JSON.parse(String(new FormData(dialog.querySelector("form")!).get("assignments")));
  expect(assignments()).toEqual([{ categoryId: "agent", subcategoryIds: ["login", "old", "training"] }]);
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Supervisor" }));
  fireEvent.change(within(agent).getByLabelText("Buscar subcategorias em Agente"), { target: { value: "Treinamento" } });
  fireEvent.click(within(agent).getByRole("button", { name: "Desmarcar todas as subcategorias de Agente exibidas" }));
  expect(assignments()).toEqual([{ categoryId: "agent", subcategoryIds: ["login", "old"] }, { categoryId: "supervisor", subcategoryIds: [] }]);
  fireEvent.change(within(agent).getByLabelText("Buscar subcategorias em Agente"), { target: { value: "" } });
  fireEvent.click(within(agent).getByRole("button", { name: "Desmarcar todas as subcategorias de Agente" }));
  fireEvent.click(within(agent).getByRole("button", { name: "Selecionar todas as subcategorias de Agente" }));
  expect(assignments()).toEqual([{ categoryId: "agent", subcategoryIds: ["login", "training"] }, { categoryId: "supervisor", subcategoryIds: [] }]);
});
it("filtra produtos e oculta alterações sem permissão", () => {
  manager(false, [product, { id: "old", name: "Antigo", status: "DISABLED" }]);
  expect(screen.queryByRole("button")).toBeNull();
  fireEvent.change(screen.getByLabelText("Status", { exact: true }), { target: { value: "DISABLED" } });
  expect(screen.queryByText("IPPolo Omni", { exact: true })).toBeNull();
  fireEvent.change(screen.getByLabelText("Buscar produtos"), { target: { value: "não existe" } });
  expect(screen.getByText("Nenhum produto encontrado para os filtros.")).toBeTruthy();
});
it("edita cadastro global com múltiplas categorias e preserva as escolhas após erro e busca", async () => {
  mock.saveCatalog.mockResolvedValue({ error: "Já existe um cadastro com esse nome nesta aba." });
  catalogManager();
  expect(screen.getByText("Usada em 2 produto(s)")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Editar subcategoria Login" }));
  const dialog = screen.getByRole("dialog", { name: "Editar subcategoria" });
  const name = within(dialog).getByLabelText("Nome da subcategoria") as HTMLInputElement;
  expect(document.activeElement).toBe(name);
  expect((within(dialog).getByLabelText("Equipe padrão (opcional)") as HTMLSelectElement).value).toBe("support");
  expect(within(dialog).queryByLabelText("Quando usar esta subcategoria?")).toBeNull();
  expect((within(dialog).getByRole("checkbox", { name: "Agente" }) as HTMLInputElement).checked).toBe(true);
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Supervisor" }));
  fireEvent.change(within(dialog).getByLabelText("Buscar categorias para vincular"), { target: { value: "Supervisor" } });
  expect(within(dialog).queryByRole("checkbox", { name: "Agente" })).toBeNull();
  fireEvent.change(name, { target: { value: "Login atualizado" } });
  fireEvent.submit(dialog.querySelector("form")!);
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toContain("Já existe"));
  expect(name.value).toBe("Login atualizado");
  const form = mock.saveCatalog.mock.calls[0]![0] as FormData;
  expect(form.get("id")).toBe("login");
  expect(form.get("kind")).toBe("SUBCATEGORY");
  expect(form.get("description")).toBeNull();
  expect(form.getAll("categoryIds")).toEqual(["agent", "supervisor"]);
  expect(form.get("defaultTeamId")).toBe("support");
});
it("mantém confirmação e bloqueio ao apagar cadastro vinculado", async () => {
  mock.deleteRecord.mockResolvedValue({ error: "Cadastro possui produtos vinculados." });
  catalogManager();
  const row = screen.getByText("Login", { selector: "strong" }).closest("li")!;
  fireEvent.click(within(row).getByRole("button", { name: "Apagar subcategoria" }));
  const dialog = screen.getByRole("dialog", { name: "Apagar subcategoria?" });
  fireEvent.submit(dialog.querySelector("form")!);
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toContain("produtos vinculados"));
  expect((mock.deleteRecord.mock.calls[0]![0] as FormData).get("confirmation")).toBe("APAGAR");
});
it("exige categoria ao criar subcategoria e mantém a descrição ausente dos dois cadastros", async () => {
  const view = catalogManager();
  fireEvent.click(screen.getByRole("button", { name: "Nova subcategoria" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Nome da subcategoria"), { target: { value: "Nova opção" } });
  fireEvent.submit(dialog.querySelector("form")!);
  expect(within(dialog).getByRole("alert").textContent).toContain("Selecione pelo menos uma categoria");
  expect(mock.saveCatalog).not.toHaveBeenCalled();
  expect(within(dialog).queryByRole("textbox", { name: /Quando usar/ })).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: "Selecionar todas as categorias da subcategoria" }));
  expect(new FormData(dialog.querySelector("form")!).getAll("categoryIds")).toEqual(["agent", "supervisor"]);
  view.unmount();
  catalogManager(true, "CATEGORY");
  fireEvent.click(screen.getByRole("button", { name: "Nova categoria" }));
  expect(screen.queryByRole("textbox", { name: /Quando usar/ })).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();
});
it("mostra em cada categoria somente as subcategorias associadas", () => {
  manager(true, [product], catalog, [], [{ categoryId: "agent", subcategoryId: "login" }, { categoryId: "supervisor", subcategoryId: "old" }]);
  fireEvent.click(screen.getByRole("button", { name: "Gerenciar classificação de IPPolo Omni" }));
  const dialog = screen.getByRole("dialog");
  const agent = within(dialog).getByRole("group", { name: "Subcategorias de Agente" });
  expect(within(agent).getByRole("checkbox", { name: "Login" })).toBeTruthy();
  expect(within(agent).queryByRole("checkbox", { name: /Antiga/ })).toBeNull();
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Supervisor" }));
  const supervisor = within(dialog).getByRole("group", { name: "Subcategorias de Supervisor" });
  expect(within(supervisor).queryByRole("checkbox", { name: "Login" })).toBeNull();
  expect((within(supervisor).getByRole("checkbox", { name: /Antiga/ }) as HTMLInputElement).disabled).toBe(true);
});
it("impede envio duplicado e fechamento durante gravação dos vínculos", async () => {
  const { promise, resolve } = Promise.withResolvers<{ error: string }>();
  mock.saveClassification.mockReturnValue(promise);
  manager();
  fireEvent.click(screen.getByRole("button", { name: "Gerenciar classificação de IPPolo Omni" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.submit(dialog.querySelector("form")!);
  fireEvent.submit(dialog.querySelector("form")!);
  expect(mock.saveClassification).toHaveBeenCalledTimes(1);
  expect((within(dialog).getByRole("button", { name: "Salvando..." }) as HTMLButtonElement).disabled).toBe(true);
  const cancel = new Event("cancel", { cancelable: true });
  fireEvent(dialog, cancel);
  expect(cancel.defaultPrevented).toBe(true);
  resolve({ error: "Tente novamente." });
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toBe("Tente novamente."));
});
it("catálogo sem permissão permite consultar e filtrar", () => {
  catalogManager(false);
  expect(screen.queryByRole("button")).toBeNull();
  fireEvent.change(screen.getByLabelText("Buscar subcategorias"), { target: { value: "Agente" } });
  expect(screen.getByText("Login", { exact: true })).toBeTruthy();
  expect(screen.queryByText("Antiga", { exact: true })).toBeNull();
});
