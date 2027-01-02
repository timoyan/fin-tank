import { getPositionViews } from "@/shared/model/finance/portfolio";
import { getBookPartyCapitalViews } from "@/shared/model/finance/portfolioBooks";
import {
  getTanksWithBalances,
  toTWD,
} from "@/shared/model/finance/projections";
import type {
  Bank,
  FundingLocation,
  Instrument,
  PortfolioBook,
  PortfolioCapitalEvent,
  PortfolioMember,
  PortfolioParticipant,
  Position,
  RetirementExternalAsset,
  SystemState,
} from "@/shared/model/finance/types";
import { isLedgerStatusClosed } from "@/shared/model/finance/types";

export interface LinkedTankItem {
  id: string;
  name: string;
  bankName: string | null;
  currency: string;
  balanceNative: number;
  balanceTwd: number;
  selected: boolean;
  missingRate: boolean;
}

export interface LinkedInstrumentItem {
  id: string;
  symbol: string;
  name: string;
  currency: string;
  marketValueNative: number;
  marketValueTwd: number;
  selected: boolean;
  missingRate: boolean;
}

export interface LinkedSharedBookItem {
  id: string;
  name: string;
  currency: string;
  equityNative: number;
  equityTwd: number;
  selected: boolean;
  missingRate: boolean;
}

export interface ResolvedAssetPool {
  tanks: LinkedTankItem[];
  instruments: LinkedInstrumentItem[];
  sharedBooks: LinkedSharedBookItem[];
  externalAssets: RetirementExternalAsset[];
  selectedTanksTwd: number;
  selectedInstrumentsTwd: number;
  selectedBooksTwd: number;
  externalAssetsTwd: number;
  /** Liquid pool = selected tanks + instruments + shared books + external assets. */
  liquidPoolTwd: number;
  /** Missing FX rate currencies detected among active assets. */
  missingRateCurrencies: string[];
}

function isMissingRate(ccy: string, rates: Record<string, number>): boolean {
  if (!ccy || ccy === "TWD") return false;
  const r = rates[ccy];
  return typeof r !== "number" || !Number.isFinite(r) || r <= 0;
}

/**
 * Pure selector: resolves selectable personal funding tanks, personal
 * investment holdings, signed-in user's shared portfolio book equity, and
 * standalone external retirement assets without mutating any domain store state.
 */
