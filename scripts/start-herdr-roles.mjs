#!/usr/bin/env node
/**
 * Start one Herdr session and one pane per agent-roles/*.md file.
 * Does not choose roles from the diff, and does not run Spec Kit converge.
 *
 * Usage:
 *   node scripts/start-herdr-roles.mjs --kind agy
 *   node scripts/start-herdr-roles.mjs --kind agy --only project-checker,project-reviewer
 *   npm run herdr:roles -- --kind agy
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const AGENT_NAME = /^[a-z][a-z0-9_-]{0,31}$/;
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n*/;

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
    implementer: "auto",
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

/** Maps Herdr integration ids to agent-roles frontmatter keys (model-cursor, …). */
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

function resolveRoleEffort(roleName, frontmatter, kind) {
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

function die(msg) {
  console.error(`Error: ${msg}`);
  process.exit(1);
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function sessionNameFromRepo(repo) {
  const slug = repo
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  const base = slug && /[a-z0-9]/.test(slug) ? slug : "project";
  return `speckit-${base}`.slice(0, 40);
}

function parseArgs(argv) {
  const opts = {
    kind: "",
    model: "",
    only: null,
    session: "",
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--kind") opts.kind = argv[++i] || "";
    else if (arg === "--model") opts.model = argv[++i] || "";
    else if (arg === "--session") opts.session = argv[++i] || "";
    else if (arg === "--only")
      opts.only = (argv[++i] || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    else die(`Unknown argument: ${arg}`);
  }
  return opts;
}

function printHelp() {
  console.log(`Usage:
  node scripts/start-herdr-roles.mjs --kind <agent> [--model <id>] [--only a,b] [--session name] [--dry-run]

Starts one Herdr session and one pane per agent-roles/*.md file. Does not pick
roles from the git diff. Re-running skips a pane whose agent name is already live.

Options:
  --kind <agent>     Required. herdr agent kind (agy, claude, cursor, ...)
  --model <id>       Optional model override for all started roles (default reads frontmatter model: in each role file)
  --only a,b         Role file stems to start. Default: every agent-roles/*.md
  --session <name>   Named session. Default outside Herdr: speckit-<repo>. Inside a pane: the current session.
  --dry-run          Print the plan. Do not call herdr
  -h, --help         Show this help

After it returns, from a terminal that is not already inside Herdr:
  herdr session attach <session>
`);
}

function listRoles(only, kind, cliModel) {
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
        effort: resolveRoleEffort(roleName, frontmatter, kind),
        promptText: body,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  if (files.length === 0) die("agent-roles/ has no .md role files");
  const selected = only
    ? only.map((name) => {
        const role = files.find((item) => item.name === name);
        if (!role) die(`No agent-roles/${name}.md`);
        return role;
      })
    : files;
  for (const role of selected) {
    if (!AGENT_NAME.test(role.name)) {
      die(
        `Role file stem must match ${AGENT_NAME} (herdr agent name): ${role.rel}`,
      );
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

function herdrArgs(session, args) {
  return session ? ["--session", session, ...args] : args;
}

function herdr(session, args, { allowFail = false } = {}) {
  const res = spawnSync("herdr", herdrArgs(session, args), {
    encoding: "utf8",
    windowsHide: true,
  });
  if (res.error) {
    if (res.error.code === "ENOENT") die("herdr is not on PATH");
    die(res.error.message);
  }
  const json = parseJson(res.stdout) || parseJson(res.stderr);
  if (res.status !== 0 || json?.error) {
    const message =
      json?.error?.message ||
      (res.stderr || res.stdout || "").trim() ||
      `herdr exited ${res.status}`;
    if (allowFail)
      return { ok: false, json, message, code: json?.error?.code || "" };
    die(message);
  }
  return { ok: true, json, message: "", code: "" };
}

function resultOf(call) {
  return call.json?.result || {};
}

function ensureServer(session) {
  const listed = herdr(session, ["workspace", "list"], { allowFail: true });
  if (listed.ok) return;
  if (listed.code !== "server_not_running") die(listed.message);
  const child = spawn(
    "herdr",
    session ? ["--session", session, "server"] : ["server"],
    {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    },
  );
  child.unref();
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    sleep(300);
    const again = herdr(session, ["workspace", "list"], { allowFail: true });
    if (again.ok) return;
    if (again.code && again.code !== "server_not_running") die(again.message);
  }
  die(
    `herdr session '${session}' did not become ready. Attach manually: herdr session attach ${session}`,
  );
}

function agentRecords(session) {
  const listed = resultOf(herdr(session, ["agent", "list"]));
  const agents = Array.isArray(listed.agents) ? listed.agents : [];
  return agents.map((agent) => ({
    name: agent.name || agent.agent_name || "",
    paneId: agent.pane_id || agent.pane?.pane_id || "",
    status: agent.agent_status || "",
  }));
}

function panesIn(session, workspaceId) {
  const listed = resultOf(herdr(session, ["pane", "list"]));
  const panes = Array.isArray(listed.panes) ? listed.panes : [];
  return panes.filter((pane) => pane.workspace_id === workspaceId);
}

function ensureWorkspace(session, label) {
  const listed = resultOf(herdr(session, ["workspace", "list"]));
  const existing = (listed.workspaces || []).find((ws) => ws.label === label);
  if (existing) return existing.workspace_id;
  const created = resultOf(
    herdr(session, [
      "workspace",
      "create",
      "--cwd",
      root,
      "--label",
      label,
      "--no-focus",
    ]),
  );
  const id = created.workspace?.workspace_id;
  if (!id) die("herdr workspace create did not return a workspace id");
  return id;
}

function claimPane(session, workspaceId, roleName, splitFrom) {
  const live = new Set(
    agentRecords(session)
      .map((agent) => agent.paneId)
      .filter(Boolean),
  );
  const panes = panesIn(session, workspaceId);
  if (panes.length === 0) die(`Workspace ${workspaceId} has no panes`);
  const labeled = panes.find(
    (pane) => pane.label === roleName && !live.has(pane.pane_id),
  );
  if (labeled) return labeled.pane_id;
  const blank = panes.find((pane) => !pane.label && !live.has(pane.pane_id));
  if (blank) {
    herdr(session, ["pane", "rename", blank.pane_id, roleName]);
    return blank.pane_id;
  }
  const direction = panes.length % 2 === 1 ? "right" : "down";
  const split = resultOf(
    herdr(session, [
      "pane",
      "split",
      splitFrom || panes[panes.length - 1].pane_id,
      "--direction",
      direction,
      "--cwd",
      root,
      "--no-focus",
    ]),
  );
  const paneId = split.pane?.pane_id;
  if (!paneId) die(`herdr pane split did not return a pane id for ${roleName}`);
  herdr(session, ["pane", "rename", paneId, roleName]);
  waitForShell(session, paneId);
  return paneId;
}

function waitForShell(session, paneId) {
  herdr(
    session,
    [
      "pane",
      "wait-output",
      paneId,
      "--regex",
      ">\\s*$",
      "--source",
      "recent",
      "--timeout",
      "30000",
    ],
    { allowFail: true },
  );
}

function closePane(session, paneId) {
  if (!paneId) return;
  herdr(session, ["pane", "close", paneId], { allowFail: true });
}

function startAgent(session, role, kind) {
  let last = "";
  let lastCode = "";
  const extraArgs = [
    ...(role.model ? ["--model", role.model] : []),
    ...(role.effort ? ["--effort", role.effort] : []),
  ];
  const passThroughArgs = extraArgs.length > 0 ? ["--", ...extraArgs] : [];
  for (let attempt = 1; attempt <= 6; attempt++) {
    const timeout = attempt < 6 ? "5000" : "30000";
    const started = herdr(
      session,
      [
        "agent",
        "start",
        role.name,
        "--kind",
        kind,
        "--pane",
        role.paneId,
        "--timeout",
        timeout,
        ...passThroughArgs,
      ],
      { allowFail: true },
    );
    if (started.ok) return { ok: true, code: "", message: "" };
    last = started.message;
    lastCode = started.code || "";
    if (lastCode === "agent_pane_busy") {
      waitForShell(session, role.paneId);
    }
    sleep(lastCode === "agent_pane_busy" ? 1500 : 500);
  }
  return { ok: false, code: lastCode, message: last };
}

function startAgentWithPaneRecovery(session, workspaceId, role, kind) {
  for (let paneAttempt = 0; paneAttempt < 2; paneAttempt++) {
    const result = startAgent(session, role, kind);
    if (result.ok) return;
    if (paneAttempt === 0 && result.code === "agent_pane_busy") {
      const stalePane = role.paneId;
      closePane(session, stalePane);
      role.paneId = claimPane(
        session,
        workspaceId,
        role.name,
        panesIn(session, workspaceId).at(-1)?.pane_id,
      );
      continue;
    }
    die(
      `Could not start ${role.name} (${kind}) in ${role.paneId}: ${result.message}`,
    );
  }
}

function syncLiveAgentModel(session, role) {
  if (!role.model) return false;
  const res = herdr(
    session,
    ["agent", "prompt", role.name, `/model ${role.model}`],
    { allowFail: true },
  );
  return res.ok;
}

function sendPrompt(session, role) {
  const baseText = (role.promptText || readFileSync(role.path, "utf8")).trim();
  const text = `${baseText}\n\n---\nSystem startup note: Load this role and stand by. Reply in one short line confirming the role is ready. Do NOT run any commands, read files, or inspect git diff until a task prompt arrives.`;
  const prompted = herdr(session, ["agent", "prompt", role.name, text], {
    allowFail: true,
  });
  if (!prompted.ok) {
    console.error(
      `Started ${role.name}, but prompt was not accepted: ${prompted.message}`,
    );
    console.error(
      `Attach and send agent-roles/${role.name}.md yourself if the agent is waiting for approval.`,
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

const roles = listRoles(opts.only, opts.kind, opts.model);
const insideHerdr = process.env.HERDR_ENV === "1";
const currentSession = process.env.HERDR_SESSION || "default";
const namedDefault = sessionNameFromRepo(basename(root));
const session = opts.session || (insideHerdr ? currentSession : namedDefault);
const inherited = insideHerdr && !opts.session && session === "default";
const herdrSession = inherited ? "" : session;
const label = `roles-${namedDefault.replace(/^speckit-/, "")}`;

if (opts.dryRun) {
  console.log(`session: ${session}`);
  console.log(`workspace: ${label}`);
  console.log(`kind: ${opts.kind}`);
  console.log("roles:");
  for (const role of roles) {
    const modelSuffix = role.model ? `  (model: ${role.model})` : "";
    const effortSuffix = role.effort ? `  (effort: ${role.effort})` : "";
    console.log(`  ${role.name}  ${role.rel}${modelSuffix}${effortSuffix}`);
  }
  console.log("dry-run (no herdr commands)");
  process.exit(0);
}

ensureServer(herdrSession);
const workspaceId = ensureWorkspace(herdrSession, label);
const started = [];
const skipped = [];

for (const role of roles) {
  const live = agentRecords(herdrSession);
  const existing = live.find((agent) => agent.name === role.name);
  if (existing) {
    const synced =
      role.model && existing.status === "idle"
        ? syncLiveAgentModel(herdrSession, role)
        : false;
    skipped.push(role.name);
    const modelNote = synced
      ? ` -> synced /model ${role.model}`
      : role.model
        ? ` (model: ${role.model})`
        : "";
    console.log(`skip ${role.name} (already running)${modelNote}`);
    continue;
  }
  role.paneId = claimPane(
    herdrSession,
    workspaceId,
    role.name,
    panesIn(herdrSession, workspaceId).at(-1)?.pane_id,
  );
  startAgentWithPaneRecovery(herdrSession, workspaceId, role, opts.kind);
  sendPrompt(herdrSession, role);
  started.push(role.name);
  const modelNote = role.model ? ` [model: ${role.model}]` : "";
  const effortNote = role.effort ? ` [effort: ${role.effort}]` : "";
  console.log(
    `started ${role.name} in ${role.paneId}${modelNote}${effortNote}`,
  );
}

const sameSession =
  insideHerdr && (opts.session ? opts.session === currentSession : true);
let attach = "";
if (sameSession) {
  attach =
    "Panes are in this Herdr session. Use the sidebar. Do not run herdr session attach from this pane.";
} else if (insideHerdr) {
  attach = `This pane is already inside Herdr, so nested attach is blocked.
Detach with Ctrl+B then q, open a normal terminal, then:
  herdr session attach ${session}`;
} else {
  attach = `Attach:
  herdr session attach ${session}`;
}

console.log(`
Session: ${session}
Started: ${started.join(", ") || "(none)"}
Skipped: ${skipped.join(", ") || "(none)"}

${attach}
`);
