import { Portal } from "@ark-ui/react/portal";
import { createListCollection, Select } from "@ark-ui/react/select";
import { type CSSProperties, useMemo } from "react";
import { appSelect, cx } from "@/shared/ui/panda";

export type AppSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export type AppSelectGroup = {
  label: string;
  options: AppSelectOption[];
};

export type AppSelectProps = {
  value: string;
  onChange: (value: string) => void;
  /** 未分組選項；可與 groups 併用（顯示於分組之前） */
  options?: AppSelectOption[];
  /** 分組選項（科目篩選等） */
  groups?: AppSelectGroup[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  /** 是否使用 Portal (預設 true) */
  portalled?: boolean;
};

/** Ark Select 對空字串 value 不穩，內部改用 sentinel 再對外還原 */
const EMPTY = "__app_select_empty__";

type InternalOption = AppSelectOption & { __raw: string };

function toInternal(item: AppSelectOption): InternalOption {
  return {
    ...item,
    value: item.value === "" ? EMPTY : item.value,
    __raw: item.value,
  };
}

function fromInternal(value: string | undefined): string {
  if (value == null || value === EMPTY) return "";
  return value;
}

function ChevronIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

const selectParts = appSelect();

function renderItem(item: InternalOption, key: string) {
  return (
    <Select.Item key={key} item={item} className={selectParts.item}>
      <Select.ItemText>{item.label}</Select.ItemText>
      <Select.ItemIndicator className={selectParts.itemCheck}>
        <CheckIcon />
      </Select.ItemIndicator>
    </Select.Item>
  );
}

/**
 * 全站統一單選下拉：基於 @ark-ui/react Select，暗色玻璃風格，支援分組。
 * 受控 API 對齊原生 select：`value` + `onChange(string)`。
 */
export default function AppSelect({
  value,
  onChange,
  options,
  groups,
  placeholder = "請選擇",
  disabled,
  required,
  name,
  id,
  className,
  style,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  portalled = true,
}: AppSelectProps) {
  // 父層常傳 inline options／groups；用序列化鍵避免每 render 重建 collection 造成選單閃爍／定位怪異
  const optionsKey = JSON.stringify(options ?? []);
  const groupsKey = JSON.stringify(groups ?? []);

  const internalOptions = useMemo(
    () => (JSON.parse(optionsKey) as AppSelectOption[]).map(toInternal),
    [optionsKey],
  );
  const internalGroups = useMemo(
    () =>
      (JSON.parse(groupsKey) as AppSelectGroup[]).map((g) => ({
        label: g.label,
        options: g.options.map(toInternal),
      })),
    [groupsKey],
  );

  const flatItems = useMemo(
    () => [...internalOptions, ...internalGroups.flatMap((g) => g.options)],
    [internalOptions, internalGroups],
  );

  const collection = useMemo(
    () =>
      createListCollection({
        items: flatItems,
        itemToString: (item) => item.label,
        itemToValue: (item) => item.value,
        isItemDisabled: (item) => Boolean(item.disabled),
      }),
    [flatItems],
  );

  const internalValue = value === "" ? EMPTY : value;
  const valueInCollection = flatItems.some((i) => i.value === internalValue);
  const selectValue = valueInCollection ? [internalValue] : [];

  return (
    <Select.Root
      collection={collection}
      value={selectValue}
      onValueChange={(details) => {
        const next = fromInternal(details.value[0]);
        onChange(next);
      }}
      disabled={disabled}
      required={required}
      name={name}
      id={id}
      deselectable={false}
      positioning={{
        sameWidth: true,
        fitViewport: true,
        gutter: 4,
        strategy: "fixed",
        placement: "bottom-start",
        overflowPadding: 8,
      }}
      className={cx(selectParts.root, "app-select", className)}
      style={{ width: "100%", ...style }}
    >
      <Select.Control className={selectParts.control}>
        <Select.Trigger
          className={cx(selectParts.trigger, "app-select-trigger")}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          type="button"
        >
          <Select.ValueText
            className={selectParts.value}
            placeholder={placeholder}
          />
          <Select.Indicator className={selectParts.indicator}>
            <ChevronIcon />
          </Select.Indicator>
        </Select.Trigger>
      </Select.Control>

      {/* Native FormData／required only. Otherwise the hidden select sits in the
          form with the empty sentinel and can block／steal HTML5 validation. */}
      {name || required ? <Select.HiddenSelect /> : null}

      {portalled ? (
        <Portal>
          <Select.Positioner className={selectParts.positioner}>
            <Select.Content className={selectParts.content}>
              <Select.List className={selectParts.list}>
                {internalOptions.map((item) =>
                  renderItem(item, `top:${item.value}`),
                )}
                {internalGroups.map((group) => (
                  <Select.ItemGroup
                    key={group.label}
                    className={selectParts.group}
                  >
                    <Select.ItemGroupLabel className={selectParts.groupLabel}>
                      {group.label}
                    </Select.ItemGroupLabel>
                    {group.options.map((item) =>
                      renderItem(item, `${group.label}:${item.value}`),
                    )}
                  </Select.ItemGroup>
                ))}
              </Select.List>
            </Select.Content>
          </Select.Positioner>
        </Portal>
      ) : (
        <Select.Positioner className={selectParts.positioner}>
          <Select.Content className={selectParts.content}>
            <Select.List className={selectParts.list}>
              {internalOptions.map((item) =>
                renderItem(item, `top:${item.value}`),
              )}
              {internalGroups.map((group) => (
                <Select.ItemGroup
                  key={group.label}
                  className={selectParts.group}
                >
                  <Select.ItemGroupLabel className={selectParts.groupLabel}>
                    {group.label}
                  </Select.ItemGroupLabel>
                  {group.options.map((item) =>
                    renderItem(item, `${group.label}:${item.value}`),
                  )}
                </Select.ItemGroup>
              ))}
            </Select.List>
          </Select.Content>
        </Select.Positioner>
      )}
    </Select.Root>
  );
}
