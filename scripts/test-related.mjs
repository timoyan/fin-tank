/**
 * Run Vitest only for tests related to changed apps/web .ts/.tsx files.
 * In --staged mode, also runs @fin-tank/cron and/or @fin-tank/mail tests when
 * .ts files in those workspaces are staged (including deletions).
 *
 * Modes:
 *   --staged              git diff --cached (pre-commit)
 *   --base <ref>          git diff <ref>...HEAD (CI / local)
 *   RELATED_BASE=<ref>    same as --base when flag omitted
 *   --plan                print `mode=related|full` and `workers=true|false` for GitHub Actions (no tests)
 *
 * Docs-only / non-TS changes skip Vitest (exit 0) — plan reports `related`.
 * Infra / lockfile / schema changes, or a huge file set, fall back to full suite
 * — plan reports `full` so CI can shard.
 * Full suite remains the merge gate on `main` via `yarn test:harness`.
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB_PREFIX = "apps/web/";
const LOG = "[test:related]";

function die(msg) {
  console.error(`${LOG} ${msg}`);
  process.exit(1);
}

function parseArgs(argv) {
  let staged = false;
  let base = process.env.RELATED_BASE || "";
  let plan = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--staged") staged = true;
    else if (arg === "--plan") plan = true;
    else if (arg === "--base") {
      base = argv[++i] || "";
      if (!base) die("--base requires a git ref");
    } else if (arg.startsWith("--base=")) {
      base = arg.slice("--base=".length);
      if (!base) die("--base= requires a git ref");
    } else if (arg === "--help" || arg === "-h") {
      console.log(`Usage:
  node scripts/test-related.mjs --staged
  node scripts/test-related.mjs --base origin/main
  node scripts/test-related.mjs --base <sha> --plan
  RELATED_BASE=origin/main node scripts/test-related.mjs
`);
      process.exit(0);
    } else {
      die(`Unknown argument: ${arg}`);
    }
  }
  if (staged && base) die("Use either --staged or --base, not both");
  if (!staged && !base) {
    die("Require --staged or --base <ref> (or RELATED_BASE)");
  }
  if (plan && staged) die("--plan requires --base (not --staged)");
  return { staged, base, plan };
}

function listChangedFiles({ staged, base }, diffFilter = "ACMR") {
  const args = staged
    ? ["diff", "--cached", "--name-only", `--diff-filter=${diffFilter}`]
    : ["diff", "--name-only", `--diff-filter=${diffFilter}`, `${base}...HEAD`];
  try {
    const out = execFileSync("git", args, {
      encoding: "utf8",
      cwd: repoRoot,
    });
    return out
      .split("\n")
      .map((l) => l.trim().replace(/\\/g, "/"))
      .filter(Boolean);
  } catch (err) {
    const detail =
      err && typeof err === "object" && "stderr" in err
        ? String(err.stderr || err.message || err)
        : String(err);
    die(`git diff failed (${staged ? "staged" : base}): ${detail}`);
  }
}

/** Paths where vitest related is not enough — run the full suite. */
function forceFullReason(changedPaths) {
  for (const p of changedPaths) {
    if (
      p === "package.json" ||
      p === "yarn.lock" ||
      p === "apps/web/package.json" ||
      p === "scripts/test-harness.ts" ||
      p === "scripts/test-related.mjs" ||
      p === "scripts/test-related-staged.mjs"
    ) {
      return p;
    }
    if (p.startsWith("sql/")) return p;
    if (p.startsWith("apps/web/functions/test/")) return p;
    if (/vitest\.(config|workspace)\.[cm]?[jt]s$/.test(p)) return p;
    if (/(^|\/)wrangler[^/]*\.toml$/.test(p)) return p;
  }
  return null;
}

/** Paths that affect Workers APIs, sync, or sharing (sql/ and wrangler*.toml already force full). */
function needsWorkersApi(changedPaths) {
  return changedPaths.some(
    (p) =>
      p.startsWith("apps/web/functions/") ||
      p.startsWith("apps/web/src/shared/sync/") ||
      p.startsWith("apps/web/src/shared/sharing/"),
  );
}

