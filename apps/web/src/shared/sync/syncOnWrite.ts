/**
 * 本地寫入後請求同步（debounce），由 App 綁定實際 triggerSync。
 * 測試／未綁定時為 no-op。
 */

type SyncFn = () => void;

let bound: SyncFn | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let paused = false;
/** A write arrived while a sync was in flight; flush when it settles. */
let queuedWhilePaused = false;

const DEFAULT_DEBOUNCE_MS = 500;

export function bindSyncOnWrite(fn: SyncFn | null): void {
  bound = fn;
  if (!fn) queuedWhilePaused = false;
}

/** 同步進行中暫停，避免排程補登等觸發重入。 */
export function pauseSyncOnWrite(value: boolean): void {
  paused = value;
  if (value && timer) {
    clearTimeout(timer);
    timer = null;
    queuedWhilePaused = true;
  }
  if (!value && queuedWhilePaused) {
    queuedWhilePaused = false;
    requestSyncOnWrite();
  }
}

/** 排程一次同步；連續寫入會合併成一次 push。 */
export function requestSyncOnWrite(debounceMs = DEFAULT_DEBOUNCE_MS): void {
  if (!bound) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  if (paused) {
    queuedWhilePaused = true;
    return;
  }
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (paused) {
      queuedWhilePaused = true;
      return;
    }
    bound?.();
  }, debounceMs);
}
