import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";

const adminEmail = process.env.DEMO_ADMIN_EMAIL ?? "admin@polo.local";
const adminPassword = process.env.DEMO_ADMIN_PASSWORD ?? "Admin@PoloDesk2026";

async function login(page: Page, email = adminEmail, password = adminPassword) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar no Polo Desk" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
  await expect(page.locator("#workspace-navigation")).toBeAttached();
}

test("alterna e persiste o tema sem recarregar a aplicação", async ({ page }) => {
  await page.goto("/login");
  const secondPage = await page.context().newPage();
  await secondPage.goto("/login");
  await page.getByRole("button", { name: /Tema:.*Alterar tema/ }).click();
  await page.getByRole("menuitemradio", { name: /Escuro/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "dark");
  await expect(secondPage.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: /Tema:.*Alterar tema/ }).click();
  await page.getByRole("menuitemradio", { name: /Claro/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("button", { name: /Tema:.*Alterar tema/ }).click();
  await page.getByRole("menuitemradio", { name: /Sistema/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "system");
  await secondPage.close();
});

test("login, navegação e sidebar funcionam no desktop", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Fluxo específico de desktop");
  await login(page);

  await page.getByRole("button", { name: "Recolher menu lateral" }).click();
  await expect(page.locator(".workspace")).toHaveClass(/sidebar-collapsed/);
  await page.reload();
  await expect(page.locator(".workspace")).toHaveClass(/sidebar-collapsed/);

  await page.getByRole("link", { name: /Central de chamados/ }).click();
  await expect(page.getByRole("heading", { name: "Central de chamados" })).toBeVisible({ timeout: 30_000 });
});

test("drawer móvel abre, navega e não causa rolagem horizontal", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Fluxo específico de celular");
  await login(page);

  await page.getByRole("button", { name: "Abrir menu", exact: true }).click();
  await expect(page.locator("#workspace-navigation")).toHaveClass(/open/);
  const drawer = page.getByRole("dialog", { name: "Navegação lateral" });
  const closeDrawer = drawer.getByRole("button", { name: "Fechar menu", exact: true });
  await expect(closeDrawer).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(drawer.getByRole("button", { name: "Sair da conta", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(closeDrawer).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Abrir menu", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Abrir menu", exact: true }).click();
  await page.getByRole("link", { name: /Central de chamados/ }).click();
  await expect(page.getByRole("heading", { name: "Central de chamados" })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".ticket-card-list")).toBeVisible();

  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(hasHorizontalOverflow).toBe(false);
});

test("preserva a navegação permitida nos três perfis", async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Matriz funcional já coberta no desktop");
  const accounts = [
    { email: adminEmail, password: adminPassword, hasAdmin: true },
    { email: "tecnico@polo.local", password: process.env.DEMO_TECH_PASSWORD ?? "Tecnico@PoloDesk2026", hasAdmin: false },
    { email: "solicitante@polo.local", password: process.env.DEMO_REQUESTER_PASSWORD ?? "Solicitante@PoloDesk2026", hasAdmin: false },
  ];

  for (const account of accounts) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, account.email, account.password);
    await expect(page.getByRole("link", { name: "Central de chamados" })).toBeVisible();
    await expect(page.getByText("Administração", { exact: true })).toHaveCount(account.hasAdmin ? 1 : 0);
    await page.getByRole("button", { name: "Buscar chamados e acessar páginas" }).click();
    const commands = page.getByRole("dialog", { name: "Acesso rápido" });
    await expect(commands.getByRole("option", { name: /Central de chamados/ })).toBeVisible();
    await expect(commands.getByRole("option", { name: /Usuários e acessos/ })).toHaveCount(account.hasAdmin ? 1 : 0);
    await context.close();
  }
});

