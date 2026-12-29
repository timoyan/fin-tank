import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  useMergedFundingLocations,
  useMergedTankTypes,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useCatalogSessionEnabled } from "@/shared/model/appContext";
import { getTanksWithBalances } from "@/shared/model/finance/projections";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  countTanksUsingType,
  getTankTypeDisplayName,
  mergeTankTypesWithDefaults,
} from "@/shared/model/finance/tankTypes";
import type {
  SystemState,
  TankTypeDefinition,
} from "@/shared/model/finance/types";
import { TankTypeForm } from "./TankTypeForm";

export default function TankTypeManager({
  flush = false,
}: {
  flush?: boolean;
}) {
  const { t } = useTranslation("tanks");
  const {
    storeTankTypes,
    storeFundingLocations,
    transactions,
    rates,
    bankBillPayments,
    addTankType,
    updateTankType,
    deleteTankType,
  } = useFinanceStore(
    useShallow((s) => ({
      storeTankTypes: s.tankTypes || [],
      storeFundingLocations: s.fundingLocations || [],
      transactions: s.transactions,
      rates: s.rates,
      bankBillPayments: s.bankBillPayments || [],
      addTankType: s.addTankType,
      updateTankType: s.updateTankType,
      deleteTankType: s.deleteTankType,
    })),
  );

  const catalogEnabled = useCatalogSessionEnabled();
  const { value: mergedTankTypes, error: tankTypesError } = useMergedTankTypes(
    storeTankTypes,
    catalogEnabled,
  );
  const { value: fundingLocations } = useMergedFundingLocations(
    storeFundingLocations,
    catalogEnabled,
  );

  const tankTypes = useMemo(
    () => mergeTankTypesWithDefaults(mergedTankTypes),
    [mergedTankTypes],
  );

  const fundingSlice = useMemo(
    () => ({
      fundingLocations,
      transactions,
      rates,
      bankBillPayments,
    }),
    [fundingLocations, transactions, rates, bankBillPayments],
  );

  const tanks = useMemo(
    () => getTanksWithBalances(fundingSlice as SystemState),
    [fundingSlice],
  );

  const activeTypes = tankTypes.filter((t) => t.is_deleted !== 1);

  const [showAdd, setShowAdd] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const startEdit = (d: TankTypeDefinition) => {
    setEditingId(d.id);
    setEditError(null);
  };

  const handleAddSubmit = (
    data: Omit<TankTypeDefinition, "updated_at" | "is_deleted">,
  ) => {
    setAddError(null);
    const err = addTankType(data);
    if (err) {
      setAddError(err);
      return;
    }
    setShowAdd(false);
  };

  const handleEditSubmit = (
    data: Omit<TankTypeDefinition, "updated_at" | "is_deleted">,
  ) => {
    setEditError(null);
    const err = updateTankType(data.id, data);
    if (err) {
      setEditError(err);
      return;
    }
    setEditingId(null);
  };

  const handleDelete = (d: TankTypeDefinition) => {
    const displayName = getTankTypeDisplayName(d);
    const used = countTanksUsingType(d.id, tanks);
    if (used > 0) {
      setEditError(
        t("tankTypes.inUseError", { count: used, name: displayName }),
      );
      return;
    }
    if (!confirm(t("tankTypes.confirmDelete", { name: displayName }))) return;
    const err = deleteTankType(d.id);
    if (err) setEditError(err);
  };

  return (
    <div
      className={flush ? undefined : "glass-panel-light"}
      style={
        flush
          ? {
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
              flex: 1,
              minHeight: 0,
            }
          : {
              padding: "1rem",
              borderRadius: "8px",
              background: "var(--ft-glass-bg)",
            }
      }
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "8px",
          flexWrap: "wrap",
          marginBottom: "1rem",
        }}
      >
        <div style={{ flex: "1 1 12rem", minWidth: 0 }}>
          <h3
            style={{
              margin: 0,
              fontSize: "0.9rem",
              color: "var(--ft-text-secondary)",
            }}
          >
            {t("tankTypes.title")}
          </h3>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: "0.7rem",
              color: "var(--ft-text-faint)",
            }}
          >
            {t("tankTypes.subtitle")}
          </p>
        </div>
        <button
          type="button"
          className="settings-section-add-btn"
          onClick={() => {
            setShowAdd((v) => !v);
            setAddError(null);
          }}
          style={{
            fontSize: "0.75rem",
            backgroundColor: showAdd
              ? "var(--ft-danger-soft)"
              : "var(--ft-accent-soft)",
            border: `1px solid ${showAdd ? "var(--ft-danger)" : "var(--ft-accent-strong)"}`,
            color: showAdd ? "var(--ft-danger-text)" : "var(--ft-accent)",
            cursor: "pointer",
          }}
        >
          {showAdd ? t("tankTypes.cancelAdd") : t("tankTypes.addBtn")}
        </button>
      </div>

      {(editError || tankTypesError) && (
        <p
          style={{
            margin: "0 0 0.75rem",
            fontSize: "0.75rem",
            color: "var(--ft-danger-text)",
          }}
        >
          {editError || tankTypesError}
        </p>
      )}

      {showAdd && (
        <TankTypeForm
          submitError={addError}
          onSubmit={handleAddSubmit}
          onCancel={() => setShowAdd(false)}
        />
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {activeTypes.map((d) => {
          const used = countTanksUsingType(d.id, tanks);
          const isEditing = editingId === d.id;
          return (
            <div
              key={d.id}
              style={{
                padding: "8px",
                borderRadius: "6px",
                background: "var(--ft-hover-wash)",
                border: "1px solid var(--ft-hover-wash)",
                fontSize: "0.8rem",
                color: "var(--ft-text-dim)",
              }}
            >
              {isEditing ? (
                <TankTypeForm
                  initialData={d}
                  onSubmit={handleEditSubmit}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "8px",
                    flexWrap: "wrap",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontWeight: 500,
                        color: "var(--ft-text-secondary)",
                      }}
                    >
                      {getTankTypeDisplayName(d)}{" "}
                      <span
                        style={{
                          color: "var(--ft-text-faint)",
                          fontWeight: 400,
                        }}
                      >
                        ({d.id})
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: "0.7rem",
                        color: "var(--ft-text-muted)",
                        marginTop: "4px",
                      }}
                    >
                      {d.classification === "asset"
                        ? t("tankTypes.asset")
                        : t("tankTypes.liability")}
                      {d.can_payoff === 1 ? t("tankTypes.canPayoff") : ""}
                      {d.can_use_for_investment === 1
                        ? t("tankTypes.canInvest")
                        : ""}
                      {" · "}
                      {t("tankTypes.usedCount", { count: used })}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "4px" }}>
                    <button
                      type="button"
                      onClick={() => startEdit(d)}
                      aria-label={t("tankTypes.editTitle")}
                      title={t("tankTypes.editTitle")}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--ft-text-muted)",
                        cursor: "pointer",
                      }}
                    >
                      ✏️
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(d)}
                      disabled={used > 0}
                      title={
                        used > 0
                          ? t("tankTypes.inUseTooltip", { count: used })
                          : t("tankTypes.deleteTitle")
                      }
                      style={{
                        background: "none",
                        border: "none",
                        color:
                          used > 0
                            ? "var(--ft-text-faint)"
                            : "var(--ft-danger-text)",
                        cursor: used > 0 ? "not-allowed" : "pointer",
                      }}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
