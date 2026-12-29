import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import type { AuthUser } from "@/shared/auth/authApi";
import {
  isMultiPartyLedger,
  ledgerPartiesFor,
  partyLabel,
  splitPartyIdSet,
} from "@/shared/ledger/ledgerMembership";
import {
  useMergedLedgerCategories,
  useMergedLedgerMembers,
  useMergedLedgerParticipants,
  useMergedSharedLedgers,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { ledgerExpenseCostTwd } from "@/shared/model/finance/ledgerSplits";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  LedgerEntryType,
  LedgerExpense,
  LedgerExpenseSource,
  LedgerReceiptMeta,
} from "@/shared/model/finance/types";
import { buildLedgerExpenseSavePayload } from "./buildLedgerExpenseSavePayload";
import {
  draftsFromSplits,
  emptySplitRow,
  type SplitRowDraft,
} from "./LedgerSplitEditor";
import {
  convertForeignToTwd,
  formatTwd,
  todayLocalYmd,
} from "./ledgerExpenseFormHelpers";

export type UseLedgerExpenseFormStateParams = {
  ledgerId: string;
  defaultDate?: string;
  editing?: LedgerExpense | null;
  onSaved?: () => void;
  user?: AuthUser | null;
  readOnly?: boolean;
};

export function useLedgerExpenseFormState({
  ledgerId,
  defaultDate,
  editing = null,
  onSaved,
  user = null,
  readOnly = false,
}: UseLedgerExpenseFormStateParams) {
  const { t } = useTranslation("share");
  const storeLedgerCategories = useFinanceStore(
    useShallow((s) => s.ledgerCategories || []),
  );
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  const { value: ledgerCategories } = useMergedLedgerCategories(
    storeLedgerCategories,
    ledgerId,
    sharedReadsEnabled,
  );
  const storeLedgerMembers = useFinanceStore(
    useShallow((s) => s.ledgerMembers || []),
  );
  const storeLedgerParticipants = useFinanceStore(
    useShallow((s) => s.ledgerParticipants || []),
  );
  const { value: ledgerMembers } = useMergedLedgerMembers(
    storeLedgerMembers,
    ledgerId,
    sharedReadsEnabled,
  );
  const { value: ledgerParticipants } = useMergedLedgerParticipants(
    storeLedgerParticipants,
    ledgerId,
    sharedReadsEnabled,
  );
  const storeLedgers = useFinanceStore(useShallow((s) => s.ledgers || []));
  const { value: sharedLedgers } = useMergedSharedLedgers(
    storeLedgers,
    sharedReadsEnabled,
  );
  const ratesMap = useFinanceStore(useShallow((s) => s.rates.rates));
  const saveLedgerExpense = useFinanceStore((s) => s.saveLedgerExpense);

  const activeCats = useMemo(
    () =>
      ledgerCategories.filter(
        (c) => c.is_deleted !== 1 && c.ledger_id === ledgerId,
      ),
    [ledgerCategories, ledgerId],
  );

  const parties = useMemo(
    () => ledgerPartiesFor(ledgerMembers, ledgerParticipants, ledgerId),
    [ledgerMembers, ledgerParticipants, ledgerId],
  );
  const multi = isMultiPartyLedger(ledgerMembers, ledgerParticipants, ledgerId);

  const isEditing = editing != null;

  const [fields, setFields] = useState<{
    date: string;
    entryType: LedgerEntryType;
    categoryId: string;
    amountTwd: string;
    amountForeign: string;
    foreignCurrency: string;
    feeTwd: string;
    desc: string;
    entrySource: LedgerExpenseSource;
    rateHint: string | null;
    twdFromRate: boolean;
  }>(() => ({
    date: defaultDate || todayLocalYmd(),
    entryType: "expense",
    categoryId: activeCats[0]?.id || "",
    amountTwd: "",
    amountForeign: "",
    foreignCurrency: "JPY",
    feeTwd: "",
    desc: "",
    entrySource: "manual",
    rateHint: null,
    twdFromRate: false,
  }));
  const [payRows, setPayRows] = useState<SplitRowDraft[]>([
    emptySplitRow(user?.id || ""),
  ]);
  const [shareRows, setShareRows] = useState<SplitRowDraft[]>([
    emptySplitRow(user?.id || ""),
  ]);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [receipts, setReceipts] = useState<LedgerReceiptMeta[]>([]);
  const [draftExpenseId, setDraftExpenseId] = useState(
    () => `texp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  );

  const {
    date,
    entryType,
    categoryId,
    amountTwd,
    amountForeign,
    foreignCurrency,
    feeTwd,
    desc,
    entrySource,
    rateHint,
    twdFromRate,
  } = fields;

  const setDate: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setFields((p) => ({
      ...p,
      date: typeof v === "function" ? v(p.date) : v,
    }));
  const setEntryType: React.Dispatch<React.SetStateAction<LedgerEntryType>> = (
    v,
  ) =>
    setFields((p) => ({
      ...p,
      entryType: typeof v === "function" ? v(p.entryType) : v,
    }));
  const setCategoryId: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setFields((p) => ({
      ...p,
      categoryId: typeof v === "function" ? v(p.categoryId) : v,
    }));
  const setAmountTwd: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setFields((p) => ({
      ...p,
      amountTwd: typeof v === "function" ? v(p.amountTwd) : v,
    }));
  const setAmountForeign: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setFields((p) => ({
      ...p,
      amountForeign: typeof v === "function" ? v(p.amountForeign) : v,
    }));
  const setForeignCurrency: React.Dispatch<React.SetStateAction<string>> = (
    v,
  ) =>
    setFields((p) => ({
      ...p,
      foreignCurrency: typeof v === "function" ? v(p.foreignCurrency) : v,
    }));
  const setFeeTwd: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setFields((p) => ({
      ...p,
      feeTwd: typeof v === "function" ? v(p.feeTwd) : v,
    }));
  const setDesc: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setFields((p) => ({
      ...p,
      desc: typeof v === "function" ? v(p.desc) : v,
    }));
  const setEntrySource: React.Dispatch<
    React.SetStateAction<LedgerExpenseSource>
  > = (v) =>
    setFields((p) => ({
      ...p,
      entrySource: typeof v === "function" ? v(p.entrySource) : v,
    }));
  const setRateHint: React.Dispatch<React.SetStateAction<string | null>> = (
    v,
  ) =>
    setFields((p) => ({
      ...p,
      rateHint: typeof v === "function" ? v(p.rateHint) : v,
    }));
  const setTwdFromRate: React.Dispatch<React.SetStateAction<boolean>> = (v) =>
    setFields((p) => ({
      ...p,
      twdFromRate: typeof v === "function" ? v(p.twdFromRate) : v,
    }));

  const expenseId = editing?.id || draftExpenseId;
  const isIncome = entryType === "income";

  const costPreview = useMemo(() => {
    const twd = Number.parseFloat(amountTwd) || 0;
    const fee = isIncome ? 0 : Number.parseFloat(feeTwd) || 0;
    return ledgerExpenseCostTwd({
      entry_type: entryType,
      amount_twd: twd,
      fee_twd: fee,
    });
  }, [amountTwd, feeTwd, entryType, isIncome]);

  useEffect(() => {
    if (editing) {
      const pays = editing.pay_splits?.length
        ? draftsFromSplits(editing.pay_splits)
        : [
            {
              ...emptySplitRow(editing.payer_user_id || user?.id || ""),
              amount: String(
                ledgerExpenseCostTwd({
                  entry_type: editing.entry_type,
                  amount_twd: editing.amount_twd,
                  fee_twd: editing.fee_twd,
                }),
              ),
            },
          ];
      setFields({
        date: editing.date,
        entryType: editing.entry_type === "income" ? "income" : "expense",
        categoryId: editing.category_id,
        amountTwd: String(editing.amount_twd || ""),
        amountForeign: editing.amount_foreign
          ? String(editing.amount_foreign)
          : "",
        foreignCurrency: editing.foreign_currency || "JPY",
        feeTwd: editing.fee_twd ? String(editing.fee_twd) : "",
        desc: editing.description || "",
        entrySource:
          (editing.receipts?.length || 0) > 0
            ? "receipt"
            : editing.source === "voice"
              ? "voice"
              : "manual",
        rateHint: null,
        twdFromRate: false,
      });
      setPayRows(pays);
      setShareRows(
        editing.entry_type === "income"
          ? []
          : editing.cost_shares?.length
            ? draftsFromSplits(editing.cost_shares)
            : pays.map((p) => ({
                ...emptySplitRow(p.user_id),
                amount: p.amount,
              })),
      );
      setReceipts(Array.isArray(editing.receipts) ? [...editing.receipts] : []);
      setSplitError(null);
      return;
    }
    setFields((p) => ({
      ...p,
      ...(defaultDate ? { date: defaultDate } : {}),
      entryType: "expense",
      entrySource: "manual",
      rateHint: null,
      twdFromRate: false,
    }));
    setPayRows([emptySplitRow(user?.id || "")]);
    setShareRows([emptySplitRow(user?.id || "")]);
    setReceipts([]);
    setDraftExpenseId(
      `texp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    );
    setSplitError(null);
  }, [editing, defaultDate, user?.id]);

  useEffect(() => {
    const firstId = activeCats[0]?.id;
    if (!categoryId && firstId) {
      setFields((p) => ({ ...p, categoryId: firstId }));
    }
  }, [categoryId, activeCats]);

  useEffect(() => {
    const foreign = Number.parseFloat(amountForeign);
    if (Number.isNaN(foreign) || foreign === 0) {
      setFields((p) => ({
        ...p,
        ...(twdFromRate ? { amountTwd: "", twdFromRate: false } : {}),
        rateHint: null,
      }));
      return;
    }
    if (amountTwd.trim() !== "" && !twdFromRate) return;

    const twd = convertForeignToTwd(foreign, foreignCurrency, ratesMap);
    if (twd == null) {
      setFields((p) => ({
        ...p,
        rateHint: t("expenseForm.rateMissing", { currency: foreignCurrency }),
      }));
      return;
    }
    const rate = ratesMap[foreignCurrency];
    setFields((p) => ({
      ...p,
      amountTwd: formatTwd(twd),
      twdFromRate: true,
      rateHint: rate
        ? t("expenseForm.rateConverted", { rate, currency: foreignCurrency })
        : t("expenseForm.rateConvertedShort"),
    }));
  }, [amountForeign, amountTwd, foreignCurrency, ratesMap, twdFromRate, t]);

  const clearAmounts = () => {
    setAmountTwd("");
    setAmountForeign("");
    setFeeTwd("");
    setDesc("");
    setPayRows([emptySplitRow(user?.id || "")]);
    setShareRows([emptySplitRow(user?.id || "")]);
    setEntrySource("manual");
    setReceipts([]);
    setDraftExpenseId(
      `texp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    );
    setRateHint(null);
    setTwdFromRate(false);
    setSplitError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;

    const memberIds = splitPartyIdSet(
      ledgerMembers,
      ledgerParticipants,
      ledgerId,
    );
    const result = buildLedgerExpenseSavePayload({
      ledgerId,
      categoryId,
      date,
      entryType,
      amountTwd,
      amountForeign,
      foreignCurrency,
      feeTwd,
      desc,
      payRows,
      shareRows,
      ratesMap,
      multi,
      memberIds,
      userId: user?.id,
      partyLabelFor: (id) => partyLabel(parties, id),
      editing,
      draftExpenseId,
      receipts,
      entrySource,
      isEditing,
    });

    if (!result.ok) {
      if (result.message) setSplitError(result.message);
      return;
    }
    if (result.appliedTwdDisplay) {
      setAmountTwd(result.appliedTwdDisplay);
    }
    setSplitError(null);
    const ledgerSeed = sharedLedgers.find((l) => l.id === ledgerId) ?? null;
    saveLedgerExpense(result.expense, ledgerSeed);
    clearAmounts();
    setFlash(true);
    window.setTimeout(() => setFlash(false), 900);
    onSaved?.();
  };

  const catName =
    activeCats.find((c) => c.id === categoryId)?.name || categoryId || "—";

  const pickExpense = () => {
    setEntryType("expense");
    if (!shareRows.length) {
      setShareRows(
        payRows.length
          ? payRows.map((r) => ({
              ...emptySplitRow(r.user_id),
              amount: r.amount,
            }))
          : [emptySplitRow(user?.id || "")],
      );
    }
  };

  const pickIncome = () => {
    setEntryType("income");
    setFeeTwd("");
    setShareRows([]);
  };

  const onTwdChange = (v: string) => {
    setAmountTwd(v);
    setTwdFromRate(false);
    setRateHint(null);
  };

  const copyShareFromPay = () => {
    setShareRows(
      payRows.map((r) => ({
        ...emptySplitRow(r.user_id),
        amount: r.amount,
      })),
    );
  };

  return {
    activeCats,
    parties,
    multi,
    isEditing,
    isIncome,
    expenseId,
    date,
    setDate,
    entryType,
    categoryId,
    setCategoryId,
    amountTwd,
    amountForeign,
    setAmountForeign,
    foreignCurrency,
    setForeignCurrency,
    feeTwd,
    setFeeTwd,
    desc,
    setDesc,
    payRows,
    setPayRows,
    shareRows,
    setShareRows,
    splitError,
    flash,
    entrySource,
    setEntrySource,
    rateHint,
    receipts,
    setReceipts,
    costPreview,
    catName,
    handleSubmit,
    pickExpense,
    pickIncome,
    onTwdChange,
    copyShareFromPay,
    saveLedgerExpense,
  };
}
