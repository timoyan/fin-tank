import { useTranslation } from "react-i18next";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";
import { getCapitalKindOptions } from "./helpers";

interface DateInputProps {
  draftId: string;
  value: string;
  disabled: boolean;
  onChange: (next: string) => void;
}

export function ChatDraftDateInput({
  draftId,
  value,
  disabled,
  onChange,
}: DateInputProps) {
  const { t } = useTranslation("chat");
  return (
    <label
      className="ft-text-muted"
      htmlFor={`chat-draft-date-${draftId}`}
      style={{ display: "block", marginTop: "var(--ft-space-3)" }}
    >
      {t("draft.dateLabel")}
      <DateField
        id={`chat-draft-date-${draftId}`}
        aria-label={t("draft.dateAria")}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
    </label>
  );
}

interface TextInputProps {
  label: string;
  ariaLabel: string;
  value: string;
  disabled: boolean;
  minHeight: string;
  maxLength?: number;
  onFocus: () => void;
  onChange: (value: string) => void;
  onBlur: (value: string) => void;
}

export function ChatDraftTextInput({
  label,
  ariaLabel,
  value,
  disabled,
  minHeight,
  maxLength,
  onFocus,
  onChange,
  onBlur,
}: TextInputProps) {
  return (
    <label
      className="ft-text-muted"
      style={{ display: "block", marginTop: "var(--ft-space-3)" }}
    >
      {label}
      <input
        className="ark-input"
        aria-label={ariaLabel}
        maxLength={maxLength}
        value={value}
        disabled={disabled}
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => onBlur(event.target.value)}
        style={{ width: "100%", minHeight }}
      />
    </label>
  );
}

interface CapitalKindSelectProps {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

export function ChatDraftCapitalKindSelect({
  value,
  disabled,
  onChange,
}: CapitalKindSelectProps) {
  const { t } = useTranslation("chat");
  return (
    <div style={{ marginTop: "var(--ft-space-3)" }}>
      <AppSelect
        aria-label={t("draft.capitalKindAria")}
        value={value}
        options={getCapitalKindOptions(t)}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}

interface ChatDraftActionsProps {
  busy: boolean;
  patching: boolean;
  expired: boolean;
  missingCount: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ChatDraftActions({
  busy,
  patching,
  expired,
  missingCount,
  onConfirm,
  onCancel,
}: ChatDraftActionsProps) {
  const { t } = useTranslation("chat");
  return (
    <div
      style={{
        display: "flex",
        gap: "var(--ft-space-3)",
        marginTop: "var(--ft-space-3)",
      }}
    >
      <button
        type="button"
        className="ft-btn"
        disabled={busy || patching || expired || missingCount > 0}
        onClick={onConfirm}
        style={{
          minHeight: "var(--ft-touch-min)",
          minWidth: "var(--ft-touch-min)",
        }}
      >
        {busy
          ? t("draft.confirming")
          : patching
            ? t("draft.syncing")
            : t("draft.confirm")}
      </button>
      <button
        type="button"
        className="ft-btn ft-btn--ghost"
        disabled={busy}
        onClick={onCancel}
        style={{
          minHeight: "var(--ft-touch-min)",
          minWidth: "var(--ft-touch-min)",
        }}
      >
        {expired ? t("draft.close") : t("draft.cancel")}
      </button>
    </div>
  );
}
