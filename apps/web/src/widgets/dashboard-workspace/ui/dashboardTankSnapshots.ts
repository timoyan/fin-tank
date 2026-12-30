import { toTWD } from "@/shared/model/finance/projections";
import {
  getTankTypeDisplayName,
  resolveTankTypeDef,
} from "@/shared/model/finance/tankTypes";
import type {
  Bank,
  Tank,
  TankTypeDefinition,
} from "@/shared/model/finance/types";

export const DEFAULT_VISIBLE_TANKS = 4;

export type DashboardTankSnapshot = {
  id: string;
  name: string;
  bankName: string | null;
  displayName: string;
  typeId: string;
  typeLabel: string;
  currency: string;
  balance: number;
  twdBalance: number;
  barPercent: number;
  sharePercent: number | null;
};

export type DashboardTankStripModel = {
  all: DashboardTankSnapshot[];
  visibleDefault: DashboardTankSnapshot[];
  hiddenCount: number;
  hiddenSubtotalTwd: number;
};

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function priorityGroup(
  snapshot: Pick<DashboardTankSnapshot, "twdBalance">,
): number {
  return Math.abs(snapshot.twdBalance) > 0 ? 0 : 1;
}

export function buildActiveBankNameMap(
  banks: readonly Pick<Bank, "id" | "name" | "is_deleted">[],
): Map<string, string> {
  const bankMap = new Map<string, string>();
  for (const bank of banks) {
    if (bank.is_deleted === 1) continue;
    const trimmed = bank.name?.trim();
    if (trimmed) bankMap.set(bank.id, trimmed);
  }
  return bankMap;
}

export function formatTankDisplayName(
  tankName: string,
  bankName: string | null,
): string {
  return bankName && !tankName.trimStart().startsWith(bankName)
    ? `${bankName} · ${tankName}`
    : tankName;
}

/**
 * Derive prioritized personal asset tank snapshots with proportional
 * water-level bars for the Dashboard Tank Water-Level Strip.
 *
 * Liability tanks (e.g. credit cards and custom liability types) are excluded.
 *
 * Ordering:
 * 1. Non-zero asset tanks by `Math.abs(twdBalance)` desc
 * 2. Zero-balance asset tanks by displayName asc
 */
export function buildDashboardTankSnapshots(
  tanks: readonly Tank[],
  tankTypes: readonly TankTypeDefinition[],
  ratesMap: Record<string, number>,
  defaultVisibleCount = DEFAULT_VISIBLE_TANKS,
  banks: readonly Pick<Bank, "id" | "name" | "is_deleted">[] = [],
): DashboardTankStripModel {
  const active = tanks.filter((tank) => tank.is_deleted !== 1);
  const typeList = [...tankTypes];
  const bankMap = buildActiveBankNameMap(banks);

  const base = active.flatMap((tank) => {
    const typeDef = resolveTankTypeDef(tank.type, typeList);
    if (typeDef.classification === "liability") {
      return [];
    }
    const currency = (tank.currency || "TWD").toUpperCase();
    const balance = Number.isFinite(tank.balance) ? tank.balance : 0;
    const rawTwd = toTWD(balance, currency, ratesMap);
    const twdBalance = Number.isFinite(rawTwd) ? rawTwd : 0;
    const bankName = (tank.bank_id && bankMap.get(tank.bank_id)) || null;
    const displayName = formatTankDisplayName(tank.name, bankName);
    return [
      {
        id: tank.id,
        name: tank.name,
        bankName,
        displayName,
        typeId: typeDef.id,
        typeLabel: getTankTypeDisplayName(typeDef, { short: true }),
        currency,
        balance,
        twdBalance,
      },
    ];
  });

  const positiveAssetTotalTwd = base.reduce(
    (sum, t) => (t.twdBalance > 0 ? sum + t.twdBalance : sum),
    0,
  );

  const all: DashboardTankSnapshot[] = base
    .map((t) => {
      const positiveVal = Math.max(0, t.twdBalance);
      const barPercent =
        positiveAssetTotalTwd > 0
          ? clampPercent((positiveVal / positiveAssetTotalTwd) * 100)
          : 0;
      const sharePercent =
        positiveAssetTotalTwd > 0 && t.twdBalance > 0
          ? Math.round(barPercent)
          : null;
      return {
        ...t,
        barPercent,
        sharePercent,
      };
    })
    .sort((a, b) => {
      const groupDiff = priorityGroup(a) - priorityGroup(b);
      if (groupDiff !== 0) return groupDiff;
      const absDiff = Math.abs(b.twdBalance) - Math.abs(a.twdBalance);
      if (absDiff !== 0) return absDiff;
      return a.displayName.localeCompare(b.displayName);
    });

  const visibleCap = Math.max(0, Math.floor(defaultVisibleCount));
  const visibleDefault = all.slice(0, visibleCap);
  const hidden = all.slice(visibleCap);
  const hiddenSubtotalTwd = hidden.reduce((sum, t) => sum + t.twdBalance, 0);

  return {
    all,
    visibleDefault,
    hiddenCount: hidden.length,
    hiddenSubtotalTwd,
  };
}
