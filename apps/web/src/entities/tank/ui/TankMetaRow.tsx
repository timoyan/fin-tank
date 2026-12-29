import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { normalizeCardLast4 } from "@/shared/model/finance/tankTypes";
import type { Tank } from "@/shared/model/finance/types";
import { currencyCode } from "./tankSummaryHelpers";

/** 第二行：幣別＋卡號末四碼（有才顯示；隱私模式顯示 ****） */
export function TankMetaRow({
  tank,
  muted = false,
  amountsVisible,
}: {
  tank: Pick<Tank, "currency" | "card_last4">;
  muted?: boolean;
  amountsVisible: boolean;
}) {
  const { t } = useTranslation("tanks");
  const last4 = normalizeCardLast4(tank.card_last4);
  const chipBase: CSSProperties = {
    fontSize: "0.65rem",
    fontWeight: 600,
    letterSpacing: "0.02em",
    borderRadius: 4,
    padding: "1px 5px",
    flexShrink: 0,
  };
  return (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 6,
        marginTop: "0.28rem",
      }}
    >
      <span
        title={t("meta.currency")}
        style={{
          ...chipBase,
          color: muted ? "var(--ft-text-faint)" : "var(--ft-accent-text)",
          background: muted ? "transparent" : "var(--ft-accent-soft)",
          border: muted
            ? "1px solid var(--ft-border-muted)"
            : "1px solid var(--ft-accent-soft-strong)",
        }}
      >
        {currencyCode(tank.currency)}
      </span>
      {last4 ? (
        <span
          title={t("meta.cardLast4")}
          style={{
            ...chipBase,
            color: muted ? "var(--ft-text-faint)" : "var(--ft-text-dim)",
            background: muted ? "transparent" : "var(--ft-border-subtle)",
            border: "1px solid var(--ft-border-subtle)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {amountsVisible ? last4 : "****"}
        </span>
      ) : null}
    </span>
  );
}
