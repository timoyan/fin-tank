/**
 * pre-commit entry: vitest related for staged apps/web .ts/.tsx, plus
 * @fin-tank/cron and @fin-tank/mail tests when .ts files there are staged
 * (including deletions).
 * Implementation: scripts/test-related.mjs --staged
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = join(
  dirname(fileURLToPath(import.meta.url)),
  "test-related.mjs",
);
const result = spawnSync(process.execPath, [script, "--staged"], {
  stdio: "inherit",
});
process.exit(result.status === null ? 1 : result.status);
