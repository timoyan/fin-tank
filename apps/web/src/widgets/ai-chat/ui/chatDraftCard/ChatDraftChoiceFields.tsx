import { QueryClientContext } from "@tanstack/react-query";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import AppSelect from "@/shared/ui/AppSelect";
import type { ChatDraftCardModel } from "../chatHelpers";
import {
  ChatDraftPersonalCategoryField,
  ChatDraftPersonalTankField,
  FlatChoiceFallback,
  isPersonalCategoryChoice,
  isPersonalTankChoice,
} from "./ChatDraftGroupedSelects";
import {
  CHOICE_NAME_KEY,
  choiceIdKey,
  choiceLabelsForKind,
  type DraftChoiceOption,
  getCashFlowOptions,
} from "./helpers";

interface ChatDraftChoiceFieldsProps {
  draft: ChatDraftCardModel;
  choiceOptions: Record<string, DraftChoiceOption[]>;
  disabled: boolean;
  onPatch: (fields: Record<string, unknown>) => Promise<void>;
}

export function ChatDraftChoiceFields({
  draft,
  choiceOptions,
  disabled,
  onPatch,
}: ChatDraftChoiceFieldsProps) {
  const { t } = useTranslation("chat");
  const hasQueryClient = Boolean(useContext(QueryClientContext));
  const kindChoices = choiceLabelsForKind(draft.kind);
  const extraMissing = draft.missing.filter(
    (label) => !kindChoices.includes(label),
  );
  const cashFlowOptions = getCashFlowOptions(t);

  return (
    <>
      {draft.kind === "personal_cash" ? (
        <div style={{ marginTop: "var(--ft-space-3)" }}>
          <AppSelect
            aria-label={t("draft.cashFlowAria")}
            value={draft.fields.cash_flow === "income" ? "income" : "expense"}
            options={cashFlowOptions}
            disabled={disabled}
            onChange={(value) => {
              if (value && value !== draft.fields.cash_flow) {
                void onPatch({ cash_flow: value });
              }
            }}
          />
        </div>
      ) : null}
      {kindChoices.map((label) => {
        const options = choiceOptions[label] || [];
        const fieldLabel = t(`draft.missing.${label}`, {
          defaultValue: label,
        });
        const missing = draft.missing.includes(label);
        const idKey = choiceIdKey(draft.kind, label);
        const nameKey = CHOICE_NAME_KEY[label] || `${label}_name`;
        if (hasQueryClient && isPersonalCategoryChoice(draft.kind, label)) {
          return (
            <ChatDraftPersonalCategoryField
              key={label}
              draft={draft}
              label={label}
              idKey={idKey}
              nameKey={nameKey}
              fieldLabel={fieldLabel}
              options={options}
              missing={missing}
              disabled={disabled}
              onPatch={onPatch}
            />
          );
        }
        if (hasQueryClient && isPersonalTankChoice(label)) {
          return (
            <ChatDraftPersonalTankField
              key={label}
              draft={draft}
              label={label}
              idKey={idKey}
              nameKey={nameKey}
              fieldLabel={fieldLabel}
              options={options}
              missing={missing}
              disabled={disabled}
              onPatch={onPatch}
            />
          );
        }
        return (
          <FlatChoiceFallback
            key={label}
            draft={draft}
            label={label}
            idKey={idKey}
            nameKey={nameKey}
            fieldLabel={fieldLabel}
            options={options}
            missing={missing}
            disabled={disabled}
            onPatch={onPatch}
          />
        );
      })}
      {extraMissing.map((label) => {
        const options = choiceOptions[label] || [];
        const fieldLabel = t(`draft.missing.${label}`, {
          defaultValue: label,
        });
        if (options.length === 0) {
          return (
            <p key={label} role="alert" className="ft-text-danger">
              {t("draft.missingField", { field: fieldLabel })}
            </p>
          );
        }
        return (
          <div key={label} style={{ marginTop: "var(--ft-space-3)" }}>
            <AppSelect
              aria-label={t("draft.selectField", { field: fieldLabel })}
              value=""
              placeholder={t("draft.selectField", { field: fieldLabel })}
              disabled={disabled}
              options={options}
              onChange={(id) => {
                const picked = (draft.choices[label] || []).find(
                  (row) => row.id === id,
                );
                void onPatch({
                  [choiceIdKey(draft.kind, label)]: id,
                  [CHOICE_NAME_KEY[label] || `${label}_name`]: picked?.name,
                });
              }}
            />
          </div>
        );
      })}
    </>
  );
}
