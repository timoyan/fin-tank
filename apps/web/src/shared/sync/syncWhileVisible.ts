/**
 * 近即時同步：可見／聚焦時 debounce 觸發個人（或呼叫端指定）sync；
 * 頁面可見且 online、且 shouldPoll() 時每 20s 輪詢共享。
 * 非 WebSocket；與 requestSyncOnWrite 並存。
 */

import { useEffect, useRef } from "react";

const FOCUS_DEBOUNCE_MS = 1000;
export const DEFAULT_VISIBLE_POLL_MS = 20_000;
/** When ledger WS is healthy and no portfolio poll dependency, stretch shared poll. */
export const WS_HEALTHY_POLL_MS = 120_000;

export type SyncWhileVisibleOptions = {
  /** visibility／focus debounce（建議 scope=personal） */
  onFocusSync: () => void;
  /** poll（建議 scope=ledgers）；回傳 false 則本輪不打 */
  shouldPoll: () => boolean;
  onPoll: () => void;
  /** Poll interval ms; default 20s. Re-read each start via getPollIntervalMs if provided. */
  pollIntervalMs?: number;
  getPollIntervalMs?: () => number;
};

/**
 * 登入後掛在 AuthenticatedApp。
 */
export function useSyncWhileVisible(options: SyncWhileVisibleOptions): void {
  const onFocusRef = useRef(options.onFocusSync);
  const shouldPollRef = useRef(options.shouldPoll);
  const onPollRef = useRef(options.onPoll);
  const getPollIntervalRef = useRef(
    () =>
      options.getPollIntervalMs?.() ??
      options.pollIntervalMs ??
      DEFAULT_VISIBLE_POLL_MS,
  );
  onFocusRef.current = options.onFocusSync;
  shouldPollRef.current = options.shouldPoll;
  onPollRef.current = options.onPoll;
  getPollIntervalRef.current = () =>
    options.getPollIntervalMs?.() ??
    options.pollIntervalMs ??
    DEFAULT_VISIBLE_POLL_MS;

  useEffect(() => {
    let focusDebounce: ReturnType<typeof setTimeout> | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const clearFocusDebounce = () => {
      if (focusDebounce) {
        clearTimeout(focusDebounce);
        focusDebounce = null;
      }
    };

    const scheduleSyncOnFocus = () => {
      if (!navigator.onLine) return;
      clearFocusDebounce();
      focusDebounce = setTimeout(() => {
        focusDebounce = null;
        if (navigator.onLine) onFocusRef.current();
      }, FOCUS_DEBOUNCE_MS);
    };

    const stopPoll = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPollIfNeeded = () => {
      stopPoll();
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const interval = getPollIntervalRef.current();
      pollTimer = setInterval(() => {
        if (document.visibilityState !== "visible" || !navigator.onLine) {
          stopPoll();
          return;
        }
        // Restart if interval preference changed (e.g. WS connected)
        const next = getPollIntervalRef.current();
        if (next !== interval) {
          startPollIfNeeded();
          return;
        }
        if (shouldPollRef.current()) onPollRef.current();
      }, interval);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        scheduleSyncOnFocus();
        startPollIfNeeded();
      } else {
        stopPoll();
      }
    };

    const onFocus = () => {
      scheduleSyncOnFocus();
    };

    const onOnline = () => {
      startPollIfNeeded();
    };

    const onOffline = () => {
      stopPoll();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    startPollIfNeeded();

    return () => {
      clearFocusDebounce();
      stopPoll();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);
}
