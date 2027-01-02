import { expect, type Route, test } from "@playwright/test";
import {
  addExpenseCategory,
  addOtherTank,
  DESKTOP,
  MOBILE,
  railSyncButton,
  registerFreshUser,
  triggerAndWaitSync,
  waitForSyncSettled,
  workspaceNav,
} from "./helpers";

test.describe("fin-tank B3 transfer, schedule idempotency, offline sync", () => {
  test.describe.configure({ timeout: 120_000 });

  test("B3 transfer persists across sync and reload", async ({ page }) => {
    await registerFreshUser(page, DESKTOP);

    await page.getByRole("link", { name: "設定", exact: true }).click();
    await expect(page).toHaveURL(/\/settings/);
    await addOtherTank(page, "身上現金");
    await addOtherTank(page, "緊急預備金");

    await workspaceNav(page)
      .getByRole("link", { name: "個人", exact: true })
      .click();
    await expect(page).toHaveURL(/\/personal/);

    await page.getByRole("button", { name: "記帳" }).click();
    await expect(page.getByText("✨ 新增明細")).toBeVisible();

    await page.getByLabel("轉帳模式（資產搬家，不計入試算表）").check();

    const source = page.getByRole("combobox", { name: "支付來源" });
    await source.click();
    await page.getByRole("option", { name: /身上現金/ }).click();

    const dest = page.getByRole("combobox", { name: "轉入帳戶" });
    await dest.click();
    await page.getByRole("option", { name: /緊急預備金/ }).click();

    await page.getByPlaceholder("備註說明...").fill("B3 轉帳測試");
    await page.getByPlaceholder("金額 (正數)").fill("500");
    await page.getByRole("button", { name: "儲存", exact: true }).click();

    await expect(page.getByText("B3 轉帳測試").first()).toBeVisible({
      timeout: 15_000,
    });

    await triggerAndWaitSync(page);
    await page.reload();
    await expect(page).toHaveURL(/\/personal/);
    await expect(page.getByText("B3 轉帳測試").first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("B3 schedule idempotency deduplicates across repeated syncs", async ({
    page,
  }) => {
    await registerFreshUser(page, DESKTOP);

    await page.getByRole("link", { name: "設定", exact: true }).click();
    await expect(page).toHaveURL(/\/settings/);
    await addOtherTank(page, "身上現金");
    await addExpenseCategory(page, "固定支出", "訂閱費");

    await workspaceNav(page)
      .getByRole("link", { name: "排程", exact: true })
      .click();
    await expect(page).toHaveURL(/\/schedule/);

    await page.getByRole("button", { name: "＋ 新增排程" }).click();
    await page.getByLabel("排程名稱").fill("B3 每日防重測試");

    const catCombo = page.getByRole("combobox", { name: "關聯科目" });
    await catCombo.click();
    await page.getByRole("option", { name: /訂閱費/ }).click();

    await page.getByLabel("金額 (TWD)").fill("120");

    const accountCombo = page
      .getByTestId("schedule-section-amount")
      .getByRole("combobox", { name: "出入金帳戶" });
    await accountCombo.click();
    await page.getByRole("option", { name: /身上現金/ }).click();

    const freqCombo = page
      .getByTestId("schedule-section-frequency")
      .getByRole("combobox", { name: "週期" });
    await freqCombo.click();
    await page.getByRole("option", { name: "每日", exact: true }).click();
    await page.getByLabel("每隔幾天").fill("1");

    await page.getByRole("button", { name: "儲存排程" }).click();
    await expect(page.getByText("B3 每日防重測試").first()).toBeVisible({
      timeout: 15_000,
    });

    await triggerAndWaitSync(page);
    await page.reload();
    await expect(page).toHaveURL(/\/schedule/);
    await triggerAndWaitSync(page);

    await workspaceNav(page)
      .getByRole("link", { name: "個人", exact: true })
      .click();
    await expect(page).toHaveURL(/\/personal/);
    await expect(page.getByText("B3 每日防重測試")).toHaveCount(1, {
      timeout: 15_000,
    });
  });

  test("B3 offline expense renders optimistically and syncs after reconnect", async ({
    page,
  }) => {
    await registerFreshUser(page, DESKTOP);

    await page.getByRole("link", { name: "設定", exact: true }).click();
    await expect(page).toHaveURL(/\/settings/);
    await addOtherTank(page, "身上現金");
    await addExpenseCategory(page, "日常", "咖啡");

    await workspaceNav(page)
      .getByRole("link", { name: "個人", exact: true })
      .click();
    await expect(page).toHaveURL(/\/personal/);

    const addTxBtn = page.getByRole("button", { name: "記帳" });
    await expect(addTxBtn).toBeVisible();
    await addTxBtn.click();
    await expect(page.getByText("✨ 新增明細")).toBeVisible();
    await page.getByRole("button", { name: "關閉", exact: true }).click();
    await expect(page.getByText("✨ 新增明細")).toBeHidden();
    await expect(page.locator(".drawer-panel.open")).toHaveCount(0);

    await waitForSyncSettled(page);

    const abortApi = (route: Route) => route.abort("internetdisconnected");
    await page.route("**/api/**", abortApi);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        get: () => false,
      });
      window.dispatchEvent(new Event("offline"));
    });
    await expect(railSyncButton(page)).toContainText(/離線/);

    await page.getByRole("button", { name: "記帳" }).click();
    await expect(page.getByText("✨ 新增明細")).toBeVisible();

    await page.getByRole("combobox", { name: "記帳科目" }).click();
    await page.getByRole("option", { name: /咖啡/ }).click();

    await page.getByPlaceholder("備註說明...").fill("B3 離線咖啡");

    await page.getByRole("combobox", { name: "支付來源" }).click();
    await page.getByRole("option", { name: /身上現金/ }).click();

    await page.getByPlaceholder("金額 (正數)").fill("65");
    await page.getByRole("button", { name: "儲存", exact: true }).click();

    await expect(page.getByText("B3 離線咖啡").first()).toBeVisible({
      timeout: 15_000,
    });

    await page.unroute("**/api/**", abortApi);
    await page.evaluate(() => {
      delete (navigator as unknown as { onLine?: boolean }).onLine;
      window.dispatchEvent(new Event("online"));
    });

    await triggerAndWaitSync(page);
    await page.reload();
    await expect(page).toHaveURL(/\/personal/);
    await expect(page.getByText("B3 離線咖啡").first()).toBeVisible({
      timeout: 15_000,
    });
  });
});

