import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { displayMoney } from "@/entities/tank/ui/tankSummaryHelpers";
import { queryKeys } from "@/shared/api/queryKeys";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { useMergedFundingLocations } from "@/shared/lib/usePersonalCatalogQuery";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import type { SyncStatusLite } from "@/shared/lib/useSyncReconcileEpoch";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { FundingLocation } from "@/shared/model/finance/types";
import { DialogShell } from "@/shared/ui/DialogShell";
import { BlockBusy, PartialLoadBars } from "@/shared/ui/partialLoad";

export interface TankMonthlyDetailsDialogProps {
  tank: FundingLocation;
  amountsVisible?: boolean;
  /** App sync status — refetch after local write reconciles */
  syncStatus?: SyncStatusLite;
  onClose: () => void;
}

type TankMonthRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  category_id: string | null;
  category_name: string | null;
  source_funding_id: string;
  dest_funding_id: string | null;
  description: string | null;
  kind: string;
};

type ListResponse = { items: TankMonthRow[]; next_cursor?: string };

/** Local calendar month bounds (same idea as personal tx list). */
export function currentMonthBounds(today = todayLocalYmd()): {
  from: string;
  to: string;
  monthStr: string;
} {
  const parts = today.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!y || !m) {
    return { from: today, to: today, monthStr: today.slice(0, 7) };
  }
  const mm = String(m).padStart(2, "0");
  const lastDay = new Date(y, m, 0).getDate();
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(lastDay).padStart(2, "0")}`,
    monthStr: `${y}-${mm}`,
  };
}

function signedAmount(tx: TankMonthRow, tankId: string): number {
  if (tx.dest_funding_id && tx.source_funding_id === tankId) {
    return -Math.abs(tx.amount);
  }
  if (tx.dest_funding_id && tx.dest_funding_id === tankId) {
    return Math.abs(tx.amount);
  }
  // Non-transfer (cash/invest): amount already signed for this tank.
  // funding_id filter guarantees source or dest is tankId; dest set + neither
  // side matching tankId should not appear in this response.
  return tx.amount;
}

function mapList(data: ListResponse): TankMonthRow[] {
  return data.items || [];
}

export function TankMonthlyDetailsDialog({
  tank,
  amountsVisible = true,
  syncStatus = "synced",
  onClose,
}: TankMonthlyDetailsDialogProps) {
  void syncStatus;
  const { t } = useTranslation("tanks");
  const readsReady = usePersonalReadsEnabled();
  const storeFunding = useFinanceStore(
    useShallow((s) => ({
      fundingLocations: s.fundingLocations || [],
    })),
  );
  const { value: fundingLocations } = useMergedFundingLocations(
    storeFunding.fundingLocations,
    readsReady,
  );

  const monthKey = todayLocalYmd().slice(0, 7);
  const bounds = useMemo(
    () => currentMonthBounds(`${monthKey}-01`),
    [monthKey],
  );

  const listFilters = useMemo(
    () => ({
      from: bounds.from,
      to: bounds.to,
      fundingId: tank.id,
      excludeBuySell: false,
    }),
    [bounds.from, bounds.to, tank.id],
  );

  const listPath = useMemo(() => {
    const params = new URLSearchParams({
      funding_id: tank.id,
      from: bounds.from,
      to: bounds.to,
      limit: "100",
      exclude_buy_sell: "0",
    });
    return `transactions?${params}`;
  }, [tank.id, bounds.from, bounds.to]);

  const {
    value: items,
    loading: monthLoading,
    error,
  } = usePersonalGetQuery(
    queryKeys.personal.transactions.list(listFilters),
    listPath,
    mapList,
    t("monthlyDetails.loadError"),
    [],
    readsReady,
  );
  const loading = !readsReady || monthLoading;
  const nameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of fundingLocations) {
      map.set(loc.id, loc.name);
    }
    return map;
  }, [fundingLocations]);

  const getTitle = (tx: TankMonthRow) => {
    if (tx.dest_funding_id) {
      if (tx.source_funding_id === tank.id) {
        return t("monthlyDetails.transferOut", {
          target: nameById.get(tx.dest_funding_id) || tx.dest_funding_id,
        });
      }
      if (tx.dest_funding_id === tank.id) {
        return t("monthlyDetails.transferIn", {
          source: nameById.get(tx.source_funding_id) || tx.source_funding_id,
        });
      }
    }

    if (
      tx.kind === "buy" ||
      tx.kind === "sell" ||
      tx.kind === "dividend" ||
      tx.kind === "fee" ||
      tx.kind === "realized"
    ) {
      const suffix = t(`monthlyDetails.investKinds.${tx.kind}`);
      return (
        tx.description?.trim() ||
        t("monthlyDetails.investFallback", { kind: suffix })
      );
    }

    return (
      tx.category_name || tx.description || t("monthlyDetails.uncategorized")
    );
  };

  const getAmountColor = (tx: TankMonthRow) => {
    const amt = signedAmount(tx, tank.id);
    return amt > 0
      ? "var(--ft-success)"
      : amt < 0
        ? "var(--ft-danger)"
        : "var(--ft-text-muted)";
  };

  const getDisplayAmount = (tx: TankMonthRow) => {
    const amt = signedAmount(tx, tank.id);
    const prefix = amt > 0 ? "+" : "";
    return (
      prefix +
      displayMoney(amountsVisible, amt, tx.currency || tank.currency || "TWD")
    );
  };

  return (
    <DialogShell
      ariaLabel={t("monthlyDetails.title", { name: tank.name })}
      onClose={onClose}
      layer="dialog"
      contentClassName="glass-panel"
      contentStyle={{
        background: "var(--ft-surface)",
        borderRadius: "8px",
        padding: "1rem",
        maxWidth: "400px",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "1rem",
          paddingBottom: "0.5rem",
          borderBottom: "1px solid var(--ft-border-subtle)",
        }}
      >
        <h3
          style={{
            margin: 0,
            color: "var(--ft-text-secondary)",
            fontSize: "1.1rem",
          }}
        >
          {t("monthlyDetails.title", { name: tank.name })}
        </h3>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--ft-text-muted)",
              cursor: "pointer",
              fontSize: "1.05rem",
              padding: "4px",
            }}
            aria-label={t("monthlyDetails.close")}
          >
            ✕
          </button>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "row",
          gap: "1rem",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            paddingRight: "4px",
          }}
          aria-busy={loading || undefined}
        >
          {loading && items.length === 0 && !error ? (
            <PartialLoadBars
              rows={5}
              minHeight={240}
              label={t("monthlyDetails.loading")}
            />
          ) : error && items.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                color: "var(--ft-danger)",
                padding: "2rem 0",
                fontSize: "0.85rem",
              }}
              role="alert"
            >
              {error}
            </div>
          ) : items.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                color: "var(--ft-text-muted)",
                padding: "2rem 0",
              }}
            >
              {t("monthlyDetails.empty")}
            </div>
          ) : (
            <BlockBusy
              busy={loading}
              label={t("monthlyDetails.loading")}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
              }}
            >
              {error ? (
                <div
                  style={{
                    textAlign: "center",
                    color: "var(--ft-danger)",
                    fontSize: "0.85rem",
                  }}
                  role="alert"
                >
                  {error}
                </div>
              ) : null}
              {items.map((tx) => (
                <div
                  key={tx.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "0.5rem 0",
                    borderBottom: "1px dashed var(--ft-border-subtle)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.25rem",
                    }}
                  >
                    <span
                      style={{
                        color: "var(--ft-text-secondary)",
                        fontSize: "0.95rem",
                      }}
                    >
                      {getTitle(tx)}
                    </span>
                    <span
                      style={{
                        color: "var(--ft-text-muted)",
                        fontSize: "0.75rem",
                      }}
                    >
                      {tx.date}
                    </span>
                  </div>
                  <div
                    style={{
                      color: getAmountColor(tx),
                      fontWeight: 600,
                      fontSize: "1rem",
                    }}
                  >
                    {getDisplayAmount(tx)}
                  </div>
                </div>
              ))}
            </BlockBusy>
          )}
        </div>
      </div>
    </DialogShell>
  );
}
