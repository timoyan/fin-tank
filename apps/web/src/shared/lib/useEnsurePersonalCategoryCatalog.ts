import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { useCategoryCatalogQuery } from "@/shared/lib/usePersonalCatalogQuery";

/**
 * Warm GET /api/categories once personal reads are open.
 * Categories are omitted from slim／invalidate-only sync pull; many surfaces
 * (transaction list, loans, schedules) still need them before Settings opens.
 *
 * Pass `hasSession` from the authenticated shell (do not rely on AppContext —
 * this hook may run in the same component that mounts AppProvider).
 */
export function useEnsurePersonalCategoryCatalog(hasSession: boolean): void {
  const readsReady = usePersonalReadsEnabled();
  useCategoryCatalogQuery(hasSession && readsReady);
}
