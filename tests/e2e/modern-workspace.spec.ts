import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, technician = false, requester = false) {
  const response = await page.request.post("/api/auth/sign-in/email", { data: {
    email: technician ? "tecnico@polo.local" : requester ? "solicitante@polo.local" : process.env.DEMO_ADMIN_EMAIL ?? "admin@polo.local",
    password: technician ? process.env.DEMO_TECH_PASSWORD ?? "Tecnico@PoloDesk2026" : requester ? process.env.DEMO_REQUESTER_PASSWORD ?? "Solicitante@PoloDesk2026" : process.env.DEMO_ADMIN_PASSWORD ?? "Admin@PoloDesk2026",
  }, headers: { Origin: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000" }, timeout: 90000 });
  expect(response.ok()).toBe(true);
}

test("novo chamado sobrepõe a fila, preserva rascunho e restaura foco e filtros", async ({ page }, testInfo) => {
  await login(page);
  await page.goto("/chamados?status=NOVO");
  await expect(page.locator("#workspace-navigation").getByRole("link", { name: "Abrir chamado" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Novo chamado", exact: true })).toHaveCount(1);
  const trigger = page.getByRole("link", { name: "Novo chamado", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Novo chamado", exact: true });
  await expect(dialog).toBeVisible({ timeout: process.env.PLAYWRIGHT_EXTERNAL_SERVER ? 120000 : 20000 });
  if (!testInfo.project.use.isMobile) {
    const bounds = await dialog.boundingBox();
    expect(bounds?.x).toBeGreaterThan(0);
    expect(bounds?.y).toBeGreaterThan(0);
  }
  const subject = dialog.getByLabel("Assunto", { exact: true });
  await expect(subject).toBeEnabled();
  await subject.fill("Rascunho de interface");
  await dialog.getByLabel("Descrição", { exact: true }).fill("Texto preservado ao fechar e reabrir a janela.");
  expect(await dialog.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("novo-chamado.png"), fullPage: true, animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL(/\/chamados\?status=NOVO$/);
  await expect(trigger).toBeFocused();
  await page.goForward(); await expect(dialog).toBeVisible();
  await expect(subject).toHaveValue("Rascunho de interface");
  await dialog.getByRole("button", { name: "Descartar rascunho" }).click();
  await expect(subject).toHaveValue("");
  await dialog.getByRole("button", { name: "Fechar novo chamado", exact: true }).click();
  await expect(dialog).not.toBeVisible();
});

test("dashboard gerencial e prévia da marca funcionam nos dois temas", async ({ page }, testInfo) => {
  await login(page); await page.goto("/");
  await expect(page.getByRole("heading", { name: "A operação agora", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cumprimento de SLA" })).toBeVisible();
  await page.getByText("7 dias", { exact: true }).click();
  await expect(page.getByRole("radio", { name: "7 dias", exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect(page).toHaveURL(/periodo=7/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("dashboard.png"), fullPage: true, animations: "disabled" });
  await page.goto("/admin/configuracoes?aba=aparencia");
  await expect(page.getByRole("heading", { name: "Sua marca, em cada atendimento" })).toBeVisible();
  const original = await page.getByLabel("Nome exibido", { exact: true }).inputValue();
  await page.getByLabel("Nome exibido", { exact: true }).fill("Prévia da minha central");
  await expect(page.locator(".brand-preview-menu strong")).toHaveText(["Prévia da minha central", "Prévia da minha central"]);
  await expect(page.locator(".sidebar .brand")).not.toHaveText("Prévia da minha central");
  await page.getByRole("button", { name: "Cancelar alterações" }).click();
  await expect(page.getByLabel("Nome exibido", { exact: true })).toHaveValue(original);
  await page.getByRole("button", { name: /Tema:.*Alterar tema/ }).click(); await page.getByRole("menuitemradio", { name: /Escuro/ }).click();
  await page.screenshot({ path: testInfo.outputPath("aparencia-escura.png"), fullPage: true, animations: "disabled" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test("técnicos e solicitantes recebem painéis próprios", async ({ page }) => {
  await login(page, true); await page.goto("/");
  await expect(page.getByLabel("Minha operação", { exact: true })).toBeVisible();
  await page.context().clearCookies();
  await login(page, false, true); await page.goto("/");
  await expect(page.getByRole("heading", { name: "Seus chamados", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Aguardando sua resposta/ }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cumprimento de SLA" })).toHaveCount(0);
});
