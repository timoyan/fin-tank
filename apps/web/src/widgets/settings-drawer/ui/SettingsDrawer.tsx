import type React from "react";
import { lazy, Suspense, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useShallow } from "zustand/shallow";
import { canManageLedger } from "@/shared/ledger/ledgerMembership";
import {
  SETTINGS_TABS,
  type SettingsTab,
  useUiDrawer,
} from "@/shared/lib/uiQuery";
import {
  useMergedSharedLedgers,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  isLedgerStatusClosed,
  type Ledger,
} from "@/shared/model/finance/types";
import { OverlayDialogSurface } from "@/shared/ui/OverlayDialogSurface";

const CsvExportSection = lazy(() =>
  import("@/features/export-csv").then((m) => ({
    default: m.CsvExportSection,
  })),
);
const ForceLocalResyncSection = lazy(() =>
  import("@/features/force-local-resync").then((m) => ({
    default: m.ForceLocalResyncSection,
  })),
);
const LedgerCategoryTemplatesPanel = lazy(() =>
  import("@/features/manage-ledgers").then((m) => ({
    default: m.LedgerCategoryTemplatesPanel,
  })),
);
const OAuthGrantsPanel = lazy(() => import("@/features/manage-oauth-grants"));
const RegistrationInvitesPanel = lazy(
  () => import("@/features/manage-registration-invites"),
);
const CategoryManager = lazy(() => import("@/features/manage-tank-types"));
const AccountsSettingsTab = lazy(() =>
  import("./AccountsSettingsTab").then((m) => ({
    default: m.AccountsSettingsTab,
  })),
);
const PasswordSecurityTab = lazy(() =>
  import("./PasswordSecurityTab").then((m) => ({
    default: m.PasswordSecurityTab,
  })),
);

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: "tanks", label: "帳戶" },
  { id: "password", label: "密碼與安全" },
  { id: "categories", label: "分類與科目" },
  { id: "ledgers", label: "共享帳本" },
  { id: "invites", label: "邀請註冊" },
  { id: "agents", label: "代理授權" },
  { id: "data", label: "資料" },
];

