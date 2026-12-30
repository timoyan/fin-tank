/**
 * Dashboard net worth parts from D1 (materialized funding + positions + shared equity).
 */
import currency from "currency.js";
import { listFundingLocations } from "#fn/mcp/catalog";
import {
  type ExchangeRatesMap,
  loadExchangeRates,
  personalPositionsMarketTwd,
} from "#fn/mcp/projections";
import { sharedEquityForUser } from "#fn/sharedEquity";

export type NetWorthSnapshot = {
  tanks: number;
  portfolio: number;
  shared_books: number;
  total: number;
};

export function sumAssetTanksTwd(
  funding: ReadonlyArray<{
    classification: string;
    balance_twd?: number | null;
    balance_native: number;
  }>,
): number {
  let tanks = currency(0);
  for (const f of funding) {
    if (f.classification !== "asset") continue;
    tanks = tanks.add(
      f.balance_twd != null ? f.balance_twd : f.balance_native || 0,
    );
  }
  return tanks.value;
}

export function sumNetWorthTwd(
  tanksTwd: number,
  portfolioTwd: number,
  sharedBooksTwd: number,
): number {
  return currency(tanksTwd).add(portfolioTwd).add(sharedBooksTwd).value;
}

export async function getNetWorthSnapshot(
  db: D1Database,
  userId: string,
  preloadedRates?: ExchangeRatesMap,
): Promise<NetWorthSnapshot> {
  const rates = preloadedRates ?? (await loadExchangeRates(db));
  const [funding, portfolio, shared_books] = await Promise.all([
    listFundingLocations(db, userId, rates),
    personalPositionsMarketTwd(db, userId, rates),
    sharedEquityForUser(db, userId, rates),
  ]);
  const tanks = sumAssetTanksTwd(funding);
  const total = sumNetWorthTwd(tanks, portfolio, shared_books);
  return { tanks, portfolio, shared_books, total };
}
