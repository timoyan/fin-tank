import { expect, type Page } from "@playwright/test";

export const DESKTOP = { width: 1280, height: 800 };
export const MOBILE = { width: 390, height: 844 };

export function workspaceNav(page: Page) {
  return page.getByRole("navigation", { name: "工作區" });
}

export function railSyncButton(page: Page) {
  return page
    .locator("header.ft-rail button")
    .filter({ hasText: /^(同步中…|即時|已同步|離線)/ });
}

export async function waitForSyncSettled(page: Page) {
  const btn = railSyncButton(page);
  await expect(btn).toBeVisible({ timeout: 15_000 });
  await expect(btn).toHaveAttribute("aria-busy", "false", { timeout: 20_000 });
  await expect(btn).not.toHaveAttribute("title", /^離線/, { timeout: 20_000 });
}

export async function triggerAndWaitSync(page: Page) {
  await waitForSyncSettled(page);
  const btn = railSyncButton(page);
  await btn.click();
  await expect(btn).toHaveAttribute("aria-busy", "false", { timeout: 20_000 });
  await expect(btn).not.toHaveAttribute("title", /^離線/, { timeout: 20_000 });
}

export async function registerFreshUser(
  page: Page,
  viewport: { width: number; height: number },
  nickname = "E2E User",
) {
  const email = `e2e_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
  await page.setViewportSize(viewport);
  await page.goto("/");
  await expect(page.getByText("Fin Tank").first()).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "還沒有帳號？註冊" }).click();
  await page.getByLabel("暱稱").fill(nickname);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/密碼/).fill("password123");
  await page.getByRole("button", { name: "註冊" }).click();

  const ready =
    viewport.width >= 768
      ? page.getByRole("button", { name: "登出" })
      : workspaceNav(page);
  const alert = page.getByRole("alert");
  await expect(ready.or(alert)).toBeVisible({ timeout: 45_000 });
  if (await alert.isVisible()) {
    throw new Error(`register failed: ${await alert.textContent()}`);
  }
  await expect(ready).toBeVisible();
  return email;
}

export async function addOtherTank(page: Page, name: string) {
  const settings = page.getByRole("region", { name: "設定" });
  await settings.getByRole("tab", { name: "帳戶" }).click();
  await expect(
    settings.getByRole("tablist", { name: "帳戶分段" }),
  ).toBeVisible();
  await settings.getByRole("tab", { name: "其他" }).click();
  await settings.getByTestId("funding-section-add-other").click();
  await settings.getByLabel("其他項目名稱").fill(name);
  await settings
    .getByTestId("funding-form-other")
    .getByRole("button", { name: "新增", exact: true })
    .click();
  await expect(settings.getByText(new RegExp(name))).toBeVisible();
}

export async function addExpenseCategory(
  page: Page,
  groupName: string,
  categoryName: string,
) {
  const settings = page.getByRole("region", { name: "設定" });
  await page.getByRole("tab", { name: /分類與科目|科目/ }).click();
  await page.getByLabel("新增群組").fill(groupName);
  await page.getByRole("button", { name: "新增群組" }).click();
  await expect(page.getByText(groupName).first()).toBeVisible();
  await page.getByLabel("科目名稱").fill(categoryName);
  await page.getByRole("button", { name: "新增科目" }).click();
  await expect(
    settings.getByRole("button", { name: `${categoryName} 更多操作` }),
  ).toBeVisible();
}
