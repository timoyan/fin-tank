import { ArrowDown, Maximize2, Minimize2 } from "lucide-react";
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useApp } from "@/shared/model/appContext";
import { useFinanceChat } from "../model/useFinanceChat";
import { ChatComposer } from "./ChatComposer";
import { ChatMessageItem } from "./ChatMessageItem";
import { ChatQuickPrompts } from "./ChatQuickPrompts";
import {
  CHAT_PANEL_DEFAULT_SIZE,
  maximizedChatPanelSize,
  resizeFromCorner,
  stickToBottom,
  threadKey,
} from "./chatHelpers";

// Re-export pure helpers so existing callers/tests importing from AiStreamPractice keep working.
export {
  appendTurns,
  CHAT_PANEL_DEFAULT_SIZE,
  type ChatReadWidget,
  contextOf,
  dropEmptyAssistant,
  extractVerifiedTxIds,
  findRegeneratableTarget,
  foldChunk,
  isPersonalTxHref,
  isSafeExternalHref,
  keepLatestContext,
  looksLikeMarkdown,
  MAX_VERIFIED_TX_IDS,
  markLastPartial,
  maximizedChatPanelSize,
  parseTurns,
  parseVerifiedPersonalTxId,
  priorPayload,
  QUICK_CHAT_PROMPTS,
  type RegenerateTarget,
  resizeFromCorner,
  serializeTurns,
  setLastContext,
  setLastText,
  showMarkdown,
  splitSse,
  stickToBottom,
  type Turn,
  threadKey,
  widgetsFromContext,
} from "./chatHelpers";