test.describe("fin-tank B4 dual-context shared ledger invite & sync", () => {
  test.describe.configure({ timeout: 150_000 });

  test("owner invites editor and both see synced expense", async ({
    browser,
  }) => {
    const ownerCtx = await browser.newContext({ viewport: DESKTOP });
    const inviteeCtx = await browser.newContext({ viewport: DESKTOP });

    try {
      const pageOwner = await ownerCtx.newPage();
      const pageInvitee = await inviteeCtx.newPage();

      await registerFreshUser(pageOwner, DESKTOP, "Owner E2E");
      await registerFreshUser(pageInvitee, DESKTOP, "Invitee E2E");

      await workspaceNav(pageOwner)
        .getByRole("link", { name: "帳本", exact: true })
        .click();
      await expect(pageOwner).toHaveURL(/\/share/);
      await expect(pageOwner.locator("h2:has-text('共享帳本')")).toBeVisible();

      await pageOwner
        .getByRole("button", { name: "新增", exact: true })
        .click();
      await pageOwner.getByPlaceholder("例：2026 東京").fill("B4 雙人帳本");
      await pageOwner
        .getByRole("button", { name: "建立", exact: true })
        .click();

      await expect(pageOwner.getByText("B4 雙人帳本").first()).toBeVisible({
        timeout: 15_000,
      });
      await waitForSyncSettled(pageOwner);

      await pageOwner
        .getByRole("tab", { name: "成員與邀請", exact: true })
        .click();

      await pageOwner.getByRole("combobox", { name: "加入後角色" }).click();
      await pageOwner
        .getByRole("option", { name: "編輯", exact: true })
        .click();

      await pageOwner.getByRole("button", { name: "建立邀請連結" }).click();

      const tokenWarn = pageOwner.getByText(
        "請立刻複製（之後無法再看完整連結）",
      );
      await expect(tokenWarn).toBeVisible({ timeout: 15_000 });
      const inviteUrl = (
        await tokenWarn.locator("xpath=following-sibling::div[1]").textContent()
      )?.trim();
      expect(inviteUrl).toBeTruthy();

      const dialogMsgPromise = new Promise<string>((resolve) => {
        pageInvitee.once("dialog", async (dialog) => {
          const msg = dialog.message();
          await dialog.accept();
          resolve(msg);
        });
      });
      await pageInvitee.goto(inviteUrl as string, { timeout: 20_000 });
      expect(await dialogMsgPromise).toContain("已加入共享帳本");

      await expect(pageInvitee).toHaveURL(/\/share/, { timeout: 20_000 });
      await waitForSyncSettled(pageInvitee);
      const inviteeLedgerItem = pageInvitee.getByText("B4 雙人帳本").first();
      await expect(inviteeLedgerItem).toBeVisible({
        timeout: 20_000,
      });
      await inviteeLedgerItem.click({ timeout: 20_000 });

      const expenseTab = pageInvitee.getByRole("tab", {
        name: "新增支出",
        exact: true,
      });
      if ((await expenseTab.count()) > 0) {
        await expenseTab.click();
      }

      const twdInput = pageInvitee.getByLabel("台幣金額");
      await expect(twdInput).toBeVisible({ timeout: 20_000 });
      await twdInput.fill("320", { timeout: 20_000 });
      await pageInvitee
        .getByPlaceholder("選填")
        .fill("B4 夥伴記帳", { timeout: 20_000 });
      await pageInvitee
        .getByRole("button", { name: "儲存並繼續", exact: true })
        .click({ timeout: 20_000 });

      await expect(pageInvitee.getByText("B4 夥伴記帳").first()).toBeVisible({
        timeout: 15_000,
      });
      await triggerAndWaitSync(pageInvitee);

      await pageOwner.reload();
      await expect(pageOwner).toHaveURL(/\/share/);
      const ownerLedgerItem = pageOwner.getByText("B4 雙人帳本").first();
      await expect(ownerLedgerItem).toBeVisible({ timeout: 20_000 });
      await ownerLedgerItem.click({ timeout: 20_000 });
      await triggerAndWaitSync(pageOwner);
      await expect(pageOwner.getByText("B4 夥伴記帳").first()).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await ownerCtx.close();
      await inviteeCtx.close();
    }
  });
});

