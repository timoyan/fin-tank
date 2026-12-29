import type React from "react";
import { useTranslation } from "react-i18next";

const panelStyle: React.CSSProperties = {
  marginTop: 0,
  padding: "4px",
  borderRadius: "10px",
  border: "1px solid var(--ft-accent-soft)",
  background: "var(--ft-accent-soft)",
  display: "flex",
  flexDirection: "column",
  gap: 0,
};

const accordionTrigger: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "10px",
  width: "100%",
  padding: "10px 12px",
  margin: 0,
  border: "none",
  borderRadius: "8px",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
  textAlign: "left",
  fontFamily: "inherit",
};

const accordionBody: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  padding: "0 12px 12px",
};

const headerRow: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  flexWrap: "wrap",
  minWidth: 0,
};

const titleStyle: React.CSSProperties = {
  fontWeight: 600,
  fontSize: "0.9rem",
  color: "var(--ft-accent-text)",
};

const summaryStyle: React.CSSProperties = {
  fontSize: "0.7rem",
  color: "var(--ft-text-muted)",
};

const chevronWrapStyle: React.CSSProperties = {
  color: "var(--ft-accent-text)",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  width: 28,
  height: 28,
  transition: "transform 0.15s ease",
};

export type ShareMembersInvitesSkeletonProps = {
  /** Slot copy: 「帳本」or「投資簿」 */
  containerNoun: string;
  embedded?: boolean;
  title?: string;
  summary?: string | null;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
};

/** Shared members/invites chrome. Domain rows stay in the feature slot. */
export function ShareMembersInvitesSkeleton({
  containerNoun,
  embedded = false,
  title,
  summary = null,
  open,
  onToggle,
  children,
}: ShareMembersInvitesSkeletonProps) {
  const { t } = useTranslation("share");
  const expanded = embedded || open;
  const resolvedTitle = title ?? t("shell.membersInvitesTitle");
  const heading = t("shell.headingWithNoun", {
    title: resolvedTitle,
    noun: containerNoun,
  });

  return (
    <div style={panelStyle}>
      {embedded ? (
        summary ? (
          <div style={{ ...headerRow, padding: "10px 12px 0" }}>
            <span style={summaryStyle}>{summary}</span>
          </div>
        ) : null
      ) : (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={heading}
          style={accordionTrigger}
        >
          <span style={headerRow}>
            <span style={titleStyle}>{heading}</span>
            {summary ? <span style={summaryStyle}>{summary}</span> : null}
          </span>
          <span
            aria-hidden
            style={{
              ...chevronWrapStyle,
              transform: open ? "rotate(180deg)" : "rotate(0deg)",
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </span>
        </button>
      )}
      {expanded ? <div style={accordionBody}>{children}</div> : null}
    </div>
  );
}
