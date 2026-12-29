import { expect, test } from "@playwright/test";
import {
  DESKTOP,
  registerFreshUser,
  waitForSyncSettled,
  workspaceNav,
} from "./helpers";

async function seedPersonalExpense(page: import("@playwright/test").Page) {
  await workspaceNav(page)
    .getByRole("link", { name: "個人", exact: true })
    .click();
  await page.getByRole("link", { name: "設定", exact: true }).click();
  const settings = page.getByRole("region", { name: "設定" });
  await settings.getByRole("tab", { name: "帳戶" }).click();
  await settings.getByRole("tab", { name: "其他" }).click();
  await settings.getByTestId("funding-section-add-other").click();
  await settings.getByLabel("其他項目名稱").fill("身上現金");
  await settings
    .getByTestId("funding-form-other")
    .getByRole("button", { name: "新增" })
    .click();
  await page.getByRole("tab", { name: /分類與科目|科目/ }).click();
  await page.getByLabel("新增群組").fill("日常支出");
  await page.getByRole("button", { name: "新增群組" }).click();
  await page.getByLabel("科目名稱").fill("午餐");
  await page.getByRole("button", { name: "新增科目" }).click();
  await workspaceNav(page)
    .getByRole("link", { name: "個人", exact: true })
    .click();
  await page.getByRole("button", { name: "記帳" }).click();
  await page.getByRole("combobox", { name: "記帳科目" }).click();
  await page.getByRole("option", { name: /午餐/ }).click();
  await page.getByPlaceholder("備註說明...").fill("128 E2E 午餐");
  await page.getByRole("combobox", { name: "支付來源" }).click();
  await page.getByRole("option", { name: /身上現金/ }).click();
  await page.getByPlaceholder("金額 (正數)").fill("88");
  await page.getByRole("button", { name: "儲存" }).click();
  await expect(page.getByText("128 E2E 午餐").first()).toBeVisible({
    timeout: 15_000,
  });
  await waitForSyncSettled(page);
}

test.describe("128 personal ?tx= deep link", () => {
  test.describe.configure({ timeout: 180_000 });

  test("overview link, close clears query, dashboard redirect opens edit", async ({
    page,
  }) => {
    await registerFreshUser(page, DESKTOP);
    await seedPersonalExpense(page);

    await workspaceNav(page)
      .getByRole("link", { name: "總覽", exact: true })
      .click();

    const txLink = page.getByRole("link", {
      name: /128 E2E 午餐.*編輯流水/,
    });
    await expect(txLink).toBeVisible({ timeout: 20_000 });
    const href = await txLink.getAttribute("href");
    expect(href).toBeTruthy();
    if (!href) {
      throw new Error("overview tx link missing href");
    }
    const txId = new URL(href, "http://127.0.0.1").searchParams.get("tx");
    expect(txId).toBeTruthy();
    if (!txId) {
      throw new Error("overview tx link missing ?tx=");
    }

    await txLink.click();
    await expect(page).toHaveURL(new RegExp(`/personal\\?.*tx=${txId}`));
    await expect(
      page.getByRole("heading", { name: "📝 修正紀錄" }),
    ).toBeVisible();
    await expect(page.getByPlaceholder("備註說明...")).toHaveValue(
      "128 E2E 午餐",
    );

    await page.getByRole("button", { name: "關閉" }).click();
    await expect(page).not.toHaveURL(new RegExp(`tx=${txId}`), {
      timeout: 10_000,
    });

    await page.goto(`/dashboard?tx=${encodeURIComponent(txId)}`);
    await expect(page).toHaveURL(new RegExp(`/personal\\?.*tx=${txId}`));
    await expect(
      page.getByRole("heading", { name: "📝 修正紀錄" }),
    ).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByPlaceholder("備註說明...")).toHaveValue(
      "128 E2E 午餐",
    );
  });
});
