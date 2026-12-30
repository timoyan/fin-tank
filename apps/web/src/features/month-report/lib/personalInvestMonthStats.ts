import currency from "currency.js";
import { getActiveLocale } from "@/shared/i18n";
import { formatInstrumentLabel } from "@/shared/model/finance/portfolio";
import { toTWD } from "@/shared/model/finance/projections";
import type {
  Instrument,
  Position,
  Transaction,
} from "@/shared/model/finance/types";

export type PersonalInvestMonthRow = {
  instrumentId: string;
  label: string;
  /** monthKey → TWD 當月買入花費（正數） */
  monthSpend: Record<string, number>;
  /** monthKey → TWD 當月賣出取回金額（正數） */
  monthSell?: Record<string, number>;
  /** monthKey → TWD 當月淨投入（買入 - 賣出） */
  monthNet?: Record<string, number>;
};

export type BuildPersonalInvestBuySpendInput = {
  transactions: Transaction[];
  positions: Position[];
  instruments: Instrument[];
  /** 匯率表（外幣單位／1 TWD） */
  rates: Record<string, number>;
  /** 報表年的 12 個月 key，如 `2026.01` … `2026.12` */
  months: string[];
};

/**
 * 個人投資標的 × 月：買入花費（`monthSpend`，正數）、賣出取回（`monthSell`，正數）與淨投入（`monthNet = buy - sell`）。
 * 納入 `kind=buy` 與 `kind=sell`；配息／費用／已實現略過；略過軟刪 tx／position／instrument。
 */
export function buildPersonalInvestBuySpendByMonth(
  input: BuildPersonalInvestBuySpendInput,
): PersonalInvestMonthRow[] {
  const { transactions, positions, instruments, rates, months } = input;
  const monthSet = new Set(months);
  if (monthSet.size === 0) return [];

  const yearPrefix = months[0]?.slice(0, 4);
  if (!yearPrefix) return [];

  const positionsById = new Map(
    positions.filter((p) => p.is_deleted !== 1).map((p) => [p.id, p]),
  );
  const instrumentsById = new Map(
    instruments.filter((i) => i.is_deleted !== 1).map((i) => [i.id, i]),
  );

  const byInst = new Map<
    string,
    { buys: Record<string, number>; sells: Record<string, number> }
  >();

  for (const tx of transactions) {
    if (tx.is_deleted === 1) continue;
    const kind = tx.kind || "cash";
    if (kind !== "buy" && kind !== "sell") continue;
    if (!tx.date.startsWith(yearPrefix)) continue;
    const monthKey = `${tx.date.slice(0, 4)}.${tx.date.slice(5, 7)}`;
    if (!monthSet.has(monthKey)) continue;
    if (!tx.position_id) continue;
    const pos = positionsById.get(tx.position_id);
    if (!pos) continue;
    const inst = instrumentsById.get(pos.instrument_id);
    if (!inst) continue;

    const twd = Math.abs(
      toTWD(tx.amount, tx.currency, rates, tx.exchange_rate),
    );
    if (twd === 0) continue;

    let row = byInst.get(inst.id);
    if (!row) {
      row = { buys: {}, sells: {} };
      byInst.set(inst.id, row);
    }
    if (kind === "buy") {
      row.buys[monthKey] = currency(row.buys[monthKey] || 0).add(twd).value;
    } else {
      row.sells[monthKey] = currency(row.sells[monthKey] || 0).add(twd).value;
    }
  }

  const rows: PersonalInvestMonthRow[] = [];
  for (const [instrumentId, { buys, sells }] of byInst) {
    const inst = instrumentsById.get(instrumentId);
    if (!inst) continue;
    const filledBuy: Record<string, number> = {};
    const filledSell: Record<string, number> = {};
    const filledNet: Record<string, number> = {};
    for (const m of months) {
      const b = buys[m] || 0;
      const s = sells[m] || 0;
      filledBuy[m] = b;
      filledSell[m] = s;
      filledNet[m] = currency(b).subtract(s).value;
    }
    rows.push({
      instrumentId,
      label: formatInstrumentLabel(inst),
      monthSpend: filledBuy,
      monthSell: filledSell,
      monthNet: filledNet,
    });
  }

  const activeLocale = getActiveLocale();
  const sortLocale = activeLocale === "zh-TW" ? "zh-Hant" : activeLocale;
  rows.sort((a, b) => a.label.localeCompare(b.label, sortLocale));
  return rows;
}
