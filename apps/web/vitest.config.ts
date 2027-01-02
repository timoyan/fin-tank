import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/** App shell tests share Vitest-hoisted authApi mocks across worker threads. */
const WEB_DOM_SERIAL_APP_TESTS = [
  "src/app/App*.test.tsx",
  "src/app/useSessionBootstrap.test.tsx",
];

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "src"),
      "#fn": path.resolve(rootDir, "functions/lib"),
      "styled-system": path.resolve(rootDir, "styled-system"),
    },
  },
  test: {
    globals: true,
    pool: "threads",
    projects: [
      {
        test: {
          name: "web-dom-serial-app",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: WEB_DOM_SERIAL_APP_TESTS,
          fileParallelism: false,
        },
      },
      {
        test: {
          name: "web-dom",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.test.tsx", "src/**/use*.test.ts"],
          exclude: WEB_DOM_SERIAL_APP_TESTS,
        },
      },
      {
        test: {
          name: "web-unit",
          environment: "node",
          setupFiles: ["./src/test/setup-node.ts"],
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/use*.test.ts"],
        },
      },
      {
        test: {
          name: "functions",
          environment: "node",
          hookTimeout: 30_000,
          testTimeout: 60_000,
          include: ["functions/**/*.test.ts"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary", "html", "lcov"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/test/**",
        "src/app/main.tsx",
        "src/vite-env.d.ts",
        "src/assets/**",
      ],
    },
  },
});
