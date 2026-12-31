import { useFinanceStore } from "@/shared/model/finance/store";
import type { Instrument, PositionView } from "@/shared/model/finance/types";
import { usePortfolioDialogs } from "./personalPortfolioWorkspace/usePortfolioDialogs";
import { usePortfolioNavSync } from "./personalPortfolioWorkspace/usePortfolioNavSync";
import { usePortfolioWorkspaceData } from "./personalPortfolioWorkspace/usePortfolioWorkspaceData";

/** 個人投資持倉工作區：狀態、對話、買賣／淨值編排 */
export function usePersonalPortfolioWorkspace() {
  const data = usePortfolioWorkspaceData();
  const setInstrumentPrice = useFinanceStore((s) => s.setInstrumentPrice);
  const linkInstrumentDataSource = useFinanceStore(
    (s) => s.linkInstrumentDataSource,
  );

  const dialogs = usePortfolioDialogs({
    instruments: data.instruments,
    positions: data.positions,
    fundingLocations: data.fundingLocations,
    categories: data.categories,
    groups: data.groups,
  });

  const navSync = usePortfolioNavSync({
    instruments: data.instruments,
    hiddenIds: data.hiddenIds,
    activeInstrument: dialogs.activeInstrument,
    setDialogError: dialogs.setDialogError,
    setInstrumentPrice,
    linkInstrumentDataSource,
  });

  const openDataSource = (v: PositionView) => {
    navSync.resetDialogSync();
    dialogs.openDataSource(v);
  };

  const openDataSourceForInstrument = (inst: Instrument) => {
    navSync.resetDialogSync();
    dialogs.openDataSourceForInstrument(inst);
  };

  return {
    instruments: data.instruments,
    loadError: data.loadError,
    sectionLoading: data.sectionLoading,
    views: data.views,
    filteredViews: data.filteredViews,
    hiddenViews: data.hiddenViews,
    unboughtInstruments: data.unboughtInstruments,
    hiddenIds: data.hiddenIds,
    showHidden: data.showHidden,
    setShowHidden: data.setShowHidden,
    toggleInstrumentHidden: data.toggleInstrumentHidden,
    assetFilter: data.assetFilter,
    setAssetFilter: data.setAssetFilter,
    cashTanks: data.cashTanks,
    cashTankOpts: data.cashTankOpts,
    incomeCats: data.incomeCats,
    expenseCats: data.expenseCats,
    defaultDividendCategoryId: data.defaultDividendCategoryId,
    dialog: dialogs.dialog,
    setDialog: dialogs.setDialog,
    active: dialogs.active,
    setActive: dialogs.setActive,
    detailOpen: dialogs.detailOpen,
    setDetailOpen: dialogs.setDetailOpen,
    activeInstrument: dialogs.activeInstrument,
    dataSourceError: dialogs.dialogError,
    deleteInstrumentError: dialogs.dialogError,
    syncMessage: navSync.dialogSyncState.message,
    syncCooldown: navSync.dialogSyncState.cooldown,
    syncableLinkedCount: navSync.syncableLinkedCount,
    syncAllRunning: navSync.syncAllState.running,
    syncAllCooldown: navSync.syncAllState.cooldown,
    syncAllMessage: navSync.syncAllState.message,
    syncAllTone: navSync.syncAllState.tone,
    openAdd: dialogs.openAdd,
    openBuy: dialogs.openBuy,
    openSell: dialogs.openSell,
    openDividend: dialogs.openDividend,
    openPrice: dialogs.openPrice,
    openDataSource,
    openDetail: dialogs.openDetail,
    openBuyForInstrument: dialogs.openBuyForInstrument,
    openPriceForInstrument: dialogs.openPriceForInstrument,
    openDataSourceForInstrument,
    openDeleteInstrument: dialogs.openDeleteInstrument,
    handleAddSubmit: dialogs.handleAddSubmit,
    handleBuySubmit: dialogs.handleBuySubmit,
    handleSellSubmit: dialogs.handleSellSubmit,
    handleDividendSubmit: dialogs.handleDividendSubmit,
    handlePriceSubmit: dialogs.handlePriceSubmit,
    handleDeleteInstrumentConfirm: dialogs.handleDeleteInstrumentConfirm,
    handleDataSourceSubmit: navSync.handleDataSourceSubmit,
    handleUnlinkDataSource: dialogs.handleUnlinkDataSource,
    handleSyncNow: navSync.handleSyncNow,
    handleSyncAll: navSync.handleSyncAll,
  };
}
