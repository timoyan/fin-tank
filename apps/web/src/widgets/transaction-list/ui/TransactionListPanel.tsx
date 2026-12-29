import { lazy, Suspense, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useUiDrawer } from "@/shared/lib/uiQuery";
import { BlockBusy, PartialLoadBars } from "@/shared/ui/partialLoad";
import { TransactionListActions } from "./TransactionListActions";
import { TransactionListFilters } from "./TransactionListFilters";
import { TransactionListRows } from "./TransactionListRows";
import { usePersonalTxDeepLink } from "./usePersonalTxDeepLink";
import { useTransactionListWorkspace } from "./useTransactionListWorkspace";

const TransactionDrawer = lazy(() => import("@/features/add-transaction"));

const MonthReportDrawer = lazy(() =>
  import("@/widgets/month-report").then((m) => ({
    default: m.MonthReportDrawer,
  })),
);

export default function TransactionListPanel() {
  const { t } = useTranslation("ledger");
  const ws = useTransactionListWorkspace();
  const txLink = usePersonalTxDeepLink(ws);
  const {
    drawer: uiDrawer,
    openDrawer,
    closeDrawer: closeUiDrawer,
  } = useUiDrawer();
  const isReportOpen = uiDrawer === "report";
  const listSentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ws.drawerOpen || isReportOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [ws.drawerOpen, isReportOpen]);

  // Viewport IO: personal layout scrolls an outer pane (mobile + desktop column),
  // not the inner list div. Re-bind when hasRemoteList flips — sentinel is absent
  // while cold-loading, so listHasMore alone is not enough.
  useEffect(() => {
    if (!ws.listHasMore || !ws.hasRemoteList) return;
    const target = listSentinelRef.current;
    if (!target) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          ws.fetchMoreListedTxs();
        }
      },
      { root: null, rootMargin: "200px 0px", threshold: 0 },
    );
    io.observe(target);
    return () => io.disconnect();
  }, [ws.listHasMore, ws.hasRemoteList, ws.fetchMoreListedTxs]);

  const countLabel = t("list.count", {
    count: ws.listTotal != null ? ws.listTotal : ws.listedTxs.length,
  });
  const coldLoading = ws.remoteLoading && !ws.hasRemoteList;

  return (
    <div
      className="glass-panel"
      style={{
        padding: "1rem 1.25rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.85rem",
        height: "100%",
        minHeight: 0,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: "8px",
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: "1.15rem",
              color: "var(--ft-accent)",
              fontWeight: "bold",
            }}
          >
            {t("list.title")}
          </h2>
          <span style={{ fontSize: "0.75rem", color: "var(--ft-text-faint)" }}>
            {countLabel}
          </span>
        </div>

        <TransactionListActions
          onAdd={ws.openNew}
          onOpenReport={() => openDrawer("report")}
        />
      </div>

      <TransactionListFilters
        filterFrom={ws.filterFrom}
        filterTo={ws.filterTo}
        filterCategoryId={ws.filterCategoryId}
        listedCategoryIds={ws.listedCategoryIds}
        onFromChange={ws.setFilterFrom}
        onToChange={ws.setFilterTo}
        onCategoryChange={ws.setFilterCategoryId}
        onClear={ws.clearFilters}
      />

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
        aria-busy={ws.remoteLoading || ws.listFetchingMore || undefined}
      >
        {coldLoading ? (
          <PartialLoadBars
            rows={8}
            minHeight={360}
            label={t("list.loadingFiltered")}
          />
        ) : ws.remoteError && !ws.hasRemoteList ? (
          <p
            role="alert"
            style={{
              color: "var(--ft-danger)",
              textAlign: "center",
              margin: "2rem 0",
              fontSize: "0.85rem",
            }}
          >
            {ws.remoteError}
          </p>
        ) : (
          <>
            {ws.remoteError ? (
              <p
                role="alert"
                style={{
                  color: "var(--ft-danger)",
                  textAlign: "center",
                  margin: 0,
                  fontSize: "0.8rem",
                }}
              >
                {ws.remoteError}
              </p>
            ) : null}
            <BlockBusy busy={ws.remoteLoading} label={t("list.loadingList")}>
              <TransactionListRows
                listedTxs={ws.listedTxs}
                categoryLabels={ws.categoryLabels}
                tankName={ws.tankName}
                onEdit={txLink.openEdit}
              />
            </BlockBusy>
            {ws.listHasMore ? (
              <div
                ref={listSentinelRef}
                aria-hidden
                style={{ height: 1, flexShrink: 0 }}
              />
            ) : null}
            {ws.listFetchingMore ? (
              <p
                role="status"
                style={{
                  color: "var(--ft-text-faint)",
                  textAlign: "center",
                  margin: "0.25rem 0",
                  fontSize: "0.8rem",
                }}
              >
                {t("list.loadingMore")}
              </p>
            ) : null}
          </>
        )}
      </div>

      <Suspense fallback={null}>
        <TransactionDrawer
          activeCell={ws.drawerOpen ? ws.activeCell : null}
          onClose={txLink.closeDrawer}
          tanks={ws.tankViews}
          banks={ws.banks}
          fundingLocations={ws.fundingLocations}
          categories={ws.categories}
          groups={ws.groups}
          transactions={ws.transactions}
          tankTypes={ws.tankTypes}
          onSave={(e) => {
            ws.handleSaveTransaction(e);
            txLink.clearTxQuery();
          }}
          onDelete={(id) => {
            ws.handleDelete(id);
            txLink.clearTxQuery();
          }}
          onEdit={txLink.openEdit}
          editingTxId={ws.editingTxId}
          onCancelEdit={ws.handleCancelEdit}
          newTxDate={ws.newTxDate}
          setNewTxDate={ws.setNewTxDate}
          newTxDesc={ws.newTxDesc}
          setNewTxDesc={ws.setNewTxDesc}
          newTxAmount={ws.newTxAmount}
          setNewTxAmount={ws.setNewTxAmount}
          newTxTankId={ws.newTxTankId}
          setNewTxTankId={ws.setNewTxTankId}
          isTransferMode={ws.isTransferMode}
          setIsTransferMode={ws.setIsTransferMode}
          newTxDestTankId={ws.newTxDestTankId}
          setNewTxDestTankId={ws.setNewTxDestTankId}
          allowPickCategory
          onCategoryChange={ws.handleCategoryChange}
          hideRelatedList
          newTxCurrency={ws.newTxCurrency}
          setNewTxCurrency={ws.handleCurrencyChange}
          currencyOptions={ws.currencyOptions}
          formError={ws.formError}
        />
      </Suspense>

      <Suspense fallback={null}>
        <MonthReportDrawer isOpen={isReportOpen} onClose={closeUiDrawer} />
      </Suspense>
    </div>
  );
}