export function resolveRetirementAssetPool(opts: {
  fundingLocations: readonly FundingLocation[];
  banks: readonly Bank[];
  instruments: readonly Instrument[];
  positions: readonly Position[];
  portfolioBooks: readonly PortfolioBook[];
  portfolioMembers: readonly PortfolioMember[];
  portfolioParticipants: readonly PortfolioParticipant[];
  portfolioCapitalEvents: readonly PortfolioCapitalEvent[];
  rates: Record<string, number>;
  userId: string | null | undefined;
  linkedFundingIds: readonly string[];
  linkedInstrumentIds: readonly string[];
  linkedBookIds: readonly string[];
  externalAssets: readonly RetirementExternalAsset[];
}): ResolvedAssetPool {
  const {
    fundingLocations,
    banks,
    instruments,
    positions,
    portfolioBooks,
    portfolioMembers,
    portfolioParticipants,
    portfolioCapitalEvents,
    rates,
    userId,
    linkedFundingIds,
    linkedInstrumentIds,
    linkedBookIds,
    externalAssets,
  } = opts;

  const tankSet = new Set(linkedFundingIds);
  const instSet = new Set(linkedInstrumentIds);
  const bookSet = new Set(linkedBookIds);
  const missingSet = new Set<string>();

  const pseudoState = {
    fundingLocations: [...fundingLocations],
    banks: [...banks],
    instruments: [...instruments],
    positions: [...positions],
  } as unknown as SystemState;

  const bankNameById = new Map<string, string>();
  for (const bank of banks) {
    if (bank.is_deleted !== 1) {
      bankNameById.set(bank.id, bank.name);
    }
  }

  const tankItems: LinkedTankItem[] = getTanksWithBalances(pseudoState)
    .filter((tank) => tank.kind !== "credit_card")
    .map((tank) => {
      const ccy = tank.currency || "TWD";
      const missingRate = isMissingRate(ccy, rates);
      const selected = tankSet.has(tank.id);
      if (selected && missingRate) missingSet.add(ccy);
      return {
        id: tank.id,
        name: tank.name,
        bankName: tank.bank_id
          ? (bankNameById.get(tank.bank_id) ?? null)
          : null,
        currency: ccy,
        balanceNative: tank.balance,
        balanceTwd: toTWD(tank.balance, ccy, rates),
        selected,
        missingRate,
      };
    });

  // Group positions by instrument id in case multiple lots reference same instrument
  const instTotals = new Map<
    string,
    { symbol: string; name: string; currency: string; native: number }
  >();
  for (const pv of getPositionViews(pseudoState)) {
    if (pv.quantity <= 0 && pv.market_value === 0) continue;
    const prev = instTotals.get(pv.instrument.id);
    if (prev) {
      prev.native += pv.market_value;
    } else {
      instTotals.set(pv.instrument.id, {
        symbol: pv.instrument.symbol,
        name: pv.instrument.name,
        currency: pv.instrument.currency || "TWD",
        native: pv.market_value,
      });
    }
  }

  const instrumentItems: LinkedInstrumentItem[] = [...instTotals.entries()].map(
    ([id, info]) => {
      const missingRate = isMissingRate(info.currency, rates);
      const selected = instSet.has(id);
      if (selected && missingRate) missingSet.add(info.currency);
      return {
        id,
        symbol: info.symbol,
        name: info.name,
        currency: info.currency,
        marketValueNative: info.native,
        marketValueTwd: toTWD(info.native, info.currency, rates),
        selected,
        missingRate,
      };
    },
  );

  const sharedBookItems: LinkedSharedBookItem[] = [];
  if (userId) {
    for (const book of portfolioBooks) {
      if (book.is_deleted === 1 || isLedgerStatusClosed(book.status)) continue;
      const views = getBookPartyCapitalViews(
        [...portfolioMembers],
        [...portfolioParticipants],
        [...portfolioCapitalEvents],
        book.id,
      );
      const mine = views.find((v) => v.member_user_id === userId);
      if (!mine) continue;
      const ccy = book.currency || "TWD";
      const missingRate = isMissingRate(ccy, rates);
      const selected = bookSet.has(book.id);
      if (selected && missingRate) missingSet.add(ccy);
      sharedBookItems.push({
        id: book.id,
        name: book.name,
        currency: ccy,
        equityNative: mine.equity,
        equityTwd: toTWD(mine.equity, ccy, rates),
        selected,
        missingRate,
      });
    }
  }

  const activeExternalAssets = externalAssets.filter((a) => a.is_deleted !== 1);

  const selectedTanksTwd = tankItems
    .filter((t) => t.selected)
    .reduce((sum, t) => sum + t.balanceTwd, 0);
  const selectedInstrumentsTwd = instrumentItems
    .filter((i) => i.selected)
    .reduce((sum, i) => sum + i.marketValueTwd, 0);
  const selectedBooksTwd = sharedBookItems
    .filter((b) => b.selected)
    .reduce((sum, b) => sum + b.equityTwd, 0);
  const externalAssetsTwd = activeExternalAssets.reduce(
    (sum, a) => sum + (a.current_value_twd || 0),
    0,
  );

  return {
    tanks: tankItems,
    instruments: instrumentItems,
    sharedBooks: sharedBookItems,
    externalAssets: activeExternalAssets,
    selectedTanksTwd,
    selectedInstrumentsTwd,
    selectedBooksTwd,
    externalAssetsTwd,
    liquidPoolTwd:
      selectedTanksTwd +
      selectedInstrumentsTwd +
      selectedBooksTwd +
      externalAssetsTwd,
    missingRateCurrencies: [...missingSet].sort(),
  };
}
