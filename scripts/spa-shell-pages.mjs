/**
 * Cloudflare Pages：有 top-level 404.html 時不會自動把未知 path 當 SPA。
 * `_redirects` 的 `/path → /index.html 200` 又會與「pretty URL」把 /index.html
 * 正規化成 `/` 打架，造成 308 Location: /?… 深連壞掉。
 *
 * 解法：寫出 `dist/{dashboard,personal,share,schedule,settings}.html`。
 * Pages 會以 clean URL `/share` 提供（不必 `/share/`），避免尾斜線 308。
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const dist = join(process.cwd(), "dist");
const src = join(dist, "index.html");
if (!existsSync(src)) {
  console.error(
    "spa-shell-pages: missing dist/index.html (run vite build first)",
  );
  process.exit(1);
}

const shells = [
  "dashboard",
  "personal",
  "share",
  "schedule",
  "retirement",
  "settings",
  "reset-password",
];
for (const name of shells) {
  const dest = join(dist, `${name}.html`);
  copyFileSync(src, dest);
  console.log(`spa-shell-pages: wrote ${name}.html`);
}

// OAuth consent deep-link (external redirect target)
const oauthAuthorize = join(dist, "oauth", "authorize.html");
mkdirSync(dirname(oauthAuthorize), { recursive: true });
copyFileSync(src, oauthAuthorize);
console.log("spa-shell-pages: wrote oauth/authorize.html");
