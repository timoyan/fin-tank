/** Header／mobile sync chip copy — do not reuse last_sync_time as live-read freshness. */

export function formatSyncStatusLabel(opts: {
  offline: boolean;
  /** Ledger／portfolio／personal push WS is OPEN. */
  wsLive: boolean;
  /** Locale string from last_sync_time, or "". */
  lastSyncLabel: string;
}): string {
  if (opts.offline) {
    return opts.lastSyncLabel ? `離線 · ${opts.lastSyncLabel}` : "離線";
  }
  if (opts.wsLive) return "即時";
  return opts.lastSyncLabel ? `已同步 · ${opts.lastSyncLabel}` : "已同步";
}

export function formatSyncStatusTitle(opts: {
  syncing: boolean;
  offline: boolean;
  wsLive: boolean;
  lastSyncTime: number;
}): string {
  if (opts.syncing) return "同步中…";
  const last = opts.lastSyncTime
    ? new Date(opts.lastSyncTime).toLocaleString("zh-TW")
    : "";
  if (opts.offline) {
    return last ? `離線；上次同步：${last}` : "離線";
  }
  if (opts.wsLive) {
    return last
      ? `即時連線（推送更新讀取）；上次同步：${last}（點擊重新同步）`
      : "即時連線（推送更新讀取）；點擊可手動同步";
  }
  return last ? `最後同步：${last}（點擊重新同步）` : "尚未同步（點擊同步）";
}
