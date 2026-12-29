import { defineConfig, devices } from "@playwright/test";

/** `yarn dev` = wrangler pages dev proxies Vite; Functions listen here (not Vite :5173). */
const APP_URL = "http://127.0.0.1:8788";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: APP_URL,
    trace: "on-first-retry",
    /** Default desktop shell; mobile suite sets viewport <768 in describe. */
    viewport: { width: 1280, height: 800 },
  },
  /** B0: chromium only until login path is stable across engines. */
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    /** Ensure D1 tables exist before Pages Functions auth can succeed. */
    command: "npx yarn db:e2e:reset && npx yarn dev:e2e",
    url: APP_URL,
    reuseExistingServer: process.env.E2E_REUSE_SERVER === "1",
    timeout: 180_000,
  },
});
