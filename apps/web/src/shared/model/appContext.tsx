import { createContext, type ReactNode, useContext } from "react";
import type { AuthUser } from "@/shared/auth/authApi";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import type { SyncScope } from "@/shared/sync/syncScope";

export interface AppContextProps {
  isTouch: boolean;
  isMobile: boolean;
  isOnline: boolean;
  /** Ledger push WS open — header shows「即時」instead of last_sync_time clock. */
  wsLive: boolean;
  syncStatus: "synced" | "offline" | "syncing";
  triggerSync: (scope?: SyncScope) => void;
  user: AuthUser;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextProps | null>(null);

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within AppProvider");
  }
  return context;
}

/** Session user, or null outside an AppProvider. Gates authenticated reads. */
export function useOptionalAppUser(): AuthUser | null {
  return useContext(AppContext)?.user ?? null;
}

/** True when a session user is present and the first sync has settled (safe outside AppProvider). */
export function useCatalogSessionEnabled(): boolean {
  const user = useOptionalAppUser();
  const readsReady = usePersonalReadsEnabled();
  return user != null && readsReady;
}

export function AppProvider({
  value,
  children,
}: {
  value: AppContextProps;
  children: ReactNode;
}) {
  return <AppContext value={value}>{children}</AppContext>;
}
