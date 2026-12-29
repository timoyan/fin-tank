import { spawnSync } from "node:child_process";

interface TestStep {
  name: string;
  command: string;
  args: string[];
}

function parseHarnessArgs(argv: string[]) {
  let shard =
    argv.find((arg) => arg.startsWith("--shard="))?.split("=")[1] ||
    process.env.VITEST_SHARD ||
    "";
  let related = false;
  let relatedBase = process.env.RELATED_BASE || "";

  for (const arg of argv) {
    if (arg === "--related") {
      related = true;
    } else if (arg.startsWith("--related=")) {
      related = true;
      relatedBase = arg.slice("--related=".length);
    }
  }

  if (related && !relatedBase) {
    relatedBase = "origin/main";
  }
  if (related && shard) {
    console.log(
      "[test-harness] --related ignores --shard (related suite is not sharded)",
    );
    shard = "";
  }

  return { shard, related, relatedBase };
}

const { shard, related, relatedBase } = parseHarnessArgs(process.argv.slice(2));

const vitestStep: TestStep = related
  ? {
      name: `Vitest Related Tests (base ${relatedBase})`,
      command: "npx",
      args: ["yarn", "test:related", "--base", relatedBase],
    }
  : {
      name: shard ? `Vitest Unit Tests (Shard ${shard})` : "Vitest Unit Tests",
      command: "npx",
      args: shard ? ["yarn", "test", `--shard=${shard}`] : ["yarn", "test"],
    };

const includeAuxWorkers = !shard || shard.startsWith("1/");

const steps: TestStep[] = [
  {
    name: "Biome Check (Lint & Format)",
    command: "npx",
    args: ["biome", "check", "--error-on-warnings", "."],
  },
  {
    name: "Panda codegen + cssgen",
    command: "npx",
    args: ["yarn", "panda"],
  },
  vitestStep,
  ...(includeAuxWorkers
    ? [
        {
          name: "Auxiliary Worker Unit Tests (cron & mail)",
          command: "npx",
          args: ["yarn", "test:aux-workers"],
        },
      ]
    : []),
  {
    name: "Architecture Boundaries (Fallow)",
    command: "npx",
    args: ["yarn", "fallow:boundaries"],
  },
  {
    name: "Design tokens (no hardcoded colors)",
    command: "npx",
    args: ["yarn", "check:colors", "--strict"],
  },
  {
    name: "i18n catalog parity",
    command: "npx",
    args: ["yarn", "check:i18n"],
  },
  {
    name: "TypeScript Type Check",
    command: "npx",
    args: ["yarn", "typecheck"],
  },
];

function runHarness() {
  console.log("=========================================");
  console.log(
    related
      ? "   🚀 Running fin-tank Test Harness (related) 🚀   "
      : "   🚀 Running fin-tank Test Harness 🚀   ",
  );
  console.log("=========================================\n");

  let allPassed = true;

  for (const step of steps) {
    console.log(`[Step] Running ${step.name}...`);
    console.log(`Command: ${step.command} ${step.args.join(" ")}`);

    const result = spawnSync(step.command, step.args, {
      stdio: "inherit",
      shell: true,
    });

    if (result.status === 0) {
      console.log(`🟢 ${step.name} PASSED\n`);
    } else {
      console.error(`🔴 ${step.name} FAILED (Exit Code: ${result.status})\n`);
      allPassed = false;
    }
  }

  console.log("=========================================");
  if (allPassed) {
    console.log("🎉 All verification steps PASSED successfully! 🎉");
    process.exit(0);
  } else {
    console.error(
      "❌ Some verification steps FAILED. Please review the errors. ❌",
    );
    process.exit(1);
  }
}

runHarness();
