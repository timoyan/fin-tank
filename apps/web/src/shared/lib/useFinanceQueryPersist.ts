import { useQueryClient } from "@tanstack/react-query";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { useEffect } from "react";
import {
  createFinanceQueryPersister,
  RQ_PERSIST_MAX_AGE_MS,
  shouldDehydrateFinanceQuery,
} from "@/shared/lib/queryPersist";

/**
 * Restore／subscribe per-user RQ disk cache while authenticated.
 * Unmount (logout) stops subscribe; disk key for that user is kept for next login.
 */
export function useFinanceQueryPersist(userId: string | null) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const persister = createFinanceQueryPersister(userId);
    const [unsubscribe] = persistQueryClient({
      queryClient,
      persister,
      maxAge: RQ_PERSIST_MAX_AGE_MS,
      buster: `${userId}:raw-v1`,
      dehydrateOptions: {
        shouldDehydrateQuery: shouldDehydrateFinanceQuery,
      },
    });
    return () => {
      unsubscribe();
    };
  }, [queryClient, userId]);
}
