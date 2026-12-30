import { toTWD } from "@/shared/model/finance/projections";
import {
  getTankTypeDisplayName,
  resolveTankTypeDef,
} from "@/shared/model/finance/tankTypes";
import type {
  Tank,
  TankClassification,
  TankTypeDefinition,
} from "@/shared/model/finance/types";

export const DEFAULT_VISIBLE_TANKS = 4;

export type DashboardTankSnapshot = {
  id: string;
  name: string;
  typeId: string;
  typeLabel: string;
  classification: TankClassification;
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
  snapshot: Pick<DashboardTankSnapshot, "classification" | "twdBalance">,
): number {
  const isNonZero = Math.abs(snapshot.twdBalance) > 0;
  if (isNonZero && snapshot.classification === "liability") return 0;
  if (isNonZero) return 1;
  return 2;
}

/**
 * Derive prioritized personal tank snapshots with proportional water-level bars
 * for the Dashboard Tank Water-Level Strip.
 *
 * Ordering:
 * 1. Non-zero liability tanks by `Math.abs(twdBalance)` desc
 * 2. Non-zero asset tanks by `Math.abs(twdBalance)` desc
 * 3. Remaining zero-balance tanks by name asc
 */
export function buildDashboardTankSnapshots(
  tanks: readonly Tank[],
  tankTypes: readonly TankTypeDefinition[],
  ratesMap: Record<string, number>,
  defaultVisibleCount = DEFAULT_VISIBLE_TANKS,
): DashboardTankStripModel {
  const active = tanks.filter((tank) => tank.is_deleted !== 1);
  const typeList = [...tankTypes];

  const base = active.map((tank) => {
    const typeDef = resolveTankTypeDef(tank.type, typeList);
    const currency = (tank.currency || "TWD").toUpperCase();
    const balance = Number.isFinite(tank.balance) ? tank.balance : 0;
    const rawTwd = toTWD(balance, currency, ratesMap);
    const twdBalance = Number.isFinite(rawTwd) ? rawTwd : 0;
    return {
      id: tank.id,
      name: tank.name,
      typeId: typeDef.id,
      typeLabel: getTankTypeDisplayName(typeDef, { short: true }),
      classification: typeDef.classification,
      currency,
      balance,
      twdBalance,
    };
  });

  const positiveAssetTotalTwd = base.reduce(
    (sum, t) =>
      t.classification === "asset" && t.twdBalance > 0
        ? sum + t.twdBalance
        : sum,
    0,
  );
  const maxAbsBalanceTwd = base.reduce(
    (max, t) => Math.max(max, Math.abs(t.twdBalance)),
    0,
  );

  const all: DashboardTankSnapshot[] = base
    .map((t) => {
      if (t.classification === "liability") {
        const barPercent =
          maxAbsBalanceTwd > 0
            ? clampPercent((Math.abs(t.twdBalance) / maxAbsBalanceTwd) * 100)
            : 0;
        return {
          ...t,
          barPercent,
          sharePercent: null,
        };
      }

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
      return a.name.localeCompare(b.name);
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
