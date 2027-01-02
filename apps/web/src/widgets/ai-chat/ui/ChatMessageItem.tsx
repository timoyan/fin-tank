import { Check, Copy, RotateCcw } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { Link } from "react-router-dom";
import remarkGfm from "remark-gfm";
import { ChatDraftCard, ChatDraftResultLink } from "./ChatDraftCard";
import {
  type ChatDraftCardModel,
  isPersonalTxHref,
  isSafeExternalHref,
  parseVerifiedPersonalTxId,
  showMarkdown,
  type Turn,
} from "./chatHelpers";
import { ChatReadWidgetList } from "./readWidgets/ChatReadWidgetList";

export interface ChatMessageItemProps {
  turn: Turn;
  streaming: boolean;
  isLast: boolean;
  busy: boolean;
  canRegenerate: boolean;
  dock: "desk" | "phone";
  onNavigateTx: () => void;
  onRegenerate: () => void;
  onUpdateDraft: (next: ChatDraftCardModel) => void;
  onSettleDraft: (
    draftId: string,
    info: { status: "confirmed" | "cancelled"; viewPath?: string },
  ) => void;
}

export const ChatMessageItem = memo(function ChatMessageItem({
  turn,
  streaming,
  isLast,
  busy,
  canRegenerate,
  dock,
  onNavigateTx,
  onRegenerate,
  onUpdateDraft,
  onSettleDraft,
}: ChatMessageItemProps) {
  const { t } = useTranslation("chat");
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const handleCopy = useCallback(async () => {
    const clipboard = navigator.clipboard;
    if (!clipboard?.writeText) return;
    try {
      await clipboard.writeText(turn.text);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      /* clipboard denied or unavailable — degrade silently */
    }
  }, [turn.text]);

  const md =
    turn.role === "assistant" &&
    showMarkdown(turn.text, streaming || Boolean(turn.partial));
  const verifiedSet = useMemo(
    () => new Set(turn.verifiedTxIds ?? []),
    [turn.verifiedTxIds],
  );
  const showThinking =
    turn.role === "assistant" && streaming && turn.text === "";
  const showPartialTag =
    turn.role === "assistant" && Boolean(turn.partial) && !streaming;
  const showActions =
    turn.role === "assistant" && !streaming && turn.text.length > 0;
  const showRegenerate = showActions && isLast && canRegenerate && !busy;

  const actionButtonStyle =
    dock === "phone"
      ? {
          height: "auto",
          minHeight: "var(--ft-touch-min)",
          minWidth: "var(--ft-touch-min)",
          padding: "0 var(--ft-space-2)",
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          fontSize: "var(--ft-font-xs)",
          color: "var(--ft-text-muted)",
        }
      : {
          height: "auto",
          padding: "2px var(--ft-space-2)",
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          fontSize: "var(--ft-font-xs)",
          color: "var(--ft-text-muted)",
        };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: turn.role === "user" ? "flex-end" : "flex-start",
      }}
    >
      {turn.role === "assistant" && turn.widgets && turn.widgets.length > 0 ? (
        <ChatReadWidgetList
          widgets={turn.widgets}
          dock={dock}
          onNavigate={onNavigateTx}
        />
      ) : null}
      <div
        style={{
          ...(turn.role === "user"
            ? {
                maxWidth: "85%",
                color: "var(--ft-text)",
                background: "var(--ft-wash-subtle)",
                border: "1px solid var(--ft-border)",
                borderRadius: "var(--ft-radius-lg)",
                padding: "var(--ft-space-2) var(--ft-space-3)",
                marginTop: "var(--ft-space-3)",
              }
            : {
                maxWidth: "100%",
                marginTop: "var(--ft-space-1)",
              }),
          whiteSpace: md || showThinking ? undefined : "pre-wrap",
        }}
      >
        <span className="ft-sr-only">
          {turn.role === "user"
            ? t("message.roleUser")
            : t("message.roleAssistant")}
        </span>
        {turn.role === "user" && turn.imagePreviewUrl ? (
          <img
            src={turn.imagePreviewUrl}
            alt={t("message.attachedImage")}
            style={{
              display: "block",
              maxWidth: "100%",
              maxHeight: 160,
              objectFit: "cover",
              borderRadius: "var(--ft-radius-md)",
              border: "1px solid var(--ft-border)",
              marginBottom: turn.text ? "var(--ft-space-1)" : 0,
            }}
          />
        ) : turn.role === "user" && turn.hasImage ? (
          <div
            style={{
              color: "var(--ft-text-muted)",
              fontSize: "var(--ft-font-xs)",
              marginBottom: turn.text ? "var(--ft-space-1)" : 0,
            }}
          >
            {t("message.attachedImage")}
          </div>
        ) : null}
        {showThinking ? (
          <span className="ft-chat-thinking">
            <span>{t("message.thinking")}</span>
            <span className="ft-chat-thinking-dots" aria-hidden="true">
              <span className="ft-chat-thinking-dot" />
              <span className="ft-chat-thinking-dot" />
              <span className="ft-chat-thinking-dot" />
            </span>
          </span>
        ) : md ? (
          <div className="ft-chat-md">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              disallowedElements={["img"]}
              components={{
                a: ({ node: _node, href, children, ...props }) => {
                  const verifiedTxId = parseVerifiedPersonalTxId(
                    href,
                    verifiedSet,
                  );
                  if (verifiedTxId !== null) {
                    return (
                      <Link
                        to={`/personal?tx=${encodeURIComponent(verifiedTxId)}`}
                        onClick={onNavigateTx}
                        style={{
                          color: "var(--ft-accent-text)",
                          textDecoration: "underline",
                          fontWeight: 600,
                        }}
                      >
                        {children}
                      </Link>
                    );
                  }
                  if (isPersonalTxHref(href) || !isSafeExternalHref(href)) {
                    return (
                      <span data-unverified-tx-link="true">{children}</span>
                    );
                  }
                  return (
                    <a {...props} href={href} target="_blank" rel="noreferrer">
                      {children}
                    </a>
                  );
                },
                table: ({ node: _node, children, ...props }) => (
                  <div className="ft-chat-md-table">
                    <table {...props}>{children}</table>
                  </div>
                ),
              }}
            >
              {turn.text}
            </ReactMarkdown>
          </div>
        ) : (
          turn.text
        )}
      </div>
      {showPartialTag || showActions ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--ft-space-1)",
            marginTop: 2,
          }}
        >
          {showPartialTag ? (
            <span
              style={{
                fontSize: "var(--ft-font-xs)",
                color: "var(--ft-text-muted)",
                background: "var(--ft-surface-raised)",
                border: "1px solid var(--ft-border-subtle)",
                borderRadius: "var(--ft-radius-sm)",
                padding: "1px var(--ft-space-1)",
              }}
            >
              {t("message.interrupted")}
            </span>
          ) : null}
          {showActions ? (
            <button
              type="button"
              className="ft-btn ft-btn--ghost"
              aria-label={
                copied ? t("message.copiedAria") : t("message.copyAria")
              }
              onClick={() => {
                void handleCopy();
              }}
              style={actionButtonStyle}
            >
              {copied ? (
                <Check size={12} aria-hidden="true" />
              ) : (
                <Copy size={12} aria-hidden="true" />
              )}
              <span>{copied ? t("message.copied") : t("message.copy")}</span>
            </button>
          ) : null}
          {showRegenerate ? (
            <button
              type="button"
              className="ft-btn ft-btn--ghost"
              aria-label={t("message.regenerate")}
              onClick={onRegenerate}
              style={actionButtonStyle}
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>{t("message.regenerate")}</span>
            </button>
          ) : null}
        </div>
      ) : null}
      {turn.role === "assistant" &&
      turn.draft &&
      !turn.draftSettled &&
      (turn.draft.status === "pending" || turn.draft.status === "expired") ? (
        <ChatDraftCard
          key={turn.draft.id}
          draft={turn.draft}
          dock={dock}
          onUpdated={onUpdateDraft}
          onSettled={(info) => onSettleDraft(turn.draft?.id ?? "", info)}
        />
      ) : null}
      {turn.draftSettled?.status === "confirmed" &&
      turn.draftSettled.viewPath ? (
        <ChatDraftResultLink
          viewPath={turn.draftSettled.viewPath}
          onNavigate={onNavigateTx}
        />
      ) : null}
      {turn.draftSettled?.status === "cancelled" ? (
        <p style={{ marginTop: 8, color: "var(--ft-text-muted)" }}>
          {t("message.draftCancelled")}
        </p>
      ) : null}
    </div>
  );
});
