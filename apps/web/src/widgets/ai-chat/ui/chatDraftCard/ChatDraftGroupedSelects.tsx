import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { buildFundingSelectGroups, formatFundingLabel } from "@/entities/bank";
import { PersonalCategorySelect } from "@/entities/category";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import {
  useMergedBanks,
  useMergedCategoryCatalog,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useFinanceStore } from "@/shared/model/finance/store";
import AppSelect from "@/shared/ui/AppSelect";
import type { ChatDraftCardModel } from "../chatHelpers";
import type { DraftChoiceOption } from "./helpers";

const EMPTY_CHOICES: ReadonlyArray<{ id: string; name: string }> = [];

export function isPersonalCategoryChoice(kind: string, label: string): boolean {
  return (
    (kind === "personal_cash" && label === "category") ||
    (kind === "personal_invest_sell" && label === "realized_category")
  );
}

export function isPersonalTankChoice(label: string): boolean {
  return label === "tank" || label === "source" || label === "dest";
}

interface GroupedChoiceFieldProps {
  draft: ChatDraftCardModel;
  label: string;
  idKey: string;
  nameKey: string;
  fieldLabel: string;
  options: DraftChoiceOption[];
  missing: boolean;
  disabled: boolean;
  onPatch: (fields: Record<string, unknown>) => Promise<void>;
}

export function FlatChoiceFallback({
  draft,
  label,
  idKey,
  nameKey,
  fieldLabel,
  options,
  missing,
  disabled,
  onPatch,
}: GroupedChoiceFieldProps) {
  const { t } = useTranslation("chat");
  if (options.length === 0) {
    if (!missing) return null;
    return (
      <p role="alert" className="ft-text-danger">
        {t("draft.missingField", { field: fieldLabel })}
      </p>
    );
  }
  return (
    <div style={{ marginTop: "var(--ft-space-3)" }}>
      <AppSelect
        aria-label={fieldLabel}
        value={String(draft.fields[idKey] || "")}
        placeholder={t("draft.selectField", { field: fieldLabel })}
        disabled={disabled}
        options={options}
        onChange={(id) => {
          const picked = (draft.choices[label] || []).find(
            (row) => row.id === id,
          );
          void onPatch({
            [idKey]: id,
            [nameKey]: picked?.name,
          });
        }}
      />
    </div>
  );
}

export function ChatDraftPersonalCategoryField(props: GroupedChoiceFieldProps) {
  const { draft, label, idKey, nameKey, fieldLabel, disabled, onPatch } = props;
  const { t } = useTranslation("chat");
  const { categories: storeCategories, groups: storeGroups } = useFinanceStore(
    useShallow((s) => ({
      categories: s.categories || [],
      groups: s.groups || [],
    })),
  );
  const catalogEnabled = usePersonalReadsEnabled();
  const {
    value: { categories, groups },
  } = useMergedCategoryCatalog(storeGroups, storeCategories, catalogEnabled);

  const cashFlow = draft.fields.cash_flow === "income" ? "income" : "expense";
  const activeCategories = useMemo(
    () => categories.filter((c) => c.is_deleted !== 1),
    [categories],
  );
  const matchingCategories = useMemo(
    () =>
      draft.kind === "personal_cash"
        ? activeCategories.filter((c) => c.type === cashFlow)
        : activeCategories,
    [activeCategories, draft.kind, cashFlow],
  );
  const allowedCategoryIds = useMemo(
    () =>
      draft.kind === "personal_cash"
        ? matchingCategories.map((c) => c.id)
        : undefined,
    [draft.kind, matchingCategories],
  );

  if (matchingCategories.length === 0) {
    return <FlatChoiceFallback {...props} />;
  }

  return (
    <div style={{ marginTop: "var(--ft-space-3)" }}>
      <PersonalCategorySelect
        mode="payment"
        aria-label={fieldLabel}
        value={String(draft.fields[idKey] || "")}
        placeholder={t("draft.selectField", { field: fieldLabel })}
        disabled={disabled}
        allowedCategoryIds={allowedCategoryIds}
        onChange={(id) => {
          const picked = (draft.choices[label] || []).find(
            (row) => row.id === id,
          );
          let resolvedName = picked?.name;
          if (!resolvedName) {
            const cat = activeCategories.find((c) => c.id === id);
            if (cat) {
              const group = groups.find(
                (g) => g.is_deleted !== 1 && g.id === cat.group_id,
              );
              const groupName = group?.name?.trim();
              resolvedName = groupName
                ? `${groupName} · ${cat.name}`
                : cat.name;
            }
          }
          void onPatch({
            [idKey]: id,
            [nameKey]: resolvedName,
          });
        }}
      />
    </div>
  );
}

export function ChatDraftPersonalTankField(props: GroupedChoiceFieldProps) {
  const { draft, label, idKey, nameKey, fieldLabel, disabled, onPatch } = props;
  const { t, i18n } = useTranslation("chat");
  const { banks: storeBanks, fundingLocations: storeFundingLocations } =
    useFinanceStore(
      useShallow((s) => ({
        banks: s.banks || [],
        fundingLocations: s.fundingLocations || [],
      })),
    );
  const catalogEnabled = usePersonalReadsEnabled();
  const { value: banks } = useMergedBanks(storeBanks, catalogEnabled);
  const { value: fundingLocations } = useMergedFundingLocations(
    storeFundingLocations,
    catalogEnabled,
  );

  const selectedId = String(draft.fields[idKey] || "");
  const choiceRows = draft.choices[label] ?? EMPTY_CHOICES;

  const matchingLocs = useMemo(() => {
    if (choiceRows.length === 0) return [];
    const allow = new Set(choiceRows.map((row) => row.id));
    if (selectedId) allow.add(selectedId);
    return fundingLocations.filter(
      (loc) => loc.is_deleted !== 1 && allow.has(loc.id),
    );
  }, [choiceRows, fundingLocations, selectedId]);

  const hasAllChoices = useMemo(() => {
    if (choiceRows.length === 0) return false;
    const matchedIds = new Set(matchingLocs.map((loc) => loc.id));
    return choiceRows.every((row) => matchedIds.has(row.id));
  }, [choiceRows, matchingLocs]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-compute labels on live locale switch
  const tankGroups = useMemo(
    () => (hasAllChoices ? buildFundingSelectGroups(matchingLocs, banks) : []),
    [hasAllChoices, matchingLocs, banks, i18n.language],
  );

  if (tankGroups.length === 0) {
    return <FlatChoiceFallback {...props} />;
  }

  return (
    <div style={{ marginTop: "var(--ft-space-3)" }}>
      <AppSelect
        aria-label={fieldLabel}
        value={selectedId}
        placeholder={t("draft.selectField", { field: fieldLabel })}
        disabled={disabled}
        groups={tankGroups}
        onChange={(id) => {
          const picked = choiceRows.find((row) => row.id === id);
          let resolvedName = picked?.name;
          if (!resolvedName) {
            const loc = matchingLocs.find((l) => l.id === id);
            if (loc) resolvedName = formatFundingLabel(loc, banks);
          }
          void onPatch({
            [idKey]: id,
            [nameKey]: resolvedName,
          });
        }}
      />
    </div>
  );
}
