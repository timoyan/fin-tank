import { withFundingRow } from "@/shared/model/finance/financeActions/seedRow";
import type {
  FundingLocation,
  Instrument,
  Position,
  Transaction,
} from "@/shared/model/finance/types";

export function mergeFundingSeeds(
  locs: FundingLocation[],
  seeds?: FundingLocation[] | null,
): FundingLocation[] {
  if (!seeds?.length) return locs;
  let out = locs;
  for (const s of seeds) {
    if (s && s.is_deleted !== 1) out = withFundingRow(out, s);
  }
  return out;
}

export function upsertInstrumentRow(
  list: Instrument[],
  instrument: Instrument,
): Instrument[] {
  const idx = list.findIndex((i) => i.id === instrument.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = instrument;
    return next;
  }
  return [...list, instrument];
}

// Keep these 6 canonical fields in sync if Position gains new fields.
function toPositionRow(p: Position): Position {
  return {
    id: p.id,
    instrument_id: p.instrument_id,
    quantity: p.quantity,
    cost_basis: p.cost_basis,
    updated_at: p.updated_at,
    is_deleted: p.is_deleted,
  };
}

export function upsertPositionRow(
  list: Position[],
  position: Position,
): Position[] {
  const clean = toPositionRow(position);
  const idx = list.findIndex((p) => p.id === clean.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = clean;
    return next;
  }
  return [...list, clean];
}

export function upsertTxRow(
  list: Transaction[],
  row: Transaction,
): Transaction[] {
  const idx = list.findIndex((t) => t.id === row.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = row;
    return next;
  }
  return [...list, row];
}

export function mergeRowsById<T extends { id: string }>(
  storeRows: T[],
  seedRows?: T[] | null,
): T[] {
  if (!seedRows?.length) return storeRows;
  const byId = new Map(storeRows.map((r) => [r.id, r]));
  for (const r of seedRows) {
    if (r && !byId.has(r.id)) byId.set(r.id, r);
  }
  return [...byId.values()];
}

export function upsertRowById<T extends { id: string }>(
  list: T[],
  row: T,
): T[] {
  const idx = list.findIndex((item) => item.id === row.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = row;
    return next;
  }
  return [...list, row];
}

export function applySellRealizedUpdates(
  transactions: Transaction[],
  baseTxs: Transaction[],
  sellRealized: { sellId: string; realizedAmount: number }[],
  now: number,
): Transaction[] {
  let next = transactions;
  for (const { sellId, realizedAmount } of sellRealized) {
    if (!sellId.startsWith("sell-")) continue;
    const realizedId = `realized-${sellId.slice("sell-".length)}`;
    const prevRealized =
      baseTxs.find((t) => t.id === realizedId && t.is_deleted !== 1) ?? null;
    if (!prevRealized || prevRealized.amount === realizedAmount) continue;
    next = upsertTxRow(next, {
      ...prevRealized,
      amount: realizedAmount,
      updated_at: now,
    });
  }
  return next;
}
