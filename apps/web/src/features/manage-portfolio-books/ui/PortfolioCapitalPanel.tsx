import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import type { AuthUser } from "@/shared/auth/authApi";
import {
  useMergedBookCapitalEvents,
  useMergedPortfolioMembers,
  useMergedPortfolioParticipants,
  useMergedSharedPortfolioBooks,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { useApp } from "@/shared/model/appContext";
import {
  capitalPartyKey,
  getBookCapitalEventRows,
  getBookCapitalMonthViewsByParty,
  getBookPartyCapitalViews,
  getBookPartyCapitalYearViews,
  sumPartyEquity,
} from "@/shared/model/finance/portfolioBooks";
import { useFinanceStore } from "@/shared/model/finance/store";
import { canEditPortfolioBook } from "@/shared/portfolio/portfolioMembership";
import PortfolioCapitalEntryDialog from "./PortfolioCapitalEntryDialog";
import { PortfolioCapitalEntryForm } from "./PortfolioCapitalEntryForm";
import { PortfolioCapitalEventLedger } from "./PortfolioCapitalEventLedger";
import { PortfolioCapitalMonthlyStats } from "./PortfolioCapitalMonthlyStats";
import { PortfolioCapitalSection } from "./PortfolioCapitalSection";
import { PortfolioCapitalYearTables } from "./PortfolioCapitalYearTables";
import { tabBtnStyle } from "./portfolioBooksDrawerStyles";

type Props = {
  bookId: string;
  user: AuthUser | null;
  capitalEntryOpen?: boolean;
  onCapitalEntryOpenChange?: (open: boolean) => void;
};

export default function PortfolioCapitalPanel({
  bookId,
  user,
  capitalEntryOpen,
  onCapitalEntryOpenChange,
}: Props) {
  const { t } = useTranslation("portfolioBooks");
  const { isMobile } = useApp();
  const [localCapitalEntryOpen, setLocalCapitalEntryOpen] = useState(false);
  const isCapitalEntryOpen =
    capitalEntryOpen !== undefined ? capitalEntryOpen : localCapitalEntryOpen;
  const setIsCapitalEntryOpen =
    onCapitalEntryOpenChange || setLocalCapitalEntryOpen;

  const [mobileTab, setMobileTab] = useState<
    "overview" | "details" | "monthly"
  >("overview");
  const {
    portfolioBooks: storePortfolioBooks,
    portfolioMembers: storePortfolioMembers,
    portfolioParticipants: storePortfolioParticipants,
    portfolioCapitalEvents: storeCapitalEvents,
  } = useFinanceStore(
    useShallow((s) => ({
      portfolioBooks: s.portfolioBooks || [],
      portfolioMembers: s.portfolioMembers || [],
      portfolioParticipants: s.portfolioParticipants || [],
      portfolioCapitalEvents: s.portfolioCapitalEvents || [],
    })),
  );

  // Capital events for this book come from the shared read; the store array
  // is the optimistic overlay for an entry that has not been pushed yet.
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  const { value: portfolioBooks } = useMergedSharedPortfolioBooks(
    storePortfolioBooks,
    sharedReadsEnabled,
  );
  const { value: portfolioCapitalEvents, error: capitalLoadError } =
    useMergedBookCapitalEvents(storeCapitalEvents, bookId, sharedReadsEnabled);
  const { value: portfolioMembers } = useMergedPortfolioMembers(
    storePortfolioMembers,
    bookId,
    sharedReadsEnabled,
  );
  const { value: portfolioParticipants } = useMergedPortfolioParticipants(
    storePortfolioParticipants,
    bookId,
    sharedReadsEnabled,
  );

  const book = portfolioBooks.find(
    (b) => b.id === bookId && b.is_deleted !== 1,
  );
  const bookCcy = book?.currency === "USD" ? "USD" : "TWD";
  const canEdit = canEditPortfolioBook(
    portfolioMembers,
    bookId,
    user?.id,
    book?.owner_user_id,
    book?.sharing_paused,
    book?.status,
  );

  const views = useMemo(
    () =>
      getBookPartyCapitalViews(
        portfolioMembers,
        portfolioParticipants,
        portfolioCapitalEvents,
        bookId,
      ),
    [portfolioMembers, portfolioParticipants, portfolioCapitalEvents, bookId],
  );
  const yearViews = useMemo(
    () =>
      getBookPartyCapitalYearViews(
        portfolioMembers,
        portfolioParticipants,
        portfolioCapitalEvents,
        bookId,
      ),
    [portfolioMembers, portfolioParticipants, portfolioCapitalEvents, bookId],
  );
  const rows = useMemo(
    () => getBookCapitalEventRows(portfolioCapitalEvents, bookId),
    [portfolioCapitalEvents, bookId],
  );
  const partyMonthResult = useMemo(
    () =>
      getBookCapitalMonthViewsByParty(
        portfolioMembers,
        portfolioParticipants,
        portfolioCapitalEvents,
        bookId,
      ),
    [portfolioMembers, portfolioParticipants, portfolioCapitalEvents, bookId],
  );

  const partyOptions = useMemo(() => {
    const opts: { key: string; label: string }[] = [];
    for (const m of portfolioMembers) {
      if (m.book_id !== bookId) continue;
      opts.push({
        key: `m:${m.user_id}`,
        label: m.nickname?.trim() || m.user_id,
      });
    }
    for (const g of portfolioParticipants) {
      if (g.book_id !== bookId || g.is_deleted === 1) continue;
      opts.push({ key: `p:${g.id}`, label: g.display_name || g.id });
    }
    return opts;
  }, [portfolioMembers, portfolioParticipants, bookId]);

  const partyEquitySum = useMemo(() => sumPartyEquity(views), [views]);

  const labelForEvent = (ev: {
    member_user_id: string | null;
    participant_id: string | null;
  }) => {
    const k = capitalPartyKey(ev);
    const hit = views.find((v) => v.partyKey === k);
    if (hit) return hit.label;
    return k || "—";
  };

  if (isMobile) {
    return (
      <section
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          height: "100%",
          minHeight: 0,
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        {capitalLoadError ? (
          <p
            role="status"
            style={{
              margin: 0,
              fontSize: "0.85rem",
              color: "var(--ft-danger-text)",
              flexShrink: 0,
            }}
          >
            {capitalLoadError}
          </p>
        ) : null}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            flexShrink: 0,
            borderBottom: "1px solid var(--ft-hover-wash)",
          }}
        >
          <div
            role="tablist"
            aria-label={t("capital.mobileSwitchAria")}
            style={{ display: "flex", gap: 2 }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "overview"}
              onClick={() => setMobileTab("overview")}
              style={tabBtnStyle(mobileTab === "overview")}
            >
              {t("capital.tabOverview")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "details"}
              onClick={() => setMobileTab("details")}
              style={tabBtnStyle(mobileTab === "details")}
            >
              {t("capital.tabDetails")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "monthly"}
              onClick={() => setMobileTab("monthly")}
              style={tabBtnStyle(mobileTab === "monthly")}
            >
              {t("capital.tabMonthly")}
            </button>
          </div>
        </div>

        {mobileTab === "overview" && (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              overscrollBehavior: "contain",
              WebkitOverflowScrolling: "touch",
              display: "flex",
              flexDirection: "column",
              gap: 10,
              paddingRight: 4,
              paddingBottom:
                "max(2.5rem, calc(env(safe-area-inset-bottom, 0px) + 1.5rem))",
              boxSizing: "border-box",
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: "0.75rem",
                color: "var(--ft-text-muted)",
                flexShrink: 0,
              }}
            >
              {t("capital.formulaHint")}
            </p>

            <PortfolioCapitalYearTables
              yearViews={yearViews}
              bookCcy={bookCcy}
              isMobile={isMobile}
            />
          </div>
        )}

        {mobileTab === "details" && (
          <PortfolioCapitalEventLedger
            rows={rows}
            bookCcy={bookCcy}
            isMobile={isMobile}
            labelForEvent={labelForEvent}
          />
        )}

        {mobileTab === "monthly" && (
          <PortfolioCapitalMonthlyStats
            partyMonthResult={partyMonthResult}
            partyOptions={partyOptions}
            bookCcy={bookCcy}
            isMobile={isMobile}
          />
        )}

        {canEdit ? (
          <PortfolioCapitalEntryDialog
            open={isCapitalEntryOpen}
            onClose={() => setIsCapitalEntryOpen(false)}
            bookId={bookId}
            bookCcy={bookCcy}
            user={user}
            partyEquitySum={partyEquitySum}
            partyOptions={partyOptions}
            members={portfolioMembers}
            participants={portfolioParticipants}
            capitalEvents={portfolioCapitalEvents}
          />
        ) : null}
      </section>
    );
  }

  return (
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        height: "100%",
        minHeight: 0,
        overflow: "hidden",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          flexShrink: 0,
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("capital.formulaHint")}
        </p>

        <PortfolioCapitalYearTables
          yearViews={yearViews}
          bookCcy={bookCcy}
          isMobile={isMobile}
        />

        {canEdit ? (
          <PortfolioCapitalEntryForm
            bookId={bookId}
            bookCcy={bookCcy}
            user={user}
            isMobile={isMobile}
            partyEquitySum={partyEquitySum}
            partyOptions={partyOptions}
            members={portfolioMembers}
            participants={portfolioParticipants}
            capitalEvents={portfolioCapitalEvents}
          />
        ) : null}
      </div>

      <PortfolioCapitalSection
        rows={rows}
        partyMonthResult={partyMonthResult}
        partyOptions={partyOptions}
        bookCcy={bookCcy}
        isMobile={isMobile}
        labelForEvent={labelForEvent}
      />
    </section>
  );
}
