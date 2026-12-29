import { api } from "@/shared/api/apiClient";
import { i18n } from "@/shared/i18n";
import { canManageLedger } from "@/shared/ledger/ledgerMembership";
import { useFinanceStore } from "@/shared/model/finance/store";

type SyncPushResult = {
  success?: boolean;
  rejected?: Array<{ entity: string; id: string; reason: string }>;
};

/**
 * 邀請／成員 API 讀的是 D1；本地新建的 ledger 可能尚未 push。
 * 僅 **owner** 需要／允許 push（viewer／editor 不應把共享 ledger 推回去）。
 * Store 可能沒有帳本（讀取走 RQ）；此時以 GET /api/ledgers 確認後直接返回。
 */
export async function ensureLedgerSynced(
  ledgerId: string,
  userId: string | null | undefined,
): Promise<void> {
  const state = useFinanceStore.getState();
  const ledger = (state.ledgers || []).find(
    (t) => t.id === ledgerId && t.is_deleted !== 1,
  );

  if (!ledger) {
    const data = await api.get("ledgers").json<{
      ledgers?: Array<{ id?: string; is_deleted?: number }>;
    }>();
    const remote = (data.ledgers || []).find(
      (t) => t.id === ledgerId && t.is_deleted !== 1,
    );
    if (!remote) {
      throw new Error(i18n.t("share:api.ledgerNotFound"));
    }
    return;
  }

  if (
    !canManageLedger(
      state.ledgerMembers,
      ledgerId,
      userId,
      ledger.owner_user_id,
    )
  ) {
    // 共享成員：帳本已在雲端，無需 push
    return;
  }

  const pushRes = await api
    .post("sync", {
      json: {
        client_timestamp: Date.now(),
        changes: { ledgers: [ledger] },
      },
    })
    .json<SyncPushResult>();

  const rejected = (pushRes.rejected || []).find(
    (r) => r.entity === "ledgers" && r.id === ledgerId,
  );
  if (rejected) {
    throw new Error(
      i18n.t("share:api.syncRejected", { reason: rejected.reason }),
    );
  }
  if (pushRes.success === false) {
    throw new Error(i18n.t("share:api.syncFailed"));
  }
}
