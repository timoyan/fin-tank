import { lazy, Suspense, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useTransactionListWorkspace } from "./useTransactionListWorkspace";

const TransactionDrawer = lazy(() => import("@/features/add-transaction"));

/** 總覽第一次按「記帳」才掛上，與流水頁共用同一套抽屜。 */
export function TransactionComposeHost({ openNonce }: { openNonce: number }) {
  const { t } = useTranslation("ledger");
  const ws = useTransactionListWorkspace();

  // biome-ignore lint/correctness/useExhaustiveDependencies: openNew 每次 render 都是新函式，只跟按下次數走
  useEffect(() => {
    ws.openNew();
  }, [openNonce]);

  useEffect(() => {
    if (!ws.drawerOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [ws.drawerOpen]);

  return (
    <Suspense
      fallback={
        <div className="ft-dashboard-compose-pending" role="status">
          {t("compose.opening")}
        </div>
      }
    >
      <TransactionDrawer
        activeCell={ws.drawerOpen ? ws.activeCell : null}
        onClose={ws.closeDrawer}
        tanks={ws.tankViews}
        banks={ws.banks}
        fundingLocations={ws.fundingLocations}
        categories={ws.categories}
        groups={ws.groups}
        transactions={ws.transactions}
        tankTypes={ws.tankTypes}
        onSave={ws.handleSaveTransaction}
        onDelete={ws.handleDelete}
        onEdit={ws.openEdit}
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
  );
}
