import { useTranslation } from "react-i18next";
import { QUICK_CHAT_PROMPTS } from "./chatHelpers";

export interface ChatQuickPromptsProps {
  disabled: boolean;
  onSelect: (prompt: string) => void;
}

/** Empty-state starter chips for the chat assistant (`143-chat-ai-enhancements`). */
export function ChatQuickPrompts({
  disabled,
  onSelect,
}: ChatQuickPromptsProps) {
  const { t } = useTranslation("chat");
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--ft-space-3)",
        paddingTop: "var(--ft-space-2)",
        minWidth: 0,
      }}
    >
      <p
        style={{
          margin: 0,
          color: "var(--ft-text-muted)",
          fontSize: "0.875rem",
          lineHeight: 1.5,
        }}
      >
        {t("quickPrompts.intro")}
      </p>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "var(--ft-space-2)",
          minWidth: 0,
        }}
      >
        {QUICK_CHAT_PROMPTS.map((chip) => {
          const label = t(`quickPrompts.items.${chip.id}.label`, {
            defaultValue: chip.label,
          });
          const prompt = t(`quickPrompts.items.${chip.id}.prompt`, {
            defaultValue: chip.prompt,
          });
          return (
            <button
              key={chip.id}
              type="button"
              className="ft-btn ft-btn--ghost"
              disabled={disabled}
              onClick={() => onSelect(prompt)}
              style={{
                minHeight: 36,
                padding: "6px 12px",
                fontSize: "0.8125rem",
                borderRadius: 999,
                border: "1px solid var(--ft-border)",
                background: "var(--ft-wash-subtle)",
                color: "var(--ft-text)",
                maxWidth: "100%",
                whiteSpace: "normal",
                textAlign: "left",
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
