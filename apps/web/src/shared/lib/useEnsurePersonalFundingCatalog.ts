import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import {
  useBanksQuery,
  useFundingLocationsQuery,
} from "@/shared/lib/usePersonalCatalogQuery";

/**
 * Warm GET /api/banks and GET /api/funding once personal reads are open.
 * Funding is omitted from slim／invalidate-only sync pull; compose drawers
 * (記帳／排程／貸款) need accounts before Settings or TankSummary open.
 *
 * Pass `hasSession` from the authenticated shell (do not rely on AppContext —
 * this hook may run in the same component that mounts AppProvider).
 */
export function useEnsurePersonalFundingCatalog(hasSession: boolean): void {
  const readsReady = usePersonalReadsEnabled();
  const enabled = hasSession && readsReady;
  useBanksQuery(enabled);
  useFundingLocationsQuery(enabled);
}
