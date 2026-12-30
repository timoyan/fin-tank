import currency from "currency.js";
import { i18n } from "@/shared/i18n";
import { monthStatsExcludedCategoryIds } from "@/shared/model/finance/categoryStats";
import { affectsMonthProjection } from "@/shared/model/finance/portfolio";
import { toTWD } from "@/shared/model/finance/projections";
import type {
  CategoryGroup,
  CategoryItem,
  Transaction,
} from "@/shared/model/finance/types";
import type { RecentCashDisplay } from "./RecentTxList";

export const UNCATEGORIZED_BUCKET_ID = "__uncategorized__";
export const OTHER_BUCKET_ID = "__other__";
export const DEFAULT_MAX_BREAKDOWN_ITEMS = 5;

export type ExpenseBreakdownItem = {
  id: string;
  label: string;
  amountTwd: number;
  percent: number;
  isOther: boolean;
};

export type ExpenseBreakdownResult = {
  totalTwd: number;
  items: ExpenseBreakdownItem[];
};

export type BuildExpenseBreakdownInput = {
  monthKey: string;
  transactions: readonly Transaction[];
  recentCashTx?: readonly RecentCashDisplay[];
  categories: readonly CategoryItem[];
  groups: readonly CategoryGroup[];
  ratesMap: Record<string, number>;
  uncategorizedLabel?: string;
  otherLabel?: string;
  maxItems?: number;
};

/**
 * Distribute integer percentages across buckets so they sum cleanly to 100
 * when total > 0 (largest-remainder method).
 */
function allocatePercentages(amounts: number[], total: number): number[] {
  if (total <= 0 || amounts.length === 0) return amounts.map(() => 0);

  const raw = amounts.map((amt) => (amt / total) * 100);
  const floors = raw.map((p) => Math.floor(p));
  let remainder = 100 - floors.reduce((sum, p) => sum + p, 0);

  const indices = raw
    .map((p, idx) => ({ idx, frac: p - Math.floor(p) }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  for (let i = 0; i < indices.length && remainder > 0; i += 1) {
    floors[indices[i].idx] += 1;
    remainder -= 1;
  }

  return floors;
}

/**
 * Aggregate current-month expenses by category using the same projection and
 * exclusion rules as `getMonthProjection`. Returns Top 5 categories plus an
 * optional aggregated "Remaining" bucket when more than 5 categories exist.
 * Category labels include active group prefix as `Group - Category`.
 */
export function buildDashboardExpenseBreakdown(
  input: BuildExpenseBreakdownInput,
): ExpenseBreakdownResult {
  const {
    monthKey,
    transactions,
    recentCashTx = [],
    categories,
    groups,
    ratesMap,
  } = input;
  const maxItems = Math.max(
    1,
    Math.floor(input.maxItems ?? DEFAULT_MAX_BREAKDOWN_ITEMS),
  );
  const uncategorizedLabel =
    input.uncategorizedLabel ??
    i18n.t("fallback.uncategorized", {
      ns: "dashboard",
      defaultValue: "未分類",
    });
  const otherLabel =
    input.otherLabel ??
    i18n.t("breakdown.other", {
      ns: "dashboard",
      defaultValue: "剩餘",
    });

  const excluded = monthStatsExcludedCategoryIds({
    categories: [...categories],
    groups: [...groups],
  });
  const activeGroupNames = new Map<string, string>();
  for (const g of groups) {
    if (g.is_deleted === 1) continue;
    const trimmed = g.name?.trim();
    if (trimmed) activeGroupNames.set(g.id, trimmed);
  }
  const catNames = new Map<string, string>();
  for (const c of categories) {
    if (c.is_deleted === 1) continue;
    const groupName = c.group_id
      ? (activeGroupNames.get(c.group_id) ?? null)
      : null;
    const catName = c.name?.trim();
    catNames.set(
      c.id,
      groupName && catName ? `${groupName} - ${catName}` : c.name,
    );
  }

  const targetMonth = monthKey.replace(".", "-");
  const seenIds = new Set<string>();
  const totalsByCat = new Map<string, number>();

  const addBucket = (
    bucketId: string,
    absTwd: number,
    fallbackName?: string,
  ) => {
    if (!Number.isFinite(absTwd) || absTwd <= 0) return;
    if (fallbackName && !catNames.has(bucketId)) {
      catNames.set(bucketId, fallbackName);
    }
    totalsByCat.set(
      bucketId,
      currency(totalsByCat.get(bucketId) || 0).add(absTwd).value,
    );
  };

  for (const tx of transactions) {
    if (!affectsMonthProjection(tx)) continue;
    if (excluded.has(tx.category_id)) continue;
    if (!tx.date.startsWith(targetMonth)) continue;
    if (!(tx.amount < 0)) continue;

    seenIds.add(tx.id);
    const absTwd = Math.abs(
      toTWD(tx.amount, tx.currency || "TWD", ratesMap, tx.exchange_rate),
    );
    const bucketId = tx.category_id?.trim()
      ? tx.category_id
      : UNCATEGORIZED_BUCKET_ID;
    addBucket(bucketId, absTwd);
  }

  for (const tx of recentCashTx) {
    if (seenIds.has(tx.id)) continue;
    const kind = tx.kind ?? "cash";
    if (kind !== "cash") continue;
    if (!tx.date.startsWith(targetMonth)) continue;
    if (!(tx.amount < 0)) continue;
    const catId = tx.category_id?.trim() || "";
    if (catId && excluded.has(catId)) continue;

    seenIds.add(tx.id);
    const absTwd = Math.abs(toTWD(tx.amount, tx.currency || "TWD", ratesMap));
    const bucketId = catId || UNCATEGORIZED_BUCKET_ID;
    addBucket(bucketId, absTwd, (tx.category_name || "").trim() || undefined);
  }

  const sorted = [...totalsByCat.entries()]
    .map(([id, amountTwd]) => ({
      id,
      label:
        id === UNCATEGORIZED_BUCKET_ID
          ? uncategorizedLabel
          : catNames.get(id) || uncategorizedLabel,
      amountTwd,
      isOther: false,
    }))
    .sort(
      (a, b) => b.amountTwd - a.amountTwd || a.label.localeCompare(b.label),
    );

  if (sorted.length === 0) {
    return { totalTwd: 0, items: [] };
  }

  const totalTwd = sorted.reduce(
    (sum, item) => currency(sum).add(item.amountTwd).value,
    0,
  );

  const buckets =
    sorted.length > maxItems
      ? [
          ...sorted.slice(0, maxItems),
          {
            id: OTHER_BUCKET_ID,
            label: otherLabel,
            amountTwd: sorted
              .slice(maxItems)
              .reduce(
                (sum, item) => currency(sum).add(item.amountTwd).value,
                0,
              ),
            isOther: true,
          },
        ]
      : sorted;

  const percents = allocatePercentages(
    buckets.map((b) => b.amountTwd),
    totalTwd,
  );

  return {
    totalTwd,
    items: buckets.map((bucket, idx) => ({
      ...bucket,
      percent: percents[idx] ?? 0,
    })),
  };
}