test.describe("fin-tank /retirement desktop and mobile smoke", () => {
  test.describe.configure({ timeout: 120_000 });

  test("retirement target modes, external asset persistence, and mobile layout", async ({
    page,
  }) => {
    await registerFreshUser(page, DESKTOP);

    await workspaceNav(page)
      .getByRole("link", { name: "退休", exact: true })
      .click();
    await expect(page).toHaveURL(/\/retirement/);

    await expect(
      page.getByRole("region", { name: "退休試算一句話結論" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("region", { name: "核心 4 項設定" }),
    ).toBeVisible();
    await expect(page.getByText("目前退休池總值")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("FIRE 目標金額與達成率")).toBeVisible();
    await expect(page.locator(".ft-retirement-body svg").first()).toBeVisible();

    await page.getByRole("button", { name: /目標策略與計算假設/ }).click();
    await page
      .getByRole("button", { name: "每月被動收入", exact: true })
      .click();
    await expect(page.getByText("被動收入目標本金與達成率")).toBeVisible();

    await page.getByRole("button", { name: /資產池與外部資產/ }).click();
    await page.getByRole("button", { name: "＋ 新增外部資產" }).click();
    await page.getByLabel("資產名稱").fill("E2E 儲蓄險");
    await page.getByLabel("目前保單／帳戶價值（約當 TWD）").fill("600000");
    await page.getByRole("button", { name: "儲存外部資產" }).click();

    await expect(page.getByText("E2E 儲蓄險").first()).toBeVisible({
      timeout: 15_000,
    });

    await triggerAndWaitSync(page);
    await page.reload();
    await expect(page).toHaveURL(/\/retirement/);
    await page.getByRole("button", { name: /資產池與外部資產/ }).click();
    await expect(page.getByText("E2E 儲蓄險").first()).toBeVisible({
      timeout: 15_000,
    });

    await page.setViewportSize(MOBILE);
    await page.goto("/more?tab=retirement");
    await expect(
      page
        .locator(".ft-subnav")
        .getByRole("button", { name: "退休", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("region", { name: "退休試算一句話結論" }),
    ).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /資產池與外部資產/ }).click();
    await expect(page.getByText("E2E 儲蓄險").first()).toBeVisible({
      timeout: 15_000,
    });

    const hasHorizontalOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 2,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });
});
