import type {
  LedgerEntryType,
  LedgerMoneySplit,
} from "@/shared/model/finance/types";

const SUM_TOLERANCE = 0.01;

export function ledgerExpenseCostTwd(opts: {
  entry_type: LedgerEntryType | string | null | undefined;
  amount_twd: number;
  fee_twd?: number;
}): number {
  const amount = Math.abs(Number(opts.amount_twd) || 0);
  if (opts.entry_type === "income") return amount;
  return amount + Math.abs(Number(opts.fee_twd) || 0);
}

export function sumSplitAmounts(splits: LedgerMoneySplit[]): number {
  let total = 0;
  for (const s of splits) {
    total += Math.abs(Number(s.amount_twd) || 0);
  }
  return Math.round(total * 100) / 100;
}

export function splitsSumEqualsCost(
  splits: LedgerMoneySplit[],
  cost: number,
): boolean {
  return Math.abs(sumSplitAmounts(splits) - cost) <= SUM_TOLERANCE;
}

function parseSplitRow(raw: unknown): LedgerMoneySplit | null {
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

/** Parse JSON string or array into cleaned splits (drop invalid / merge duplicate user_ids). */
export function parseMoneySplits(raw: unknown): LedgerMoneySplit[] {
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
    const row = parseSplitRow(item);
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

export function serializeMoneySplits(splits: LedgerMoneySplit[]): string {
  return JSON.stringify(
    splits.map((s) => ({
      user_id: s.user_id,
      amount_twd: Math.abs(Number(s.amount_twd) || 0),
    })),
  );
}

/** Primary payer cache: largest pay amount, else first. */
export function primaryPayerUserId(
  paySplits: LedgerMoneySplit[],
): string | null {
  if (!paySplits.length) return null;
  let best = paySplits[0];
  for (const s of paySplits) {
    if (s.amount_twd > best.amount_twd) best = s;
  }
  return best.user_id;
}

/**
 * Hydrate pay/cost splits from expense-like row.
 * Legacy: only payer_user_id → pay_splits=[full cost], cost_shares=[] (settlement skips).
 */
export function hydrateLedgerSplits(opts: {
  entry_type: LedgerEntryType | string | null | undefined;
  amount_twd: number;
  fee_twd?: number;
  payer_user_id?: string | null;
  pay_splits?: unknown;
  cost_shares?: unknown;
  pay_splits_json?: unknown;
  cost_shares_json?: unknown;
}): { pay_splits: LedgerMoneySplit[]; cost_shares: LedgerMoneySplit[] } {
  const entryType = opts.entry_type === "income" ? "income" : "expense";
  const cost = ledgerExpenseCostTwd({
    entry_type: entryType,
    amount_twd: opts.amount_twd,
    fee_twd: opts.fee_twd,
  });

  let pay = parseMoneySplits(opts.pay_splits ?? opts.pay_splits_json);
  let shares = parseMoneySplits(opts.cost_shares ?? opts.cost_shares_json);

  if (!pay.length && opts.payer_user_id && cost > 0) {
    pay = [{ user_id: opts.payer_user_id, amount_twd: cost }];
  }

  if (entryType === "income") {
    shares = [];
  }

  return { pay_splits: pay, cost_shares: shares };
}

export type LedgerSplitsValidationError =
  | "pay_splits_required"
  | "pay_splits_sum"
  | "cost_shares_required"
  | "cost_shares_sum"
  | "split_user_not_member";

export function validateLedgerSplits(opts: {
  entry_type: LedgerEntryType | string | null | undefined;
  amount_twd: number;
  fee_twd?: number;
  pay_splits: LedgerMoneySplit[];
  cost_shares: LedgerMoneySplit[];
  /** If provided and non-empty, every split user_id must be in the set */
  memberIds?: Set<string> | null;
}): LedgerSplitsValidationError | null {
  const entryType = opts.entry_type === "income" ? "income" : "expense";
  const cost = ledgerExpenseCostTwd({
    entry_type: entryType,
    amount_twd: opts.amount_twd,
    fee_twd: opts.fee_twd,
  });

  if (!opts.pay_splits.length) return "pay_splits_required";
  if (!splitsSumEqualsCost(opts.pay_splits, cost)) return "pay_splits_sum";

  if (entryType === "income") {
    if (opts.cost_shares.length) return "cost_shares_sum";
  } else {
    if (!opts.cost_shares.length) return "cost_shares_required";
    if (!splitsSumEqualsCost(opts.cost_shares, cost)) return "cost_shares_sum";
  }

  if (opts.memberIds && opts.memberIds.size > 0) {
    for (const s of [...opts.pay_splits, ...opts.cost_shares]) {
      if (!opts.memberIds.has(s.user_id)) return "split_user_not_member";
    }
  }

  return null;
}

/** Evenly distribute `cost` across userIds (last row absorbs remainder). */
export function evenSplitAmounts(
  userIds: string[],
  cost: number,
): LedgerMoneySplit[] {
  const ids = userIds.filter(Boolean);
  if (!ids.length || cost <= 0) return [];
  const n = ids.length;
  const base = Math.floor((cost / n) * 100) / 100;
  const splits: LedgerMoneySplit[] = ids.map((user_id) => ({
    user_id,
    amount_twd: base,
  }));
  const allocated = base * n;
  const remainder = Math.round((cost - allocated) * 100) / 100;
  splits[n - 1] = {
    user_id: ids[n - 1],
    amount_twd: Math.round((base + remainder) * 100) / 100,
  };
  return splits;
}
