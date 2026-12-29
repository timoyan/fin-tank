import { expect, test } from "@playwright/test";
import { DESKTOP, registerFreshUser } from "./helpers";

test.use({ baseURL: "http://localhost:8788" });

test.describe("Passkey / WebAuthn full lifecycle", () => {
  test("register, sign out, 1-click Passkey login, last-used update, delete, and fallback", async ({
    page,
  }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("WebAuthn.enable", { enableUI: false });
    const { authenticatorId } = await cdp.send(
      "WebAuthn.addVirtualAuthenticator",
      {
        options: {
          protocol: "ctap2",
          transport: "internal",
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      },
    );

    try {
      const email = await registerFreshUser(page, DESKTOP, "Passkey E2E");

      // 1. Open Settings -> 密碼與安全
      await page.getByRole("link", { name: "設定", exact: true }).click();
      const settings = page.getByRole("region", { name: "設定" });
      await expect(settings).toBeVisible();
      await settings.getByRole("tab", { name: "密碼與安全" }).click();

      const manager = settings.getByTestId("passkey-manager");
      await expect(manager).toBeVisible();

      // 2. Register Passkey with device name
      await manager.getByLabel("裝置名稱（選填）").fill("E2E MacBook");
      await manager.getByRole("button", { name: "新增 Passkey" }).click();
      await expect(
        manager.getByText("E2E MacBook", { exact: true }),
      ).toBeVisible({
        timeout: 15_000,
      });
      await expect(manager.getByText("尚未使用")).toBeVisible();

      // 3. Sign out
      await page.getByRole("button", { name: "登出" }).click();
      const passkeyBtn = page.getByTestId("passkey-login-button");
      await expect(passkeyBtn).toBeVisible({ timeout: 15_000 });

      // 4. 1-click Passkey login without typing email/password
      await passkeyBtn.click();
      await expect(page.getByRole("button", { name: "登出" })).toBeVisible({
        timeout: 15_000,
      });

      // 5. Re-open Settings -> 密碼與安全 and verify last_used_at is updated
      await page.getByRole("link", { name: "設定", exact: true }).click();
      await expect(settings).toBeVisible();
      await settings.getByRole("tab", { name: "密碼與安全" }).click();
      await expect(
        manager.getByText("E2E MacBook", { exact: true }),
      ).toBeVisible();
      await expect(manager.getByText("尚未使用")).toHaveCount(0);
      await expect(manager.getByText(/最後使用 /)).toBeVisible();

      // 6. Delete Passkey
      page.once("dialog", (dialog) => dialog.accept());
      await manager.getByRole("button", { name: "刪除" }).click();
      await expect(
        manager.getByText("E2E MacBook", { exact: true }),
      ).toHaveCount(0);

      // 7. Sign out, verify deleted Passkey login fails, and Email + password still works
      await page.getByRole("button", { name: "登出" }).click();
      await expect(passkeyBtn).toBeVisible({ timeout: 15_000 });
      await passkeyBtn.click();
      await expect(page.getByRole("alert")).toBeVisible({ timeout: 10_000 });

      await page.getByLabel("Email").fill(email);
      await page.getByLabel(/密碼/).fill("password123");
      await page.getByRole("button", { name: "登入", exact: true }).click();
      await expect(page.getByRole("button", { name: "登出" })).toBeVisible({
        timeout: 15_000,
      });
    } finally {
      await cdp
        .send("WebAuthn.removeVirtualAuthenticator", { authenticatorId })
        .catch(() => {});
      await cdp.send("WebAuthn.disable").catch(() => {});
    }
  });
});
