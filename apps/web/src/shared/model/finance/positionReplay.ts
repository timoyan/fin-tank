import currency from "currency.js";
import type { Transaction } from "@/shared/model/finance/types";

/**
 * 編輯既有買入／賣出明細的 patch。UI 以正數輸入金額／數量；
 * `amount` 依 kind 慣例轉號（buy 轉負、sell 維持正）由本模組處理，
 * 呼叫端不需自行轉換。不支援改型別／持倉（型別上不存在對應欄位）。
 */
export type EditPositionTradeInput = {
  txId: string;
  date?: string;
  quantity?: number;
  amount?: number;
  cashTankId?: string;
  realizedCategoryId?: string;
};

export type PositionReplayResult =
  | {
      ok: true;
      quantity: number;
      cost_basis: number;
      /** 套用正負號轉換後、可直接寫入 store 的完整交易物件（updated_at 由呼叫端補上） */
      editedTx: Transaction;
      /** 僅編輯 sell 時提供：重放後對應的已實現損益金額（正負皆可） */
      realizedAmount?: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * 純函式：對單一持倉的全部買入／賣出明細套用一筆編輯 patch 後重放，
 * 驗證全程不會賣超（quantity 變為負數），並回傳重放後的 Position 彙總值。
 *
 * 不 mutate 輸入的 `transactions` 陣列或其中任何物件。
 * 忽略 patch 物件上任何非 `EditPositionTradeInput` 型別欄位（例如型別層不存在、
 * 但呼叫端繞過 TS 夾帶的 `kind`／`position_id`／`instrument_id`）——一律只依
 * `txId` 找到的既有紀錄本身的型別／持倉運作。
 */
export function replayPositionTrade(
  transactions: Transaction[],
  patch: EditPositionTradeInput,
): PositionReplayResult {
  const target = transactions.find((t) => t.id === patch.txId);
  if (!target || target.is_deleted === 1) {
    return { ok: false, error: "找不到這筆投資明細，可能已被刪除" };
  }
  if (target.kind !== "buy" && target.kind !== "sell") {
    return { ok: false, error: "此類型的投資明細不支援編輯" };
  }
  if (target.id.startsWith("drip-")) {
    return {
      ok: false,
      error: "配息再投資明細不支援單獨編輯，請刪除配息後重新記錄",
    };
  }
  const positionId = target.position_id;
  if (!positionId) {
    return { ok: false, error: "此類型的投資明細不支援編輯" };
  }

  const editedTx: Transaction = { ...target };
  if (patch.date !== undefined) editedTx.date = patch.date;
  if (patch.quantity !== undefined) {
    editedTx.quantity = Math.abs(patch.quantity);
  }
  if (patch.amount !== undefined) {
    const abs = Math.abs(patch.amount);
    editedTx.amount = target.kind === "buy" ? -abs : abs;
  }
  if (patch.cashTankId !== undefined) {
    editedTx.source_funding_id = patch.cashTankId;
  }

  const rows = transactions
    .filter(
      (t) =>
        t.position_id === positionId &&
        t.is_deleted !== 1 &&
        (t.kind === "buy" || t.kind === "sell"),
    )
    .map((t) => (t.id === editedTx.id ? editedTx : t))
    .sort((a, b) => {
      const byDate = a.date.localeCompare(b.date);
      if (byDate !== 0) return byDate;
      return a.id.localeCompare(b.id);
    });

  let quantity = 0;
  let cost_basis = 0;
  let realizedAmount: number | undefined;

  for (const row of rows) {
    const qty = Math.abs(row.quantity ?? 0);
    if (row.kind === "buy") {
      quantity = currency(quantity).add(qty).value;
      cost_basis = currency(cost_basis).add(Math.abs(row.amount)).value;
      continue;
    }
    // sell
    if (qty > quantity) {
      return {
        ok: false,
        error: `此編輯會造成 ${row.date} 賣超（賣出 ${qty}，但當時僅持有 ${quantity}），請先調整其他明細`,
      };
    }
    const costReleased =
      quantity === 0
        ? 0
        : currency(cost_basis).multiply(qty).divide(quantity).value;
    quantity = currency(quantity).subtract(qty).value;
    cost_basis = Math.max(0, currency(cost_basis).subtract(costReleased).value);
    if (row.id === editedTx.id) {
      realizedAmount = currency(Math.abs(row.amount)).subtract(
        costReleased,
      ).value;
    }
  }

  return {
    ok: true,
    quantity,
    cost_basis,
    editedTx,
    realizedAmount,
  };
}

export type CancelPositionBuyResult =
  | {
      ok: true;
      quantity: number;
      cost_basis: number;
      /** 留下的每一筆賣出，在新成本路徑下的已實現損益 */
      sellRealized: { sellId: string; realizedAmount: number }[];
    }
  | {
      ok: false;
      error: string;
    };

/**
 * 純函式：假設拿掉一筆買入後，重放該持倉其餘買入／賣出。
 * 賣超則失敗且不改輸入。不處理配息／手續費／已實現損益列本身。
 */
export function replayCancelPositionBuy(
  transactions: Transaction[],
  txId: string,
): CancelPositionBuyResult {
  const target = transactions.find((t) => t.id === txId);
  if (!target || target.is_deleted === 1) {
    return { ok: false, error: "找不到這筆投資明細，可能已被刪除" };
  }
  if (target.kind !== "buy" || !target.position_id) {
    return { ok: false, error: "此類型的投資明細不支援取消" };
  }
  const positionId = target.position_id;

  const rows = transactions
    .filter(
      (t) =>
        t.id !== txId &&
        t.position_id === positionId &&
        t.is_deleted !== 1 &&
        (t.kind === "buy" || t.kind === "sell"),
    )
    .sort((a, b) => {
      const byDate = a.date.localeCompare(b.date);
      if (byDate !== 0) return byDate;
      return a.id.localeCompare(b.id);
    });

  let quantity = 0;
  let cost_basis = 0;
  const sellRealized: { sellId: string; realizedAmount: number }[] = [];

  for (const row of rows) {
    const qty = Math.abs(row.quantity ?? 0);
    if (row.kind === "buy") {
      quantity = currency(quantity).add(qty).value;
      cost_basis = currency(cost_basis).add(Math.abs(row.amount)).value;
      continue;
    }
    if (qty > quantity) {
      return {
        ok: false,
        error: `此取消會造成 ${row.date} 賣超（賣出 ${qty}，但當時僅持有 ${quantity}），請先調整其他明細`,
      };
    }
    const costReleased =
      quantity === 0
        ? 0
        : currency(cost_basis).multiply(qty).divide(quantity).value;
    quantity = currency(quantity).subtract(qty).value;
    cost_basis = Math.max(0, currency(cost_basis).subtract(costReleased).value);
    sellRealized.push({
      sellId: row.id,
      realizedAmount: currency(Math.abs(row.amount)).subtract(costReleased)
        .value,
    });
  }

  return { ok: true, quantity, cost_basis, sellRealized };
}
