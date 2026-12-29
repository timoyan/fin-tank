import { Trash2 } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { useMergedBanks } from "@/shared/lib/usePersonalCatalogQuery";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  BankBillPayment,
  FundingLocation,
} from "@/shared/model/finance/types";
import { DialogShell } from "@/shared/ui/DialogShell";

export type BankBillHistoryDialogProps = {
  bankId: string;
  bankName: string;
  payments: BankBillPayment[];
  fundingLocations: FundingLocation[];
  onDelete: (id: string) => void;
  onClose: () => void;
};

export function BankBillHistoryDialog({
  bankName,
  payments,
  fundingLocations,
  onDelete,
  onClose,
}: BankBillHistoryDialogProps) {
  const { t } = useTranslation("tanks");
  const storeBanks = useFinanceStore((s) => s.banks || []);
  const { value: banks } = useMergedBanks(
    storeBanks,
    usePersonalReadsEnabled(),
  );

  const sortedPayments = useMemo(() => {
    return [...payments].sort((a, b) => {
      if (a.bill_year_month > b.bill_year_month) return -1;
      if (a.bill_year_month < b.bill_year_month) return 1;
      return b.paid_at - a.paid_at;
    });
  }, [payments]);

  const fundingMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const f of fundingLocations) {
      const bank = f.bank_id ? banks.find((b) => b.id === f.bank_id) : null;
      map[f.id] = bank ? `${bank.name} ${f.name}` : f.name;
    }
    return map;
  }, [fundingLocations, banks]);

  return (
    <DialogShell
      ariaLabel={t("billHistory.title", { bank: bankName })}
      onClose={onClose}
      layer="dialog"
      contentStyle={{
        backgroundColor: "var(--ft-surface)",
        border: "1px solid var(--ft-border-subtle)",
        borderRadius: "0.75rem",
        padding: "1.5rem",
        maxWidth: "480px",
        maxHeight: "80vh",
        display: "flex",
        flexDirection: "column",
        boxShadow:
          "0 20px 25px -5px var(--ft-overlay-scrim), 0 8px 10px -6px var(--ft-overlay-scrim)",
      }}
    >
      <h2
        style={{
          fontSize: "1.25rem",
          margin: 0,
          marginBottom: "1rem",
          fontWeight: 600,
          color: "var(--ft-text)",
        }}
      >
        {t("billHistory.title", { bank: bankName })}
      </h2>

      <div style={{ flex: 1, overflowY: "auto", paddingRight: "0.5rem" }}>
        {sortedPayments.length === 0 ? (
          <p
            style={{
              color: "var(--ft-text-muted)",
              textAlign: "center",
              padding: "2rem 0",
              margin: 0,
            }}
          >
            {t("billHistory.empty")}
          </p>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
            }}
          >
            {sortedPayments.map((p) => {
              const fName =
                fundingMap[p.debit_funding_id] ||
                t("billHistory.unknownSource");
              const d = new Date(p.paid_at);
              const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

              return (
                <div
                  key={p.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "0.75rem",
                    backgroundColor: "var(--ft-hover-wash)",
                    border: "1px solid var(--ft-hover-wash)",
                    borderRadius: "0.5rem",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontWeight: 500,
                        color: "var(--ft-text-secondary)",
                      }}
                    >
                      {p.bill_year_month}
                      <span
                        style={{
                          color: "var(--ft-accent)",
                          marginLeft: "0.5rem",
                        }}
                      >
                        {formatMoney(p.amount, "TWD")}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--ft-text-muted)",
                        marginTop: "0.25rem",
                      }}
                    >
                      {t("billHistory.paidOn", {
                        source: fName,
                        date: dateStr,
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(t("billHistory.confirmDelete"))) {
                        onDelete(p.id);
                      }
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--ft-danger)",
                      cursor: "pointer",
                      padding: "0.5rem",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: "0.25rem",
                      transition: "background-color 0.2s",
                    }}
                    aria-label={t("billHistory.deleteAria")}
                    title={t("billHistory.deleteTitle")}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginTop: "1.25rem",
        }}
      >
        <button type="button" className="ft-btn ft-btn-ghost" onClick={onClose}>
          {t("billHistory.close")}
        </button>
      </div>
    </DialogShell>
  );
}
