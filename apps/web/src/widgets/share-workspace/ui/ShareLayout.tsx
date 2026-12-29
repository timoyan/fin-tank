import { useTranslation } from "react-i18next";
import { LedgerBooksDrawer, LedgerBooksPanel } from "@/features/manage-ledgers";
import {
  PortfolioBooksDrawer,
  PortfolioBooksPanel,
} from "@/features/manage-portfolio-books";
import { useShareSelection } from "@/shared/lib/uiQuery";
import { useApp } from "@/shared/model/appContext";
import { ShareListDetailShell } from "@/shared/ui/ShareListDetailShell";

/** 共享工作區：帳本｜投資；桌機由 rail 切換、手機頁內 subnav；list→detail */
export default function ShareLayout() {
  const { t } = useTranslation("share");
  const { isMobile } = useApp();
  const {
    shareTab,
    setShareTab,
    ledgerId,
    creating,
    setSelection,
    startCreate,
    bookId,
    creatingBook,
    setBookSelection,
    startCreateBook,
  } = useShareSelection();

  const isPortfolio = shareTab === "portfolio";
  const showDetail = isPortfolio
    ? creatingBook || Boolean(bookId)
    : creating || Boolean(ledgerId);

  const clearLedgerSelection = () => setSelection(null);
  const clearBookSelection = () => setBookSelection(null);

  const list = isPortfolio ? (
    <PortfolioBooksPanel
      selectedBookId={creatingBook ? null : bookId}
      onSelectBook={(id) => setBookSelection(id)}
      onCreateNew={startCreateBook}
    />
  ) : (
    <LedgerBooksPanel
      selectedLedgerId={creating ? null : ledgerId}
      onSelectLedger={(id) => setSelection(id)}
      onCreateNew={startCreate}
    />
  );

  const detail = isPortfolio ? (
    <PortfolioBooksDrawer
      variant="inline"
      isOpen
      onClose={clearBookSelection}
      initialBookId={creatingBook ? null : bookId}
      startCreating={creatingBook}
      onBookSelected={setBookSelection}
    />
  ) : (
    <LedgerBooksDrawer
      isOpen
      onClose={clearLedgerSelection}
      initialLedgerId={creating ? null : ledgerId}
      startCreating={creating}
      onLedgerSelected={setSelection}
    />
  );

  const shell = (
    <ShareListDetailShell
      list={list}
      detail={detail}
      isMobile={isMobile}
      hasSelection={showDetail}
      onBack={isPortfolio ? clearBookSelection : clearLedgerSelection}
    />
  );

  if (isMobile) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          minHeight: 0,
          width: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
        }}
      >
        {!showDetail ? (
          <nav className="ft-subnav" aria-label={t("subnav.ariaLabel")}>
            <button
              type="button"
              aria-pressed={!isPortfolio}
              onClick={() => setShareTab("ledgers")}
            >
              {t("subnav.ledgers")}
            </button>
            <button
              type="button"
              aria-pressed={isPortfolio}
              onClick={() => setShareTab("portfolio")}
            >
              {t("subnav.portfolio")}
            </button>
          </nav>
        ) : null}
        <div
          className={!showDetail ? "ft-mobile-scroll" : undefined}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: !showDetail ? "auto" : "hidden",
            overscrollBehavior: "contain",
            boxSizing: "border-box",
            padding: !showDetail ? "1rem" : undefined,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {shell}
        </div>
      </div>
    );
  }

  // Desktop：帳本／投資改由左側 rail 第二層切換（AppHeader）
  return (
    <div
      style={{
        height: "100%",
        minHeight: 0,
        width: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "1.5rem",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {shell}
    </div>
  );
}
