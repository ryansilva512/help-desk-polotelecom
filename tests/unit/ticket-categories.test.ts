import { describe, expect, it } from "vitest";
import { availableCategories, categoryDescendants, categoryPath, categoryPaths, projectProductCategories, categoryParentIds, type CategoryGroup, type CategoryNode } from "@/lib/ticket-categories";

const groups: CategoryGroup[] = [{ id: "g1", name: "Telefonia", status: "ACTIVE" }, { id: "g2", name: "Arquivado", status: "DISABLED" }];
const node = (id: string, overrides: Partial<CategoryNode> = {}): CategoryNode => ({ id, name: id, groupId: "g1", parentId: null, description: null, defaultTeamId: null, status: "ACTIVE", ...overrides });

describe("grupos e hierarquia de categorias", () => {
  it("isola vínculos por produto, reutiliza definições e não publica cadastros sem vínculo", () => {
    const catalog = [
      { ...node("agent", { groupId: null }), catalogKind: "CATEGORY" as const },
      { ...node("supervisor", { groupId: null }), catalogKind: "CATEGORY" as const },
      { ...node("login", { groupId: null }), catalogKind: "SUBCATEGORY" as const },
      { ...node("unused", { groupId: null }), catalogKind: "SUBCATEGORY" as const },
    ];
    const products: CategoryGroup[] = [{ id: "one", name: "Um", status: "ACTIVE" }, { id: "two", name: "Dois", status: "ACTIVE" }];
    const nodes = projectProductCategories(catalog, [{ groupId: "one", categoryId: "agent" }, { groupId: "one", categoryId: "supervisor" }, { groupId: "two", categoryId: "supervisor" }], [{ groupId: "one", parentId: "agent", categoryId: "login" }, { groupId: "one", parentId: "supervisor", categoryId: "login" }, { groupId: "two", parentId: "supervisor", categoryId: "unused" }]);
    const options = availableCategories(products, nodes);
    expect(options.filter(item => item.id === "login").map(item => [item.groupId, item.pathIds])).toEqual([["one", ["agent", "login"]], ["one", ["supervisor", "login"]]]);
    expect(options.filter(item => item.id === "unused").map(item => item.groupId)).toEqual(["two"]);
    expect(projectProductCategories(catalog, [], [{ groupId: "one", parentId: "agent", categoryId: "login" }])).toEqual([]);
  });
  it("mostra o caminho completo sem trocar o identificador usado pelo chamado", () => {
    const categories = [node("raiz", { name: "Agente" }), node("filha", { name: "Erro de login", parentId: "raiz", description: "Quando não é possível entrar." })];
    expect(categoryPath(categories[1]!, categories)).toMatchObject({ id: "filha", path: "Agente / Erro de login", depth: 1, description: "Quando não é possível entrar." });
  });

  it("oculta grupos e categorias inativos, inclusive descendentes de uma categoria inativa", () => {
    const categories = [node("ativa"), node("grupo-inativo", { groupId: "g2" }), node("inativa", { status: "DISABLED" }), node("filha", { parentId: "inativa" })];
    expect(availableCategories(groups, categories).map(category => category.id)).toEqual(["ativa"]);
  });

  it("rejeita referências quebradas, pais de outro grupo e ciclos sem entrar em loop", () => {
    const categories = [node("sem-pai", { parentId: "ausente" }), node("pai", { groupId: "g2" }), node("outro-grupo", { parentId: "pai" }), node("a", { parentId: "b" }), node("b", { parentId: "a" })];
    expect(availableCategories(groups, categories)).toEqual([]);
    expect(categoryDescendants("a", categories)).toEqual(new Set(["a", "b"]));
  });

  it("encontra todos os descendentes para impedir que uma categoria vire filha de si mesma", () => {
    const categories = [node("a"), node("b", { parentId: "a" }), node("c", { parentId: "b" }), node("outra")];
    expect(categoryDescendants("a", categories)).toEqual(new Set(["a", "b", "c"]));
  });

  it("mantém categorias antigas sem grupo disponíveis para integrações compatíveis", () => {
    expect(availableCategories([], [node("antiga", { groupId: null })])).toMatchObject([{ id: "antiga", path: "antiga" }]);
  });

  it("reutiliza o mesmo cadastro sob Agente e Supervisor, inclusive seus detalhamentos", () => {
    const categories = [
      node("agent", { name: "Agente" }), node("supervisor", { name: "Supervisor" }),
      node("login", { name: "Erro de login", parentId: "agent", parentIds: ["agent", "supervisor"] }),
      node("password", { name: "Senha inválida", parentId: "login" }),
    ];
    const choices = availableCategories(groups, categories);
    expect(choices.filter(choice => choice.id === "login").map(choice => choice.pathIds)).toEqual([["agent", "login"], ["supervisor", "login"]]);
    expect(choices.filter(choice => choice.id === "password").map(choice => choice.path)).toEqual(["Agente / Erro de login / Senha inválida", "Supervisor / Erro de login / Senha inválida"]);
    expect(categoryDescendants("supervisor", categories)).toEqual(new Set(["supervisor", "login", "password"]));
  });

  it("oculta apenas o caminho inativo de uma categoria compartilhada", () => {
    const categories = [node("agent", { status: "DISABLED" }), node("supervisor"), node("login", { parentId: "agent", parentIds: ["agent", "supervisor"] })];
    expect(availableCategories(groups, categories).find(choice => choice.id === "login")?.pathIds).toEqual(["supervisor", "login"]);
    categories[2]!.status = "DISABLED";
    expect(availableCategories(groups, categories).some(choice => choice.id === "login")).toBe(false);
  });

  it("deduplica os pais legados e adicionais e não segue vínculos inválidos", () => {
    const categories = [node("root"), node("foreign", { groupId: "g2" }), node("child", { parentId: "root", parentIds: ["root", "foreign", "child"] })];
    expect(categoryParentIds(categories[2]!)).toEqual(["root", "foreign", "child"]);
    expect(categoryPaths(categories[2]!, categories).map(choice => choice.pathIds)).toEqual([["root", "child"]]);
  });
});
