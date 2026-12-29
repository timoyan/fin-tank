import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { usePersonalTxEdit } from "@/shared/lib/uiQuery";
import type { Transaction } from "@/shared/model/finance/types";
import { findEditableCashTx } from "./transactionListHelpers";

type TxWorkspace = {
  transactions: Transaction[];
  listedTxs: Transaction[];
  remoteTxs: Transaction[] | null;
  remoteLoading: boolean;
  hasRemoteList: boolean;
  drawerOpen: boolean;
  editingTxId: string | null;
  openEdit: (txId: string) => void;
  closeDrawer: () => void;
};

/** `/personal?tx=` ↔ 記帳抽屜（history 可返回關閉） */
export function usePersonalTxDeepLink(ws: TxWorkspace) {
  const readsReady = usePersonalReadsEnabled();
  const { txId, openTxEdit, closeTxEdit } = usePersonalTxEdit();
  const wsRef = useRef(ws);
  wsRef.current = ws;
  /** Only clear URL after drawer successfully opened for this tx (avoids cold-load race). */
  const linkedOpenRef = useRef(false);

  const {
    transactions,
    listedTxs,
    remoteTxs,
    remoteLoading,
    hasRemoteList,
    editingTxId,
    drawerOpen,
  } = ws;

  const openEdit = useCallback(
    (id: string) => {
      const w = wsRef.current;
      w.openEdit(id);
      if (findEditableCashTx(id, w.transactions, w.remoteTxs)) {
        openTxEdit(id);
      }
    },
    [openTxEdit],
  );

  const clearTxQuery = useCallback(() => {
    linkedOpenRef.current = false;
    closeTxEdit();
  }, [closeTxEdit]);

  const closeDrawer = useCallback(() => {
    wsRef.current.closeDrawer();
    clearTxQuery();
  }, [clearTxQuery]);

  const resolveEditableTx = useCallback(
    (id: string) =>
      findEditableCashTx(id, transactions, remoteTxs) ??
      findEditableCashTx(id, listedTxs, listedTxs),
    [transactions, remoteTxs, listedTxs],
  );

  useLayoutEffect(() => {
    if (!txId) {
      if (editingTxId && drawerOpen) {
        wsRef.current.closeDrawer();
      }
      linkedOpenRef.current = false;
      return;
    }
    if (resolveEditableTx(txId)) {
      if (editingTxId !== txId || !drawerOpen) {
        wsRef.current.openEdit(txId);
      }
      return;
    }
    const awaitingPersistOrList = transactions.length === 0 && !hasRemoteList;
    if (!remoteLoading && readsReady && !awaitingPersistOrList) {
      closeTxEdit();
    }
  }, [
    txId,
    transactions,
    remoteLoading,
    hasRemoteList,
    readsReady,
    editingTxId,
    drawerOpen,
    closeTxEdit,
    resolveEditableTx,
  ]);

  // Backup if save/delete forget clearTxQuery — only after a linked open.
  useEffect(() => {
    if (!txId) return;
    if (drawerOpen && editingTxId === txId) {
      linkedOpenRef.current = true;
      return;
    }
    if (linkedOpenRef.current && !drawerOpen && editingTxId !== txId) {
      clearTxQuery();
    }
  }, [txId, drawerOpen, editingTxId, clearTxQuery]);

  return { txId, openEdit, closeDrawer, clearTxQuery };
}
