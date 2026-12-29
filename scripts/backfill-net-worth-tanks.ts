/**
 * One-time CLI to backfill historical month-end `tanks_twd` into `net_worth_snapshots`.
 *
 * Defaults to `--local` + dry-run (never overwrites existing snapshot rows).
 * Usage:
 *   npx yarn db:backfill:net-worth-tanks -- --help
 *   npx yarn db:backfill:net-worth-tanks -- --local
 *   npx yarn db:backfill:net-worth-tanks -- --remote --user you@example.com --from 2025-01 --out-sql backfill.sql
 *   npx yarn db:backfill:net-worth-tanks -- --remote --apply
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  isValidYearMonth,
  previousTaipeiMonth,
} from "../apps/web/functions/lib/mcp/netWorthHistory.ts";
import {
  type BackfillBillRow,
  type BackfillFundingRow,
  type BackfillTankTypeRow,
  type BackfillTxRow,
  buildBackfillInsertSql,
  computeHistoricalTankSnapshots,
} from "../apps/web/functions/lib/mcp/netWorthTankBackfill.ts";
import {
  currentTaipeiMonth,
  type ExchangeRatesMap,
} from "../apps/web/functions/lib/mcp/projections.ts";

const INITIAL_CWD = process.cwd();
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DB_NAME = "fin-tank-db";
const WRANGLER_CONFIG = "apps/web/wrangler.toml";
const LOCAL_PERSIST_DIR = ".wrangler/state";
const APPLY_BATCH_SIZE = 100;

interface CliOptions {
  target: "local" | "remote";
  apply: boolean;
  user?: string;
  fromMonth?: string;
  toMonth?: string;
  outSql?: string;
  help: boolean;
}

interface UserRow {
  id: string;
  email: string;
}

interface SystemConfigRow {
  value: string;
}

interface ExistingSnapshotRow {
  year_month: string;
  source: string;
}

interface WranglerJsonEntry {
  results?: unknown[];
  success?: boolean;
}

function printHelp(): void {
  console.log(`Usage: backfill-net-worth-tanks [options]

Reconstructs past month-end tanks_twd balances from D1 transactions + bank_bill_payments
and outputs INSERT OR IGNORE statements for net_worth_snapshots (source = 'manual').
Dry-run by default; existing snapshot rows are never overwritten.

Options:
  --local                 Target local D1 (.wrangler/state) [default]
  --remote                Target remote D1 (cannot be combined with --local)
  --apply                 Execute INSERT OR IGNORE statements against D1
  --user <email-or-id>    Filter to a single user (case-insensitive email or exact id)
  --from <YYYY-MM>        Inclusive start month (earlier history is pre-accumulated)
  --to <YYYY-MM>          Inclusive end month (must be <= previous Taipei month)
  --out-sql <path>        Write generated INSERT OR IGNORE SQL to a file
  -h, --help              Show this help message and exit
`);
}

function readOptionValue(argv: string[], idx: number, flag: string): string {
  const value = argv[idx + 1];
  if (!value || value.startsWith("-")) {
    throw new Error(`Missing value for option ${flag}`);
  }
  return value;
}

function parseArgs(argv: string[]): CliOptions {
  let seenLocal = false;
  let seenRemote = false;
  let apply = false;
  let user: string | undefined;
  let fromMonth: string | undefined;
  let toMonth: string | undefined;
  let outSql: string | undefined;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--" && i === 0) {
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--local") {
      seenLocal = true;
    } else if (arg === "--remote") {
      seenRemote = true;
    } else if (arg === "--apply") {
      apply = true;
    } else if (arg === "--user") {
      user = readOptionValue(argv, i, arg);
      i += 1;
    } else if (arg === "--from") {
      fromMonth = readOptionValue(argv, i, arg);
      if (!isValidYearMonth(fromMonth)) {
        throw new Error(
          `Invalid --from value "${fromMonth}" (expected YYYY-MM)`,
        );
      }
      i += 1;
    } else if (arg === "--to") {
      toMonth = readOptionValue(argv, i, arg);
      if (!isValidYearMonth(toMonth)) {
        throw new Error(`Invalid --to value "${toMonth}" (expected YYYY-MM)`);
      }
      i += 1;
    } else if (arg === "--out-sql") {
      outSql = readOptionValue(argv, i, arg);
      i += 1;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (seenLocal && seenRemote) {
    throw new Error("Cannot pass both --local and --remote");
  }

  return {
    target: seenRemote ? "remote" : "local",
    apply,
    user,
    fromMonth,
    toMonth,
    outSql,
    help,
  };
}

function quoteSqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function parseWranglerJson(stdout: string): WranglerJsonEntry[] {
  const trimmed = stdout.trim();
  if (!trimmed) return [];

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed as WranglerJsonEntry[];
    }
  } catch {
    // Fall through to bracket extraction for mixed stdout banners.
  }

  const startIdx = trimmed.indexOf("[");
  const endIdx = trimmed.lastIndexOf("]");
  if (startIdx >= 0 && endIdx > startIdx) {
    const candidate = trimmed.slice(startIdx, endIdx + 1);
    const parsed: unknown = JSON.parse(candidate);
    if (Array.isArray(parsed)) {
      return parsed as WranglerJsonEntry[];
    }
  }

  throw new Error(
    `Failed to parse wrangler --json output:\n${trimmed.slice(0, 500)}`,
  );
}

function resolveWranglerBin(): string {
  const candidates = [
    join(REPO_ROOT, "node_modules/wrangler/bin/wrangler.js"),
    join(REPO_ROOT, "apps/web/node_modules/wrangler/bin/wrangler.js"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Could not locate wrangler CLI binary. Checked:\n${candidates.map((c) => `  - ${c}`).join("\n")}`,
  );
}

function formatExecError(err: unknown): string {
  const execErr = err as {
    message?: string;
    stderr?: string | Buffer;
    stdout?: string | Buffer;
  };
  const parts: string[] = [];
  if (execErr.message) parts.push(execErr.message);
  const stderr = execErr.stderr?.toString().trim();
  if (stderr) parts.push(`stderr:\n${stderr}`);
  const stdout = execErr.stdout?.toString().trim();
  if (stdout) parts.push(`stdout:\n${stdout}`);
  return parts.length > 0 ? parts.join("\n") : String(err);
}

function runWranglerD1(
  target: "local" | "remote",
  extraArgs: string[],
): string {
  const wranglerBin = resolveWranglerBin();
  const d1Args = ["d1", "execute", DB_NAME];
  if (target === "local") {
    d1Args.push("--local", `--persist-to=${LOCAL_PERSIST_DIR}`);
  } else {
    d1Args.push("--remote", "--yes");
  }
  d1Args.push("-c", WRANGLER_CONFIG, ...extraArgs);

  try {
    return execFileSync(process.execPath, [wranglerBin, ...d1Args], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      shell: false,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    throw new Error(`wrangler d1 execute failed:\n${formatExecError(err)}`);
  }
}

function execD1Query(
  sql: string,
  target: "local" | "remote",
): WranglerJsonEntry[] {
  const stdout = runWranglerD1(target, ["--command", sql, "--json"]);
  return parseWranglerJson(stdout);
}

function execD1WriteFile(sql: string, target: "local" | "remote"): void {
  const tempDir = mkdtempSync(join(tmpdir(), "ft-backfill-"));
  const tempFile = join(tempDir, "write.sql");
  try {
    writeFileSync(tempFile, sql, "utf8");
    runWranglerD1(target, ["--file", tempFile]);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function queryMany(
  statements: string[],
  target: "local" | "remote",
): unknown[][] {
  const compactSql = statements
    .map((s) => s.replace(/\s+/g, " ").trim())
    .join(" ");
  const entries = execD1Query(compactSql, target);
  if (entries.length !== statements.length) {
    throw new Error(
      `D1 queryMany result count mismatch: expected ${statements.length} result set(s), got ${entries.length}`,
    );
  }
  return statements.map((_, idx) => {
    const entry = entries[idx];
    if (entry?.success === false) {
      throw new Error(
        `D1 statement ${idx + 1} of ${statements.length} reported success=false`,
      );
    }
    return Array.isArray(entry?.results) ? entry.results : [];
  });
}

function parseExchangeRates(rows: SystemConfigRow[]): ExchangeRatesMap {
  const raw = rows[0]?.value;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as { rates?: unknown };
    if (
      parsed.rates &&
      typeof parsed.rates === "object" &&
      !Array.isArray(parsed.rates)
    ) {
      return parsed.rates as ExchangeRatesMap;
    }
    return {};
  } catch {
    return {};
  }
}

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const nowMs = Date.now();
  const currentMonth = currentTaipeiMonth(nowMs);
  const cutoffMonth = previousTaipeiMonth(nowMs);

  if (opts.toMonth && opts.toMonth > cutoffMonth) {
    throw new Error(
      `--to "${opts.toMonth}" exceeds max allowed past month "${cutoffMonth}" (current Taipei month is "${currentMonth}")`,
    );
  }

  const [userRows, rateRows] = queryMany(
    [
      "SELECT id, email FROM users ORDER BY created_at ASC;",
      "SELECT value FROM system_configs WHERE key = 'exchange_rates';",
    ],
    opts.target,
  );
  const allUsers = userRows as UserRow[];
  const selectedUsers = opts.user
    ? allUsers.filter(
        (u) =>
          u.id === opts.user ||
          u.email.toLowerCase() === opts.user?.toLowerCase(),
      )
    : allUsers;

  const rates = parseExchangeRates(rateRows as SystemConfigRow[]);

  console.log("=== Net Worth Historical Tank Backfill ===");
  console.log(`Target        : ${opts.target}`);
  console.log(`Mode          : ${opts.apply ? "APPLY" : "DRY-RUN"}`);
  console.log(`Taipei month  : ${currentMonth}`);
  console.log(`Cutoff month  : ${cutoffMonth}`);
  console.log(`FX currencies : ${Object.keys(rates).length}`);
  if (opts.fromMonth) console.log(`From bound    : ${opts.fromMonth}`);
  if (opts.toMonth) console.log(`To bound      : ${opts.toMonth}`);
  if (opts.user) console.log(`User filter   : ${opts.user}`);
  console.log(`Matched users : ${selectedUsers.length}`);
  console.log("");

  if (selectedUsers.length === 0) {
    console.log("No matching users found.");
    return;
  }

  const pendingInserts: Array<{
    user_id: string;
    year_month: string;
    tanks_twd: number;
  }> = [];
  let totalSkipped = 0;

  for (const user of selectedUsers) {
    const uid = quoteSqlString(user.id);
    const [fundingRows, tankTypeRows, txRows, billRows, existingSnapRows] =
      queryMany(
        [
          `SELECT id, kind, currency, balance FROM funding_locations WHERE user_id = ${uid} AND is_deleted = 0;`,
          `SELECT id, classification FROM tank_types WHERE user_id = ${uid} AND is_deleted = 0;`,
          `SELECT id, date, amount, currency, exchange_rate, source_funding_id, dest_funding_id, is_deleted, kind FROM transactions WHERE user_id = ${uid} AND is_deleted = 0;`,
          `SELECT amount, debit_funding_id, paid_at, bill_year_month, is_deleted FROM bank_bill_payments WHERE user_id = ${uid} AND is_deleted = 0;`,
          `SELECT year_month, source FROM net_worth_snapshots WHERE user_id = ${uid} ORDER BY year_month ASC;`,
        ],
        opts.target,
      );
    const funding = fundingRows as BackfillFundingRow[];
    const tankTypes = tankTypeRows as BackfillTankTypeRow[];
    const transactions = txRows as BackfillTxRow[];
    const bills = billRows as BackfillBillRow[];
    const existingRows = existingSnapRows as ExistingSnapshotRow[];
    const existingMonths = new Map<string, "auto" | "manual">();
    for (const row of existingRows) {
      existingMonths.set(
        row.year_month,
        row.source === "manual" ? "manual" : "auto",
      );
    }

    const result = computeHistoricalTankSnapshots({
      funding,
      tankTypes,
      transactions,
      bills,
      rates,
      existingMonths,
      fromMonth: opts.fromMonth,
      toMonth: opts.toMonth,
      nowMs,
    });

    console.log(`User: ${user.email} (${user.id})`);
    console.log(
      `  Current asset tanks TWD — stored: ${formatMoney(result.stored_current_asset_tanks_twd)}, replayed: ${formatMoney(result.replayed_current_asset_tanks_twd)}, drift: ${formatMoney(result.drift_twd)}`,
    );

    if (result.points.length === 0) {
      console.log("  (no eligible past months)");
      console.log("");
      continue;
    }

    console.log("  YYYY-MM |       tanks_twd | action");
    console.log("  --------+-----------------+------------------------");
    for (const point of result.points) {
      const action = point.will_insert
        ? "INSERT (manual)"
        : `SKIP (existing: ${point.existing_source ?? "auto"})`;
      console.log(
        `  ${point.year_month} | ${formatMoney(point.tanks_twd).padStart(15)} | ${action}`,
      );
      if (point.will_insert) {
        pendingInserts.push({
          user_id: user.id,
          year_month: point.year_month,
          tanks_twd: point.tanks_twd,
        });
      } else {
        totalSkipped += 1;
      }
    }
    console.log("");
  }

  console.log(
    `Summary: to_insert=${pendingInserts.length}, skipped_existing=${totalSkipped}`,
  );

  const generatedSql = buildBackfillInsertSql(pendingInserts, nowMs);
  if (opts.outSql) {
    const outPath = resolve(INITIAL_CWD, opts.outSql);
    const content = [
      "-- generated by scripts/backfill-net-worth-tanks.ts",
      `-- target=${opts.target} captured_at=${Math.trunc(nowMs)} rows=${pendingInserts.length}`,
      generatedSql,
      "",
    ].join("\n");
    writeFileSync(outPath, content, "utf8");
    console.log(`Wrote SQL to: ${outPath}`);
  }

  if (pendingInserts.length === 0) {
    return;
  }

  if (!opts.apply) {
    const flag =
      opts.target === "remote" ? "--remote --apply" : "--local --apply";
    console.log("");
    console.log(
      `Dry-run complete. To apply, run: npx yarn db:backfill:net-worth-tanks -- ${flag}`,
    );
    return;
  }

  let applied = 0;
  for (let i = 0; i < pendingInserts.length; i += APPLY_BATCH_SIZE) {
    const batch = pendingInserts.slice(i, i + APPLY_BATCH_SIZE);
    const batchSql = buildBackfillInsertSql(batch, nowMs);
    execD1WriteFile(batchSql, opts.target);
    applied += batch.length;
  }
  console.log(
    `Applied ${applied} INSERT OR IGNORE row(s) to ${opts.target} D1.`,
  );
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
