import type React from "react";
import { createPortal } from "react-dom";
import type { LedgerMember } from "@/entities/ledger";
import {
  canEditLedger,
  type getLedgerSettlement,
  type getLedgerTotals,
  type Ledger,
  type LedgerExpense,
} from "@/entities/ledger";
import type { AuthUser } from "@/shared/auth/authApi";
import { useOverlayFocus } from "@/shared/ui/useOverlayFocus";
import LedgerExpenseForm from "./LedgerExpenseForm";
import LedgerStatsReport from "./LedgerStatsReport";
import { tabBtnStyle } from "./ledgerBooksDrawerStyles";

export interface LedgerBooksMobileDialogsProps {
  isMobile: boolean;
  selectedLedger: Ledger | undefined;
  ledgerTotals: ReturnType<typeof getLedgerTotals> | null;
  ledgerSettlement: ReturnType<typeof getLedgerSettlement>;
  ledgerExps: LedgerExpense[];
  memberNameById: Map<string, string>;
  catName: Map<string, string>;
  ledgerMembers: LedgerMember[];
  user: AuthUser | null;
  expenseDefaultDateForLedger: string;
  addExpenseOpen: boolean;
  setAddExpenseOpen: (open: boolean) => void;
  editingExpense: LedgerExpense | null;
  setEditingExpenseId: (id: string | null) => void;
  manageOpen: boolean;
  setManageOpen: (open: boolean) => void;
  manageTab: "members" | "categories";
  setManageTab: (tab: "members" | "categories") => void;
  statsOpen: boolean;
  setStatsOpen: (open: boolean) => void;
  membersPanel: React.ReactNode;
  categoriesPanel: React.ReactNode;
}