test("acesso rápido abre pelo teclado, mantém o foco e navega para a central", async ({ page }) => {
  await login(page);
  const trigger = page.getByRole("button", { name: "Buscar chamados e acessar páginas" });
  await trigger.focus();
  await page.keyboard.press("ControlOrMeta+k");

  const commands = page.getByRole("dialog", { name: "Acesso rápido" });
  const search = commands.getByRole("combobox", { name: "Buscar chamados ou páginas" });
  await expect(commands).toBeVisible();
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(commands).not.toBeVisible();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await search.fill("central de chamados");
  await search.press("ArrowDown");
  await expect(commands.getByRole("option", { name: /Central de chamados/, selected: true })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/chamados$/);
  await expect(page.getByRole("heading", { name: "Central de chamados", exact: true })).toBeVisible();
  await expect(commands).not.toBeVisible();
});

test("busca rápida preserva caracteres especiais e a barra digitada não reabre o menu", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Buscar chamados e acessar páginas" }).click();
  const search = page.getByRole("combobox", { name: "Buscar chamados ou páginas" });
  const query = "link / filial & teste";
  await search.fill(query);
  await search.press("Enter");

  await expect(page).toHaveURL((url) => url.pathname === "/chamados" && url.searchParams.get("busca") === query);
  const ticketSearch = page.getByRole("searchbox", { name: "Pesquisar chamados" });
  await expect(ticketSearch).toHaveValue(query);
  await ticketSearch.press("End");
  await ticketSearch.press("/");
  await expect(ticketSearch).toHaveValue(`${query}/`);
  await expect(page.getByRole("dialog", { name: "Acesso rápido" })).not.toBeVisible();
});

test("filtros sincronizam URL, formulário e remoção individual sem manter a página anterior", async ({ page }) => {
  await login(page);
  await page.goto("/chamados?busca=conectividade&status=EM_ATENDIMENTO&pagina=2");
  const search = page.getByRole("searchbox", { name: "Pesquisar chamados" });
  const status = page.getByRole("button", { name: "Filtrar por status" });
  await expect(search).toHaveValue("conectividade");
  await expect(status).toHaveText("Em atendimento");

  await search.fill("link / filial & teste");
  await status.click();
  await page.getByRole("option", { name: "Novo", exact: true }).click();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("busca") === "link / filial & teste"
    && url.searchParams.get("status") === "NOVO" && !url.searchParams.has("pagina"));

  await page.getByRole("link", { name: "Remover filtro de busca", exact: true }).click();
  await expect(page).toHaveURL((url) => !url.searchParams.has("busca") && url.searchParams.get("status") === "NOVO");
  await expect(search).toHaveValue("");
  await expect(status).toHaveText("Novo");
  await expect(page.getByRole("navigation", { name: "Atalhos de status" }).getByRole("link", { name: "Novos", exact: true })).toHaveAttribute("aria-current", "page");

  await page.getByRole("link", { name: "Limpar filtros", exact: true }).click();
  await expect(page).toHaveURL(/\/chamados$/);
  await expect(search).toHaveValue("");
  await expect(status).toHaveText("Todos os status");
});

