import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(
  SCRIPT_DIR,
  "../apps/web/src/shared/i18n/locales",
);
const REFERENCE_LOCALE = "en";
const PLACEHOLDER_RE = /\{\{\s*([^}\s]+)\s*\}\}/g;

function readJsonFile(fullPath, errors) {
  try {
    return JSON.parse(fs.readFileSync(fullPath, "utf8"));
  } catch (err) {
    errors.push(
      `Invalid JSON in "${path.relative(LOCALES_DIR, fullPath)}": ${err instanceof Error ? err.message : String(err)}`,
    );
    return null;
  }
}

function flattenObject(obj, prefix = "", out = new Map()) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return out;
  }
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      flattenObject(value, fullKey, out);
    } else {
      out.set(fullKey, value);
    }
  }
  return out;
}

function extractPlaceholders(value) {
  if (typeof value !== "string") return [];
  const matches = new Set();
  for (const m of value.matchAll(PLACEHOLDER_RE)) {
    if (m[1]) matches.add(m[1]);
  }
  return Array.from(matches).sort();
}

function main() {
  if (!fs.existsSync(LOCALES_DIR)) {
    console.error(`[check-i18n] Locales directory not found: ${LOCALES_DIR}`);
    process.exit(1);
  }

  const locales = fs
    .readdirSync(LOCALES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  if (!locales.includes(REFERENCE_LOCALE)) {
    console.error(
      `[check-i18n] Reference locale "${REFERENCE_LOCALE}" not found in ${LOCALES_DIR}`,
    );
    process.exit(1);
  }

  const refDir = path.join(LOCALES_DIR, REFERENCE_LOCALE);
  const refFiles = fs
    .readdirSync(refDir)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const errors = [];

  // Validate reference locale values first
  const refCatalogs = new Map();
  for (const file of refFiles) {
    const fullPath = path.join(refDir, file);
    const parsed = readJsonFile(fullPath, errors);
    if (parsed === null) continue;
    const flat = flattenObject(parsed);
    refCatalogs.set(file, flat);
    for (const [k, v] of flat.entries()) {
      if (typeof v !== "string" || v.trim().length === 0) {
        errors.push(
          `[${REFERENCE_LOCALE}/${file}] Empty or non-string value at "${k}"`,
        );
      }
    }
  }

  for (const locale of locales) {
    if (locale === REFERENCE_LOCALE) continue;
    const locDir = path.join(LOCALES_DIR, locale);
    const locFiles = fs
      .readdirSync(locDir)
      .filter((f) => f.endsWith(".json"))
      .sort();

    for (const file of refFiles) {
      if (!locFiles.includes(file)) {
        errors.push(`[${locale}] Missing namespace file "${file}"`);
      }
    }
    for (const file of locFiles) {
      if (!refFiles.includes(file)) {
        errors.push(
          `[${locale}] Extra namespace file "${file}" (missing in "${REFERENCE_LOCALE}")`,
        );
      }
    }

    for (const file of refFiles) {
      if (!locFiles.includes(file)) continue;
      const fullPath = path.join(locDir, file);
      const parsed = readJsonFile(fullPath, errors);
      if (parsed === null) continue;
      const flat = flattenObject(parsed);
      const refFlat = refCatalogs.get(file);
      if (!refFlat) continue;

      for (const [k, refVal] of refFlat.entries()) {
        if (!flat.has(k)) {
          errors.push(`[${locale}/${file}] Missing key "${k}"`);
          continue;
        }
        const locVal = flat.get(k);
        if (typeof locVal !== "string" || locVal.trim().length === 0) {
          errors.push(
            `[${locale}/${file}] Empty or non-string value at "${k}"`,
          );
          continue;
        }
        const refPh = extractPlaceholders(refVal);
        const locPh = extractPlaceholders(locVal);
        if (refPh.join(",") !== locPh.join(",")) {
          errors.push(
            `[${locale}/${file}] Placeholder mismatch at "${k}": expected [${refPh.join(", ")}], got [${locPh.join(", ")}]`,
          );
        }
      }

      for (const k of flat.keys()) {
        if (!refFlat.has(k)) {
          errors.push(
            `[${locale}/${file}] Extra key "${k}" (missing in "${REFERENCE_LOCALE}")`,
          );
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error(`[check-i18n] Found ${errors.length} issue(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `[check-i18n] OK (${locales.length} locales, ${refFiles.length} namespaces verified)`,
  );
}

main();
