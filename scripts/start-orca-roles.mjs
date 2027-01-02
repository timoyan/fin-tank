#!/usr/bin/env node
/**
 * Start one Orca tab and one split pane per agent-roles/*.md file.
 * Mirrors scripts/start-herdr-roles.mjs conventions.
 *
 * Usage:
 *   node scripts/start-orca-roles.mjs --kind agy
 *   node scripts/start-orca-roles.mjs --kind agy --workers
 *   node scripts/start-orca-roles.mjs --kind agy --only project-checker,project-reviewer
 *   node scripts/start-orca-roles.mjs --kind agy --dry-run
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const AGENT_NAME = /^[a-z][a-z0-9_-]{0,31}$/;
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n*/;

const ROLE_ORDER = [
  "project-coordinator",
  "project-implementer",
  "project-checker",
  "project-reviewer",
];

const WORKER_ROLES = [
  "project-implementer",
  "project-checker",
  "project-reviewer",
];

const DEFAULT_ROLE_MODELS_BY_KIND = {
  agy: {
    coordinator: "gemini-pro-orchestrator-neon",
    checker: "gemini-helium-low",
    reviewer: "gemini-4-neon-medium",
    implementer: "gemini-helium-medium",
  },
  grok: {
    coordinator: "grok-4.7",
    checker: "grok-4.7-build-fast",
    reviewer: "grok-4.7",
    implementer: "grok-4.7-build-fast",
  },
  cursor: {
    coordinator: "grok-4.7",
    checker: "auto",
    reviewer: "claude-sonnet-5-5-high",
    implementer: "composer-2.5",
  },
  claude: {
    coordinator: "opus",
    checker: "haiku",
    reviewer: "sonnet",
    implementer: "sonnet",
  },
};

const DEFAULT_ROLE_EFFORTS_BY_KIND = {
  agy: {
    coordinator: "medium",
  },
};

const BINARY_BY_KIND = {
  agy: "agy",
  claude: "claude",
  cursor: "cursor-agent",
  "cursor-agent": "cursor-agent",
  grok: "grok",
  codex: "codex",
};

