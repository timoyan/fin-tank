import { expect, type Page, test } from "@playwright/test";

/** Desktop shell — Header tabs. */
const DESKTOP = { width: 1280, height: 800 };
/** Narrow viewport — MobileLayout (<768). */
const MOBILE = { width: 390, height: 844 };

function workspaceNav(page: Page) {
  return page.getByRole("navigation", { name: "工作區" });
}

async function registerFreshUser(
  page: Page,
  viewport: { width: number; height: number },
  ready: () => ReturnType<Page["locator"]>,
) {
  const email = `e2e_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
  await page.setViewportSize(viewport);
  await page.goto("/");
  await expect(page.getByText("Fin Tank").first()).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "還沒有帳號？註冊" }).click();
  await page.getByLabel("暱稱").fill("E2E User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/密碼/).fill("password123");
  await page.getByRole("button", { name: "註冊" }).click();

  const alert = page.getByRole("alert");
  await expect(ready().or(alert)).toBeVisible({ timeout: 45_000 });
  if (await alert.isVisible()) {
    throw new Error(`register failed: ${await alert.textContent()}`);
  }
  await expect(ready()).toBeVisible();
  return email;
}

test.describe("fin-tank authenticated desktop shell", () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ page }) => {
    await registerFreshUser(page, DESKTOP, () =>
      page.getByRole("button", { name: "登出" }),
    );
  });

  test("lands on dashboard with workspace tabs", async ({ page }) => {
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText("E2E User").first()).toBeVisible();
    const nav = workspaceNav(page);
    await expect(nav).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "總覽", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "個人", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "帳本", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "投資", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "排程", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "退休", exact: true }),
    ).toBeVisible();
    const monthlyStats = page.getByRole("group", { name: "本月統計" });
    await expect(monthlyStats).toBeVisible();
    await expect(monthlyStats).toContainText("結餘");
  });

  test("shows personal panels after navigating to /personal", async ({
    page,
  }) => {
    await workspaceNav(page)
      .getByRole("link", { name: "個人", exact: true })
      .click();
    await expect(page).toHaveURL(/\/personal/);
    await expect(page.locator("h2:has-text('財務水箱')")).toBeVisible();
    await expect(page.locator("h2:has-text('📈 投資持倉')")).toHaveCount(0);
    await expect(page.locator("h2:has-text('📒 交易流水')")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "設定", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "統計" })).toBeVisible();
  });

  test("opens month report from personal toolbar", async ({ page }) => {
    await workspaceNav(page)
      .getByRole("link", { name: "個人", exact: true })
      .click();
    await page.getByRole("button", { name: "統計" }).click();
    await expect(
      page.getByRole("dialog", { name: "統計", exact: true }),
    ).toBeVisible();
  });

  test("opens share workspace from header", async ({ page }) => {
    await workspaceNav(page)
      .getByRole("link", { name: "帳本", exact: true })
      .click();
    await expect(page).toHaveURL(/\/share/);
    await expect(page.locator("h2:has-text('共享帳本')")).toBeVisible();
    await workspaceNav(page)
      .getByRole("link", { name: "投資", exact: true })
      .click();
    await expect(page).toHaveURL(/shareTab=portfolio/);
    await expect(page.locator("h2:has-text('共享投資簿')")).toBeVisible();
  });
});

test.describe("fin-tank B1 auth UI", () => {
  test.describe.configure({ timeout: 90_000 });

  test("login failure message; logout returns to login; nickname visible", async ({
    page,
  }) => {
    const email = await registerFreshUser(page, DESKTOP, () =>
      page.getByRole("button", { name: "登出" }),
    );
    await expect(page.getByText("E2E User").first()).toBeVisible();

    await page.getByRole("button", { name: "登出" }).click();
    await expect(page.getByText("Fin Tank").first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole("button", { name: "登入" })).toBeVisible();

    await page.getByLabel("Email").fill(email);
    await page.getByLabel(/密碼/).fill("wrong-password");
    await page.getByRole("button", { name: "登入" }).click();
    await expect(page.getByRole("alert")).toContainText(/帳號或密碼錯誤/);
  });
});

test.describe("fin-tank B2 personal expense smoke", () => {
  test.describe.configure({ timeout: 120_000 });

  test("add expense transaction and see it in personal flow", async ({
    page,
  }) => {
    await registerFreshUser(page, DESKTOP, () =>
      page.getByRole("button", { name: "登出" }),
    );

    await workspaceNav(page)
      .getByRole("link", { name: "個人", exact: true })
      .click();
    await expect(page).toHaveURL(/\/personal/);

    // Seed funding + expense category via settings
    await page.getByRole("link", { name: "設定", exact: true }).click();
    await expect(page).toHaveURL(/\/settings/);
    const settings = page.getByRole("region", { name: "設定" });
    await expect(settings).toBeVisible();

    await settings.getByRole("tab", { name: "帳戶" }).click();
    await expect(
      settings.getByRole("tablist", { name: "帳戶分段" }),
    ).toBeVisible();
    await settings.getByRole("tab", { name: "其他" }).click();
    await settings.getByTestId("funding-section-add-other").click();
    await settings.getByLabel("其他項目名稱").fill("身上現金");
    await settings
      .getByTestId("funding-form-other")
      .getByRole("button", { name: "新增" })
      .click();
    await expect(settings.getByText(/身上現金/)).toBeVisible();

    await page.getByRole("tab", { name: /分類與科目|科目/ }).click();
    await page.getByLabel("新增群組").fill("日常支出");
    await page.getByRole("button", { name: "新增群組" }).click();
    await expect(page.getByText("日常支出").first()).toBeVisible();
    await page.getByLabel("科目名稱").fill("午餐");
    await page.getByRole("button", { name: "新增科目" }).click();
    await expect(
      settings.getByRole("button", { name: "午餐 更多操作" }),
    ).toBeVisible();

    await workspaceNav(page)
      .getByRole("link", { name: "個人", exact: true })
      .click();
    await expect(page).toHaveURL(/\/personal/);

    await page.getByRole("button", { name: "記帳" }).click();
    await expect(page.getByText("✨ 新增明細")).toBeVisible();

    await page.getByRole("combobox", { name: "記帳科目" }).click();
    await page.getByRole("option", { name: /午餐/ }).click();

    await page.getByPlaceholder("備註說明...").fill("B2 煙測午餐");

    await page.getByRole("combobox", { name: "支付來源" }).click();
    await page.getByRole("option", { name: /身上現金/ }).click();

    await page.getByPlaceholder("金額 (正數)").fill("88");
    await page.getByRole("button", { name: "儲存" }).click();

    await expect(page.getByText("B2 煙測午餐").first()).toBeVisible({
      timeout: 15_000,
    });
  });
});

test.describe("fin-tank shared portfolio smoke", () => {
  test.describe.configure({ timeout: 120_000 });

  test("create investment book and record capital contribute", async ({
    page,
  }) => {
    await registerFreshUser(page, DESKTOP, () =>
      page.getByRole("button", { name: "登出" }),
    );

    await workspaceNav(page)
      .getByRole("link", { name: "投資", exact: true })
      .click();
    await expect(page).toHaveURL(/shareTab=portfolio/);
    await expect(page.locator("h2:has-text('共享投資簿')")).toBeVisible();

    await page.getByRole("button", { name: "新增", exact: true }).click();
    await expect(page.getByText("新增投資簿")).toBeVisible();
    await page.getByPlaceholder("例如：家庭 ETF").fill("E2E 投資簿");
    await page.getByRole("button", { name: "建立", exact: true }).click();

    await expect(page.getByText("資本流水")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("E2E 投資簿").first()).toBeVisible();

    await page.getByRole("button", { name: "增資", exact: true }).click();
    await page.getByLabel("資本對象").click();
    await page.getByRole("option").first().click();
    await page.getByPlaceholder("金額").fill("250");
    await page.getByRole("button", { name: "記一筆", exact: true }).click();

    await expect(page.getByText("已儲存")).toBeVisible({ timeout: 10_000 });
    await expect(
      page.getByRole("cell", { name: "增資" }).first(),
    ).toBeVisible();
  });
});

test.describe("fin-tank authenticated mobile shell (M6)", () => {
  test.describe.configure({ timeout: 90_000 });
  test.use({ viewport: MOBILE });

  test.beforeEach(async ({ page }) => {
    await registerFreshUser(page, MOBILE, () => workspaceNav(page));
  });

  test("registers and lands on mobile dashboard", async ({ page }) => {
    await expect(page).toHaveURL(/\/dashboard/);
    const monthlyStats = page.getByRole("group", { name: "本月統計" });
    await expect(monthlyStats).toBeVisible();
    await expect(monthlyStats).toContainText("結餘");
    const nav = workspaceNav(page);
    await expect(
      nav.getByRole("link", { name: "總覽", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "個人", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "共享", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "更多", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "選單" })).toHaveCount(0);
  });

  test("mobile personal segment and share list", async ({ page }) => {
    await workspaceNav(page)
      .getByRole("link", { name: "個人", exact: true })
      .click();
    await expect(page).toHaveURL(/\/personal/);
    await expect(
      page.getByRole("navigation", { name: "個人區塊" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "流水" })).toBeVisible();
    await expect(page.getByRole("button", { name: "帳戶" })).toBeVisible();
    await expect(page.getByRole("button", { name: "記帳" })).toBeVisible();

    await workspaceNav(page)
      .getByRole("link", { name: "共享", exact: true })
      .click();
    await expect(page).toHaveURL(/\/share/);
    await expect(page.locator("h2:has-text('共享帳本')")).toBeVisible();

    await page.getByRole("button", { name: "投資", exact: true }).click();
    await expect(page.locator("h2:has-text('共享投資簿')")).toBeVisible();
    await page.getByRole("button", { name: "新增", exact: true }).click();
    await page.getByPlaceholder("例如：家庭 ETF").fill("手機投資簿");
    await page.getByRole("button", { name: "建立", exact: true }).click();
    await expect(page.getByText("資本流水")).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("button", { name: "記一筆資本" }),
    ).toBeVisible();
  });
});
