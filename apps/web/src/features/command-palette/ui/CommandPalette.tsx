import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import type {
  CategoryItem,
  FundingLocation,
  Transaction,
} from "@/shared/model/finance/types";
import { DialogShell } from "@/shared/ui/DialogShell";
import {
  filterCommands,
  PALETTE_COMMANDS,
  type PaletteCommand,
  type PaletteOption,
  searchTransactions,
} from "../model/commands";

export type CommandPaletteProps = {
  open: boolean;
  onClose: () => void;
  onNavigate: (to: string) => void;
  onOpenRecord: () => void;
  onOpenChat: () => void;
  onOpenRates: () => void;
  onSyncAll: () => void;
  transactions: readonly Transaction[];
  categories: readonly CategoryItem[];
  fundingLocations: readonly FundingLocation[];
};

const LISTBOX_ID = "ft-command-palette-listbox";

function optionDomId(index: number): string {
  return `ft-command-palette-option-${index}`;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onOpenRecord,
  onOpenChat,
  onOpenRates,
  onSyncAll,
  transactions,
  categories,
  fundingLocations,
}: CommandPaletteProps) {
  const { t } = useTranslation("tools");
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const trimmedQuery = query.trim();

  const filteredCommands = useMemo(
    () =>
      filterCommands(PALETTE_COMMANDS, query, (key, opts) =>
        opts ? String(t(key, opts)) : String(t(key)),
      ),
    [query, t],
  );

  const navCommands = useMemo(
    () => filteredCommands.filter((c) => c.group === "navigation"),
    [filteredCommands],
  );

  const actionCommands = useMemo(
    () => filteredCommands.filter((c) => c.group === "action"),
    [filteredCommands],
  );

  const unnamedTxLabel = t("commandPalette.unnamedTx");
  const txResults = useMemo(
    () =>
      trimmedQuery
        ? searchTransactions(
            transactions,
            categories,
            fundingLocations,
            query,
            8,
            unnamedTxLabel,
          )
        : [],
    [
      trimmedQuery,
      transactions,
      categories,
      fundingLocations,
      query,
      unnamedTxLabel,
    ],
  );

  const options = useMemo<PaletteOption[]>(() => {
    const out: PaletteOption[] = [];
    for (const cmd of navCommands) {
      out.push({ key: cmd.id, type: "command", command: cmd });
    }
    for (const cmd of actionCommands) {
      out.push({ key: cmd.id, type: "command", command: cmd });
    }
    for (const tx of txResults) {
      out.push({ key: `tx-${tx.id}`, type: "transaction", tx });
    }
    return out;
  }, [navCommands, actionCommands, txResults]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    inputRef.current?.focus();
  }, [open]);

  const safeActiveIndex =
    options.length === 0 ? -1 : Math.min(activeIndex, options.length - 1);

  useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    itemRefs.current[safeActiveIndex]?.scrollIntoView?.({ block: "nearest" });
  }, [open, safeActiveIndex]);

  const executeOption = (option: PaletteOption) => {
    onClose();
    if (option.type === "transaction") {
      onNavigate(`/personal?tx=${encodeURIComponent(option.tx.id)}`);
      return;
    }
    const cmd: PaletteCommand = option.command;
    switch (cmd.kind) {
      case "route":
        if (cmd.to) onNavigate(cmd.to);
        break;
      case "record":
        onOpenRecord();
        break;
      case "chat":
        onOpenChat();
        break;
      case "rates":
        onOpenRates();
        break;
      case "sync":
        onSyncAll();
        break;
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      if (options.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => {
        const current = Math.min(prev, options.length - 1);
        return (current + 1) % options.length;
      });
      return;
    }
    if (e.key === "ArrowUp") {
      if (options.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => {
        const current = Math.min(prev, options.length - 1);
        return (current - 1 + options.length) % options.length;
      });
      return;
    }
    if (e.key === "Enter") {
      if (safeActiveIndex < 0) return;
      const target = options[safeActiveIndex];
      if (!target) return;
      e.preventDefault();
      executeOption(target);
    }
  };

  const cardStyle: CSSProperties = {
    maxWidth: 620,
    width: "100%",
    maxHeight: "min(76vh, 600px)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    background: "var(--ft-surface)",
    color: "var(--ft-text)",
    border: "1px solid var(--ft-border-muted)",
    borderRadius: "var(--ft-radius-xl)",
  };

  const headerStyle: CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "var(--ft-space-2)",
    padding: "var(--ft-space-3) var(--ft-space-4)",
    borderBottom: "1px solid var(--ft-border)",
    background: "var(--ft-surface)",
  };

  const inputStyle: CSSProperties = {
    flex: 1,
    minWidth: 0,
    border: "none",
    outline: "none",
    background: "transparent",
    color: "var(--ft-text)",
    fontSize: "0.95rem",
    lineHeight: 1.5,
  };

  const escHintStyle: CSSProperties = {
    fontSize: "0.72rem",
    fontWeight: 600,
    padding: "2px 6px",
    borderRadius: "var(--ft-radius-sm)",
    border: "1px solid var(--ft-border)",
    color: "var(--ft-text-muted)",
    background: "var(--ft-surface-raised)",
    flexShrink: 0,
  };

  const listStyle: CSSProperties = {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    padding: "var(--ft-space-2)",
    display: "flex",
    flexDirection: "column",
    gap: "var(--ft-space-2)",
    background: "var(--ft-surface)",
  };

  const groupLabelStyle: CSSProperties = {
    fontSize: "0.72rem",
    fontWeight: 700,
    letterSpacing: "0.04em",
    color: "var(--ft-text-muted)",
    padding: "var(--ft-space-1) var(--ft-space-3)",
  };

  const optionStyle = (isActive: boolean): CSSProperties => ({
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "var(--ft-space-3)",
    padding: "var(--ft-space-2) var(--ft-space-3)",
    minHeight: 40,
    borderRadius: "var(--ft-radius-md)",
    border: "none",
    textAlign: "left",
    cursor: "pointer",
    background: isActive ? "var(--ft-hover-wash)" : "transparent",
    color: "var(--ft-text)",
  });

  const activeOptionId =
    safeActiveIndex >= 0 ? optionDomId(safeActiveIndex) : undefined;

  let cursor = 0;

  const renderCommandGroup = (
    groupKey: "navigation" | "action",
    items: readonly PaletteCommand[],
  ) => {
    if (items.length === 0) return null;
    const startIdx = cursor;
    cursor += items.length;
    return (
      <div key={groupKey}>
        <div style={groupLabelStyle}>
          {t(`commandPalette.groups.${groupKey}`)}
        </div>
        {items.map((cmd, i) => {
          const flatIndex = startIdx + i;
          const isActive = flatIndex === safeActiveIndex;
          const option = options[flatIndex];
          const cmdTitle = t(`commandPalette.commands.${cmd.id}.title`, {
            defaultValue: cmd.title,
          });
          const cmdSubtitle = cmd.subtitle
            ? t(`commandPalette.commands.${cmd.id}.subtitle`, {
                defaultValue: cmd.subtitle,
              })
            : undefined;
          return (
            <button
              key={cmd.id}
              ref={(el) => {
                itemRefs.current[flatIndex] = el;
              }}
              id={optionDomId(flatIndex)}
              type="button"
              role="option"
              aria-selected={isActive}
              style={optionStyle(isActive)}
              onMouseEnter={() => setActiveIndex(flatIndex)}
              onClick={() => {
                if (option) executeOption(option);
              }}
            >
              <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                {cmdTitle}
              </span>
              {cmdSubtitle ? (
                <span
                  style={{
                    fontSize: "0.78rem",
                    color: "var(--ft-text-muted)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {cmdSubtitle}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    );
  };

  const renderTxGroup = () => {
    if (txResults.length === 0) return null;
    const startIdx = cursor;
    cursor += txResults.length;
    return (
      <div key="transactions">
        <div style={groupLabelStyle}>
          {t("commandPalette.groups.transactions")}
        </div>
        {txResults.map((tx, i) => {
          const flatIndex = startIdx + i;
          const isActive = flatIndex === safeActiveIndex;
          const option = options[flatIndex];
          return (
            <button
              key={`tx-${tx.id}`}
              ref={(el) => {
                itemRefs.current[flatIndex] = el;
              }}
              id={optionDomId(flatIndex)}
              type="button"
              role="option"
              aria-selected={isActive}
              style={optionStyle(isActive)}
              onMouseEnter={() => setActiveIndex(flatIndex)}
              onClick={() => {
                if (option) executeOption(option);
              }}
            >
              <span
                style={{
                  display: "flex",
                  flexDirection: "column",
                  minWidth: 0,
                  flex: 1,
                  gap: 2,
                }}
              >
                <span
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--ft-space-2)",
                    minWidth: 0,
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--ft-text-muted)",
                      fontVariantNumeric: "tabular-nums",
                      flexShrink: 0,
                    }}
                  >
                    {tx.date}
                  </span>
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: "0.88rem",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tx.title}
                  </span>
                </span>
                {tx.meta ? (
                  <span
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--ft-text-muted)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tx.meta}
                  </span>
                ) : null}
              </span>
              <span
                style={{
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  fontVariantNumeric: "tabular-nums",
                  color: tx.isOutflow ? "var(--ft-danger)" : "var(--ft-text)",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {tx.amountText}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      layer="dialog"
      variant="center"
      ariaLabel={t("commandPalette.dialogAria")}
      contentStyle={cardStyle}
    >
      <div style={headerStyle}>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={LISTBOX_ID}
          aria-activedescendant={activeOptionId}
          aria-label={t("commandPalette.searchAria")}
          placeholder={t("commandPalette.searchPlaceholder")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          style={inputStyle}
        />
        <kbd style={escHintStyle}>ESC</kbd>
      </div>
      <div
        id={LISTBOX_ID}
        role="listbox"
        aria-label={t("commandPalette.listboxAria")}
        style={listStyle}
      >
        {options.length === 0 ? (
          <div
            style={{
              padding: "var(--ft-space-6) var(--ft-space-4)",
              textAlign: "center",
              fontSize: "0.9rem",
              color: "var(--ft-text-muted)",
            }}
          >
            {t("commandPalette.empty")}
          </div>
        ) : (
          <>
            {renderCommandGroup("navigation", navCommands)}
            {renderCommandGroup("action", actionCommands)}
            {renderTxGroup()}
          </>
        )}
      </div>
    </DialogShell>
  );
}
