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
import { newId } from "@/shared/lib/newId";
import { useMergedFundingLocations } from "@/shared/lib/usePersonalCatalogQuery";
import { useCatalogSessionEnabled } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import AppSelect from "@/shared/ui/AppSelect";
import { type ActiveFormSlot, confirmDiscardUnsaved } from "./formDiscard";
import { RowOverflowMenu } from "./RowOverflowMenu";

const CURRENCY_OPTIONS = [
  { value: "TWD", label: "TWD" },
  { value: "USD", label: "USD" },
];

export type OtherFundingPanelProps = {
  ref?: Ref<OtherFundingPanelHandle>;
  activeFormSlot: ActiveFormSlot;
  requestFormSlot: (slot: ActiveFormSlot) => boolean;
  clearFormSlot: () => void;
  registerDirtyChecker: (slot: "other", fn: () => boolean) => void;
};

export type OtherFundingPanelHandle = {
  openCreate: () => void;
};

export function OtherFundingPanel({
  ref,
  activeFormSlot,
  requestFormSlot,
  clearFormSlot,
  registerDirtyChecker,
}: OtherFundingPanelProps) {
  const { t } = useTranslation("tanks");
  const storeFundingLocations = useFinanceStore(
    useShallow((s) => s.fundingLocations || []),
  );
  const catalogEnabled = useCatalogSessionEnabled();
  const { value: fundingLocations, error: loadError } =
    useMergedFundingLocations(storeFundingLocations, catalogEnabled);
  const saveFundingLocation = useFinanceStore((s) => s.saveFundingLocation);
  const deleteFundingLocation = useFinanceStore((s) => s.deleteFundingLocation);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingKind, setEditingKind] = useState<"cash" | "other" | null>(null);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("TWD");
  const [canPay, setCanPay] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const baselineRef = useRef("");

  const others = fundingLocations.filter(
    (l) => l.is_deleted !== 1 && (l.kind === "cash" || l.kind === "other"),
  );

  const showForm = activeFormSlot === "other";

  const serialize = () =>
    JSON.stringify({ editingId, editingKind, name, currency, canPay });

  const resetForm = () => {
    setEditingId(null);
    setEditingKind(null);
    setName("");
    setCurrency("TWD");
    setCanPay(true);
  };

  useEffect(() => {
    registerDirtyChecker("other", () => {
      if (activeFormSlot !== "other") return false;
      return serialize() !== baselineRef.current;
    });
  });

  useEffect(() => {
    if (activeFormSlot === "other") return;
    setEditingId(null);
    setEditingKind(null);
    setName("");
    setCurrency("TWD");
    setCanPay(true);
    setError(null);
  }, [activeFormSlot]);

  const openCreate = () => {
    if (!requestFormSlot("other")) return;
    resetForm();
    setError(null);
    baselineRef.current = JSON.stringify({
      editingId: null,
      editingKind: null,
      name: "",
      currency: "TWD",
      canPay: true,
    });
  };

  useImperativeHandle(ref, () => ({ openCreate }));

  const startEdit = (id: string) => {
    const loc = fundingLocations.find((l) => l.id === id);
    if (!loc) return;
    if (!requestFormSlot("other")) return;
    const kind = loc.kind === "cash" ? ("cash" as const) : ("other" as const);
    const nextName = loc.name;
    const nextCurrency = loc.currency || "TWD";
    const nextCanPay = loc.can_pay === 1;
    setEditingId(id);
    setEditingKind(kind);
    setName(nextName);
    setCurrency(nextCurrency);
    setCanPay(nextCanPay);
    setError(null);
    baselineRef.current = JSON.stringify({
      editingId: id,
      editingKind: kind,
      name: nextName,
      currency: nextCurrency,
      canPay: nextCanPay,
    });
  };

  const cancelForm = () => {
    if (serialize() !== baselineRef.current && !confirmDiscardUnsaved()) {
      return;
    }
    resetForm();
    setError(null);
    clearFormSlot();
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const existing = editingId
      ? fundingLocations.find((l) => l.id === editingId)
      : undefined;
    const kind =
      editingId && existing?.kind === "cash" ? ("cash" as const) : "other";
    const err = saveFundingLocation({
      id: editingId || newId("other"),
      name:
        kind === "cash"
          ? name.trim() || t("funding.otherCashDefaultName")
          : name.trim(),
      kind,
      bank_id: null,
      currency,
      balance: existing?.balance ?? 0,
      can_pay: kind === "cash" ? 1 : canPay ? 1 : 0,
      is_deleted: 0,
    });
    if (err) {
      setError(err);
      return;
    }
    resetForm();
    clearFormSlot();
  };

  const isEditingCash = editingKind === "cash";

  return (
    <section
      className="funding-section funding-section--other"
      aria-label={t("funding.otherSectionAria")}
    >
      <div className="funding-section-forms">
        {(error || loadError) && (
          <p
            className="ft-text-danger"
            style={{ margin: 0, fontSize: "0.85rem" }}
          >
            {error || loadError}
          </p>
        )}
        {showForm && (
          <form
            onSubmit={onSubmit}
            className="ft-inline-form-panel"
            data-testid="funding-form-other"
          >
            <strong style={{ fontSize: "0.9rem" }}>
              {editingId
                ? isEditingCash
                  ? t("funding.otherEditCash")
                  : t("funding.otherEditCustom")
                : t("funding.otherCreate")}
            </strong>
            <input
              className="ark-input"
              placeholder={
                isEditingCash
                  ? t("funding.otherCashNamePlaceholder")
                  : t("funding.otherNamePlaceholder")
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              required={!isEditingCash}
              aria-label={
                isEditingCash
                  ? t("funding.otherCashNameAria")
                  : t("funding.otherNameAria")
              }
            />
            <AppSelect
              value={currency}
              onChange={setCurrency}
              aria-label={t("funding.otherCurrencyAria")}
              options={CURRENCY_OPTIONS}
            />
            {!isEditingCash && (
              <label className="ft-text-dim" style={{ fontSize: "0.85rem" }}>
                <input
                  type="checkbox"
                  checked={canPay}
                  onChange={(e) => setCanPay(e.target.checked)}
                />{" "}
                {t("funding.otherCanPay")}
              </label>
            )}
            <div className="funding-form-actions">
              <button type="submit" className="settings-toolbar-btn primary">
                {editingId ? t("funding.save") : t("funding.add")}
              </button>
              <button
                type="button"
                className="settings-toolbar-btn cancel"
                onClick={cancelForm}
              >
                {t("funding.cancel")}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="funding-section-list" data-testid="funding-other-list">
        <div className="funding-section-list-scroll">
          {others.length === 0 ? (
            <p
              style={{
                margin: 0,
                color: "var(--ft-text-faint)",
                fontSize: "0.85rem",
              }}
            >
              {t("funding.otherEmpty")}
            </p>
          ) : (
            <ul className="funding-card-list">
              {others.map((o) => (
                <li key={o.id} className="funding-card">
                  <div className="funding-row-head">
                    <div className="funding-row-label">
                      <strong>{o.name}</strong>
                      <span
                        style={{
                          color: "var(--ft-text-muted)",
                          marginLeft: 8,
                          fontSize: "0.8rem",
                        }}
                      >
                        {o.kind === "cash"
                          ? t("funding.otherKindCash")
                          : t("funding.otherKindOther")}{" "}
                        · {o.currency}
                        {o.kind === "other"
                          ? o.can_pay
                            ? t("funding.otherPayable")
                            : t("funding.otherNotPayable")
                          : ""}
                      </span>
                    </div>
                    <div className="settings-row-actions funding-row-actions">
                      <button
                        type="button"
                        className="settings-toolbar-btn"
                        onClick={() => startEdit(o.id)}
                      >
                        {t("funding.edit")}
                      </button>
                      <RowOverflowMenu
                        aria-label={t("funding.moreActions", { name: o.name })}
                        items={[
                          {
                            label: t("funding.disable"),
                            onSelect: () => deleteFundingLocation(o.id, o),
                          },
                        ]}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
