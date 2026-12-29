import { Portal } from "@ark-ui/react/portal";
import type React from "react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  type EmailSuggestMode,
  getEmailSuffixSuggestions,
} from "@/shared/lib/emailSuggestions";

const DROPDOWN_GAP = 4;
const DROPDOWN_VIEWPORT_MARGIN = 12;
const DROPDOWN_MIN_HEIGHT = 120;
const DROPDOWN_MAX_HEIGHT = 240;
const DROPDOWN_FLIP_THRESHOLD = DROPDOWN_MAX_HEIGHT + DROPDOWN_GAP * 2;

export type EmailInputProps = Omit<
  React.ComponentPropsWithRef<"input">,
  "type" | "value" | "onChange"
> & {
  value: string;
  onValueChange: (value: string) => void;
  suggestMode?: EmailSuggestMode;
  domains?: readonly string[];
  wrapperStyle?: React.CSSProperties;
};

export function EmailInput({
  value,
  onValueChange,
  suggestMode = "always",
  domains,
  wrapperStyle,
  onFocus,
  onBlur,
  onKeyDown,
  ref,
  ...rest
}: EmailInputProps) {
  const listboxId = useId();
  const [focused, setFocused] = useState(false);
  const [dismissedValue, setDismissedValue] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState<
    React.CSSProperties | undefined
  >(undefined);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const internalInputRef = useRef<HTMLInputElement>(null);

  const setInputRef = useCallback(
    (el: HTMLInputElement | null) => {
      internalInputRef.current = el;
      if (typeof ref === "function") {
        ref(el);
      } else if (ref) {
        ref.current = el;
      }
    },
    [ref],
  );

  const suggestions = getEmailSuffixSuggestions(value, {
    mode: suggestMode,
    domains,
  });
  const showDropdown =
    focused && dismissedValue !== value && suggestions.length > 0;
  const safeActiveIndex =
    activeIndex >= 0 && activeIndex < suggestions.length ? activeIndex : -1;

  useLayoutEffect(() => {
    if (!showDropdown || typeof window === "undefined") {
      setDropdownStyle(undefined);
      return;
    }
    const updatePlacement = () => {
      const el = internalInputRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const vpTop = vv?.offsetTop ?? 0;
      const vpBottom = vpTop + (vv?.height ?? window.innerHeight);
      const spaceBelow = vpBottom - rect.bottom;
      const spaceAbove = rect.top - vpTop;
      const flipUp =
        spaceBelow < DROPDOWN_FLIP_THRESHOLD && spaceAbove > spaceBelow;
      const maxHeight = Math.max(
        DROPDOWN_MIN_HEIGHT,
        Math.min(
          DROPDOWN_MAX_HEIGHT,
          (flipUp ? spaceAbove : spaceBelow) - DROPDOWN_VIEWPORT_MARGIN,
        ),
      );
      const next: React.CSSProperties = {
        position: "fixed",
        left: rect.left,
        width: rect.width,
        zIndex: "var(--ft-z-portal)",
        maxHeight,
        ...(flipUp
          ? { bottom: window.innerHeight - rect.top + DROPDOWN_GAP }
          : { top: rect.bottom + DROPDOWN_GAP }),
      };
      setDropdownStyle((prev) =>
        prev &&
        prev.left === next.left &&
        prev.width === next.width &&
        prev.top === next.top &&
        prev.bottom === next.bottom &&
        prev.maxHeight === next.maxHeight
          ? prev
          : next,
      );
    };
    updatePlacement();
    window.addEventListener("resize", updatePlacement);
    window.addEventListener("scroll", updatePlacement, true);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", updatePlacement);
    vv?.addEventListener("scroll", updatePlacement);
    const el = internalInputRef.current;
    const ro =
      typeof ResizeObserver !== "undefined" && el
        ? new ResizeObserver(updatePlacement)
        : null;
    if (ro && el) ro.observe(el);
    return () => {
      window.removeEventListener("resize", updatePlacement);
      window.removeEventListener("scroll", updatePlacement, true);
      vv?.removeEventListener("resize", updatePlacement);
      vv?.removeEventListener("scroll", updatePlacement);
      ro?.disconnect();
    };
  }, [showDropdown]);

  useEffect(() => {
    if (!showDropdown || safeActiveIndex < 0) return;
    document
      .getElementById(`${listboxId}-opt-${safeActiveIndex}`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [showDropdown, safeActiveIndex, listboxId]);

  const selectSuggestion = (
    nextValue: string,
    { refocus = true }: { refocus?: boolean } = {},
  ) => {
    setDismissedValue(null);
    setActiveIndex(-1);
    onValueChange(nextValue);
    if (refocus) {
      internalInputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (
      !showDropdown &&
      focused &&
      dismissedValue === value &&
      suggestions.length > 0 &&
      e.key === "ArrowDown"
    ) {
      e.preventDefault();
      setDismissedValue(null);
      setActiveIndex(0);
    } else if (showDropdown) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex(
          safeActiveIndex < 0 ? 0 : (safeActiveIndex + 1) % suggestions.length,
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex(
          safeActiveIndex <= 0 ? suggestions.length - 1 : safeActiveIndex - 1,
        );
      } else if (e.key === "Enter" && safeActiveIndex >= 0) {
        e.preventDefault();
        selectSuggestion(suggestions[safeActiveIndex].value);
      } else if (e.key === "Tab" && !e.shiftKey && safeActiveIndex >= 0) {
        selectSuggestion(suggestions[safeActiveIndex].value, {
          refocus: false,
        });
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setDismissedValue(value);
        setActiveIndex(-1);
      }
    }
    onKeyDown?.(e);
  };

  return (
    <div
      ref={wrapperRef}
      style={{
        position: "relative",
        width: "100%",
        ...wrapperStyle,
      }}
    >
      <input
        ref={setInputRef}
        type="email"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        aria-controls={showDropdown ? listboxId : undefined}
        aria-activedescendant={
          showDropdown && safeActiveIndex >= 0
            ? `${listboxId}-opt-${safeActiveIndex}`
            : undefined
        }
        value={value}
        onChange={(e) => {
          setDismissedValue(null);
          setActiveIndex(-1);
          onValueChange(e.target.value);
        }}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          const related = e.relatedTarget as Node | null;
          if (
            !wrapperRef.current?.contains(related) &&
            !dropdownRef.current?.contains(related)
          ) {
            setFocused(false);
            setActiveIndex(-1);
          }
          onBlur?.(e);
        }}
        onKeyDown={handleKeyDown}
        {...rest}
      />
      {showDropdown ? (
        <Portal>
          <div
            ref={dropdownRef}
            id={listboxId}
            role="listbox"
            aria-label="常用信箱網域建議"
            className="ft-email-dropdown"
            style={dropdownStyle}
          >
            {suggestions.map((s, idx) => {
              const local = s.value.slice(0, s.value.length - s.label.length);
              const isActive = idx === safeActiveIndex;
              return (
                <button
                  key={s.domain}
                  id={`${listboxId}-opt-${idx}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={isActive}
                  aria-label={s.value}
                  className="ft-email-option"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => {
                    if (activeIndex !== idx) setActiveIndex(idx);
                  }}
                  onClick={() => selectSuggestion(s.value)}
                >
                  <span className="ft-email-option-local">{local}</span>
                  <span className="ft-email-option-domain">{s.label}</span>
                </button>
              );
            })}
          </div>
        </Portal>
      ) : null}
    </div>
  );
}
