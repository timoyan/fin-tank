import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  useMergedBanks,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useCatalogSessionEnabled } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import { BanksPanel, type BanksPanelHandle } from "./BanksPanel";
import { type ActiveFormSlot, confirmDiscardUnsaved } from "./formDiscard";
import {
  OtherFundingPanel,
  type OtherFundingPanelHandle,
} from "./OtherFundingPanel";
import { SectionAddMenu } from "./SectionAddMenu";

const SPLIT_COLUMNS_QUERY = "(min-width: 1024px)";

function readIsWideDesktop(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia(SPLIT_COLUMNS_QUERY).matches;
}

type Props = {
  embedded?: boolean;
  allowSplitColumns?: boolean;
};

type SlotKey = Exclude<ActiveFormSlot, null>;

export type AccountsSegment = "banks" | "other";

export function FundingManager({
  embedded = false,
  allowSplitColumns = false,
}: Props) {
  const { t } = useTranslation("tanks");
  const [activeFormSlot, setActiveFormSlot] = useState<ActiveFormSlot>(null);
  const [accountsSegment, setAccountsSegment] =
    useState<AccountsSegment>("banks");
  const [isWideDesktop, setIsWideDesktop] =
    useState<boolean>(readIsWideDesktop);
  const dirtyCheckersRef = useRef<Partial<Record<SlotKey, () => boolean>>>({});
  const banksRef = useRef<BanksPanelHandle>(null);
  const otherRef = useRef<OtherFundingPanelHandle>(null);

  useEffect(() => {
    if (
      !allowSplitColumns ||
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia(SPLIT_COLUMNS_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsWideDesktop(e.matches);
    setIsWideDesktop(mq.matches);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    return undefined;
  }, [allowSplitColumns]);

  const isSplitColumns = allowSplitColumns && isWideDesktop;
  const prevSplitColumnsRef = useRef(isSplitColumns);
  const activeFormSlotRef = useRef(activeFormSlot);
  activeFormSlotRef.current = activeFormSlot;

  useEffect(() => {
    if (prevSplitColumnsRef.current === isSplitColumns) return;
    prevSplitColumnsRef.current = isSplitColumns;
    const currentSlot = activeFormSlotRef.current;
    if (currentSlot === "other") {
      setAccountsSegment("other");
    } else if (currentSlot === "bank" || currentSlot === "child") {
      setAccountsSegment("banks");
    }
    setActiveFormSlot(null);
    dirtyCheckersRef.current = {};
  }, [isSplitColumns]);

  const { storeBanks, storeFundingLocations } = useFinanceStore(
    useShallow((s) => ({
      storeBanks: s.banks || [],
      storeFundingLocations: s.fundingLocations || [],
    })),
  );
  const catalogEnabled = useCatalogSessionEnabled();
  const { value: banks } = useMergedBanks(storeBanks, catalogEnabled);
  const { value: fundingLocations } = useMergedFundingLocations(
    storeFundingLocations,
    catalogEnabled,
  );
  const activeBanksCount = banks.filter((b) => b.is_deleted !== 1).length;
  const othersCount = fundingLocations.filter(
    (l) => l.is_deleted !== 1 && (l.kind === "cash" || l.kind === "other"),
  ).length;

  const registerDirtyChecker = useCallback(
    (slot: SlotKey, fn: () => boolean) => {
      dirtyCheckersRef.current[slot] = fn;
    },
    [],
  );

  const requestFormSlot = useCallback(
    (slot: ActiveFormSlot): boolean => {
      if (slot === null) {
        setActiveFormSlot(null);
        return true;
      }
      if (activeFormSlot != null) {
        const dirty = dirtyCheckersRef.current[activeFormSlot]?.() ?? false;
        if (dirty && !confirmDiscardUnsaved()) return false;
      }
      setActiveFormSlot(slot);
      return true;
    },
    [activeFormSlot],
  );

  const clearFormSlot = useCallback(() => {
    setActiveFormSlot(null);
  }, []);

  const requestSegment = useCallback(
    (next: AccountsSegment) => {
      if (next === accountsSegment) return;
      if (activeFormSlot != null) {
        const dirty = dirtyCheckersRef.current[activeFormSlot]?.() ?? false;
        if (dirty && !confirmDiscardUnsaved()) return;
      }
      setActiveFormSlot(null);
      setAccountsSegment(next);
    },
    [accountsSegment, activeFormSlot],
  );

  const bankAddMenu = (
    <SectionAddMenu
      testId="funding-section-add-bank"
      aria-label={t("funding.addBankOrAccountAria")}
      triggerLabel={t("funding.add")}
      items={[
        {
          label: t("funding.bank"),
          onSelect: () => banksRef.current?.openCreateBank(),
        },
        {
          label: t("funding.accountOrCard"),
          onSelect: () => banksRef.current?.openCreateChild(),
          disabled: activeBanksCount === 0,
        },
      ]}
    />
  );

  const otherAddBtn = (
    <button
      type="button"
      className="settings-toolbar-btn primary"
      data-testid="funding-section-add-other"
      onClick={() => otherRef.current?.openCreate()}
    >
      {t("funding.add")}
    </button>
  );

  return (
    <div
      className={[
        embedded ? "settings-tab-stack" : "glass-panel",
        "funding-accounts-layout",
        embedded ? "funding-accounts-layout--fill" : "",
        isSplitColumns ? "funding-accounts-layout--split" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid="funding-accounts-layout"
      style={
        embedded
          ? undefined
          : {
              padding: "1.5rem",
            }
      }
    >
      <details
        className="funding-accounts-intro"
        data-testid="funding-accounts-intro"
      >
        <summary>{t("funding.introSummary")}</summary>
        <p className="funding-accounts-intro__body">{t("funding.introBody")}</p>
      </details>

      {isSplitColumns ? (
        <div
          className="funding-accounts-columns"
          data-testid="funding-accounts-columns"
        >
          <div className="funding-accounts-col funding-accounts-col--banks">
            <div className="funding-col-header">
              <h3 className="funding-col-header__title">
                {t("funding.banksTitle")}
                <span className="funding-col-header__count">
                  {activeBanksCount}
                </span>
              </h3>
              {bankAddMenu}
            </div>
            <BanksPanel
              ref={banksRef}
              activeFormSlot={activeFormSlot}
              requestFormSlot={requestFormSlot}
              clearFormSlot={clearFormSlot}
              registerDirtyChecker={registerDirtyChecker}
            />
          </div>
          <div className="funding-accounts-col funding-accounts-col--other">
            <div className="funding-col-header">
              <h3 className="funding-col-header__title">
                {t("funding.otherTanksTitle")}
                <span className="funding-col-header__count">{othersCount}</span>
              </h3>
              {otherAddBtn}
            </div>
            <OtherFundingPanel
              ref={otherRef}
              activeFormSlot={activeFormSlot}
              requestFormSlot={requestFormSlot}
              clearFormSlot={clearFormSlot}
              registerDirtyChecker={registerDirtyChecker}
            />
          </div>
        </div>
      ) : (
        <>
          <div
            className="funding-accounts-segment"
            data-testid="funding-accounts-segment"
            role="tablist"
            aria-label={t("funding.segmentAria")}
          >
            <div className="funding-accounts-segment__tabs">
              <button
                type="button"
                role="tab"
                className="funding-accounts-segment__tab"
                data-testid="funding-segment-banks"
                aria-selected={accountsSegment === "banks"}
                onClick={() => requestSegment("banks")}
              >
                {t("funding.segmentBanks")}
              </button>
              <button
                type="button"
                role="tab"
                className="funding-accounts-segment__tab"
                data-testid="funding-segment-other"
                aria-selected={accountsSegment === "other"}
                onClick={() => requestSegment("other")}
              >
                {t("funding.segmentOther")}
              </button>
            </div>
            <div className="funding-accounts-segment__actions">
              {accountsSegment === "banks" ? bankAddMenu : otherAddBtn}
            </div>
          </div>

          {accountsSegment === "banks" ? (
            <BanksPanel
              ref={banksRef}
              activeFormSlot={activeFormSlot}
              requestFormSlot={requestFormSlot}
              clearFormSlot={clearFormSlot}
              registerDirtyChecker={registerDirtyChecker}
            />
          ) : (
            <OtherFundingPanel
              ref={otherRef}
              activeFormSlot={activeFormSlot}
              requestFormSlot={requestFormSlot}
              clearFormSlot={clearFormSlot}
              registerDirtyChecker={registerDirtyChecker}
            />
          )}
        </>
      )}
    </div>
  );
}
