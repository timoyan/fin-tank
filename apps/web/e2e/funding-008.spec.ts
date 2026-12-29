import { expect, type Page, test } from "@playwright/test";

/** Desktop shell — Header tabs. */
const DESKTOP = { width: 1280, height: 800 };
/** Narrow viewport — MobileLayout (<768). */
const MOBILE = { width: 390, height: 844 };

function workspaceNav(page: Page) {
  return page.getByRole("navigation", { name: "工作區" });
}

async function registerFreshUser(page: Page) {
  const email = `e2e_fund_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
  await page.setViewportSize(DESKTOP);
  await page.goto("/");
  await expect(page.getByText("Fin Tank").first()).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "還沒有帳號？註冊" }).click();
  await page.getByLabel("暱稱").fill("Funding E2E");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/密碼/).fill("password123");
  await page.getByRole("button", { name: "註冊" }).click();
  await expect(page.getByRole("button", { name: "登出" })).toBeVisible({
    timeout: 45_000,
  });
  return email;
}

async function openAccountsTab(page: Page) {
  await workspaceNav(page)
    .getByRole("link", { name: "個人", exact: true })
    .click();
  await page.getByRole("link", { name: "設定", exact: true }).click();
  await expect(page).toHaveURL(/\/settings/);
  const settings = page.getByRole("region", { name: "設定" });
  await expect(settings).toBeVisible();
  await settings.getByRole("tab", { name: "帳戶" }).click();
  await expect(
    settings.getByRole("tablist", { name: "帳戶分段" }),
  ).toBeVisible();
  await expect(settings.getByRole("tab", { name: "銀行" })).toBeVisible();
  await expect(settings.getByRole("tab", { name: "其他" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "遷移舊水箱" })).toHaveCount(
    0,
  );
  return settings;
}

async function openBankCreate(page: Page) {
  await page.getByTestId("funding-section-add-bank").click();
  await page.getByRole("menuitem", { name: "銀行" }).click();
}

async function openChildCreate(page: Page) {
  await page.getByTestId("funding-section-add-bank").click();
  await page.getByRole("menuitem", { name: "帳號／信用卡" }).click();
}

test.describe("008 funding (no legacy migration UI)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("settings accounts: 銀行｜其他 headings only (no migration panel)", async ({
    page,
  }) => {
    await registerFreshUser(page);
    await openAccountsTab(page);
  });

  test("IA: bank children; other pay flags; statement day", async ({
    page,
  }) => {
    await registerFreshUser(page);
    const settings = await openAccountsTab(page);

    await expect(page.getByRole("button", { name: /新增水箱/ })).toHaveCount(0);

    await openBankCreate(page);
    await page.getByLabel("銀行名稱").fill("國泰世華");
    await page.getByLabel("大概出帳日").fill("15");
    await page.getByRole("button", { name: "建立銀行" }).click();
    const bankTitle = page.locator("strong", { hasText: "國泰世華" });
    await bankTitle.scrollIntoViewIfNeeded();
    await expect(bankTitle).toBeVisible();

    await openChildCreate(page);
    const childForm = page.getByTestId("funding-form-child");
    await childForm.getByLabel("選擇銀行").click();
    await page.getByRole("option", { name: "國泰世華" }).click();
    await childForm.getByLabel("帳號或信用卡名稱").fill("活存 TWD");
    await childForm.getByRole("button", { name: "新增", exact: true }).click();
    await expect(page.getByText(/帳 · 活存 TWD/)).toBeVisible();

    await openChildCreate(page);
    await childForm.getByLabel("選擇銀行").click();
    await page.getByRole("option", { name: "國泰世華" }).click();
    await childForm.getByLabel("帳號類型").click();
    await page.getByRole("option", { name: /信用卡/ }).click();
    await childForm.getByLabel("帳號或信用卡名稱").fill("CUBE 卡");
    await childForm.getByLabel("卡號末四碼").fill("6126");
    await childForm.getByRole("button", { name: "新增", exact: true }).click();
    await expect(page.getByText(/卡 · CUBE 卡/)).toBeVisible();
    await expect(page.getByText(/支付用（不顯示未付）/)).toBeVisible();

    await page.getByRole("button", { name: "編輯" }).first().click();
    await expect(page.getByRole("button", { name: "儲存銀行" })).toBeVisible();
    await expect(page.getByLabel("大概出帳日")).toHaveValue("15");
    await page.getByLabel("大概出帳日").fill("20");
    await page.getByRole("button", { name: "儲存銀行" }).click();
    await page.getByRole("button", { name: "編輯" }).first().click();
    await expect(page.getByLabel("大概出帳日")).toHaveValue("20");
    await page.getByRole("button", { name: "取消" }).click();

    await settings.getByRole("tab", { name: "其他" }).click();
    await settings.getByTestId("funding-section-add-other").click();
    const otherForm = page.getByTestId("funding-form-other");
    await otherForm.getByLabel("其他項目名稱").fill("身上現金");
    await otherForm.getByRole("button", { name: "新增", exact: true }).click();
    await expect(page.getByText(/身上現金/)).toBeVisible();

    await settings.getByTestId("funding-section-add-other").click();
    await otherForm.getByLabel("其他項目名稱").fill("悠遊卡");
    await otherForm.getByRole("button", { name: "新增", exact: true }).click();
    const easyCardItem = page
      .getByRole("listitem")
      .filter({ hasText: "悠遊卡" });
    await expect(easyCardItem).toBeVisible();
    await expect(easyCardItem).toContainText(/其他 · TWD · 可支付/);

    await settings.getByTestId("funding-section-add-other").click();
    await otherForm.getByLabel("其他項目名稱").fill("禮券");
    await otherForm.getByLabel(/可作為支付來源/).uncheck();
    await otherForm.getByRole("button", { name: "新增", exact: true }).click();
    const voucherItem = page.getByRole("listitem").filter({ hasText: "禮券" });
    await expect(voucherItem).toBeVisible();
    await expect(voucherItem).toContainText(/其他 · TWD · 不可支付/);
  });

  test("narrow settings accounts can create bank", async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const email = `e2e_mfund_${Date.now()}@example.com`;
    await page.goto("/");
    await expect(page.getByText("Fin Tank").first()).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("button", { name: "還沒有帳號？註冊" }).click();
    await page.getByLabel("暱稱").fill("Mobile Fund");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel(/密碼/).fill("password123");
    await page.getByRole("button", { name: "註冊" }).click();
    await expect(workspaceNav(page)).toBeVisible({ timeout: 45_000 });

    await workspaceNav(page)
      .getByRole("link", { name: "更多", exact: true })
      .click();
    await page.getByRole("button", { name: "設定", exact: true }).click();
    await page.getByRole("tab", { name: "帳戶" }).click();
    await expect(page.getByRole("heading", { name: "遷移舊水箱" })).toHaveCount(
      0,
    );
    await page.getByTestId("funding-section-add-bank").click();
    await page.getByRole("menuitem", { name: "銀行" }).click();
    await page.getByLabel("銀行名稱").fill("窄螢幕銀行");
    await page.getByRole("button", { name: "建立銀行" }).click();
    const bankTitle = page.locator("strong", { hasText: "窄螢幕銀行" });
    await bankTitle.scrollIntoViewIfNeeded();
    await expect(bankTitle).toBeVisible();
  });
});
