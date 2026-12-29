/** Server-side ledger pay/cost split helpers (mirrors src/core/state/ledgerSplits). */

import { MoneySplitsArraySchema } from "#fn/schemas/ledgerSplits";
import { safeParseSchema } from "#fn/schemas/parse";

export type MoneySplit = { user_id: string; amount_twd: number };

const SUM_TOLERANCE = 0.01;

/**
 * Write-gate structural check for pay_splits / cost_shares (or *_json).
 * Absent / empty string → OK (legacy hydrate may fill). Malformed → error string.
 */
export function assertMoneySplitsFieldsStrict(
  payRaw: unknown,
  sharesRaw: unknown,
): string | null {
  const payErr = assertOptionalSplitsField(payRaw, "pay_splits");
  if (payErr) return payErr;
  return assertOptionalSplitsField(sharesRaw, "cost_shares");
}

function assertOptionalSplitsField(
  raw: unknown,
  label: "pay_splits" | "cost_shares",
): string | null {
  if (raw == null) return null;
  if (typeof raw === "string" && !raw.trim()) return null;
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw) as unknown;
    } catch {
      return `${label} invalid structure`;
    }
  }
  const parsed = safeParseSchema(
    MoneySplitsArraySchema,
    value,
    `${label} invalid structure`,
  );
  return parsed.ok ? null : parsed.message;
}

export function expenseCostTwd(
  entryType: string | null | undefined,
  amountTwd: unknown,
  feeTwd: unknown,
): number {
  const amount = Math.round(Math.abs(Number(amountTwd) || 0) * 100) / 100;
  if (entryType === "income") return amount;
  const fee = Math.round(Math.abs(Number(feeTwd) || 0) * 100) / 100;
  return Math.round((amount + fee) * 100) / 100;
}

function parseRow(raw: unknown): MoneySplit | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const userId =
    typeof o.user_id === "string"
      ? o.user_id
      : typeof o.userId === "string"
        ? o.userId
        : "";
  const amount = Math.abs(Number(o.amount_twd ?? o.amountTwd) || 0);
  if (!userId || amount <= 0) return null;
  return { user_id: userId, amount_twd: amount };
}

export function parseMoneySplits(raw: unknown): MoneySplit[] {
  let list: unknown[] = [];
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return [];
    }
  } else if (Array.isArray(raw)) {
    list = raw;
  } else {
    return [];
  }
  const byUser = new Map<string, number>();
  for (const item of list) {
    const row = parseRow(item);
    if (!row) continue;
    byUser.set(
      row.user_id,
      Math.round(((byUser.get(row.user_id) || 0) + row.amount_twd) * 100) / 100,
    );
  }
  return Array.from(byUser.entries()).map(([user_id, amount_twd]) => ({
    user_id,
    amount_twd,
  }));
}

export function serializeMoneySplits(splits: MoneySplit[]): string | null {
  if (!splits.length) return null;
  return JSON.stringify(
    splits.map((s) => ({
      user_id: s.user_id,
      amount_twd: Math.abs(Number(s.amount_twd) || 0),
    })),
  );
}

export function primaryPayerUserId(splits: MoneySplit[]): string | null {
  if (!splits.length) return null;
  let best = splits[0];
  for (const s of splits) {
    if (s.amount_twd > best.amount_twd) best = s;
  }
  return best.user_id;
}

function sumOk(splits: MoneySplit[], cost: number): boolean {
  let total = 0;
  for (const s of splits) total += Math.abs(Number(s.amount_twd) || 0);
  return Math.abs(Math.round(total * 100) / 100 - cost) <= SUM_TOLERANCE;
}

export function hydrateSplits(e: Record<string, unknown>): {
  entryType: "expense" | "income";
  pay: MoneySplit[];
  shares: MoneySplit[];
  cost: number;
} {
  const entryType = e.entry_type === "income" ? "income" : "expense";
  const cost = expenseCostTwd(entryType, e.amount_twd, e.fee_twd);
  let pay = parseMoneySplits(e.pay_splits ?? e.pay_splits_json);
  let shares = parseMoneySplits(e.cost_shares ?? e.cost_shares_json);
  const legacyPayer =
    typeof e.payer_user_id === "string" && e.payer_user_id
      ? e.payer_user_id
      : null;
  if (!pay.length && legacyPayer && cost > 0) {
    pay = [{ user_id: legacyPayer, amount_twd: cost }];
  }
  if (entryType === "income") shares = [];
  return { entryType, pay, shares, cost };
}

export function validateSplits(
  entryType: "expense" | "income",
  pay: MoneySplit[],
  shares: MoneySplit[],
  cost: number,
): string | null {
  if (!pay.length) return "pay_splits required";
  if (!sumOk(pay, cost)) return "pay_splits must sum to cost";
  if (entryType === "income") {
    if (shares.length) return "income must not have cost_shares";
  } else if (shares.length && !sumOk(shares, cost)) {
    // Empty cost_shares = legacy row (settlement skips); non-empty must sum to cost
    return "cost_shares must sum to cost";
  }
  return null;
}
