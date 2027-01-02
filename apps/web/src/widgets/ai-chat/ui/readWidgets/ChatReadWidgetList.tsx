import { MonthCashflowWidgetCard } from "./MonthCashflowWidgetCard";
import { NetWorthSnapshotWidgetCard } from "./NetWorthSnapshotWidgetCard";
import { PortfolioHoldingsWidgetCard } from "./PortfolioHoldingsWidgetCard";
import { RetirementProgressWidgetCard } from "./RetirementProgressWidgetCard";
import type { ChatReadWidget } from "./types";

export function ChatReadWidgetList({
  widgets,
  dock,
  onNavigate,
}: {
  widgets: ReadonlyArray<ChatReadWidget>;
  dock: "desk" | "phone";
  onNavigate: () => void;
}) {
  if (widgets.length === 0) return null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--ft-space-2)",
        maxWidth: "100%",
        minWidth: 0,
        width: "100%",
      }}
    >
      {widgets.map((widget) => {
        switch (widget.kind) {
          case "month_cashflow_summary":
            return (
              <MonthCashflowWidgetCard
                key={widget.kind}
                widget={widget}
                dock={dock}
                onNavigate={onNavigate}
              />
            );
          case "net_worth_snapshot":
            return (
              <NetWorthSnapshotWidgetCard
                key={widget.kind}
                widget={widget}
                dock={dock}
                onNavigate={onNavigate}
              />
            );
          case "portfolio_holdings_summary":
            return (
              <PortfolioHoldingsWidgetCard
                key={widget.kind}
                widget={widget}
                dock={dock}
                onNavigate={onNavigate}
              />
            );
          case "retirement_progress":
            return (
              <RetirementProgressWidgetCard
                key={widget.kind}
                widget={widget}
                dock={dock}
                onNavigate={onNavigate}
              />
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