function ClosedLedgersSettings() {
  const { user, triggerSync } = useApp();
  const { ledgers, ledgerMembers } = useFinanceStore(
    useShallow((s) => ({
      ledgers: s.ledgers || [],
      ledgerMembers: s.ledgerMembers || [],
    })),
  );
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  const { value: sharedLedgers } = useMergedSharedLedgers(
    ledgers,
    sharedReadsEnabled,
  );
  const reopenLedger = useFinanceStore((s) => s.reopenLedger);
  const [msg, setMsg] = useState<string | null>(null);

  const closedLedgers = useMemo(
    () =>
      sharedLedgers
        .filter((t) => t.is_deleted !== 1 && isLedgerStatusClosed(t.status))
        .sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [sharedLedgers],
  );

  const handleReopen = (ledger: Ledger) => {
    setMsg(null);
    if (
      !window.confirm(
        `重新開啟共享帳本「${ledger.name}」？開啟後將回到主列表並可編輯。`,
      )
    ) {
      return;
    }
    const err = reopenLedger(ledger.id, user?.id, ledger);
    if (err) {
      setMsg(err);
      return;
    }
    setMsg(`已重新開啟「${ledger.name}」`);
    triggerSync();
  };

  return (
    <div className="settings-section">
      <p
        style={{
          margin: "0 0 12px",
          fontSize: "0.8rem",
          color: "var(--ft-text-muted)",
          lineHeight: 1.45,
        }}
      >
        已關閉的共享帳本不會出現在主列表；僅擁有者可重新開啟。
      </p>
      {msg ? (
        <p
          style={{
            margin: "0 0 12px",
            fontSize: "0.75rem",
            color: msg.startsWith("已")
              ? "var(--ft-success)"
              : "var(--ft-danger-text)",
          }}
        >
          {msg}
        </p>
      ) : null}
      {closedLedgers.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.85rem",
            color: "var(--ft-text-faint)",
          }}
        >
          目前沒有已關閉的共享帳本。
        </p>
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          {closedLedgers.map((ledger) => {
            const isOwner = canManageLedger(
              ledgerMembers,
              ledger.id,
              user?.id,
              ledger.owner_user_id,
            );
            return (
              <li
                key={ledger.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--ft-hover-wash)",
                  background: "var(--ft-glass-bg)",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      color: "var(--ft-text-secondary)",
                      fontSize: "0.9rem",
                    }}
                  >
                    {ledger.name}
                  </div>
                  <div
                    style={{
                      fontSize: "0.7rem",
                      color: "var(--ft-text-faint)",
                    }}
                  >
                    {ledger.start_date}
                    {ledger.end_date ? ` ～ ${ledger.end_date}` : " ～"}
                  </div>
                </div>
                {isOwner ? (
                  <button
                    type="button"
                    onClick={() => handleReopen(ledger)}
                    style={reopenBtnStyle}
                  >
                    重新開啟
                  </button>
                ) : (
                  <span
                    style={{
                      fontSize: "0.7rem",
                      color: "var(--ft-text-faint)",
                    }}
                  >
                    已關閉
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const reopenBtnStyle: React.CSSProperties = {
  padding: "6px 10px",
  fontSize: "0.75rem",
  fontWeight: 600,
  borderRadius: "6px",
  border: "1px solid var(--ft-accent-soft)",
  background: "transparent",
  color: "var(--ft-success-pale)",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

export function SettingsPanel({
  variant = "drawer",
  isOpen = true,
  onClose,
  hideHeader = false,
  layout = "tabs",
}: {
  variant?: "drawer" | "page";
  isOpen?: boolean;
  onClose?: () => void;
  hideHeader?: boolean;
  /** `list`：桌機主區，左側項目清單。手機更多頁維持 `tabs`。 */
  layout?: "tabs" | "list";
}) {
  const { settingsTab, setSettingsTab } = useUiDrawer();
  const tab: SettingsTab =
    settingsTab && (SETTINGS_TABS as readonly string[]).includes(settingsTab)
      ? settingsTab
      : "tanks";
  const isPage = variant === "page";
  const isList = isPage && layout === "list";

  const body = (
    <>
      {!hideHeader && (
        <div
          className={isPage ? "ft-more-page-header" : "settings-drawer-header"}
        >
          <div>
            <h2
              className={
                isPage ? "ft-more-page-title" : "settings-drawer-title"
              }
            >
              設定
            </h2>
            <p
              className={
                isPage ? "ft-more-page-subtitle" : "settings-drawer-subtitle"
              }
            >
              依類型分別管理水箱、科目、已關閉帳本與註冊邀請
            </p>
          </div>
          {isPage ? (
            onClose ? (
              <button type="button" className="ft-more-back" onClick={onClose}>
                返回
              </button>
            ) : null
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="settings-drawer-close"
              aria-label="關閉"
            >
              &times;
            </button>
          )}
        </div>
      )}

      <div className="settings-tabs" role="tablist" aria-label="設定分類">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`settings-tab${tab === t.id ? " active" : ""}`}
            onClick={() => setSettingsTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        className={`settings-tab-body${tab === "categories" || tab === "tanks" ? " settings-tab-body--fill" : ""}`}
        role="tabpanel"
      >
        <Suspense
          fallback={
            <div
              style={{
                padding: "var(--ft-space-4)",
                color: "var(--ft-text-muted)",
                fontSize: "var(--ft-font-sm)",
              }}
            >
              載入中…
            </div>
          }
        >
          {tab === "password" && <PasswordSecurityTab />}
          {tab === "tanks" && (
            <AccountsSettingsTab embedded allowSplitColumns={isList} />
          )}
          {tab === "categories" && (
            <CategoryManager embedded section="categories" />
          )}
          {tab === "ledgers" && (
            <div className="settings-tab-stack">
              <LedgerCategoryTemplatesPanel />
              <ClosedLedgersSettings />
            </div>
          )}
          {tab === "invites" && <RegistrationInvitesPanel />}
          {tab === "agents" && <OAuthGrantsPanel />}
          {tab === "data" && (
            <div className="settings-tab-stack">
              <CsvExportSection />
              <ForceLocalResyncSection />
            </div>
          )}
        </Suspense>
      </div>
    </>
  );

  if (isPage) {
    return (
      <section
        className={`settings-drawer-panel settings-page-panel${isList ? " settings-desk" : ""}`}
        aria-label="設定"
      >
        {body}
      </section>
    );
  }

  if (isOpen && onClose) {
    return (
      <OverlayDialogSurface
        onClose={onClose}
        label="設定"
        className="drawer-panel settings-drawer-panel open"
      >
        {body}
      </OverlayDialogSurface>
    );
  }

  return (
    <div
      className={`drawer-panel settings-drawer-panel${isOpen ? " open" : ""}`}
      role="dialog"
      aria-label="設定"
      aria-modal
      aria-hidden={!isOpen}
    >
      {body}
    </div>
  );
}

export default function SettingsDrawer({
  isOpen,
  onClose,
}: SettingsDrawerProps) {
  if (!isOpen) return null;
  return createPortal(
    <>
      <button
        type="button"
        className="drawer-overlay open"
        onClick={onClose}
        aria-hidden
        tabIndex={-1}
      />
      <SettingsPanel variant="drawer" isOpen onClose={onClose} />
    </>,
    document.body,
  );
}