export function LedgerBooksMobileDialogs({
  isMobile,
  selectedLedger,
  ledgerTotals,
  ledgerSettlement,
  ledgerExps,
  memberNameById,
  catName,
  ledgerMembers,
  user,
  expenseDefaultDateForLedger,
  addExpenseOpen,
  setAddExpenseOpen,
  editingExpense,
  setEditingExpenseId,
  manageOpen,
  setManageOpen,
  manageTab,
  setManageTab,
  statsOpen,
  setStatsOpen,
  membersPanel,
  categoriesPanel,
}: LedgerBooksMobileDialogsProps) {
  const addExpenseRef = useOverlayFocus(
    Boolean(isMobile && addExpenseOpen && selectedLedger),
    () => setAddExpenseOpen(false),
  );
  const editExpenseRef = useOverlayFocus(
    Boolean(isMobile && editingExpense && selectedLedger),
    () => setEditingExpenseId(null),
  );
  const manageRef = useOverlayFocus(
    Boolean(isMobile && manageOpen && selectedLedger),
    () => setManageOpen(false),
  );
  const statsSheetRef = useOverlayFocus(
    Boolean(statsOpen && selectedLedger && ledgerTotals && isMobile),
    () => setStatsOpen(false),
  );
  const statsDrawerRef = useOverlayFocus(
    Boolean(statsOpen && selectedLedger && ledgerTotals && !isMobile),
    () => setStatsOpen(false),
  );
  const statsReportBody =
    selectedLedger && ledgerTotals ? (
      <LedgerStatsReport
        totals={ledgerTotals}
        settlement={ledgerSettlement}
        memberNameById={memberNameById}
        catName={catName}
        expenses={ledgerExps}
      />
    ) : null;

  const addExpenseDialog =
    isMobile && addExpenseOpen && selectedLedger
      ? createPortal(
          <>
            <button
              type="button"
              className="drawer-overlay open"
              onClick={() => setAddExpenseOpen(false)}
              aria-hidden
              tabIndex={-1}
            />
            <div
              ref={addExpenseRef}
              role="dialog"
              aria-modal="true"
              aria-label="新增支出"
              tabIndex={-1}
              style={{
                position: "fixed",
                left: 0,
                right: 0,
                bottom: 0,
                top: "8vh",
                zIndex: 2001,
                background: "var(--ft-glass-bg)",
                borderTop: "1px solid var(--ft-border)",
                borderRadius: "16px 16px 0 0",
                boxShadow: "0 -8px 32px var(--ft-overlay-scrim)",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                paddingBottom: "env(safe-area-inset-bottom, 0px)",
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "12px 16px",
                  borderBottom: "1px solid var(--ft-hover-wash)",
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    fontWeight: 600,
                    fontSize: "0.95rem",
                    color: "var(--ft-accent-text)",
                  }}
                >
                  新增支出
                </span>
                <button
                  type="button"
                  aria-label="關閉"
                  onClick={() => setAddExpenseOpen(false)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--ft-text-muted)",
                    fontSize: "1.25rem",
                    cursor: "pointer",
                    padding: "4px 8px",
                    lineHeight: 1,
                  }}
                >
                  ✕
                </button>
              </div>
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: "auto",
                  overscrollBehavior: "contain",
                  padding: "12px 16px",
                  boxSizing: "border-box",
                }}
              >
                <LedgerExpenseForm
                  key={`add-${selectedLedger.id}`}
                  ledgerId={selectedLedger.id}
                  defaultDate={expenseDefaultDateForLedger}
                  editing={null}
                  user={user}
                />
              </div>
            </div>
          </>,
          document.body,
        )
      : null;

  const editExpenseDialog =
    isMobile && editingExpense && selectedLedger
      ? createPortal(
          <>
            <button
              type="button"
              className="drawer-overlay open"
              onClick={() => setEditingExpenseId(null)}
              aria-hidden
              tabIndex={-1}
            />
            <div
              ref={editExpenseRef}
              role="dialog"
              aria-modal="true"
              aria-label="修正明細"
              tabIndex={-1}
              style={{
                position: "fixed",
                left: 0,
                right: 0,
                bottom: 0,
                top: "8vh",
                zIndex: 2001,
                background: "var(--ft-glass-bg)",
                borderTop: "1px solid var(--ft-border)",
                borderRadius: "16px 16px 0 0",
                boxShadow: "0 -8px 32px var(--ft-overlay-scrim)",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                paddingBottom: "env(safe-area-inset-bottom, 0px)",
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "12px 16px",
                  borderBottom: "1px solid var(--ft-hover-wash)",
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    fontWeight: 600,
                    fontSize: "0.95rem",
                    color: "var(--ft-warning)",
                  }}
                >
                  {editingExpense.entry_type === "income"
                    ? "修正收入"
                    : "修正支出"}
                </span>
                <button
                  type="button"
                  aria-label="關閉"
                  onClick={() => setEditingExpenseId(null)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--ft-text-muted)",
                    fontSize: "1.25rem",
                    cursor: "pointer",
                    padding: "4px 8px",
                    lineHeight: 1,
                  }}
                >
                  ✕
                </button>
              </div>
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: "auto",
                  overscrollBehavior: "contain",
                  padding: "12px 16px",
                  boxSizing: "border-box",
                }}
              >
                <LedgerExpenseForm
                  key={editingExpense.id}
                  ledgerId={selectedLedger.id}
                  defaultDate={expenseDefaultDateForLedger}
                  editing={editingExpense}
                  onCancelEdit={() => setEditingExpenseId(null)}
                  onSaved={() => setEditingExpenseId(null)}
                  user={user}
                  readOnly={
                    !canEditLedger(
                      ledgerMembers,
                      selectedLedger.id,
                      user?.id,
                      selectedLedger.owner_user_id,
                      selectedLedger.sharing_paused,
                      selectedLedger.status,
                    ) || !!editingExpense.settled_tx_id
                  }
                />
              </div>
            </div>
          </>,
          document.body,
        )
      : null;

  const manageDialog =
    isMobile && manageOpen && selectedLedger
      ? createPortal(
          <>
            <button
              type="button"
              className="drawer-overlay open"
              onClick={() => setManageOpen(false)}
              aria-hidden
              tabIndex={-1}
            />
            <div
              ref={manageRef}
              role="dialog"
              aria-modal="true"
              aria-label="帳本管理"
              tabIndex={-1}
              style={{
                position: "fixed",
                left: 0,
                right: 0,
                bottom: 0,
                top: "8vh",
                zIndex: 2001,
                background: "var(--ft-glass-bg)",
                borderTop: "1px solid var(--ft-border)",
                borderRadius: "16px 16px 0 0",
                boxShadow: "0 -8px 32px var(--ft-overlay-scrim)",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                paddingBottom: "env(safe-area-inset-bottom, 0px)",
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "12px 16px",
                  borderBottom: "1px solid var(--ft-hover-wash)",
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    fontWeight: 600,
                    fontSize: "0.95rem",
                    color: "var(--ft-accent-pale)",
                  }}
                >
                  帳本管理
                </span>
                <button
                  type="button"
                  aria-label="關閉"
                  onClick={() => setManageOpen(false)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--ft-text-muted)",
                    fontSize: "1.25rem",
                    cursor: "pointer",
                    padding: "4px 8px",
                    lineHeight: 1,
                  }}
                >
                  ✕
                </button>
              </div>
              <div
                role="tablist"
                aria-label="帳本管理"
                style={{
                  display: "flex",
                  gap: 2,
                  flexShrink: 0,
                  padding: "0 12px",
                  borderBottom: "1px solid var(--ft-hover-wash)",
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={manageTab === "members"}
                  onClick={() => setManageTab("members")}
                  style={tabBtnStyle(manageTab === "members")}
                >
                  成員與邀請
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={manageTab === "categories"}
                  onClick={() => setManageTab("categories")}
                  style={tabBtnStyle(manageTab === "categories")}
                >
                  帳本科目
                </button>
              </div>
              <div
                role="tabpanel"
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: "auto",
                  overscrollBehavior: "contain",
                  padding: "12px 16px",
                  boxSizing: "border-box",
                }}
              >
                {manageTab === "members" ? membersPanel : categoriesPanel}
              </div>
            </div>
          </>,
          document.body,
        )
      : null;

  const statsDialog =
    statsOpen && selectedLedger && ledgerTotals
      ? createPortal(
          isMobile ? (
            <>
              <button
                type="button"
                className="drawer-overlay open"
                onClick={() => setStatsOpen(false)}
                aria-hidden
                tabIndex={-1}
              />
              <div
                ref={statsSheetRef}
                role="dialog"
                aria-modal="true"
                aria-label="帳本統計"
                tabIndex={-1}
                style={{
                  position: "fixed",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  top: "8vh",
                  zIndex: 2001,
                  background: "var(--ft-glass-bg)",
                  borderTop: "1px solid var(--ft-border)",
                  borderRadius: "16px 16px 0 0",
                  boxShadow: "0 -8px 32px var(--ft-overlay-scrim)",
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                  paddingBottom: "env(safe-area-inset-bottom, 0px)",
                  boxSizing: "border-box",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "12px 16px",
                    borderBottom: "1px solid var(--ft-hover-wash)",
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      color: "var(--ft-accent-text)",
                    }}
                  >
                    統計
                  </span>
                  <button
                    type="button"
                    aria-label="關閉"
                    onClick={() => setStatsOpen(false)}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "var(--ft-text-muted)",
                      fontSize: "1.25rem",
                      cursor: "pointer",
                      padding: "4px 8px",
                      lineHeight: 1,
                    }}
                  >
                    ✕
                  </button>
                </div>
                <div
                  style={{
                    flex: 1,
                    minHeight: 0,
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                    padding: "12px 16px",
                    boxSizing: "border-box",
                  }}
                >
                  {statsReportBody}
                </div>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                className="drawer-overlay open"
                onClick={() => setStatsOpen(false)}
                aria-hidden
                tabIndex={-1}
              />
              <div
                ref={statsDrawerRef}
                className="drawer-panel open"
                role="dialog"
                aria-modal="true"
                aria-label="統計明細"
                tabIndex={-1}
                style={{
                  maxWidth: "min(96vw, 440px)",
                  width: "100%",
                  background: "var(--ft-glass-bg)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "1rem 1.25rem",
                    borderBottom: "1px solid var(--ft-hover-wash)",
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: "1.05rem",
                      color: "var(--ft-accent-text)",
                    }}
                  >
                    統計明細
                  </span>
                  <button
                    type="button"
                    aria-label="關閉"
                    onClick={() => setStatsOpen(false)}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "var(--ft-text-muted)",
                      fontSize: "1.25rem",
                      cursor: "pointer",
                      padding: "4px 8px",
                      lineHeight: 1,
                    }}
                  >
                    ✕
                  </button>
                </div>
                <div
                  style={{
                    flex: 1,
                    minHeight: 0,
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                    padding: "1rem 1.25rem",
                    boxSizing: "border-box",
                  }}
                >
                  {statsReportBody}
                </div>
              </div>
            </>
          ),
          document.body,
        )
      : null;

  return (
    <>
      {addExpenseDialog}
      {editExpenseDialog}
      {manageDialog}
      {statsDialog}
    </>
  );
}
