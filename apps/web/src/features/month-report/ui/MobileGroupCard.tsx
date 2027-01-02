import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";

export type MobileGroupStat = {
  groupName: string;
  hideHeader?: boolean;
  total: number;
  absTotal: number;
  isIncome: boolean;
  subItems: { id: string; name: string; amount: number }[];
};

export function MobileGroupCard({
  group: g,
  totalExpense,
  isExpanded,
  onToggle,
}: {
  group: MobileGroupStat;
  totalExpense: number;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation("report");
  const pct =
    totalExpense > 0 && !g.isIncome
      ? Math.min(100, (g.absTotal / totalExpense) * 100)
      : 0;

  return (
    <div
      className="glass-panel"
      data-testid={`group-card-${g.groupName}`}
      style={{
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        border: "1px solid var(--ft-border)",
      }}
    >
      {/* 卡片標題（可點擊展開/收合） */}
      <button
        type="button"
        onClick={onToggle}
        style={{
          width: "100%",
          padding: "0.85rem 1rem",
          minHeight: "44px",
          background: "none",
          border: "none",
          color: "var(--ft-text)",
          display: "flex",
          flexDirection: "column",
          gap: "6px",
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <span
              style={{
                fontSize: "0.95rem",
                fontWeight: 700,
                color: "var(--ft-text)",
              }}
            >
              {g.groupName}
            </span>
            {g.subItems.length > 0 && (
              <span
                style={{
                  fontSize: "0.75rem",
                  color: "var(--ft-text-muted)",
                }}
              >
                ({g.subItems.length})
              </span>
            )}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span
              style={{
                fontSize: "0.95rem",
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
                color: g.isIncome
                  ? "var(--ft-success)"
                  : "var(--ft-danger-rose)",
              }}
            >
              {formatMoney(g.total, "TWD", { signed: true })}
            </span>
            {isExpanded ? (
              <ChevronUp size={16} color="var(--ft-text-muted)" />
            ) : (
              <ChevronDown size={16} color="var(--ft-text-muted)" />
            )}
          </div>
        </div>

        {/* 支出佔比進度條 */}
        {!g.isIncome && totalExpense > 0 && (
          <div
            style={{
              width: "100%",
              height: "3px",
              backgroundColor: "var(--ft-border-subtle)",
              borderRadius: "4px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${pct}%`,
                height: "100%",
                backgroundColor: "var(--ft-danger-rose)",
                borderRadius: "4px",
                opacity: 0.85,
              }}
            />
          </div>
        )}
      </button>

      {/* 展開之子科目明細 */}
      {isExpanded && (
        <div
          style={{
            backgroundColor: "var(--ft-surface)",
            borderTop: "1px solid var(--ft-glass-border)",
            padding: "0.5rem 1rem",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          {g.subItems.length === 0 ? (
            <div
              style={{
                fontSize: "0.8rem",
                color: "var(--ft-text-faint)",
                padding: "4px 0",
              }}
            >
              {t("mobileLedger.noSubItems")}
            </div>
          ) : (
            g.subItems.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "0.85rem",
                  padding: "4px 0",
                  borderBottom: "1px solid var(--ft-hover-wash)",
                }}
              >
                <span style={{ color: "var(--ft-text-secondary)" }}>
                  {item.name}
                </span>
                <span
                  style={{
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                    color:
                      item.amount > 0
                        ? "var(--ft-success)"
                        : item.amount < 0
                          ? "var(--ft-danger-rose)"
                          : "var(--ft-text-faint)",
                  }}
                >
                  {formatMoney(item.amount, "TWD", {
                    signed: true,
                  })}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
