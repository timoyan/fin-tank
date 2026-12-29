/**
 * wrangler pages dev serves pages_build_output_dir and ignores --proxy.
 * Hide that key while this process runs, then put the file back.
 */
import { spawn } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const webRoot = path.join(repo, "apps", "web");
const tomlPath = path.join(webRoot, "wrangler.toml");
const backup = path.join(repo, ".wrangler", "wrangler.toml.pages-dev-backup");

if (existsSync(backup)) copyFileSync(backup, tomlPath);

const original = readFileSync(tomlPath, "utf8");
const stripped = original.replace(/^pages_build_output_dir\s*=.*\r?\n/m, "");
const hide = stripped !== original;
if (hide) {
  mkdirSync(path.dirname(backup), { recursive: true });
  writeFileSync(backup, original);
  writeFileSync(tomlPath, stripped);
}

let restored = false;
function restore() {
  if (restored || !hide) return;
  restored = true;
  writeFileSync(tomlPath, original);
}

process.on("exit", restore);

const child = spawn(
  "npx",
  ["wrangler", "pages", "dev", ...process.argv.slice(2)],
  { cwd: webRoot, stdio: "inherit", shell: process.platform === "win32" },
);
child.on("error", (err) => {
  console.error(err);
  restore();
  process.exit(1);
});
child.on("exit", (code) => {
  restore();
  process.exit(code ?? 1);
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
