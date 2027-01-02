import { QueryClientContext } from "@tanstack/react-query";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { api } from "@/shared/api/apiClient";
import { type AuthUser, fetchMe, logoutRequest } from "@/shared/auth/authApi";
import {
  notifySessionLogout,
  onSessionExpired,
  onSessionLogout,
} from "@/shared/auth/sessionEvents";
import { i18n } from "@/shared/i18n";
import {
  applyTheme,
  getLocalThemeSelectionVersion,
  isThemePreset,
} from "@/shared/theme";

type SessionStoreModule = typeof import("@/shared/auth/sessionStore");
let loadedSessionStore: SessionStoreModule | null = null;
let sessionStorePromise: Promise<SessionStoreModule> | null = null;
function loadSessionStore(): Promise<SessionStoreModule> {
  if (loadedSessionStore) return Promise.resolve(loadedSessionStore);
  if (!sessionStorePromise) {
    sessionStorePromise = import("@/shared/auth/sessionStore")
      .then((mod) => {
        loadedSessionStore = mod;
        return mod;
      })
      .catch((err) => {
        sessionStorePromise = null;
        throw err;
      });
  }
  return sessionStorePromise;
}

/** Clears cached dynamic import between tests (Vitest shares mocks across files). */
export function resetSessionStoreLoaderForTests(): void {
  loadedSessionStore = null;
  sessionStorePromise = null;
}

export const SESSION_EXPIRED_NOTICE =
  "此裝置的登入階段已失效或已由其他裝置登出，請重新登入。";
export const VISIBILITY_REVALIDATE_INTERVAL_MS = 30_000;

export function useSessionBootstrap() {
  const queryClient = useContext(QueryClientContext);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const userRef = useRef<AuthUser | null>(null);
  const handlingClearRef = useRef(false);
  const loggingOutRef = useRef(false);
  const lastAuthCheckRef = useRef<number>(Date.now());

  if (!loggingOutRef.current && !handlingClearRef.current) {
    userRef.current = user;
  }

  const clearSession = useCallback(
    (expired: boolean) => {
      if (!expired) {
        setSessionNotice(null);
      }
      const current = userRef.current;
      if (!current || handlingClearRef.current || loggingOutRef.current) return;
      handlingClearRef.current = true;
      try {
        userRef.current = null;
        if (loadedSessionStore) {
          loadedSessionStore.resetFinanceStoreForLogout(current.id);
        } else {
          void loadSessionStore()
            .then((m) => m.resetFinanceStoreForLogout(current.id))
            .catch(() => undefined);
        }
        queryClient?.clear();
        setUser(null);
        setSessionNotice(
          expired ? i18n.t("session.expired", { ns: "common" }) : null,
        );
      } finally {
        handlingClearRef.current = false;
      }
    },
    [queryClient],
  );

  useEffect(() => {
    const offExpired = onSessionExpired(() => {
      clearSession(true);
    });
    const offLogout = onSessionLogout(() => {
      clearSession(false);
    });
    return () => {
      offExpired();
      offLogout();
    };
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;
    const themeVersionAtStart = getLocalThemeSelectionVersion();
    (async () => {
      try {
        const me = await fetchMe();
        lastAuthCheckRef.current = Date.now();
        if (cancelled) return;
        if (me) {
          if (
            isThemePreset(me.theme) &&
            getLocalThemeSelectionVersion() === themeVersionAtStart
          ) {
            applyTheme(me.theme);
          }
          const { bindStoreToUser } = await loadSessionStore();
          await bindStoreToUser(me.id);
          if (!cancelled) {
            userRef.current = me;
            setUser(me);
          }
        }
      } catch (e) {
        if (!cancelled) {
          setBootError(e instanceof Error ? e.message : "Auth check failed");
        }
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (!userRef.current) return;
      const now = Date.now();
      if (now - lastAuthCheckRef.current < VISIBILITY_REVALIDATE_INTERVAL_MS) {
        return;
      }
      lastAuthCheckRef.current = now;
      const themeVersionAtStart = getLocalThemeSelectionVersion();
      void api
        .get("auth/me")
        .json<{ user?: { theme?: unknown } }>()
        .then((payload) => {
          if (cancelled || !userRef.current) return;
          const remoteTheme = payload?.user?.theme;
          if (
            isThemePreset(remoteTheme) &&
            getLocalThemeSelectionVersion() === themeVersionAtStart
          ) {
            applyTheme(remoteTheme);
          }
        })
        .catch(() => {
          // Ignore transient network/5xx errors; 401 is handled by Plan A hook.
        });
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [user]);

  const onAuthenticated = useCallback(async (next: AuthUser) => {
    const { bindStoreToUser } = await loadSessionStore();
    await bindStoreToUser(next.id);
    loggingOutRef.current = false;
    lastAuthCheckRef.current = Date.now();
    userRef.current = next;
    setSessionNotice(null);
    setUser(next);

    if (isThemePreset(next.theme)) {
      applyTheme(next.theme);
      return;
    }

    const themeVersionAtStart = getLocalThemeSelectionVersion();
    try {
      const me = await fetchMe();
      if (
        !me ||
        loggingOutRef.current ||
        !userRef.current ||
        userRef.current.id !== next.id
      ) {
        return;
      }
      if (
        isThemePreset(me.theme) &&
        getLocalThemeSelectionVersion() === themeVersionAtStart
      ) {
        applyTheme(me.theme);
      }
    } catch {
      // Leave current theme unchanged if profile fetch fails after auth.
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const themeVersionAtStart = getLocalThemeSelectionVersion();
    try {
      const me = await fetchMe();
      lastAuthCheckRef.current = Date.now();
      userRef.current = me;
      setUser(me);
      if (
        me &&
        isThemePreset(me.theme) &&
        getLocalThemeSelectionVersion() === themeVersionAtStart
      ) {
        applyTheme(me.theme);
      }
    } catch {
      // Leave current session state unchanged on transient network failure.
    }
  }, []);

  const dismissSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const logout = useCallback(async () => {
    const id = userRef.current?.id ?? null;
    loggingOutRef.current = true;
    userRef.current = null;
    notifySessionLogout();
    try {
      await logoutRequest();
    } finally {
      if (loadedSessionStore) {
        loadedSessionStore.resetFinanceStoreForLogout(id);
      } else {
        try {
          const { resetFinanceStoreForLogout } = await loadSessionStore();
          resetFinanceStoreForLogout(id);
        } catch {
          // ignore dynamic chunk failure during logout
        }
      }
      queryClient?.clear();
      setUser(null);
      setSessionNotice(null);
      loggingOutRef.current = false;
    }
  }, [queryClient]);

  return {
    user,
    authReady,
    bootError,
    sessionNotice,
    dismissSessionNotice,
    onAuthenticated,
    refreshUser,
    logout,
  };
}