/**
 * @returns {{ mode: 'related' | 'full', reason: string, webFiles: string[], changed: string[] }}
 */
function decideMode(opts) {
  const existingChanged = listChangedFiles(opts, "ACMR");
  const changed = listChangedFiles(opts, "ACMRD");
  const webFiles = existingChanged
    .filter((l) => l.startsWith(WEB_PREFIX) && /\.(ts|tsx)$/.test(l))
    .map((l) => l.slice(WEB_PREFIX.length));

  const forced = forceFullReason(changed);
  if (forced) {
    return {
      mode: "full",
      reason: `infra touch (${forced})`,
      webFiles,
      changed,
    };
  }

  const relatedCmdLen = webFiles.reduce((n, f) => n + f.length + 1, 64);
  const tooLarge = relatedCmdLen > 7000 || webFiles.length > 80;
  if (tooLarge) {
    return {
      mode: "full",
      reason: `${webFiles.length} apps/web .ts/.tsx (too large for related)`,
      webFiles,
      changed,
    };
  }

  if (webFiles.length === 0) {
    return {
      mode: "related",
      reason: "no apps/web .ts/.tsx — vitest will skip",
      webFiles,
      changed,
    };
  }

  return {
    mode: "related",
    reason: `${webFiles.length} apps/web .ts/.tsx`,
    webFiles,
    changed,
  };
}

function runVitest(args, label) {
  console.log(`${LOG} ${label}`);
  execFileSync("npx", args, {
    stdio: "inherit",
    shell: true,
    cwd: join(repoRoot, "apps/web"),
  });
}

function runAuxWorkerTests(changed) {
  const hasCron = changed.some(
    (p) => p.startsWith("apps/cron/") && p.endsWith(".ts"),
  );
  const hasMail = changed.some(
    (p) => p.startsWith("apps/mail/") && p.endsWith(".ts"),
  );

  if (hasCron) {
    console.log(`${LOG} running @fin-tank/cron tests`);
    execFileSync("npx", ["yarn", "workspace", "@fin-tank/cron", "test"], {
      stdio: "inherit",
      shell: true,
      cwd: repoRoot,
    });
  }

  if (hasMail) {
    console.log(`${LOG} running @fin-tank/mail tests`);
    execFileSync("npx", ["yarn", "workspace", "@fin-tank/mail", "test"], {
      stdio: "inherit",
      shell: true,
      cwd: repoRoot,
    });
  }
}

const opts = parseArgs(process.argv.slice(2));
const decision = decideMode(opts);

if (opts.plan) {
  const workers = needsWorkersApi(decision.changed);
  console.error(
    `${LOG} plan: mode=${decision.mode} workers=${workers} — ${decision.reason}`,
  );
  // GitHub Actions: append to $GITHUB_OUTPUT via shell redirect of stdout
  console.log(`mode=${decision.mode}`);
  console.log(`workers=${workers}`);
  process.exit(0);
}

try {
  if (decision.mode === "full") {
    console.log(
      `${LOG} ${decision.changed.length} changed file(s) — ${decision.reason}; run full suite`,
    );
    runVitest(["vitest", "run", "--passWithNoTests"], "vitest run (full)");
  } else if (decision.webFiles.length === 0) {
    console.log(
      `${LOG} no changed apps/web .ts/.tsx — skip (${opts.staged ? "staged" : `base ${opts.base}`})`,
    );
  } else {
    runVitest(
      ["vitest", "related", "--run", "--passWithNoTests", ...decision.webFiles],
      `vitest related --run (${decision.webFiles.length} file(s) in apps/web)`,
    );
  }

  if (opts.staged) {
    runAuxWorkerTests(decision.changed);
  }
} catch (err) {
  const code =
    err && typeof err === "object" && "status" in err ? Number(err.status) : 1;
  process.exit(code || 1);
}
