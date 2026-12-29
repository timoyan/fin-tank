import type React from "react";
import {
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { shouldShowBalanceSummary } from "@/entities/bank";
import { newId } from "@/shared/lib/newId";
import {
  useMergedBanks,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useCatalogSessionEnabled } from "@/shared/model/appContext";
import { validateCreditCardLast4Input } from "@/shared/model/finance/fundingKinds";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { FundingKind } from "@/shared/model/finance/types";
import { BankChildFundingForm } from "./BankChildFundingForm";
import { BankInstitutionForm } from "./BankInstitutionForm";
import { type ActiveFormSlot, confirmDiscardUnsaved } from "./formDiscard";
import { RowOverflowMenu } from "./RowOverflowMenu";

export type BanksPanelProps = {
  ref?: Ref<BanksPanelHandle>;
  activeFormSlot: ActiveFormSlot;
  requestFormSlot: (slot: ActiveFormSlot) => boolean;
  clearFormSlot: () => void;
  registerDirtyChecker: (slot: "bank" | "child", fn: () => boolean) => void;
};

export type BanksPanelHandle = {
  openCreateBank: () => void;
  openCreateChild: () => void;
};

type BankFormState = {
  editingBankId: string | null;
  bankName: string;
  statementDay: string;
};

const INITIAL_BANK_FORM: BankFormState = {
  editingBankId: null,
  bankName: "",
  statementDay: "",
};

type ChildFormState = {
  editingChildId: string | null;
  childBankId: string;
  childKind: FundingKind;
  childName: string;
  childCurrency: string;
  childLast4: string;
};

const INITIAL_CHILD_FORM: ChildFormState = {
  editingChildId: null,
  childBankId: "",
  childKind: "bank_account",
  childName: "",
  childCurrency: "TWD",
  childLast4: "",
};

export function BanksPanel({
  ref,
  activeFormSlot,
  requestFormSlot,
  clearFormSlot,
  registerDirtyChecker,
}: BanksPanelProps) {
  const { t } = useTranslation("tanks");
  const { storeBanks, storeFundingLocations } = useFinanceStore(
    useShallow((s) => ({
      storeBanks: s.banks || [],
      storeFundingLocations: s.fundingLocations || [],
    })),
  );
  const catalogEnabled = useCatalogSessionEnabled();
  const { value: banks, error: banksError } = useMergedBanks(
    storeBanks,
    catalogEnabled,
  );
  const { value: fundingLocations, error: fundingError } =
    useMergedFundingLocations(storeFundingLocations, catalogEnabled);
  const loadError = banksError ?? fundingError;
  const saveBank = useFinanceStore((s) => s.saveBank);
  const deleteBank = useFinanceStore((s) => s.deleteBank);
  const saveFundingLocation = useFinanceStore((s) => s.saveFundingLocation);
  const deleteFundingLocation = useFinanceStore((s) => s.deleteFundingLocation);

  const [bankForm, setBankForm] = useState<BankFormState>(INITIAL_BANK_FORM);
  const [childForm, setChildForm] =
    useState<ChildFormState>(INITIAL_CHILD_FORM);
  const [error, setError] = useState<string | null>(null);

  const bankBaselineRef = useRef("");
  const childBaselineRef = useRef("");

  const activeBanks = banks.filter((b) => b.is_deleted !== 1);
  const isEditingChild = childForm.editingChildId != null;
  const showBankForm = activeFormSlot === "bank";
  const showChildForm = activeFormSlot === "child";

  const snapshotBank = () =>
    JSON.stringify({
      bankName: bankForm.bankName,
      statementDay: bankForm.statementDay,
      editingBankId: bankForm.editingBankId,
    });
  const snapshotChild = () =>
    JSON.stringify({
      editingChildId: childForm.editingChildId,
      childBankId: childForm.childBankId,
      childKind: childForm.childKind,
      childName: childForm.childName,
      childCurrency: childForm.childCurrency,
      childLast4: childForm.childLast4,
    });

  const resetBankForm = () => {
    setBankForm(INITIAL_BANK_FORM);
  };

  const resetChildForm = () => {
    setChildForm(INITIAL_CHILD_FORM);
  };

  useEffect(() => {
    registerDirtyChecker("bank", () => {
      if (activeFormSlot !== "bank") return false;
      return snapshotBank() !== bankBaselineRef.current;
    });
    registerDirtyChecker("child", () => {
      if (activeFormSlot !== "child") return false;
      return snapshotChild() !== childBaselineRef.current;
    });
  });

  useEffect(() => {
    if (activeFormSlot === "bank") {
      setChildForm(INITIAL_CHILD_FORM);
    } else if (activeFormSlot === "child") {
      setBankForm(INITIAL_BANK_FORM);
    } else {
      setBankForm(INITIAL_BANK_FORM);
      setChildForm(INITIAL_CHILD_FORM);
      setError(null);
    }
  }, [activeFormSlot]);

  const parseDay = (raw: string): number | null | "invalid" => {
    if (!raw.trim()) return null;
    const day = Number(raw);
    if (!Number.isFinite(day) || day < 1 || day > 31) return "invalid";
    return Math.floor(day);
  };

  const openCreateBank = () => {
    if (!requestFormSlot("bank")) return;
    resetBankForm();
    setError(null);
    bankBaselineRef.current = JSON.stringify({
      bankName: "",
      statementDay: "",
      editingBankId: null,
    });
  };

  const openCreateChild = () => {
    if (activeBanks.length === 0) return;
    if (!requestFormSlot("child")) return;
    resetChildForm();
    setError(null);
    childBaselineRef.current = JSON.stringify({
      editingChildId: null,
      childBankId: "",
      childKind: "bank_account",
      childName: "",
      childCurrency: "TWD",
      childLast4: "",
    });
  };

  useImperativeHandle(ref, () => ({
    openCreateBank,
    openCreateChild,
  }));

  const startEditChild = (id: string) => {
    const loc = fundingLocations.find((l) => l.id === id && l.is_deleted !== 1);
    if (!loc) return;
    if (loc.kind !== "bank_account" && loc.kind !== "credit_card") return;
    if (!requestFormSlot("child")) return;
    resetBankForm();
    const kind = loc.kind;
    const bankId = loc.bank_id || "";
    const name = loc.name;
    const currency = loc.currency || "TWD";
    const last4 = loc.card_last4 || "";
    setChildForm({
      editingChildId: id,
      childBankId: bankId,
      childKind: kind,
      childName: name,
      childCurrency: currency,
      childLast4: last4,
    });
    setError(null);
    childBaselineRef.current = JSON.stringify({
      editingChildId: id,
      childBankId: bankId,
      childKind: kind,
      childName: name,
      childCurrency: currency,
      childLast4: last4,
    });
  };

  const startEditBank = (id: string) => {
    const b = banks.find((x) => x.id === id);
    if (!b) return;
    if (!requestFormSlot("bank")) return;
    resetChildForm();
    const day =
      b.typical_statement_day != null ? String(b.typical_statement_day) : "";
    setBankForm({
      editingBankId: id,
      bankName: b.name,
      statementDay: day,
    });
    setError(null);
    bankBaselineRef.current = JSON.stringify({
      bankName: b.name,
      statementDay: day,
      editingBankId: id,
    });
  };

  const cancelBankForm = () => {
    if (
      snapshotBank() !== bankBaselineRef.current &&
      !confirmDiscardUnsaved()
    ) {
      return;
    }
    resetBankForm();
    setError(null);
    clearFormSlot();
  };

  const cancelChildForm = () => {
    if (
      snapshotChild() !== childBaselineRef.current &&
      !confirmDiscardUnsaved()
    ) {
      return;
    }
    resetChildForm();
    setError(null);
    clearFormSlot();
  };

  const onAddBank = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!bankForm.bankName.trim()) return;
    const day = parseDay(bankForm.statementDay);
    if (day === "invalid") {
      setError(t("funding.errStatementDay"));
      return;
    }
    if (bankForm.editingBankId) {
      const prev = banks.find((b) => b.id === bankForm.editingBankId);
      saveBank({
        id: bankForm.editingBankId,
        name: bankForm.bankName.trim(),
        typical_statement_day: day,
        updated_at: prev?.updated_at,
        is_deleted: 0,
      });
    } else {
      saveBank({
        id: newId("bank"),
        name: bankForm.bankName.trim(),
        typical_statement_day: day,
        is_deleted: 0,
      });
    }
    resetBankForm();
    clearFormSlot();
  };

  const onSubmitChild = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!childForm.childBankId) {
      setError(t("funding.errPickBank"));
      return;
    }
    if (!childForm.childName.trim()) {
      setError(t("funding.errNameRequired"));
      return;
    }

    const existing = childForm.editingChildId
      ? fundingLocations.find(
          (l) => l.id === childForm.editingChildId && l.is_deleted !== 1,
        )
      : undefined;
    if (childForm.editingChildId && !existing) {
      setError(t("funding.errNotFound"));
      resetChildForm();
      clearFormSlot();
      return;
    }

    const kind =
      existing?.kind === "bank_account" || existing?.kind === "credit_card"
        ? existing.kind
        : childForm.childKind;
    const bankId = existing?.bank_id || childForm.childBankId;
    const currency = existing?.currency || childForm.childCurrency;

    if (kind === "credit_card") {
      const last4Err = validateCreditCardLast4Input(childForm.childLast4);
      if (last4Err) {
        setError(last4Err);
        return;
      }
    }

    const digits = childForm.childLast4.replace(/\D/g, "");
    const cardLast4 =
      kind === "credit_card" ? (digits.length === 0 ? null : digits) : null;

    const err = saveFundingLocation({
      id:
        childForm.editingChildId ||
        newId(kind === "credit_card" ? "card" : "acc"),
      name: childForm.childName.trim(),
      kind,
      bank_id: bankId,
      currency,
      balance: existing?.balance ?? 0,
      card_last4: cardLast4,
      can_pay: existing?.can_pay ?? 1,
      is_deleted: 0,
    });
    if (err) {
      setError(err);
      return;
    }
    resetChildForm();
    clearFormSlot();
  };

  const childFormTitle = isEditingChild
    ? childForm.childKind === "credit_card"
      ? t("funding.childFormEditCard")
      : t("funding.childFormEditAccount")
    : t("funding.childFormCreate");

  return (
    <section
      className="funding-section funding-section--banks"
      aria-label={t("funding.banksTitle")}
    >
      <div
        className="funding-section-forms"
        data-testid="funding-accounts-forms"
      >
        {(error || loadError) && (
          <p
            style={{
              color: "var(--ft-danger-text)",
              margin: 0,
              fontSize: "0.85rem",
            }}
          >
            {error || loadError}
          </p>
        )}
        {showBankForm && (
          <BankInstitutionForm
            editingBankId={bankForm.editingBankId}
            bankName={bankForm.bankName}
            statementDay={bankForm.statementDay}
            onNameChange={(bankName) =>
              setBankForm((prev) => ({ ...prev, bankName }))
            }
            onStatementDayChange={(statementDay) =>
              setBankForm((prev) => ({ ...prev, statementDay }))
            }
            onSubmit={onAddBank}
            onCancel={cancelBankForm}
          />
        )}

        {showChildForm && (
          <BankChildFundingForm
            title={childFormTitle}
            childBankId={childForm.childBankId}
            childKind={childForm.childKind}
            childName={childForm.childName}
            childCurrency={childForm.childCurrency}
            childLast4={childForm.childLast4}
            isEditingChild={isEditingChild}
            bankOptions={activeBanks.map((b) => ({
              value: b.id,
              label: b.name,
            }))}
            onBankChange={(childBankId) =>
              setChildForm((prev) => ({ ...prev, childBankId }))
            }
            onKindChange={(childKind) =>
              setChildForm((prev) => ({ ...prev, childKind }))
            }
            onNameChange={(childName) =>
              setChildForm((prev) => ({ ...prev, childName }))
            }
            onCurrencyChange={(childCurrency) =>
              setChildForm((prev) => ({ ...prev, childCurrency }))
            }
            onLast4Change={(childLast4) =>
              setChildForm((prev) => ({ ...prev, childLast4 }))
            }
            onSubmit={onSubmitChild}
            onCancel={cancelChildForm}
          />
        )}
      </div>

      <div className="funding-section-list" data-testid="funding-accounts-list">
        <div className="funding-section-list-scroll">
          {activeBanks.length === 0 ? (
            <p
              style={{
                margin: 0,
                color: "var(--ft-text-faint)",
                fontSize: "0.85rem",
              }}
            >
              {t("funding.noBanks")}
            </p>
          ) : (
            <ul className="funding-card-list">
              {activeBanks.map((b) => {
                const children = fundingLocations.filter(
                  (l) => l.is_deleted !== 1 && l.bank_id === b.id,
                );
                return (
                  <li key={b.id} className="funding-card">
                    <div className="funding-row-head">
                      <div className="funding-row-label">
                        <strong>{b.name}</strong>
                        {b.typical_statement_day != null && (
                          <span
                            style={{
                              color: "var(--ft-text-muted)",
                              marginLeft: 8,
                              fontSize: "0.8rem",
                            }}
                          >
                            {t("funding.statementDayApprox", {
                              day: b.typical_statement_day,
                            })}
                          </span>
                        )}
                      </div>
                      <div className="settings-row-actions funding-row-actions">
                        <button
                          type="button"
                          className="settings-toolbar-btn"
                          onClick={() => startEditBank(b.id)}
                        >
                          {t("funding.edit")}
                        </button>
                        <RowOverflowMenu
                          aria-label={t("funding.moreActions", {
                            name: b.name,
                          })}
                          items={[
                            {
                              label: t("funding.delete"),
                              onSelect: () => {
                                const err = deleteBank(
                                  b.id,
                                  b,
                                  fundingLocations,
                                );
                                if (err) setError(err);
                              },
                            },
                          ]}
                        />
                      </div>
                    </div>
                    <ul className="funding-child-list">
                      {children.map((c) => (
                        <li
                          key={c.id}
                          className="funding-row-head funding-row-head--child"
                        >
                          <span className="funding-row-label">
                            {c.kind === "credit_card"
                              ? t("funding.cardShort")
                              : t("funding.accountShort")}{" "}
                            · {c.name} · {c.currency}
                            {c.card_last4 ? ` · ****${c.card_last4}` : ""}
                            {shouldShowBalanceSummary(c)
                              ? ""
                              : t("funding.paymentOnly")}
                          </span>
                          <span className="settings-row-actions funding-row-actions">
                            <button
                              type="button"
                              className="settings-toolbar-btn"
                              onClick={() => startEditChild(c.id)}
                            >
                              {t("funding.edit")}
                            </button>
                            <RowOverflowMenu
                              aria-label={t("funding.moreActions", {
                                name: c.name,
                              })}
                              items={[
                                {
                                  label: t("funding.disable"),
                                  onSelect: () =>
                                    deleteFundingLocation(c.id, c),
                                },
                              ]}
                            />
                          </span>
                        </li>
                      ))}
                      {children.length === 0 && (
                        <li className="funding-child-empty">
                          {t("funding.noChildren")}
                        </li>
                      )}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
