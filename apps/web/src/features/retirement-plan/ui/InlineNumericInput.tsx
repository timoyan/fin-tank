import { useEffect, useState } from "react";
import { retirementFieldLabelStyle } from "./retirementUiStyles";

export interface InlineNumericInputProps {
  label: string;
  value: number | null;
  min?: number;
  max?: number;
  step?: string;
  placeholder?: string;
  nullable?: boolean;
  round?: boolean;
  onCommit: (next: number | null) => void;
}

function formatInputValue(v: number | null): string {
  return v === null || !Number.isFinite(v) ? "" : String(v);
}

/**
 * Controlled numeric input with local focus draft so users can freely type
 * multi-digit numbers, decimals (e.g. "3."), or clear optional fields without
 * mid-keystroke clamping, committing valid numbers live and clamping on blur.
 */
export function InlineNumericInput({
  label,
  value,
  min,
  max,
  step = "1",
  placeholder,
  nullable = false,
  round = false,
  onCommit,
}: InlineNumericInputProps) {
  const [text, setText] = useState(() => formatInputValue(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(formatInputValue(value));
    }
  }, [value, focused]);

  return (
    <label style={retirementFieldLabelStyle}>
      <span style={{ whiteSpace: "pre-line" }}>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        className="ark-input"
        value={text}
        onFocus={() => setFocused(true)}
        onChange={(e) => {
          const nextText = e.target.value;
          setText(nextText);
          if (nextText.trim() === "") {
            if (nullable) onCommit(null);
            return;
          }
          const parsed = Number(nextText);
          if (
            Number.isFinite(parsed) &&
            (min === undefined || parsed >= min) &&
            (max === undefined || parsed <= max)
          ) {
            onCommit(round ? Math.round(parsed) : parsed);
          }
        }}
        onBlur={() => {
          setFocused(false);
          if (text.trim() === "") {
            if (nullable) {
              setText("");
              onCommit(null);
            } else {
              setText(formatInputValue(value));
            }
            return;
          }
          const parsed = Number(text);
          if (!Number.isFinite(parsed)) {
            setText(formatInputValue(value));
            return;
          }
          let clamped = parsed;
          if (min !== undefined) clamped = Math.max(min, clamped);
          if (max !== undefined) clamped = Math.min(max, clamped);
          if (round) clamped = Math.round(clamped);
          setText(String(clamped));
          onCommit(clamped);
        }}
      />
    </label>
  );
}
