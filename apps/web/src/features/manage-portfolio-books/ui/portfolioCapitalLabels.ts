import { i18n } from "@/shared/i18n";

/** 投資簿資本事件類型顯示 */
export function capitalKindLabel(kind: string): string {
  if (kind === "contribute")
    return i18n.t("portfolioBooks:capital.kindContribute");
  if (kind === "withdraw") return i18n.t("portfolioBooks:capital.kindWithdraw");
  return i18n.t("portfolioBooks:capital.kindPnl");
}
