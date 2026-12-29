#!/usr/bin/env node

/**
 * fin-tank Command Safety Gate (PreToolUse Hook)
 *
 * Inspects `run_command` payloads before execution.
 * - Auto-approves safe commands (decision: "allow")
 * - Blocks or forces manual confirmation on dangerous commands (decision: "force_ask" or "deny")
 */

const DANGEROUS_RULES = [
  {
    pattern: /\bgit\s+reset\b.*--hard/i,
    reason: "Hard git reset discards uncommitted changes and rewinds commits.",
    decision: "force_ask",
  },
  {
    pattern: /\bgit\s+clean\b.*(-[a-zA-Z]*f|--force)/i,
    reason: "git clean --force permanently deletes untracked files.",
    decision: "force_ask",
  },
  {
    pattern: /\bgit\s+push\b.*(\s|^)(--force|-f|--force-with-lease)\b/i,
    reason: "Force pushing rewrites remote history and can destroy commits.",
    decision: "force_ask",
  },
  {
    pattern: /\bgit\s+(checkout|restore)\b.*(\s+--\s+|\s+)(\.|\*)\b/i,
    reason: "Discarding all working tree changes with git checkout/restore.",
    decision: "force_ask",
  },
  {
    pattern: /\bgit\s+branch\b.*(-D|--delete\s+--force)\b/i,
    reason: "Force-deleting a git branch may lose unmerged commits.",
    decision: "force_ask",
  },
  {
    pattern: /\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)\b/i,
    reason: "Recursive forced file deletion (rm -rf).",
    decision: "force_ask",
  },
  {
    pattern: /\brmdir\s+(\/s\s+\/q|\/q\s+\/s)\b/i,
    reason: "Recursive quiet directory deletion (rmdir /s /q).",
    decision: "force_ask",
  },
  {
    pattern: /\bdel\s+(\/[a-zA-Z]*[sqf][a-zA-Z]*\s+){2,}/i,
    reason: "Forceful quiet file deletion (del /f /s /q).",
    decision: "force_ask",
  },
  {
    pattern: /\b(Remove-Item|ri|erase|rd)\b.*(-Recurse|-r)\b.*(-Force|-f)\b/i,
    reason: "PowerShell recursive force deletion.",
    decision: "force_ask",
  },
  {
    pattern: /\b(mkfs|format\s+[a-zA-Z]:)\b/i,
    reason: "Disk format command.",
    decision: "deny",
  },
  {
    pattern: /\b(DROP\s+DATABASE|DROP\s+SCHEMA)\b/i,
    reason: "Destructive database drop command.",
    decision: "deny",
  },
  {
    pattern: /\b(npm|yarn|pnpm)\s+publish\b/i,
    reason: "Package publish command.",
    decision: "force_ask",
  },
  {
    pattern:
      /\b(yarn|npm|pnpm|npx)\s+.*?\bdeploy\b|\bwrangler\s+(pages\s+)?deploy\b/i,
    reason: "Production or service deployment command (deploy).",
    decision: "force_ask",
  },
  {
    pattern: /\b(db:(local:)?(reset|smoke:reset))\b|schema_reset\.sql\b/i,
    reason: "Database reset command will wipe existing local or test data.",
    decision: "force_ask",
  },
];

function evaluateCommand(commandLine) {
  if (!commandLine || typeof commandLine !== "string") {
    return { decision: "allow" };
  }

  for (const rule of DANGEROUS_RULES) {
    if (rule.pattern.test(commandLine)) {
      return {
        decision: rule.decision || "force_ask",
        reason: `[Safety Gate] ${rule.reason} (matched: ${rule.pattern})`,
      };
    }
  }

  return { decision: "allow" };
}

function main() {
  let rawInput = "";
  process.stdin.setEncoding("utf8");

  process.stdin.on("data", (chunk) => {
    rawInput += chunk;
  });

  process.stdin.on("end", () => {
    try {
      if (!rawInput.trim()) {
        process.stdout.write(JSON.stringify({ decision: "allow" }));
        return;
      }

      const payload = JSON.parse(rawInput);
      const args = payload?.toolCall?.args || {};
      const commandLine =
        args.CommandLine || args.commandLine || args.command || "";

      const result = evaluateCommand(commandLine);
      process.stdout.write(JSON.stringify(result));
    } catch (err) {
      // In case of parsing error, prompt user rather than crashing
      process.stdout.write(
        JSON.stringify({
          decision: "ask",
          reason: `Safety check parse error: ${err.message}`,
        }),
      );
    }
  });
}

if (require.main === module) {
  main();
} else {
  module.exports = { evaluateCommand, DANGEROUS_RULES };
}
