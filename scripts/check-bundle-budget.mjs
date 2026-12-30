#!/usr/bin/env node
/**
 * Bundle-size budget check for apps/web/dist.
 *
 * Baseline measured 2026-12-30 on perf/web-vitals-phase1 (post web-vitals lazy split):
 *   - Entry JS:         114.77 KB raw /  31.42 KB gzip  -> budget  40.00 KB gzip (~27% headroom)
 *   - Entry CSS:         77.66 KB raw /  12.61 KB gzip  -> budget  16.00 KB gzip (~27% headroom)
 *   - Total initial JS: 906.58 KB raw / 276.86 KB gzip  -> budget 350.00 KB gzip (~26% headroom)
 *   - Largest JS chunk: 260.02 KB raw /  82.19 KB gzip  -> budget 105.00 KB gzip (~28% headroom)
 *   - Lazy web-vitals:   15.18 kB raw /   5.42 kB gzip (NOT in initial load)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..");
const DIST_DIR = path.resolve(REPO_ROOT, "apps", "web", "dist");
const INDEX_HTML_PATH = path.join(DIST_DIR, "index.html");
const ASSETS_DIR = path.join(DIST_DIR, "assets");

const BUDGETS_GZIP_KB = {
  entryJs: 40,
  entryCss: 16,
  totalInitialJs: 350,
  largestJsChunk: 105,
};

function bytesToKb(bytes) {
  return bytes / 1024;
}

function measureFile(filePath) {
  const buf = fs.readFileSync(filePath);
  return {
    rawBytes: buf.length,
    gzipBytes: zlib.gzipSync(buf).length,
  };
}

function stripAssetQueryAndHash(ref) {
  return ref.split(/[?#]/)[0];
}

function extractAssetRefs(html, tagPattern, attrName) {
  const refs = [];
  const attrPattern = new RegExp(
    `(?:^|\\s)${attrName}=["'](/assets/[^"']+)["']`,
    "i",
  );
  for (const match of html.matchAll(tagPattern)) {
    const tag = match[0];
    const attrMatch = tag.match(attrPattern);
    if (attrMatch?.[1]) {
      refs.push(stripAssetQueryAndHash(attrMatch[1]));
    }
  }
  return [...new Set(refs)];
}

function sumRefs(refs) {
  let rawBytes = 0;
  let gzipBytes = 0;
  for (const ref of refs) {
    const cleanRef = stripAssetQueryAndHash(ref).replace(/^\//, "");
    const filePath = path.join(DIST_DIR, cleanRef);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Referenced asset missing in dist: ${ref}`);
    }
    const size = measureFile(filePath);
    rawBytes += size.rawBytes;
    gzipBytes += size.gzipBytes;
  }
  return { rawBytes, gzipBytes };
}

function formatKb(bytes) {
  return `${bytesToKb(bytes).toFixed(2)} KB`;
}

function main() {
  if (!fs.existsSync(INDEX_HTML_PATH)) {
    console.error(
      `Bundle budget check failed: missing ${path.relative(REPO_ROOT, INDEX_HTML_PATH)}. Run "yarn build" first.`,
    );
    process.exit(1);
  }

  if (!fs.existsSync(ASSETS_DIR)) {
    console.error(
      `Bundle budget check failed: missing ${path.relative(REPO_ROOT, ASSETS_DIR)}.`,
    );
    process.exit(1);
  }

  const rawHtml = fs.readFileSync(INDEX_HTML_PATH, "utf8");
  const html = rawHtml.replace(/<!--[\s\S]*?-->/g, "");

  const entryJsRefs = extractAssetRefs(
    html,
    /<script\b[^>]*\btype=["']module["'][^>]*>/gi,
    "src",
  );
  const modulePreloadRefs = extractAssetRefs(
    html,
    /<link\b[^>]*\brel=["']modulepreload["'][^>]*>/gi,
    "href",
  );
  const entryCssRefs = extractAssetRefs(
    html,
    /<link\b[^>]*\brel=["']stylesheet["'][^>]*>/gi,
    "href",
  );

  const jsFiles = fs
    .readdirSync(ASSETS_DIR)
    .filter((name) => name.endsWith(".js"));

  if (entryJsRefs.length === 0) {
    console.error(
      'Bundle budget check failed: no entry <script type="module"> /assets/* ref found in index.html.',
    );
    process.exit(1);
  }
  if (entryCssRefs.length === 0) {
    console.error(
      'Bundle budget check failed: no entry <link rel="stylesheet"> /assets/* ref found in index.html.',
    );
    process.exit(1);
  }
  if (jsFiles.length === 0) {
    console.error(
      "Bundle budget check failed: no .js chunks found in apps/web/dist/assets/.",
    );
    process.exit(1);
  }

  const initialJsRefs = [...new Set([...entryJsRefs, ...modulePreloadRefs])];

  const hasLazyWebVitalsChunk = jsFiles.some((name) =>
    name.toLowerCase().includes("web-vitals"),
  );
  const leakedWebVitals = initialJsRefs.filter((ref) =>
    ref.toLowerCase().includes("web-vitals"),
  );

  const entryJsSize = sumRefs(entryJsRefs);
  const entryCssSize = sumRefs(entryCssRefs);
  const totalInitialJsSize = sumRefs(initialJsRefs);

  let largestChunk = { name: "(none)", rawBytes: 0, gzipBytes: 0 };
  for (const name of jsFiles) {
    const size = measureFile(path.join(ASSETS_DIR, name));
    if (size.gzipBytes > largestChunk.gzipBytes) {
      largestChunk = { name, ...size };
    }
  }

  const checks = [
    {
      metric: `Entry JS (${entryJsRefs.length})`,
      rawBytes: entryJsSize.rawBytes,
      gzipBytes: entryJsSize.gzipBytes,
      budgetGzipKb: BUDGETS_GZIP_KB.entryJs,
    },
    {
      metric: `Entry CSS (${entryCssRefs.length})`,
      rawBytes: entryCssSize.rawBytes,
      gzipBytes: entryCssSize.gzipBytes,
      budgetGzipKb: BUDGETS_GZIP_KB.entryCss,
    },
    {
      metric: `Total initial JS (${initialJsRefs.length})`,
      rawBytes: totalInitialJsSize.rawBytes,
      gzipBytes: totalInitialJsSize.gzipBytes,
      budgetGzipKb: BUDGETS_GZIP_KB.totalInitialJs,
    },
    {
      metric: `Largest JS chunk (${largestChunk.name})`,
      rawBytes: largestChunk.rawBytes,
      gzipBytes: largestChunk.gzipBytes,
      budgetGzipKb: BUDGETS_GZIP_KB.largestJsChunk,
    },
  ];

  const rows = checks.map((item) => {
    const gzipKb = bytesToKb(item.gzipBytes);
    const pass = gzipKb <= item.budgetGzipKb;
    return { ...item, pass };
  });

  console.log("\nBundle Budget Check (apps/web/dist)\n");
  console.log(
    `${"Metric".padEnd(46)} ${"Raw".padStart(11)} ${"Gzip".padStart(11)} ${"Budget".padStart(11)}  Status`,
  );
  console.log("-".repeat(90));
  for (const row of rows) {
    console.log(
      `${row.metric.padEnd(46)} ${formatKb(row.rawBytes).padStart(11)} ${formatKb(row.gzipBytes).padStart(11)} ${`${row.budgetGzipKb.toFixed(2)} KB`.padStart(11)}  ${row.pass ? "PASS" : "FAIL"}`,
    );
  }

  const splitPass = hasLazyWebVitalsChunk && leakedWebVitals.length === 0;
  if (splitPass) {
    console.log("\nLazy web-vitals split: PASS");
  } else if (!hasLazyWebVitalsChunk) {
    console.error(
      "\nLazy web-vitals split: FAIL (no emitted web-vitals chunk found in dist/assets/)",
    );
  } else {
    console.error(
      `\nLazy web-vitals split: FAIL (found in initial load: ${leakedWebVitals.join(", ")})`,
    );
  }

  const failed = rows.some((row) => !row.pass) || !splitPass;
  if (failed) {
    process.exit(1);
  }
}

main();
