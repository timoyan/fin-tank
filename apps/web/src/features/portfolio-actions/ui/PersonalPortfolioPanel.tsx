import { useTranslation } from "react-i18next";
import { BlockBusy } from "@/shared/ui/partialLoad";
import { PersonalPortfolioDialogs } from "./PersonalPortfolioDialogs";
import {
  PersonalPortfolioFilterChips,
  PersonalPortfolioHeader,
} from "./PersonalPortfolioHeader";
import {
  PersonalPortfolioList,
  PersonalPortfolioWatchlist,
} from "./PersonalPortfolioRow";
import { usePersonalPortfolioWorkspace } from "./usePersonalPortfolioWorkspace";

/** 個人投資持倉（扣可投資帳戶；與共享投資簿並存） */
export default function PersonalPortfolioPanel() {
  const { t } = useTranslation("portfolio");
  const ws = usePersonalPortfolioWorkspace();
  const rows = ws.showHidden ? ws.hiddenViews : ws.filteredViews;

  return (
    <BlockBusy
      busy={ws.sectionLoading}
      label={t("loading")}
      className="glass-panel"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: "1.25rem",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <PersonalPortfolioHeader ws={ws} />
      <PersonalPortfolioFilterChips ws={ws} />
      <PersonalPortfolioList ws={ws} rows={rows} />
      {!ws.showHidden && ws.unboughtInstruments.length > 0 ? (
        <PersonalPortfolioWatchlist ws={ws} />
      ) : null}
      <PersonalPortfolioDialogs ws={ws} />
    </BlockBusy>
  );
}