export function AiStreamPractice({
  dock = "desk",
  openRequestNonce,
  initialOpen = false,
}: {
  dock?: "desk" | "phone";
  openRequestNonce?: number;
  initialOpen?: boolean;
}) {
  const { t } = useTranslation("chat");
  const { user, triggerSync } = useApp();
  const storageKey = threadKey(user.id);
  const {
    turns,
    draft,
    setDraft,
    status,
    statusKey,
    busy,
    composerResetNonce,
    canRegenerate,
    send,
    stop,
    resetThread,
    regenerateLast,
    updateTurnDraft,
    settleTurnDraft,
  } = useFinanceChat({ userId: user.id, triggerSync });

  const [open, setOpen] = useState(initialOpen);
  const [size, setSize] = useState<{ w: number; h: number }>({
    w: CHAT_PANEL_DEFAULT_SIZE.w,
    h: CHAT_PANEL_DEFAULT_SIZE.h,
  });
  const [maximized, setMaximized] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const programmaticScrollRef = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  const openRef = useRef(initialOpen);
  openRef.current = open;
  const prevStorageKeyRef = useRef(storageKey);

  const resetPanelSize = useCallback(() => {
    setMaximized(false);
    setSize({
      w: CHAT_PANEL_DEFAULT_SIZE.w,
      h: CHAT_PANEL_DEFAULT_SIZE.h,
    });
  }, []);

  const openPanel = useCallback(() => {
    resetPanelSize();
    setOpen(true);
  }, [resetPanelSize]);

  const reengageAutoStick = useCallback(() => {
    stickRef.current = true;
    programmaticScrollRef.current = false;
    setShowScrollToBottom(false);
  }, []);

  const cancelProgrammaticScroll = useCallback(() => {
    programmaticScrollRef.current = false;
  }, []);

  const closePanel = useCallback(() => {
    setOpen(false);
    reengageAutoStick();
    resetPanelSize();
  }, [reengageAutoStick, resetPanelSize]);

  const handleResetThread = useCallback(() => {
    reengageAutoStick();
    resetThread();
  }, [reengageAutoStick, resetThread]);

  const scrollToBottom = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!busy && !reducedMotion && typeof el.scrollTo === "function") {
      programmaticScrollRef.current = true;
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      programmaticScrollRef.current = false;
      el.scrollTop = el.scrollHeight;
    }
    stickRef.current = true;
    setShowScrollToBottom(false);
  }, [busy]);

  const handleSend = useCallback(
    (payload: Parameters<typeof send>[0]) => {
      reengageAutoStick();
      void send(payload);
    },
    [reengageAutoStick, send],
  );

  const handleNavigateTx = useCallback(() => {
    if (dock === "phone") closePanel();
  }, [dock, closePanel]);

  const handleRegenerate = useCallback(() => {
    reengageAutoStick();
    void regenerateLast();
  }, [reengageAutoStick, regenerateLast]);

  const handleUpdateDraft = useCallback(
    (next: Parameters<typeof updateTurnDraft>[1]) => {
      updateTurnDraft(next.id, next);
    },
    [updateTurnDraft],
  );

  useEffect(() => {
    if (openRequestNonce === undefined || openRequestNonce <= 0) return;
    // 已開啟時再收到開啟請求，維持目前大小；只有從關閉變成打開才回預設。
    if (openRef.current) return;
    resetPanelSize();
    setOpen(true);
  }, [openRequestNonce, resetPanelSize]);

  useEffect(() => {
    if (prevStorageKeyRef.current === storageKey) return;
    prevStorageKeyRef.current = storageKey;
    reengageAutoStick();
    resetPanelSize();
  }, [storageKey, reengageAutoStick, resetPanelSize]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!open || !el) return;
    if (turns.length === 0) {
      el.scrollTop = 0;
      reengageAutoStick();
      return;
    }
    if (stickRef.current && !programmaticScrollRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [turns, open, reengageAutoStick]);

  useEffect(() => {
    if (!open || typeof ResizeObserver === "undefined") return;
    const content = contentRef.current;
    const scroller = scrollerRef.current;
    if (!content || !scroller) return;
    const observer = new ResizeObserver(() => {
      if (stickRef.current) {
        scroller.scrollTop = scroller.scrollHeight;
      } else {
        setShowScrollToBottom(!stickToBottom(scroller));
      }
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (!panelRef.current?.contains(document.activeElement)) return;
      closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closePanel]);

  function onResizeDown(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    const handle = event.currentTarget;
    // 拖拉開始時才讀一次視窗，最大化尺寸平常交給 CSS 跟隨。
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const current = maximized ? maximizedChatPanelSize(viewport) : size;
    const start = {
      x: event.clientX,
      y: event.clientY,
      w: current.w,
      h: current.h,
    };
    const limit = {
      minW: 280,
      minH: 240,
      maxW: Math.max(280, viewport.width - 32),
      maxH: Math.max(240, viewport.height - 120),
    };
    let startedMove = false;
    handle.setPointerCapture?.(event.pointerId);
    const move = (ev: PointerEvent) => {
      // 只按到把手尚未移動時，維持放到最大。第一次移動才退出並以當下最大化尺寸為起點。
      if (!startedMove) {
        startedMove = true;
        if (maximized) {
          setMaximized(false);
          setSize(current);
        }
      }
      setSize(resizeFromCorner(start, { x: ev.clientX, y: ev.clientY }, limit));
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  const bottom =
    dock === "phone"
      ? "calc(72px + env(safe-area-inset-bottom, 0px))"
      : "max(16px, env(safe-area-inset-bottom, 0px))";

  const lastTurn = turns[turns.length - 1];
  const lastCompletedReply =
    !busy && lastTurn?.role === "assistant" && !lastTurn.partial
      ? lastTurn.text
      : "";
  const isRoutineStatus =
    statusKey === "idle" || statusKey === "streaming" || statusKey === "done";
  const statusText =
    statusKey === "error"
      ? status
      : t(`status.${statusKey}`, { defaultValue: status });

  return (
    <div
      style={{
        position: "fixed",
        right: 16,
        bottom,
        zIndex: 40,
        maxWidth: "calc(100vw - 32px)",
      }}
    >
      {open ? (
        <section
          ref={panelRef}
          className="glass-panel"
          aria-label={t("title")}
          style={{
            position: "relative",
            width: maximized
              ? "calc(100vw - 32px)"
              : `min(${size.w}px, calc(100vw - 32px))`,
            height: maximized
              ? "calc(100dvh - 120px)"
              : `min(${size.h}px, calc(100dvh - 120px))`,
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            overflow: "hidden",
            boxShadow: "0 8px 24px var(--ft-overlay-scrim)",
          }}
        >
          <button
            type="button"
            aria-label={t("resizeAria")}
            onPointerDown={onResizeDown}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: 28,
              height: 28,
              padding: 0,
              border: 0,
              background: "transparent",
              cursor: "nwse-resize",
              touchAction: "none",
              boxShadow: "inset 10px 10px 0 -8px var(--ft-text-muted)",
            }}
          />
          <header
            style={{
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: "12px 12px 8px",
              borderBottom: "1px solid var(--ft-border)",
            }}
          >
            <h2 className="ft-section-title" style={{ margin: 0 }}>
              {t("title")}
            </h2>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {turns.length > 0 && (
                <button
                  type="button"
                  className="ft-btn ft-btn--ghost"
                  disabled={busy}
                  onClick={handleResetThread}
                  style={
                    dock === "phone"
                      ? { minHeight: "var(--ft-touch-min)" }
                      : undefined
                  }
                >
                  {t("newChat")}
                </button>
              )}
              <button
                type="button"
                className="ft-btn ft-btn--icon ft-btn--ghost"
                aria-label={maximized ? t("restoreSize") : t("maximize")}
                onClick={() => {
                  if (maximized) {
                    resetPanelSize();
                    return;
                  }
                  setMaximized(true);
                }}
                style={
                  dock === "phone"
                    ? {
                        minHeight: "var(--ft-touch-min)",
                        minWidth: "var(--ft-touch-min)",
                      }
                    : undefined
                }
              >
                {maximized ? (
                  <Minimize2 size={16} aria-hidden="true" />
                ) : (
                  <Maximize2 size={16} aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                className="ft-btn ft-btn--ghost"
                onClick={closePanel}
                style={
                  dock === "phone"
                    ? { minHeight: "var(--ft-touch-min)" }
                    : undefined
                }
              >
                {t("close")}
              </button>
            </div>
          </header>
          <div
            style={{
              position: "relative",
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              ref={scrollerRef}
              data-testid="chat-scroller"
              onWheel={cancelProgrammaticScroll}
              onTouchStart={cancelProgrammaticScroll}
              onPointerDown={cancelProgrammaticScroll}
              onScroll={(event) => {
                const atBottom = stickToBottom(event.currentTarget);
                if (programmaticScrollRef.current) {
                  if (atBottom) {
                    programmaticScrollRef.current = false;
                    stickRef.current = true;
                    setShowScrollToBottom(false);
                  }
                  return;
                }
                stickRef.current = atBottom;
                setShowScrollToBottom(!atBottom);
              }}
              style={{
                flex: 1,
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                overflowY: "auto",
                overflowX: "hidden",
                padding: "0 12px 8px",
                overflowWrap: "anywhere",
              }}
            >
              <div
                ref={contentRef}
                style={{
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                {turns.length === 0 ? (
                  <ChatQuickPrompts disabled={busy} onSelect={handleSend} />
                ) : (
                  turns.map((turn, i) => (
                    <ChatMessageItem
                      key={turn.id ?? `${turn.role}-${i}`}
                      turn={turn}
                      streaming={busy && i === turns.length - 1}
                      isLast={i === turns.length - 1}
                      busy={busy}
                      canRegenerate={canRegenerate}
                      dock={dock}
                      onNavigateTx={handleNavigateTx}
                      onRegenerate={handleRegenerate}
                      onUpdateDraft={handleUpdateDraft}
                      onSettleDraft={settleTurnDraft}
                    />
                  ))
                )}
              </div>
            </div>
            {showScrollToBottom && turns.length > 0 ? (
              <button
                type="button"
                className="ft-btn ft-btn--ghost"
                aria-label={t("scrollToBottom")}
                onClick={scrollToBottom}
                style={{
                  position: "absolute",
                  left: "50%",
                  bottom: "var(--ft-space-2)",
                  transform: "translateX(-50%)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  borderRadius: "999px",
                  border: "1px solid var(--ft-border)",
                  background: "var(--ft-surface-raised)",
                  color: "var(--ft-text)",
                  fontSize: "var(--ft-font-xs)",
                  padding: "4px var(--ft-space-3)",
                  boxShadow: "0 2px 8px var(--ft-overlay-scrim)",
                  height: "auto",
                  minHeight: dock === "phone" ? "var(--ft-touch-min)" : 28,
                }}
              >
                <ArrowDown size={12} aria-hidden="true" />
                <span>{t("scrollToBottom")}</span>
              </button>
            ) : null}
          </div>
          <p
            aria-live="polite"
            className={isRoutineStatus ? "ft-sr-only" : undefined}
            style={
              isRoutineStatus
                ? undefined
                : {
                    flexShrink: 0,
                    margin: 0,
                    padding: "2px 12px 4px",
                    fontSize: "var(--ft-font-xs)",
                    color: "var(--ft-text-muted)",
                  }
            }
          >
            {statusText}
          </p>
          <div className="ft-sr-only" aria-live="polite" aria-atomic="true">
            {lastCompletedReply}
          </div>
          <ChatComposer
            text={draft}
            onTextChange={setDraft}
            busy={busy}
            dock={dock}
            resetNonce={composerResetNonce}
            onSend={handleSend}
            onStop={stop}
          />
        </section>
      ) : (
        <button
          type="button"
          className="ft-btn"
          onClick={openPanel}
          style={{ minHeight: 44, minWidth: 44 }}
        >
          {t("title")}
        </button>
      )}
    </div>
  );
}
