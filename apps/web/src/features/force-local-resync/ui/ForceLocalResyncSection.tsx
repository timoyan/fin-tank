import { useCallback, useEffect, useState } from "react";
import {
  formatForceResyncCooldownHint,
  getForceResyncRemainingMs,
} from "@/features/force-local-resync/lib/forceResyncCooldown";
import { runForceLocalResync } from "@/features/force-local-resync/lib/runForceLocalResync";
import { useApp } from "@/shared/model/appContext";

/** FR-002 — must appear in confirm dialog */
export const FORCE_RESYNC_CONFIRM_MESSAGE =
  "將清除本機財務快取並自雲端重新下載。尚未同步到雲端的本機變更將會遺失。確定繼續？";

type Props = {
  userId?: string | null;
  /** Test overrides */
  online?: boolean;
  now?: number;
  confirmFn?: (message: string) => boolean;
  runResync?: typeof runForceLocalResync;
};

export function ForceLocalResyncSection({
  userId: userIdProp,
  online: onlineProp,
  now: nowProp,
  confirmFn = window.confirm.bind(window),
  runResync = runForceLocalResync,
}: Props) {
  const { user, isOnline } = useApp();
  const userId = userIdProp ?? user?.id ?? null;
  const online = onlineProp ?? isOnline;

  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);

  const refreshCooldown = useCallback(() => {
    if (!userId) {
      setRemainingMs(0);
      return;
    }
    const now = nowProp ?? Date.now();
    setRemainingMs(getForceResyncRemainingMs(userId, now));
  }, [userId, nowProp]);

  useEffect(() => {
    refreshCooldown();
    const id = window.setInterval(refreshCooldown, 15_000);
    return () => window.clearInterval(id);
  }, [refreshCooldown]);

  const inCooldown = remainingMs > 0;
  const disabled = !userId || running || inCooldown || !online;

  const onClick = async () => {
    setMessage(null);
    setError(null);
    if (!userId) return;
    if (!online) {
      setError("需連線才能自遠端重新下載");
      return;
    }
    if (inCooldown) return;
    if (!confirmFn(FORCE_RESYNC_CONFIRM_MESSAGE)) return;

    setRunning(true);
    try {
      const res = await runResync({
        userId,
        online: true,
        now: nowProp ?? Date.now(),
      });
      if (res.ok) {
        setMessage("已清除本機並重新下載完成");
        refreshCooldown();
      } else if (res.reason === "cooldown") {
        setError(
          formatForceResyncCooldownHint(res.remainingMs ?? 0) || "冷卻中",
        );
        refreshCooldown();
      } else if (res.reason === "offline") {
        setError(res.message || "需連線才能自遠端重新下載");
      } else {
        setError(
          res.message || "重新下載失敗，請稍後再試（尚未進入冷卻，可立即重試）",
        );
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "重新下載失敗，請稍後再試（尚未進入冷卻，可立即重試）",
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="settings-section">
      <h3
        style={{
          margin: "0 0 0.5rem",
          fontSize: "0.95rem",
          color: "var(--ft-text)",
        }}
      >
        資料同步
      </h3>
      <p
        style={{
          margin: "0 0 0.75rem",
          fontSize: "0.8rem",
          color: "var(--ft-text-muted)",
          lineHeight: 1.45,
        }}
      >
        若本機資料異常或缺漏，可清除本機財務快取並自雲端完整重新下載。不會登出，也不會刪除雲端資料。
      </p>
      <button
        type="button"
        className="ft-btn ft-btn--panel"
        disabled={disabled}
        onClick={() => void onClick()}
        aria-busy={running}
      >
        {running ? "重新同步中…" : "清除本機並重新下載"}
      </button>
      {inCooldown ? (
        <p
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
          }}
        >
          冷卻中：{formatForceResyncCooldownHint(remainingMs)}
        </p>
      ) : null}
      {!online ? (
        <p
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
          }}
        >
          需連線才能自遠端重新下載
        </p>
      ) : null}
      {message ? (
        <p
          role="status"
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-success)",
          }}
        >
          {message}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-danger-text)",
          }}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
