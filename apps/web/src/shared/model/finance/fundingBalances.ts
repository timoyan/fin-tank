import type { FundingLocation, Tank } from "@/shared/model/finance/types";

/**
 * 顯示用：把 `getTanksWithBalances` 的投影水位覆寫到 funding locations。
 * 回傳新陣列；不 mutate 輸入；不寫回 store。
 */
export function applyProjectedBalances(
  locations: FundingLocation[],
  projectedTanks: Pick<Tank, "id" | "balance">[],
): FundingLocation[] {
  const byId = new Map(projectedTanks.map((t) => [t.id, t.balance] as const));
  return locations.map((loc) => ({
    ...loc,
    balance: byId.has(loc.id) ? (byId.get(loc.id) as number) : 0,
  }));
}
