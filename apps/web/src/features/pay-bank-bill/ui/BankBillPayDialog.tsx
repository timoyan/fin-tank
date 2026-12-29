import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import {
  useMergedBanks,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useMergedBankBillPayments } from "@/shared/lib/usePersonalDomainQuery";
import { getTanksWithBalances } from "@/shared/model/finance/projections";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  BankBillPayment,
  FundingLocation,
  SystemState,
} from "@/shared/model/finance/types";
import { DialogShell } from "@/shared/ui/DialogShell";
import { BankBillPayForm } from "./BankBillPayForm";

export type BankBillPayDialogProps = {
  bankId: string;
  bankName: string;
  onSubmit: (
    payment: Omit<BankBillPayment, "updated_at" | "paid_at" | "is_deleted">,
  ) => void;
  onCancel: () => void;
};

export function BankBillPayDialog(props: BankBillPayDialogProps) {
  const { t } = useTranslation("tanks");
  const {
    transactions,
    rates,
    storeFundingLocations,
    storeBanks,
    storeBankBillPayments,
  } = useFinanceStore(
    useShallow((s) => ({
      transactions: s.transactions,
      rates: s.rates,
      storeFundingLocations: s.fundingLocations || [],
      storeBanks: s.banks || [],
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

  const systemState = useMemo(
    () =>
      ({
        transactions,
        rates,
        fundingLocations,
        bankBillPayments,
      }) as SystemState,
    [transactions, rates, fundingLocations, bankBillPayments],
  );

  const computedFundingLocations = useMemo(() => {
    const tanks = getTanksWithBalances(systemState);
    return tanks.filter(
      (f) =>
        f.can_pay === 1 &&
        f.is_deleted !== 1 &&
        f.kind !== "credit_card" &&
        (f.currency === "TWD" || !f.currency),
    );
  }, [systemState]);

  return (
    <DialogShell
      ariaLabel={t("billPay.dialogAria", { bank: props.bankName })}
      onClose={props.onCancel}
      layer="dialog"
      contentStyle={{
        backgroundColor: "var(--ft-surface)",
        border: "1px solid var(--ft-border-subtle)",
        borderRadius: "0.75rem",
        padding: "1.5rem",
        maxWidth: "400px",
        boxShadow:
          "0 20px 25px -5px var(--ft-overlay-scrim), 0 8px 10px -6px var(--ft-overlay-scrim)",
      }}
    >
      <BankBillPayForm
        {...props}
        fundingLocations={
          computedFundingLocations as unknown as FundingLocation[]
        }
        banks={banks}
      />
    </DialogShell>
  );
}
