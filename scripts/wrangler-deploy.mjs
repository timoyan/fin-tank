/**
 * Cross-platform Wrangler deploy wrapper supporting gitignored `wrangler.local.toml`.
 * Usage: node ../../scripts/wrangler-deploy.mjs <pages|worker> [wrangler args...]
 */
import { spawn } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const PLACEHOLDER_DB_ID = "00000000-0000-0000-0000-000000000000";

const [mode, ...extraArgs] = process.argv.slice(2);
if (mode !== "pages" && mode !== "worker") {
  console.error(
    "Usage: node ../../scripts/wrangler-deploy.mjs <pages|worker> [wrangler args...]",
  );
  process.exit(1);
}

const cwd = process.cwd();
const tomlPath = path.join(cwd, "wrangler.toml");
const localTomlPath = path.join(cwd, "wrangler.local.toml");
const hasLocal = existsSync(localTomlPath);

if (mode === "worker") {
  const activePath = hasLocal ? localTomlPath : tomlPath;
  if (!existsSync(activePath)) {
    console.error(`Missing ${path.basename(activePath)} in ${cwd}`);
    process.exit(1);
  }
  const content = readFileSync(activePath, "utf8");
  if (content.includes("example.com")) {
    console.error(
      `Refusing to deploy ${cwd}: ${path.basename(activePath)} still contains placeholder "example.com".\n` +
        "Copy wrangler.toml to wrangler.local.toml and fill in your domain/origin first.",
    );
    process.exit(1);
  }
  const args = hasLocal
    ? ["wrangler", "deploy", "-c", "wrangler.local.toml", ...extraArgs]
    : ["wrangler", "deploy", ...extraArgs];
  const child = spawn("npx", args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  child.on("error", (err) => {
    console.error(err);
    process.exit(1);
  });
  child.on("exit", (code) => {
    process.exit(code ?? 1);
  });
} else {
  const backupPath = path.join(cwd, ".wrangler", "wrangler.toml.deploy-backup");
  if (existsSync(backupPath)) {
    copyFileSync(backupPath, tomlPath);
    unlinkSync(backupPath);
  }

  const activePath = hasLocal ? localTomlPath : tomlPath;
  if (!existsSync(activePath)) {
    console.error(`Missing ${path.basename(activePath)} in ${cwd}`);
    process.exit(1);
  }
  const activeContent = readFileSync(activePath, "utf8");
  if (activeContent.includes(PLACEHOLDER_DB_ID)) {
    console.error(
      `Refusing to deploy ${cwd}: ${path.basename(activePath)} still has placeholder database_id "${PLACEHOLDER_DB_ID}".\n` +
        "Copy apps/web/wrangler.toml to apps/web/wrangler.local.toml and fill in your Cloudflare D1 database_id first.",
    );
    process.exit(1);
  }

  let originalContent = null;
  let swapped = false;
  let restored = false;

  const restore = () => {
    if (restored || !swapped || originalContent === null) return;
    restored = true;
    try {
      writeFileSync(tomlPath, originalContent);
      if (existsSync(backupPath)) unlinkSync(backupPath);
    } catch (err) {
      console.error("Failed to restore wrangler.toml:", err);
    }
  };

  if (hasLocal) {
    originalContent = readFileSync(tomlPath, "utf8");
    mkdirSync(path.dirname(backupPath), { recursive: true });
    writeFileSync(backupPath, originalContent);
    writeFileSync(tomlPath, activeContent);
    swapped = true;
    process.on("exit", restore);
  }

  const child = spawn("npx", ["wrangler", "pages", "deploy", ...extraArgs], {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      child.kill(signal);
      restore();
    });
  }
  child.on("error", (err) => {
    console.error(err);
    restore();
    process.exit(1);
  });
  child.on("exit", (code) => {
    restore();
    process.exit(code ?? 1);
  });
}
