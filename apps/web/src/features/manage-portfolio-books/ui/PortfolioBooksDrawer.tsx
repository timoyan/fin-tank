import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  useMergedPortfolioMembers,
  useMergedSharedPortfolioBooks,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import { canEditPortfolioBook } from "@/shared/portfolio/portfolioMembership";
import { OverlayDialogSurface } from "@/shared/ui/OverlayDialogSurface";
import PortfolioBookCreateForm from "./PortfolioBookCreateForm";
import PortfolioBookDetailTabs, {
  type PortfolioBookDetailTab,
} from "./PortfolioBookDetailTabs";
import PortfolioBookManageDialog from "./PortfolioBookManageDialog";
import PortfolioBookSelectedHeader from "./PortfolioBookSelectedHeader";
import PortfolioCapitalPanel from "./PortfolioCapitalPanel";
import PortfolioHoldingsPanel from "./PortfolioHoldingsPanel";
import PortfolioMembersPanel from "./PortfolioMembersPanel";
import { backBtnStyle, manageBtnStyle } from "./portfolioBooksDrawerStyles";

interface PortfolioBooksDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialBookId?: string | null;
  variant?: "drawer" | "inline";
  startCreating?: boolean;
  onBookSelected?: (bookId: string | null) => void;
}

export default function PortfolioBooksDrawer({
  isOpen,
  onClose,
  initialBookId = null,
  variant = "drawer",
  startCreating = false,
  onBookSelected,
}: PortfolioBooksDrawerProps) {
  const { t } = useTranslation("portfolioBooks");
  const { user, isMobile } = useApp();
  const { portfolioBooks, portfolioMembers: storePortfolioMembers } =
    useFinanceStore(
      useShallow((s) => ({
        portfolioBooks: s.portfolioBooks || [],
        portfolioMembers: s.portfolioMembers || [],
      })),
    );

  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<PortfolioBookDetailTab>("capital");
  const [manageOpen, setManageOpen] = useState(false);
  const [capitalEntryOpen, setCapitalEntryOpen] = useState(false);

  // Server list is the base truth; the store array is the optimistic overlay.
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  const { value: sharedBooks, error: booksLoadError } =
    useMergedSharedPortfolioBooks(portfolioBooks, sharedReadsEnabled);
  const { value: portfolioMembers } = useMergedPortfolioMembers(
    storePortfolioMembers,
    selectedBookId,
    sharedReadsEnabled && selectedBookId != null,
  );

  useEffect(() => {
    if (variant !== "drawer") return;
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen, variant]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedBookId(null);
      setIsCreating(false);
      setActionMsg(null);
      setManageOpen(false);
      setCapitalEntryOpen(false);
      setDetailTab("capital");
      return;
    }
    if (startCreating) {
      setSelectedBookId(null);
      setIsCreating(true);
      setActionMsg(null);
      setManageOpen(false);
      setCapitalEntryOpen(false);
      setDetailTab("capital");
      return;
    }
    if (initialBookId) {
      setSelectedBookId(initialBookId);
      setIsCreating(false);
      setManageOpen(false);
      setCapitalEntryOpen(false);
      setDetailTab("capital");
      setActionMsg(null);
    } else if (variant === "inline") {
      setSelectedBookId(null);
      setIsCreating(false);
      setActionMsg(null);
      setManageOpen(false);
      setCapitalEntryOpen(false);
      setDetailTab("capital");
    }
  }, [isOpen, initialBookId, startCreating, variant]);

  useEffect(() => {
    if (!(isMobile && manageOpen)) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobile, manageOpen]);

  const selectedBook = useMemo(
    () =>
      sharedBooks.find((b) => b.id === selectedBookId && b.is_deleted !== 1) ||
      null,
    [sharedBooks, selectedBookId],
  );

  const canEdit = selectedBook
    ? canEditPortfolioBook(
        portfolioMembers,
        selectedBook.id,
        user?.id,
        selectedBook.owner_user_id,
        selectedBook.sharing_paused,
        selectedBook.status,
      )
    : false;

  const backToList = () => {
    onBookSelected?.(null);
    onClose();
  };

  const membersPanel =
    selectedBookId != null ? (
      <PortfolioMembersPanel
        key={selectedBookId}
        bookId={selectedBookId}
        user={user}
        embedded
      />
    ) : null;

  if (!isOpen) return null;

  const body = (
    <div
      className="glass-panel"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {(isMobile || variant === "drawer") && !selectedBook && !isCreating ? (
        <div
          style={{
            padding:
              isMobile && variant === "inline"
                ? "0.65rem 0.75rem"
                : "1.25rem 1.5rem",
            borderBottom: "1px solid var(--ft-border)",
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            aria-label={t("drawer.backAriaLabel")}
            onClick={backToList}
            style={backBtnStyle}
          >
            {t("drawer.backLabel")}
          </button>
        </div>
      ) : null}

      {isCreating ? (
        <div
          style={{
            padding:
              isMobile && variant === "inline" ? "0.75rem" : "1.25rem 1.5rem",
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
          }}
        >
          {(isMobile || variant === "drawer") && (
            <button
              type="button"
              aria-label={t("drawer.backAriaLabel")}
              onClick={() => {
                setIsCreating(false);
                onBookSelected?.(null);
                onClose();
              }}
              style={{ ...backBtnStyle, marginBottom: 12 }}
            >
              {t("drawer.backLabel")}
            </button>
          )}
          <PortfolioBookCreateForm
            key={`${isOpen}-${startCreating}`}
            user={user}
            onCreated={(id) => {
              setIsCreating(false);
              setSelectedBookId(id);
              onBookSelected?.(id);
            }}
          />
        </div>
      ) : !selectedBook ? (
        <div
          style={{
            padding:
              isMobile && variant === "inline" ? "0.75rem" : "1.25rem 1.5rem",
            color: "var(--ft-text-faint)",
            fontSize: "0.9rem",
          }}
        >
          {t("drawer.selectPrompt")}
          <p style={{ marginTop: 8, fontSize: "0.75rem" }}>
            {t("drawer.separateReminder")}
          </p>
        </div>
      ) : (
        <>
          <PortfolioBookSelectedHeader
            selectedBook={selectedBook}
            isMobile={isMobile}
            variant={variant}
            user={user}
            onClose={onClose}
            onBackToList={backToList}
            onActionMsg={setActionMsg}
          />

          <div
            style={{
              padding:
                isMobile && variant === "inline" ? "0.75rem" : "1.25rem 1.5rem",
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              overflow: "hidden",
            }}
          >
            {actionMsg ? (
              <p
                style={{
                  margin: 0,
                  fontSize: "0.8rem",
                  color: "var(--ft-accent-text)",
                  flexShrink: 0,
                }}
              >
                {actionMsg}
              </p>
            ) : null}
            {booksLoadError ? (
              <p
                role="status"
                style={{
                  margin: 0,
                  fontSize: "0.85rem",
                  color: "var(--ft-danger-text)",
                  flexShrink: 0,
                }}
              >
                {booksLoadError}
              </p>
            ) : null}

            {selectedBookId ? (
              isMobile ? (
                <div
                  style={{
                    minWidth: 0,
                    minHeight: 0,
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      flexShrink: 0,
                      flexWrap: "wrap",
                    }}
                  >
                    {canEdit && detailTab === "capital" ? (
                      <button
                        type="button"
                        className="action-btn"
                        onClick={() => {
                          setManageOpen(false);
                          setCapitalEntryOpen(true);
                        }}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          padding: "8px 12px",
                          borderRadius: "8px",
                          border: "none",
                          background: "var(--ft-accent-strong)",
                          color: "var(--ft-on-rail)",
                          fontSize: "0.8rem",
                          fontWeight: 600,
                          cursor: "pointer",
                          boxSizing: "border-box",
                        }}
                      >
                        {t("drawer.recordCapital")}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="action-btn"
                      onClick={() => {
                        setCapitalEntryOpen(false);
                        setManageOpen(true);
                      }}
                      style={{
                        ...manageBtnStyle,
                        flex:
                          canEdit && detailTab === "capital" ? 1 : undefined,
                        minWidth: 0,
                      }}
                    >
                      {t("drawer.manage")}
                    </button>
                  </div>

                  <PortfolioBookDetailTabs
                    detailTab={detailTab === "members" ? "capital" : detailTab}
                    onDetailTabChange={setDetailTab}
                    includeCapitalTab={true}
                    includeMembersTab={false}
                  />

                  <div
                    style={{
                      flex: 1,
                      minHeight: 0,
                      overflowY: detailTab === "holdings" ? "auto" : "hidden",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    {detailTab === "holdings" ? (
                      <PortfolioHoldingsPanel
                        key={`hold-${selectedBookId}`}
                        bookId={selectedBookId}
                        bookCurrency={
                          selectedBook.currency === "USD" ? "USD" : "TWD"
                        }
                        canEdit={canEdit}
                        userId={user?.id}
                      />
                    ) : (
                      <PortfolioCapitalPanel
                        key={`cap-${selectedBookId}`}
                        bookId={selectedBookId}
                        user={user}
                        capitalEntryOpen={capitalEntryOpen}
                        onCapitalEntryOpenChange={setCapitalEntryOpen}
                      />
                    )}
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                    flex: 1,
                    minHeight: 0,
                    overflow: "hidden",
                  }}
                >
                  <PortfolioBookDetailTabs
                    detailTab={detailTab}
                    onDetailTabChange={setDetailTab}
                    includeCapitalTab={true}
                  />
                  <div
                    role="tabpanel"
                    style={{
                      flex: 1,
                      minHeight: 0,
                      overflowY: "auto",
                      overscrollBehavior: "contain",
                      paddingRight: 4,
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    {detailTab === "capital" ? (
                      <PortfolioCapitalPanel
                        key={`cap-${selectedBookId}`}
                        bookId={selectedBookId}
                        user={user}
                      />
                    ) : detailTab === "holdings" ? (
                      <PortfolioHoldingsPanel
                        key={`hold-${selectedBookId}`}
                        bookId={selectedBookId}
                        bookCurrency={
                          selectedBook.currency === "USD" ? "USD" : "TWD"
                        }
                        canEdit={canEdit}
                        userId={user?.id}
                      />
                    ) : (
                      membersPanel
                    )}
                  </div>
                </div>
              )
            ) : null}
          </div>
        </>
      )}
    </div>
  );

  const manageDialog = (
    <PortfolioBookManageDialog
      open={Boolean(isMobile && manageOpen && selectedBookId)}
      onClose={() => setManageOpen(false)}
      membersPanel={membersPanel}
    />
  );

  if (variant === "inline")
    return (
      <>
        {body}
        {manageDialog}
      </>
    );

  return (
    <>
      {createPortal(
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "var(--ft-glass-bg)",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            onClick={onClose}
            style={{
              position: "fixed",
              inset: 0,
              border: 0,
              padding: 0,
              margin: 0,
              background: "transparent",
              cursor: "default",
            }}
          />
          <OverlayDialogSurface
            onClose={onClose}
            label={t("drawer.dialogLabel")}
            style={{
              position: "relative",
              zIndex: 1,
              width: selectedBook ? "min(960px, 100vw)" : "min(480px, 100%)",
              height: "100%",
            }}
          >
            {body}
          </OverlayDialogSurface>
        </div>,
        document.body,
      )}
      {manageDialog}
    </>
  );
}
