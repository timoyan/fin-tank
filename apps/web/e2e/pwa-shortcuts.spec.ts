import { expect, test } from "@playwright/test";
import { DESKTOP, MOBILE, registerFreshUser } from "./helpers";

test.describe("PWA App Shortcuts — Quick Record Entry", () => {
  test("serves PWA, Apple Touch, and shortcut PNG icons with HTTP 200", async ({
    request,
  }) => {
    for (const iconPath of [
      "/apple-touch-icon.png",
      "/pwa-192x192.png",
      "/pwa-512x512.png",
      "/shortcut-record-192x192.png",
    ]) {
      const res = await request.get(iconPath);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("image/png");
    }
  });

  test("signed-in /dashboard?action=record opens transaction drawer once and cleans URL", async ({
    page,
  }) => {
    await registerFreshUser(page, MOBILE, "Shortcut User");

    await page.goto("/dashboard?action=record");
    await expect(page.getByRole("heading", { name: /新增紀錄/ })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.getByRole("button", { name: "關閉" }).click();
    await expect(page.getByRole("heading", { name: /新增紀錄/ })).toHaveCount(
      0,
    );

    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: /新增紀錄/ })).toHaveCount(
      0,
    );
  });

  test("signed-out /dashboard?action=record preserves intent across login", async ({
    page,
  }) => {
    const email = await registerFreshUser(page, DESKTOP, "Shortcut Handoff");
    await page.getByRole("button", { name: "登出" }).click();
    await expect(
      page.getByRole("button", { name: "登入", exact: true }),
    ).toBeVisible({
      timeout: 15_000,
    });

    await page.goto("/dashboard?action=record");
    await expect(page.getByLabel("Email")).toBeVisible({ timeout: 15_000 });
    await page.getByLabel("Email").fill(email);
    await page.getByLabel(/密碼/).fill("password123");
    await page.getByRole("button", { name: "登入", exact: true }).click();

    await expect(page.getByRole("heading", { name: /新增紀錄/ })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("signed-in /?action=record redirects to /dashboard, opens transaction drawer, and cleans URL", async ({
    page,
  }) => {
    await registerFreshUser(page, MOBILE, "Shortcut Root Redirect");

    await page.goto("/?action=record");
    await expect(page.getByRole("heading", { name: /新增紀錄/ })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});
