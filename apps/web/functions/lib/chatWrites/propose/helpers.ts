/** Shared helpers and types for chat proposal field resolution. */
import {
  type ChatTankMatchRow,
  choicesOf,
  formatChatTankLabel,
  type loadPersonalCatalog,
  matchByName,
  matchTank,
  matchTankFromUtterance,
  parseSpokenAmount,
  payableTanks,
  tankChoices,
} from "#fn/chatWrites/resolve";
import type { ChatDraftKind, ChatDraftPayload } from "#fn/chatWrites/types";

export type ResolveOut = {
  fields: Record<string, unknown>;
  missing: string[];
  choices: ChatDraftPayload["choices"];
};

export type PersonalCatalog = Awaited<ReturnType<typeof loadPersonalCatalog>>;

export type ResolveContext = {
  db: D1Database;
  userId: string;
  kind: ChatDraftKind;
  args: Record<string, unknown>;
  catalog: PersonalCatalog;
  fields: Record<string, unknown>;
  missing: string[];
  choices: ChatDraftPayload["choices"];
  amount: number | null;
  userText: unknown;
};

export function str(
  args: Record<string, unknown>,
  key: string,
): string | undefined {
  const v = args[key];
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

export function num(args: Record<string, unknown>, key: string): number | null {
  return parseSpokenAmount(args[key] ?? args[`${key}_text`]);
}

export function positiveNum(raw: unknown): number | null {
  if (typeof raw === "number" && raw > 0) return raw;
  return parseSpokenAmount(raw);
}

export function pickNamed(
  label: string,
  rows: { id: string; name: string }[],
  raw: unknown,
  fields: Record<string, unknown>,
  missing: string[],
  choices: ChatDraftPayload["choices"],
  idKey: string,
  nameKey: string,
  fallbackSingle: boolean,
): void {
  const matched = matchByName(rows, raw);
  if (matched.status === "unique") {
    fields[idKey] = matched.row.id;
    fields[nameKey] = matched.row.name;
    // 唯一對上後仍帶出完整可選清單，讓使用者確認前能改正。
    if (rows.length > 0) choices[label] = choicesOf(rows);
    return;
  }
  if (matched.status === "many") {
    missing.push(label);
    choices[label] = choicesOf(matched.rows);
    return;
  }
  if (fallbackSingle && rows.length === 1) {
    fields[idKey] = rows[0].id;
    fields[nameKey] = rows[0].name;
    fields[`${label}_suggested`] = true;
    choices[label] = choicesOf(rows);
    return;
  }
  missing.push(label);
  if (rows.length > 0) choices[label] = choicesOf(rows);
}

export function pickTank(
  label: string,
  tanks: ChatTankMatchRow[],
  raw: unknown,
  userText: unknown,
  fields: Record<string, unknown>,
  missing: string[],
  choices: ChatDraftPayload["choices"],
  idKey: string,
  nameKey: string,
  fallbackSingle: boolean,
): void {
  let matched = matchTank(tanks, raw);
  if (matched.status === "none") {
    matched = matchTankFromUtterance(tanks, userText);
  }
  if (matched.status === "unique") {
    fields[idKey] = matched.row.id;
    fields[nameKey] = matched.row.name;
    if (tanks.length > 0) choices[label] = tankChoices(tanks);
    return;
  }
  if (matched.status === "many") {
    missing.push(label);
    choices[label] = matched.rows;
    return;
  }
  if (fallbackSingle && tanks.length === 1) {
    fields[idKey] = tanks[0].id;
    fields[nameKey] = formatChatTankLabel(tanks[0]);
    fields[`${label}_suggested`] = true;
    choices[label] = tankChoices(tanks);
    return;
  }
  missing.push(label);
  if (tanks.length > 0) choices[label] = tankChoices(tanks);
}

export function matchPreferredCategory(
  rows: { id: string; name: string }[],
  preferred: RegExp,
): { id: string; name: string } | null {
  return rows.find((row) => preferred.test(row.name)) ?? null;
}

export function investableTanks(
  tanks: PersonalCatalog["tanks"],
): PersonalCatalog["tanks"] {
  // 與 UI listInvestmentFunding 相同：現金／銀行帳戶，不含信用卡。另排除非 TWD，避免以台幣金額扣外幣水箱。
  return tanks.filter(
    (t) =>
      payableTanks([t]).length === 1 &&
      (t.kind === "cash" || t.kind === "bank_account"),
  );
}
