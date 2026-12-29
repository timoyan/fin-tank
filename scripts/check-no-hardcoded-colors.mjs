/**
 * Fail (or warn) if src TS/TSX still contains hardcoded hex/rgba outside allowlist.
 * Usage: node scripts/check-no-hardcoded-colors.mjs [--strict]
 */
import fs from "node:fs";
import path from "node:path";

const strict = process.argv.includes("--strict");
const root = path.resolve("apps/web/src");

const ALLOW_FILES = new Set([
  // Token definitions live in CSS; TS only references var()
]);

const HEX_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const RGBA_RE = /rgba?\(\s*\d+/g;

/** Allow pure white/black shorthand sometimes used as SVG/currentColor fallbacks */
const ALLOW_COLORS = new Set(["#fff", "#ffffff", "#000", "#000000"]);

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "node_modules") continue;
      walk(p, out);
    } else if (/\.tsx?$/.test(ent.name)) out.push(p);
  }
  return out;
}

const hits = [];
for (const file of walk(root)) {
  const rel = path.relative(process.cwd(), file).replace(/\\/g, "/");
  if (ALLOW_FILES.has(rel)) continue;
  const text = fs.readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (line.trimStart().startsWith("//") || line.trimStart().startsWith("*"))
      return;
    for (const m of line.matchAll(HEX_RE)) {
      if (ALLOW_COLORS.has(m[0].toLowerCase())) continue;
      if (line.includes("var(--ft-")) continue;
      hits.push(`${rel}:${idx + 1}: ${m[0]}`);
    }
    for (const m of line.matchAll(RGBA_RE)) {
      if (line.includes("var(--ft-")) continue;
      hits.push(`${rel}:${idx + 1}: ${m[0]}…`);
    }
  });
}

if (hits.length === 0) {
  console.log("OK: no hardcoded colors in src/**/*.{ts,tsx}");
  process.exit(0);
}

console.log(`Found ${hits.length} hardcoded color hit(s):`);
for (const h of hits.slice(0, 80)) console.log(`  ${h}`);
if (hits.length > 80) console.log(`  …and ${hits.length - 80} more`);

if (strict) {
  process.exit(1);
}
console.log("(non-strict: exit 0; pass --strict to fail CI)");
process.exit(0);
