import { formatDateTime, i18n } from "@/shared/i18n";

/** Header／mobile sync chip copy — do not reuse last_sync_time as live-read freshness. */

export function formatSyncStatusLabel(opts: {
  offline: boolean;
  /** Ledger／portfolio／personal push WS is OPEN. */
  wsLive: boolean;
  /** Locale string from last_sync_time, or "". */
  lastSyncLabel: string;
}): string {
  if (opts.offline) {
    return opts.lastSyncLabel
      ? i18n.t("sync.offlineWithTime", {
          ns: "shell",
          time: opts.lastSyncLabel,
        })
      : i18n.t("sync.offline", { ns: "shell" });
  }
  if (opts.wsLive) return i18n.t("sync.live", { ns: "shell" });
  return opts.lastSyncLabel
    ? i18n.t("sync.syncedWithTime", {
        ns: "shell",
        time: opts.lastSyncLabel,
      })
    : i18n.t("sync.synced", { ns: "shell" });
}

export function formatSyncStatusTitle(opts: {
  syncing: boolean;
  offline: boolean;
  wsLive: boolean;
  lastSyncTime: number;
}): string {
  if (opts.syncing) return i18n.t("sync.syncing", { ns: "shell" });
  const last = opts.lastSyncTime
    ? formatDateTime(opts.lastSyncTime, {
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      })
    : "";
  if (opts.offline) {
    return last
      ? i18n.t("sync.titleOfflineWithTime", { ns: "shell", time: last })
      : i18n.t("sync.titleOffline", { ns: "shell" });
  }
  if (opts.wsLive) {
    return last
      ? i18n.t("sync.titleLiveWithTime", { ns: "shell", time: last })
      : i18n.t("sync.titleLive", { ns: "shell" });
  }
  return last
    ? i18n.t("sync.titleLastSync", { ns: "shell", time: last })
    : i18n.t("sync.titleNever", { ns: "shell" });
}