function parseRoleFile(filePath) {
  const raw = readFileSync(filePath, "utf8");
  const match = FRONTMATTER_RE.exec(raw);
  if (!match) return { frontmatter: {}, body: raw };
  const frontmatter = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf(":");
    if (idx < 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed
      .slice(idx + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    frontmatter[key] = val;
  }
  return { frontmatter, body: raw.slice(match[0].length) };
}

function normalizeModelValue(val) {
  if (!val || val === "default" || val === "inherit") return "";
  return val;
}

function kindForRoleModels(kind) {
  if (kind === "cursor-agent") return "cursor";
  return kind;
}

function resolveRoleModel(roleName, frontmatter, kind, cliModel) {
  if (cliModel) return normalizeModelValue(cliModel);
  const modelKind = kindForRoleModels(kind);
  const kindSpecific = frontmatter[`model-${modelKind}`];
  if (kindSpecific) return normalizeModelValue(kindSpecific);
  if (frontmatter.model) return normalizeModelValue(frontmatter.model);
  const kindDefaults = DEFAULT_ROLE_MODELS_BY_KIND[modelKind];
  if (kindDefaults) {
    for (const [suffix, model] of Object.entries(kindDefaults)) {
      if (roleName === suffix || roleName.endsWith(`-${suffix}`)) {
        return normalizeModelValue(model);
      }
    }
  }
  return "";
}

function resolveRoleEffort(roleName, frontmatter, kind, cliEffort) {
  if (cliEffort) return normalizeModelValue(cliEffort);
  const modelKind = kindForRoleModels(kind);
  const kindSpecific = frontmatter[`effort-${modelKind}`];
  if (kindSpecific) return normalizeModelValue(kindSpecific);
  if (frontmatter.effort) return normalizeModelValue(frontmatter.effort);
  const kindDefaults = DEFAULT_ROLE_EFFORTS_BY_KIND[modelKind];
  if (kindDefaults) {
    for (const [suffix, effort] of Object.entries(kindDefaults)) {
      if (roleName === suffix || roleName.endsWith(`-${suffix}`)) {
        return normalizeModelValue(effort);
      }
    }
  }
  return "";
}

function buildLaunchCommand(kind, model, effort) {
  const bin = BINARY_BY_KIND[kind] || kind;
  const parts = [bin];
  if (model) parts.push("--model", shellQuote(model));
  if (effort) parts.push("--effort", shellQuote(effort));
  return parts.join(" ");
}

function shellQuote(val) {
  if (/^[a-zA-Z0-9._:/-]+$/.test(val)) return val;
  return `'${String(val).replace(/'/g, "'\\''")}'`;
}

function die(msg) {
  console.error(`Error: ${msg}`);
  process.exit(1);
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function isCursorKind(kind) {
  return kind === "cursor" || kind === "cursor-agent";
}

function parseArgs(argv) {
  const opts = {
    kind: "",
    model: "",
    effort: "",
    only: null,
    workersOnly: false,
    worktree: "active",
    tabTitle: "agent-roles",
    keepOpen: false,
    noPrompt: false,
    waitTimeoutMs: 60000,
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--workers") opts.workersOnly = true;
    else if (arg === "--keep-open") opts.keepOpen = true;
    else if (arg === "--no-prompt") opts.noPrompt = true;
    else if (arg === "--kind") opts.kind = argv[++i] || "";
    else if (arg === "--model") opts.model = argv[++i] || "";
    else if (arg === "--effort") opts.effort = argv[++i] || "";
    else if (arg === "--worktree") opts.worktree = argv[++i] || "";
    else if (arg === "--tab-title") opts.tabTitle = argv[++i] || "";
    else if (arg === "--wait-timeout-ms") {
      const n = Number(argv[++i]);
      if (!Number.isFinite(n) || n <= 0) {
        die("--wait-timeout-ms must be a positive number");
      }
      opts.waitTimeoutMs = Math.round(n);
    } else if (arg === "--only") {
      opts.only = (argv[++i] || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else {
      die(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function printHelp() {
  console.log(`Usage:
  node scripts/start-orca-roles.mjs --kind <agent> [options]

Creates one Orca tab (default title: agent-roles) with split panes for
agent-roles/*.md, sets each pane title, launches the agent CLI, and sends
the role startup prompt via \`orca orchestration send\`.

Re-running skips any role whose pane title is already live in the worktree.
Cursor panes start one at a time; a Windows cli-config.json EPERM crash is
relaunched in the same pane.

Options:
  --kind <agent>         Required. Agent CLI kind (agy, claude, cursor, grok, codex, ...)
  --model <id>           Optional model override for all started roles
                         (default reads model-<kind> frontmatter in each role file)
  --effort <level>       Optional effort override (none|low|medium|high|xhigh|max)
                         (default reads effort-<kind> frontmatter in each role file)
  --workers              Start only the 3 worker roles
                         (project-implementer, project-checker, project-reviewer)
  --only a,b             Role file stems to start. Default: all 4 agent-roles/*.md
  --worktree <selector>  Orca worktree selector (default: active)
  --tab-title <title>    Tab title for the newly created role tab (default: agent-roles)
  --keep-open            Pass --keep-open to \`orca terminal create/split\`
  --no-prompt            Skip waiting for tui-idle and sending startup role prompts
  --wait-timeout-ms <n>  Timeout when waiting for each pane tui-idle (default: 60000)
  --dry-run              Print the plan without calling orca
  -h, --help             Show this help
`);
}

function roleSortIndex(name) {
  const idx = ROLE_ORDER.indexOf(name);
  return idx >= 0 ? idx : ROLE_ORDER.length;
}

function listRoles(only, workersOnly, kind, cliModel, cliEffort) {
  const dir = join(root, "agent-roles");
  if (!existsSync(dir)) die(`No agent-roles/ directory in ${root}`);
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .map((name) => {
      const roleName = basename(name, ".md");
      const fullPath = join(dir, name);
      const { frontmatter, body } = parseRoleFile(fullPath);
      return {
        name: roleName,
        path: fullPath,
        rel: `agent-roles/${name}`,
        model: resolveRoleModel(roleName, frontmatter, kind, cliModel),
        effort: resolveRoleEffort(roleName, frontmatter, kind, cliEffort),
        promptText: body,
      };
    })
    .sort((a, b) => {
      const diff = roleSortIndex(a.name) - roleSortIndex(b.name);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
  if (files.length === 0) die("agent-roles/ has no .md role files");

  const filterNames = only || (workersOnly ? WORKER_ROLES : null);
  const selected = filterNames
    ? filterNames.map((name) => {
        const role = files.find((item) => item.name === name);
        if (!role) die(`No agent-roles/${name}.md`);
        return role;
      })
    : files;

  for (const role of selected) {
    if (!AGENT_NAME.test(role.name)) {
      die(`Role file stem must match ${AGENT_NAME}: ${role.rel}`);
    }
  }
  return selected;
}

function parseJson(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const start = raw.indexOf("{");
  if (start < 0) return null;
  try {
    return JSON.parse(raw.slice(start));
  } catch {
    return null;
  }
}

function orca(args, { allowFail = false } = {}) {
  const res = spawnSync("orca", args, {
    encoding: "utf8",
    windowsHide: true,
    cwd: root,
  });
  if (res.error) {
    if (res.error.code === "ENOENT") die("orca is not on PATH");
    die(res.error.message);
  }
  const json = parseJson(res.stdout) || parseJson(res.stderr);
  const ok = res.status === 0 && (json ? json.ok !== false : true);
  if (!ok) {
    const message =
      json?.error?.message ||
      json?.message ||
      (res.stderr || res.stdout || "").trim() ||
      `orca exited ${res.status}`;
    if (allowFail) {
      return { ok: false, json, message };
    }
    die(`orca ${args.slice(0, 2).join(" ")} failed: ${message}`);
  }
  return { ok: true, json, message: "" };
}

function extractHandle(json) {
  return (
    json?.result?.terminal?.handle ||
    json?.result?.split?.handle ||
    json?.result?.handle ||
    json?.terminal?.handle ||
    json?.split?.handle ||
    json?.handle ||
    ""
  );
}

function listLiveTerminals(worktree) {
  const res = orca(["terminal", "list", "--worktree", worktree, "--json"]);
  const terminals = res.json?.result?.terminals;
  return Array.isArray(terminals) ? terminals : [];
}

function findRoleTerminal(terminals, roleName) {
  return terminals.find(
    (t) =>
      !t.orphaned &&
      t.verdict !== "dead" &&
      (t.paneTitle === roleName || t.title === roleName),
  );
}

function splitPlanForIndex(index, handles) {
  if (index === 0) return null;
  if (index === 1) return { anchor: handles[0], direction: "vertical" };
  if (index === 2) return { anchor: handles[0], direction: "horizontal" };
  if (index === 3) return { anchor: handles[1], direction: "horizontal" };
  return {
    anchor: handles[handles.length - 1],
    direction: index % 2 === 1 ? "vertical" : "horizontal",
  };
}

function createOrSplitPane({
  role,
  command,
  index,
  createdHandles,
  worktree,
  tabTitle,
  keepOpen,
}) {
  const split = splitPlanForIndex(index, createdHandles);
  if (!split) {
    const args = [
      "terminal",
      "create",
      "--worktree",
      worktree,
      "--title",
      tabTitle,
      "--command",
      command,
      ...(keepOpen ? ["--keep-open"] : []),
      "--json",
    ];
    const res = orca(args);
    const handle = extractHandle(res.json);
    if (!handle)
      die(`orca terminal create did not return a handle for ${role.name}`);
    return handle;
  }

  const args = [
    "terminal",
    "split",
    "--terminal",
    split.anchor,
    "--direction",
    split.direction,
    "--command",
    command,
    ...(keepOpen ? ["--keep-open"] : []),
    "--json",
  ];
  const res = orca(args);
  const handle = extractHandle(res.json);
  if (!handle)
    die(`orca terminal split did not return a handle for ${role.name}`);
  return handle;
}

function setPaneTitle(handle, title) {
  orca([
    "terminal",
    "set-pane-title",
    "--terminal",
    handle,
    "--title",
    title,
    "--json",
  ]);
}

function readPaneScreen(handle) {
  const res = orca(
    ["terminal", "read", "--terminal", handle, "--screen", "--json"],
    { allowFail: true },
  );
  const tail = res.json?.result?.terminal?.tail;
  return Array.isArray(tail) ? tail.join("\n") : "";
}

function paneHitCliConfigRace(text) {
  return (
    /EPERM: operation not permitted, rename/i.test(text) &&
    /cli-config\.json/i.test(text)
  );
}

function paneLooksLikeCursorAgent(text) {
  return /Cursor Agent|Grok Build/i.test(text);
}

// Assumes default PowerShell (PS ...>) or cmd.exe (e.g. C:\...>) prompts.
function paneBackAtShell(text) {
  return /(?:^|\n)(?:PS [^\n]*|[A-Za-z]:\\[^\n]*)>\s*$/.test(text.trimEnd());
}

function findTerminalByHandle(handle, worktree) {
  const terminals = listLiveTerminals(worktree);
  return terminals.find((terminal) => terminal.handle === handle) || null;
}

function paneHasLiveCursorAgent(handle, worktree, screenText) {
  const terminal = findTerminalByHandle(handle, worktree);
  if (
    terminal?.agentIdentity === "cursor" ||
    terminal?.agentIdentity === "grok"
  ) {
    return true;
  }
  const text = screenText === undefined ? readPaneScreen(handle) : screenText;
  return paneLooksLikeCursorAgent(text) && !paneBackAtShell(text);
}

function waitForCursorPane(handle, worktree, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  const launchedAt = Date.now();
  while (Date.now() < deadline) {
    const text = readPaneScreen(handle);
    if (paneHasLiveCursorAgent(handle, worktree, text)) {
      const remaining = Math.max(1000, deadline - Date.now());
      orca(
        [
          "terminal",
          "wait",
          "--terminal",
          handle,
          "--for",
          "tui-idle",
          "--timeout-ms",
          String(remaining),
          "--json",
        ],
        { allowFail: true },
      );
      const afterText = readPaneScreen(handle);
      if (paneHasLiveCursorAgent(handle, worktree, afterText)) return "ready";
      return paneHitCliConfigRace(afterText) ? "eperm" : "exited";
    }
    const crashed =
      Date.now() - launchedAt >= 2500 &&
      paneHitCliConfigRace(text) &&
      paneBackAtShell(text);
    if (crashed) return "eperm";
    sleep(400);
  }
  const text = readPaneScreen(handle);
  if (paneHasLiveCursorAgent(handle, worktree, text)) return "ready";
  if (paneHitCliConfigRace(text) && paneBackAtShell(text)) return "eperm";
  return "timeout";
}

function launchCursorInPane(handle, worktree, command) {
  if (paneHasLiveCursorAgent(handle, worktree)) return;
  orca([
    "terminal",
    "send",
    "--terminal",
    handle,
    "--text",
    command,
    "--enter",
    "--json",
  ]);
}

function ensureCursorPaneReady({
  role,
  handle,
  worktree,
  command,
  waitTimeoutMs,
  launchNow,
}) {
  const attempts = 4;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (launchNow || attempt > 1) {
      if (attempt > 1) sleep(750 * attempt);
      launchCursorInPane(handle, worktree, command);
    }
    const status = waitForCursorPane(handle, worktree, waitTimeoutMs);
    if (status === "ready" || paneHasLiveCursorAgent(handle, worktree)) {
      sleep(500);
      return true;
    }
    if (status !== "eperm" && status !== "exited") {
      console.error(
        `Warning: ${role.name} (${handle}) did not become ready (${status})`,
      );
      return false;
    }
    const reason =
      status === "eperm"
        ? "hit cli-config.json EPERM"
        : "exited before becoming ready";
    console.error(
      `Warning: ${role.name} ${reason}; retry ${attempt}/${attempts}`,
    );
  }
  console.error(
    `Warning: ${role.name} (${handle}) still failed after ${attempts} launches`,
  );
  return false;
}

function sendRolePrompt(role, handle, waitTimeoutMs) {
  const waited = orca(
    [
      "terminal",
      "wait",
      "--terminal",
      handle,
      "--for",
      "tui-idle",
      "--timeout-ms",
      String(waitTimeoutMs),
      "--json",
    ],
    { allowFail: true },
  );
  if (!waited.ok) {
    console.error(
      `Warning: timed out waiting for ${role.name} (${handle}) tui-idle: ${waited.message}`,
    );
  }

  const baseText = (role.promptText || readFileSync(role.path, "utf8")).trim();
  const body = `${baseText}\n\n---\nSystem startup note: Load this role and stand by. Reply in one short line confirming the role is ready. Do NOT run any commands, read files, or inspect git diff until a task prompt arrives.`;

  const sent = orca(
    [
      "orchestration",
      "send",
      "--to",
      handle,
      "--type",
      "handoff",
      "--subject",
      `Role startup: ${role.name}`,
      "--body",
      body,
      "--json",
    ],
    { allowFail: true },
  );
  if (!sent.ok) {
    console.error(
      `Warning: started ${role.name} (${handle}), but startup prompt failed: ${sent.message}`,
    );
    console.error(
      `Send agent-roles/${role.name}.md manually if the pane is waiting for login/approval.`,
    );
  }
}

const opts = parseArgs(process.argv.slice(2).filter((arg) => arg !== "--"));
if (opts.help) {
  printHelp();
  process.exit(0);
}
if (!opts.kind) {
  printHelp();
  die("--kind is required");
}
if (opts.only && opts.workersOnly) {
  die("Use either --only or --workers, not both");
}

const roles = listRoles(
  opts.only,
  opts.workersOnly,
  opts.kind,
  opts.model,
  opts.effort,
);

if (opts.dryRun) {
  console.log(`worktree: ${opts.worktree}`);
  console.log(`tab-title: ${opts.tabTitle}`);
  console.log(`kind: ${opts.kind}`);
  console.log(`prompt: ${opts.noPrompt ? "skip" : "orchestration send"}`);
  console.log("roles:");
  const fakeHandles = [];
  for (const role of roles) {
    const cmd = buildLaunchCommand(opts.kind, role.model, role.effort);
    const plan = splitPlanForIndex(fakeHandles.length, fakeHandles);
    const action = plan
      ? `split ${plan.anchor} (${plan.direction})`
      : `create tab "${opts.tabTitle}"`;
    console.log(`  ${role.name}  [${action}]  cmd: ${cmd}`);
    fakeHandles.push(`<${role.name}>`);
  }
  if (isCursorKind(opts.kind)) {
    console.log(
      "cursor-agent: start sequentially; retry Windows cli-config.json EPERM",
    );
  }
  console.log("dry-run (no orca commands)");
  process.exit(0);
}

const existingTerminals = listLiveTerminals(opts.worktree);
const started = [];
const skipped = [];
const failed = [];
const createdHandles = [];
const cursor = isCursorKind(opts.kind);

for (const role of roles) {
  const command = buildLaunchCommand(opts.kind, role.model, role.effort);
  const existing = findRoleTerminal(existingTerminals, role.name);
  if (existing) {
    createdHandles.push(existing.handle);
    const liveAgent = Boolean(existing.agentIdentity);
    const cursorReady =
      cursor && paneHasLiveCursorAgent(existing.handle, opts.worktree);
    if (liveAgent || cursorReady || !cursor) {
      skipped.push(`${role.name} (${existing.handle})`);
      console.log(`skip ${role.name} (already running: ${existing.handle})`);
      continue;
    }
    console.log(`relaunch ${role.name} -> ${existing.handle} (${command})`);
    const ready = ensureCursorPaneReady({
      role,
      handle: existing.handle,
      worktree: opts.worktree,
      command,
      waitTimeoutMs: opts.waitTimeoutMs,
      launchNow: true,
    });
    if (ready) {
      started.push({ role, handle: existing.handle, command });
    } else {
      failed.push(`${role.name} (${existing.handle})`);
    }
    continue;
  }

  const handle = createOrSplitPane({
    role,
    command,
    index: createdHandles.length,
    createdHandles,
    worktree: opts.worktree,
    tabTitle: opts.tabTitle,
    keepOpen: opts.keepOpen,
  });
  setPaneTitle(handle, role.name);
  createdHandles.push(handle);
  console.log(`started ${role.name} -> ${handle} (${command})`);
  if (cursor) {
    const ready = ensureCursorPaneReady({
      role,
      handle,
      worktree: opts.worktree,
      command,
      waitTimeoutMs: opts.waitTimeoutMs,
      launchNow: false,
    });
    if (!ready) {
      failed.push(`${role.name} (${handle})`);
      continue;
    }
  }
  started.push({ role, handle, command });
}

if (!opts.noPrompt) {
  for (const { role, handle } of started) {
    sendRolePrompt(role, handle, opts.waitTimeoutMs);
  }
}

console.log(`
Worktree: ${opts.worktree}
Tab title: ${opts.tabTitle}
Started: ${started.map((s) => `${s.role.name} (${s.handle})`).join(", ") || "(none)"}
Skipped: ${skipped.join(", ") || "(none)"}
Failed: ${failed.join(", ") || "(none)"}

Verify:
  orca terminal list --worktree ${opts.worktree} --json
  orca agent list --json
`);

if (failed.length > 0) {
  process.exit(1);
}
