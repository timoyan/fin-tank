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
        嗨！可以用口語問收支、水箱、投資、配息、貸款或退休，也可以說「午餐
        120」先出草稿再確認入帳：
      </p>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "var(--ft-space-2)",
          minWidth: 0,
        }}
      >
        {QUICK_CHAT_PROMPTS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className="ft-btn ft-btn--ghost"
            disabled={disabled}
            onClick={() => onSelect(chip.prompt)}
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
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );
}
