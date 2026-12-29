import type React from "react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import TankSummary from "@/entities/tank";
import { LoansPanel } from "@/features/manage-loans";
import {
  BankBillHistoryDialog,
  BankBillPayDialog,
} from "@/features/pay-bank-bill";
import { PersonalPortfolioPanel } from "@/features/portfolio-actions";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { usePersonalTab } from "@/shared/lib/uiQuery";
import {
  useMergedBanks,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useMergedBankBillPayments } from "@/shared/lib/usePersonalDomainQuery";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { FundingLocation } from "@/shared/model/finance/types";
import { TankMonthlyDetailsDialog } from "@/widgets/tank-monthly-details";
import TransactionListPanel from "@/widgets/transaction-list";

/** 個人工作區：桌機三欄；手機 流水｜帳戶。 */
export default function PersonalLayout() {
  const { t } = useTranslation("ledger");
  const { isMobile, user, syncStatus } = useApp();
  const { personalTab, personalView, setPersonalView } = usePersonalTab();
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [selectedTankForDialog, setSelectedTankForDialog] =
    useState<FundingLocation | null>(null);
  const [payBillBankId, setPayBillBankId] = useState<string | null>(null);
  const [viewHistoryBankId, setViewHistoryBankId] = useState<string | null>(
    null,
  );

  const { storeBanks, storeFundingLocations, storeBankBillPayments } =
    useFinanceStore(
      useShallow((s) => ({
        storeBanks: s.banks || [],
        storeFundingLocations: s.fundingLocations || [],
        storeBankBillPayments: s.bankBillPayments || [],
      })),
    );
  const catalogEnabled = usePersonalReadsEnabled();
  const { value: banks } = useMergedBanks(storeBanks, catalogEnabled);
  const { value: fundingLocations } = useMergedFundingLocations(
    storeFundingLocations,
    catalogEnabled,
  );
  const { value: bankBillPayments } = useMergedBankBillPayments(
    storeBankBillPayments,
    catalogEnabled,
  );
  const saveBillPayment = useFinanceStore((s) => s.saveBillPayment);
  const deleteBillPayment = useFinanceStore((s) => s.deleteBillPayment);

  useEffect(() => {
    if (!isMobile || personalView !== "accounts") return;
    if (personalTab === "loans" || personalTab === "invest") {
      const id =
        personalTab === "loans"
          ? "personal-accounts-loans"
          : "personal-accounts-invest";
      const el = document.getElementById(id);
      el?.scrollIntoView?.({ block: "start" });
    } else {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0;
        }
      });
    }
  }, [isMobile, personalTab, personalView]);

  const overlays = (
    <>
      {selectedTankForDialog ? (
        <TankMonthlyDetailsDialog
          tank={selectedTankForDialog}
          syncStatus={syncStatus}
          onClose={() => setSelectedTankForDialog(null)}
        />
      ) : null}

      {payBillBankId ? (
        <BankBillPayDialog
          bankId={payBillBankId}
          bankName={
            banks.find((b) => b.id === payBillBankId)?.name ||
            t("workspace.unknownBank")
          }
          onSubmit={(payment) => {
            const fundingSeed = (fundingLocations || []).find(
              (f) => f.id === payment.debit_funding_id,
            );
            const err = saveBillPayment(payment, fundingSeed);
            if (err) window.alert(err);
            else setPayBillBankId(null);
          }}
          onCancel={() => setPayBillBankId(null)}
        />
      ) : null}

      {viewHistoryBankId ? (
        <BankBillHistoryDialog
          bankId={viewHistoryBankId}
          bankName={
            banks.find((b) => b.id === viewHistoryBankId)?.name ||
            t("workspace.unknownBank")
          }
          payments={(bankBillPayments || []).filter(
            (p) => p.bank_id === viewHistoryBankId && p.is_deleted !== 1,
          )}
          fundingLocations={fundingLocations || []}
          onDelete={(id: string) => {
            const seed = (bankBillPayments || []).find((p) => p.id === id);
            const fundingSeed = seed
              ? (fundingLocations || []).find(
                  (f) => f.id === seed.debit_funding_id,
                )
              : undefined;
            deleteBillPayment(id, seed, fundingSeed);
          }}
          onClose={() => setViewHistoryBankId(null)}
        />
      ) : null}
    </>
  );

  if (isMobile) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          minHeight: 0,
          width: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
        }}
      >
        <nav className="ft-subnav" aria-label={t("workspace.subnavAria")}>
          <button
            type="button"
            aria-pressed={personalView === "tx"}
            onClick={() => {
              setPersonalView("tx");
              if (scrollContainerRef.current) {
                scrollContainerRef.current.scrollTop = 0;
              }
            }}
          >
            {t("workspace.tabTx")}
          </button>
          <button
            type="button"
            aria-pressed={personalView === "accounts"}
            onClick={() => {
              setPersonalView("accounts");
              if (scrollContainerRef.current) {
                scrollContainerRef.current.scrollTop = 0;
              }
              requestAnimationFrame(() => {
                if (scrollContainerRef.current) {
                  scrollContainerRef.current.scrollTop = 0;
                }
              });
            }}
          >
            {t("workspace.tabAccounts")}
          </button>
        </nav>
        <div
          ref={scrollContainerRef}
          className="ft-mobile-scroll"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            overscrollBehavior: "contain",
            padding: "1rem",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            gap: personalView === "accounts" ? "1.25rem" : undefined,
          }}
        >
          {personalView === "tx" ? <TransactionListPanel /> : null}
          {personalView === "accounts" ? (
            <>
              <div id="personal-accounts-tanks">
                <TankSummary
                  userId={user?.id}
                  syncStatus={syncStatus}
                  lockInnerScroll
                  onTankClick={setSelectedTankForDialog}
                  onPayBill={setPayBillBankId}
                  onViewHistory={setViewHistoryBankId}
                />
              </div>
              <div id="personal-accounts-loans">
                <LoansPanel />
              </div>
              <div id="personal-accounts-invest">
                <PersonalPortfolioPanel />
              </div>
            </>
          ) : null}
        </div>
        {overlays}
      </div>
    );
  }

  const containerStyle: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns:
      "minmax(220px, 1.1fr) minmax(240px, 1.1fr) minmax(280px, 1.4fr)",
    gap: "1.25rem",
    padding: "1.5rem",
    height: "100%",
    minHeight: 0,
    width: "100%",
    boxSizing: "border-box",
    alignItems: "stretch",
    overflow: "hidden",
  };

  const columnStyle: React.CSSProperties = {
    minHeight: 0,
    height: "100%",
    overflowY: "auto",
    overscrollBehavior: "contain",
    padding: "2px 4px 8px",
    boxSizing: "border-box",
  };

  const tankColumnStyle: React.CSSProperties = {
    minHeight: 0,
    height: "100%",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
  };

  return (
    <div style={containerStyle}>
      <div style={tankColumnStyle} data-testid="personal-tank-column">
        <TankSummary
          userId={user?.id}
          syncStatus={syncStatus}
          onTankClick={setSelectedTankForDialog}
          onPayBill={setPayBillBankId}
          onViewHistory={setViewHistoryBankId}
        />
      </div>
      <div style={columnStyle}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "1.25rem",
            paddingBottom: "0.5rem",
          }}
        >
          <LoansPanel />
          <PersonalPortfolioPanel />
        </div>
      </div>
      <div style={columnStyle}>
        <TransactionListPanel />
      </div>
      {overlays}
    </div>
  );
}
