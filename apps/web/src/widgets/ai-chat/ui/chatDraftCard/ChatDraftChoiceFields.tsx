import { useTranslation } from "react-i18next";
import AppSelect from "@/shared/ui/AppSelect";
import type { ChatDraftCardModel } from "../chatHelpers";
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
        if (options.length === 0) {
          if (!missing) return null;
          return (
            <p key={label} role="alert" className="ft-text-danger">
              {t("draft.missingField", { field: fieldLabel })}
            </p>
          );
        }
        const idKey = choiceIdKey(draft.kind, label);
        const nameKey = CHOICE_NAME_KEY[label] || `${label}_name`;
        return (
          <div key={label} style={{ marginTop: "var(--ft-space-3)" }}>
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
