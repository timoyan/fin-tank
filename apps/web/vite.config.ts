import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { ftTokenValues } from "./theme/ft-token-values.js";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "src"),
      "styled-system": path.resolve(rootDir, "styled-system"),
    },
  },
  plugins: [
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "prompt",
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,ico,svg,png,webmanifest}"],
      },
      manifest: {
        name: "Fin Tank",
        short_name: "Fin Tank",
        description: "Personal finance water tank manager",
        theme_color: ftTokenValues.colors.rail,
        background_color: ftTokenValues.colors.pageBg,
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "/pwa-192x192.png?v=2",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/pwa-512x512.png?v=2",
            sizes: "512x512",
            type: "image/png",
          },
        ],
        shortcuts: [
          {
            name: "快速記一筆",
            short_name: "記一筆",
            description: "立即開啟個人記帳抽屜",
            url: "/dashboard?action=record",
            icons: [
              {
                src: "/shortcut-record-192x192.png?v=2",
                sizes: "192x192",
                type: "image/png",
              },
            ],
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/react-router/") ||
            id.includes("node_modules/react-router-dom/") ||
            id.includes("node_modules/nuqs/") ||
            id.includes("node_modules/scheduler/")
          ) {
            return "vendor-react";
          }
          if (
            id.includes("node_modules/@ark-ui/") ||
            id.includes("node_modules/@zag-js/") ||
            id.includes("node_modules/@floating-ui/") ||
            id.includes("node_modules/lucide-react/")
          ) {
            return "vendor-ui";
          }
          if (id.includes("node_modules/@tanstack/")) {
            return "vendor-query";
          }
          if (
            id.includes("node_modules/zustand/") ||
            id.includes("node_modules/valibot/") ||
            id.includes("node_modules/zod/") ||
            id.includes("node_modules/currency.js/")
          ) {
            return "vendor-state";
          }
        },
      },
    },
  },
});
