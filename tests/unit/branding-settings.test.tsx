// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BrandingSettings } from "@/components/branding-settings";
import { DEFAULT_BRANDING } from "@/lib/branding";

vi.mock("@/app/(workspace)/admin/branding-actions", () => ({ saveBrandingAction: vi.fn() }));
afterEach(cleanup);

it("restaurar o padrão remove o erro de um arquivo descartado e permite salvar", async () => {
  render(<BrandingSettings initial={{ ...DEFAULT_BRANDING, displayName: "Minha Central" }} />);
  await act(async () => { await new Promise(requestAnimationFrame); });
  fireEvent.change(screen.getByLabelText("Logo da organização"), { target: { files: [new File(["invalid"], "logo.svg", { type: "image/svg+xml" })] } });
  expect((screen.getByRole("button", { name: "Salvar alterações" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Restaurar padrão na prévia" }));
  expect((screen.getByRole("button", { name: "Salvar alterações" }) as HTMLButtonElement).disabled).toBe(false);
  expect((screen.getByLabelText("Nome exibido") as HTMLInputElement).value).toBe("Polo Desk");
  fireEvent.click(screen.getByRole("button", { name: "Cancelar alterações" }));
  expect((screen.getByLabelText("Nome exibido") as HTMLInputElement).value).toBe("Minha Central");
});

it("remover a logo existente descarta o arquivo inválido e sua mensagem de erro", async () => {
  render(<BrandingSettings initial={{ ...DEFAULT_BRANDING, logoKey: "org/branding/logo.png", logoVersion: "old" }} />);
  await act(async () => { await new Promise(requestAnimationFrame); });
  fireEvent.change(screen.getByLabelText("Logo da organização"), { target: { files: [new File(["invalid"], "logo.txt", { type: "text/plain" })] } });
  expect(screen.getByRole("alert").textContent).toContain("Use PNG");
  fireEvent.click(screen.getByRole("button", { name: "Remover logo" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect((screen.getByRole("button", { name: "Salvar alterações" }) as HTMLButtonElement).disabled).toBe(false);
});
