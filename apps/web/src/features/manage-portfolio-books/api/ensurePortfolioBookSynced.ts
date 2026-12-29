import { api } from "@/shared/api/apiClient";
import { i18n } from "@/shared/i18n";
import { useFinanceStore } from "@/shared/model/finance/store";
import { canManagePortfolioBook } from "@/shared/portfolio/portfolioMembership";

type SyncPushResult = {
  success?: boolean;
  rejected?: Array<{ entity: string; id: string; reason: string }>;
};

/**
 * Owner 邀請前確保 book 已 push 到 D1。
 * 讀取真相在 RQ／GET；store 可能沒有簿（slim pull）。store 沒有則確認 GET 有列即可，不強推。
 */
export async function ensurePortfolioBookSynced(
  bookId: string,
  userId: string | null | undefined,
): Promise<void> {
  const state = useFinanceStore.getState();
  const book = (state.portfolioBooks || []).find(
    (b) => b.id === bookId && b.is_deleted !== 1,
  );

  if (!book) {
    const data = await api.get("portfolio-books").json<{
      portfolioBooks?: Array<{ id?: string; is_deleted?: number }>;
    }>();
    const remote = (data.portfolioBooks || []).find(
      (b) => b.id === bookId && b.is_deleted !== 1,
    );
    if (!remote) throw new Error(i18n.t("portfolioBooks:api.bookNotFound"));
    // Already on D1 — members/invite APIs do not need a local push.
    return;
  }

  if (
    !canManagePortfolioBook(
      state.portfolioMembers,
      bookId,
      userId,
      book.owner_user_id,
    )
  ) {
    return;
  }

  const pushRes = await api
    .post("sync?scope=ledgers", {
      json: {
        client_timestamp: Date.now(),
        changes: { portfolioBooks: [book] },
      },
    })
    .json<SyncPushResult>();

  const rejected = (pushRes.rejected || []).find(
    (r) => r.entity === "portfolioBooks" && r.id === bookId,
  );
  if (rejected) {
    throw new Error(
      i18n.t("portfolioBooks:api.syncRejected", { reason: rejected.reason }),
    );
  }
  if (pushRes.success === false) {
    throw new Error(i18n.t("portfolioBooks:api.syncFailed"));
  }
}