test("atalhos de status preservam a busca e reiniciam a paginação", async ({ page }) => {
  await login(page);
  await page.goto("/chamados?busca=conectividade&pagina=2");
  const shortcuts = page.getByRole("navigation", { name: "Atalhos de status" });
  await shortcuts.getByRole("link", { name: "Em atendimento", exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("busca") === "conectividade"
    && url.searchParams.get("status") === "EM_ATENDIMENTO" && !url.searchParams.has("pagina"));
  await expect(page.getByRole("button", { name: "Filtrar por status" })).toHaveText("Em atendimento");
  await shortcuts.getByRole("link", { name: "Todos", exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("busca") === "conectividade"
    && !url.searchParams.has("status") && !url.searchParams.has("pagina"));
});

async function authenticateCatalogTest(page: Page) {
  const response = await page.request.post("/api/auth/sign-in/email", { data: { email: adminEmail, password: adminPassword }, headers: { Origin: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000" }, timeout: 90_000 });
  expect(response.ok()).toBe(true);
}

test("configurações separam produtos, categorias, subcategorias, tipos e prioridades e restauram o foco da gestão", async ({ page }, testInfo) => {
  await authenticateCatalogTest(page);
  await page.goto("/admin/configuracoes");
  const navigation = page.getByRole("navigation", { name: "Seções de configurações" });
  await expect(navigation.getByRole("link", { name: "Produtos" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Produtos" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("produtos.png"), fullPage: true });

  await navigation.getByRole("link", { name: "Categorias", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Categorias", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nova categoria", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Nova categoria", exact: true }).click();
  const categoryDialog = page.getByRole("dialog", { name: "Nova categoria", exact: true });
  await expect(categoryDialog.getByRole("textbox", { name: /Quando usar/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await navigation.getByRole("link", { name: "Subcategorias", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Subcategorias", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nova subcategoria", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Nova subcategoria", exact: true }).click();
  const subcategoryDialog = page.getByRole("dialog", { name: "Nova subcategoria", exact: true });
  await expect(subcategoryDialog.getByRole("group", { name: "Categorias desta subcategoria" })).toBeVisible();
  await expect(subcategoryDialog.getByRole("textbox", { name: /Quando usar/ })).toHaveCount(0);
  await expect(subcategoryDialog.getByRole("textbox", { name: "Nome da subcategoria", exact: true })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath("subcategoria-categorias.png"), fullPage: true });
  expect(await subcategoryDialog.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(false);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Nova subcategoria", exact: true })).toBeFocused();

  await navigation.getByRole("link", { name: "Tipos de chamado" }).click();
  await expect(page.getByRole("heading", { name: "Tipos de chamado", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Produtos" })).not.toBeVisible();
  await page.reload();
  await expect(navigation.getByRole("link", { name: "Tipos de chamado" })).toHaveAttribute("aria-current", "page");
  await navigation.getByRole("link", { name: "Prioridades" }).click();
  await expect(page.getByRole("heading", { name: "Prioridades", exact: true })).toBeVisible();
  await navigation.getByRole("link", { name: "Produtos" }).click();

  const manage = page.getByRole("button", { name: /^Gerenciar classificação de / }).first();
  if (await manage.isDisabled()) {
    await expect(page.getByText("Prepare os cadastros para gerenciar os produtos")).toBeVisible();
    return;
  }
  await manage.click();
  const dialog = page.getByRole("dialog", { name: /^Classificação de / });
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("categorias.png"), fullPage: true });
  expect(await dialog.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(false);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(manage).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});

test("abertura usa classificação progressiva e preserva o texto ao trocar o produto", async ({ page }, testInfo) => {
  await authenticateCatalogTest(page);
  await page.goto("/chamados/novo");
  const product = page.getByRole("button", { name: "Produto ou serviço", exact: true });
  const category = page.getByRole("button", { name: "Categoria", exact: true });
  await expect(category).toBeDisabled();
  await product.click();
  const options = page.getByRole("listbox", { name: "Opções disponíveis" }).getByRole("option");
  const productOptions = await options.allTextContents();
  if (!productOptions.length) {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alert").filter({ hasText: "produto com categoria ativa" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Abrir chamado", exact: true })).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath("abrir-chamado-sem-categorias.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    return;
  }
  await page.getByRole("option", { name: productOptions[0], exact: true }).click();
  await category.click();
  await options.first().click();
  await expect(page.locator('input[name="categoryId"]')).not.toHaveValue("");
  await expect(page.getByRole("status").filter({ hasText: "Classificação:" })).toBeVisible();
  await page.getByLabel("Assunto", { exact: true }).fill("Verificação da classificação");
  await page.getByLabel("Descrição", { exact: true }).fill("Texto preservado durante a escolha do produto.");

  if (productOptions.length > 1) {
    await product.click();
    await page.getByRole("option", { name: productOptions[1], exact: true }).click();
    await expect(page.locator('input[name="categoryId"]')).toHaveValue("");
    await expect(category).toHaveText("Selecione o problema ou solicitação");
    await expect(page.getByLabel("Assunto", { exact: true })).toHaveValue("Verificação da classificação");
    await expect(page.getByLabel("Descrição", { exact: true })).toHaveValue("Texto preservado durante a escolha do produto.");
  }
  await page.screenshot({ path: testInfo.outputPath("abrir-chamado.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});
