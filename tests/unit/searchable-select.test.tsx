// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { SearchableSelect } from "@/components/searchable-select";
import { clearTicketDrafts, readTicketDraft } from "@/lib/ticket-draft";

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "showPopover", {
    configurable: true, value(this: HTMLElement) { this.style.display = "flex"; },
  });
});
afterEach(() => { cleanup(); sessionStorage.clear(); });
afterAll(() => { Reflect.deleteProperty(HTMLElement.prototype, "showPopover"); });

it("pesquisa sem acentos e preserva a seleção enviada, mesmo sem resultados", () => {
  const { container } = render(<form><label htmlFor="team">Equipe</label><SearchableSelect id="team" name="teamId" defaultValue="support"><option value="">Todas</option><option value="support">Suporte</option><option value="operations">Operação</option></SearchableSelect></form>);
  fireEvent.click(screen.getByRole("button", { name: "Equipe" }));
  const search = screen.getByRole("combobox", { name: "Pesquisar opções" });
  fireEvent.change(search, { target: { value: "operacao" } });
  expect(screen.getByRole("option", { name: "Operação" })).toBeTruthy();
  fireEvent.change(search, { target: { value: "inexistente" } });
  expect(screen.queryByRole("option", { name: "Operação" })).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Nenhuma opção encontrada");
  expect(new FormData(container.querySelector("form")!).get("teamId")).toBe("support");
});

it("seleciona com teclado e devolve o foco sem trocar a seleção ao cancelar", () => {
  const { container } = render(<form><SearchableSelect aria-label="Equipe" name="team" defaultValue="a"><option value="a">Suporte</option><option value="b">Operação</option></SearchableSelect></form>);
  const trigger = screen.getByRole("button", { name: "Equipe" });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  const search = screen.getByRole("combobox", { name: "Pesquisar opções" });
  fireEvent.keyDown(search, { key: "ArrowDown" });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(trigger.textContent).toContain("Operação");
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  const nextSearch = screen.getByRole("combobox", { name: "Pesquisar opções" });
  fireEvent.change(nextSearch, { target: { value: "suporte" } });
  fireEvent.keyDown(nextSearch, { key: "Escape" });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(new FormData(container.querySelector("form")!).get("team")).toBe("b");
});

it("mantém a validação obrigatória e coloca o foco no seletor visível", () => {
  const { container } = render(<form><fieldset><SearchableSelect aria-label="Equipe" name="team" required defaultValue="">
    <option value="" disabled>Selecione</option><option value="support">Suporte</option>
  </SearchableSelect></fieldset></form>);
  const form = container.querySelector("form")!;
  const trigger = screen.getByRole("button", { name: "Equipe" });
  act(() => { expect(form.checkValidity()).toBe(false); });
  expect(screen.getByRole("alert").textContent).toBe("Selecione uma opção.");
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("option", { name: "Suporte" }));
  expect(form.checkValidity()).toBe(true);
  expect(new FormData(form).get("team")).toBe("support");
});

it("trata rascunhos inválidos e remove somente chaves de rascunho ao sair", () => {
  sessionStorage.setItem("polo-ticket-draft:org:user", "invalid");
  sessionStorage.setItem("unrelated", "keep");
  expect(readTicketDraft("polo-ticket-draft:org:user")).toBeNull();
  sessionStorage.setItem("polo-ticket-draft:org:user", JSON.stringify({ subject: "Texto", categoryPathIds: [12], description: false }));
  expect(readTicketDraft("polo-ticket-draft:org:user")).toEqual({ subject: "Texto" });
  clearTicketDrafts(); expect(sessionStorage.getItem("polo-ticket-draft:org:user")).toBeNull(); expect(sessionStorage.getItem("unrelated")).toBe("keep");
});
