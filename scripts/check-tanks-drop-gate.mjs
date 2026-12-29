#!/usr/bin/env node
/**
 * Check DROP TABLE tanks gate (008).
 * Exit 0 = ok to DROP; exit 1 = blocked.
 *
 * Usage:
 *   node scripts/check-tanks-drop-gate.mjs --local
 *   node scripts/check-tanks-drop-gate.mjs --remote
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const remote = process.argv.includes("--remote");

const sql =
  "SELECT COUNT(*) AS blocked FROM tanks t WHERE t.is_deleted!=1 AND NOT EXISTS (SELECT 1 FROM funding_locations f WHERE f.is_deleted!=1 AND f.user_id=t.user_id AND f.id=t.id);";

const args = [
  "wrangler",
  "d1",
  "execute",
  "fin-tank-db",
  "-c",
  "apps/web/wrangler.toml",
  ...(remote ? ["--remote"] : ["--local", "--persist-to=.wrangler/state"]),
  "--command",
  sql,
  "--json",
];

function resolveNpx() {
  if (process.platform !== "win32") return "npx";
  const cmd = path.join(path.dirname(process.execPath), "npx.cmd");
  return existsSync(cmd) ? cmd : "npx.cmd";
}

let out;
try {
  out = execFileSync(resolveNpx(), args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  });
} catch (e) {
  const msg = String(e?.stderr || e?.message || e);
  if (/no such table:\s*tanks/i.test(msg)) {
    console.log("tanks table already absent — gate N/A (treat as OK)");
    process.exit(0);
  }
  console.error(msg);
  process.exit(2);
}

let blocked = -1;
try {
  const parsed = JSON.parse(out);
  const rows = parsed?.[0]?.results ?? parsed?.results ?? [];
  blocked = Number(rows[0]?.blocked ?? rows[0]?.["COUNT(*)"] ?? -1);
} catch {
  console.error("Failed to parse wrangler JSON:\n", out);
  process.exit(2);
}

if (blocked === 0) {
  console.log("Gate PASS: blocked=0 — OK to DROP tanks");
  process.exit(0);
}

console.error(`Gate FAIL: blocked=${blocked} — do NOT DROP`);
process.exit(1);
