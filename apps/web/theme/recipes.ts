import { defineRecipe, defineSlotRecipe } from "@pandacss/dev";
import {
  arkInputBase,
  arkInputCompact,
  arkInputPlain,
  ftBtnBase,
  ftBtnGhost,
  ftBtnIcon,
  ftBtnMenu,
  ftBtnPanel,
  ftBtnPanelPrimary,
  ftHint,
  ftInlineFormPanel,
  ftSectionTitle,
  ftTextAccent,
  ftTextDanger,
  ftTextDim,
  ftTextFaint,
  ftTextMuted,
  ftTextSecondary,
  ftTextSuccess,
  glassPanelBase,
  glassPanelLight,
  settingsToolbarBtnBase,
  settingsToolbarBtnCancel,
  settingsToolbarBtnPrimary,
} from "./styles/primitives.js";

export const glassPanelRecipe = defineRecipe({
  className: "glassPanel",
  description: "Warm-paper surface panel",
  jsx: ["GlassPanel"],
  base: glassPanelBase,
  variants: {
    tone: {
      default: {},
      light: glassPanelLight,
    },
  },
  defaultVariants: { tone: "default" },
  staticCss: ["*"],
});

export const ftBtnRecipe = defineRecipe({
  className: "ftBtn",
  description: "Shared control-height button",
  jsx: ["FtBtn"],
  base: ftBtnBase,
  variants: {
    visual: {
      solid: {},
      ghost: ftBtnGhost,
      menu: { ...ftBtnGhost, ...ftBtnMenu },
      panel: ftBtnPanel,
      panelPrimary: ftBtnPanelPrimary,
    },
    icon: {
      true: ftBtnIcon,
    },
  },
  defaultVariants: { visual: "solid" },
  staticCss: ["*"],
});

export const arkInputRecipe = defineRecipe({
  className: "arkInput",
  description: "Shared text input matching AppSelect height",
  jsx: ["ArkInput"],
  base: arkInputBase,
  variants: {
    tone: {
      default: {},
      compact: arkInputCompact,
      plain: arkInputPlain,
    },
  },
  defaultVariants: { tone: "default" },
  staticCss: ["*"],
});

export const settingsToolbarBtnRecipe = defineRecipe({
  className: "settingsToolbarBtn",
  description: "Settings list / form toolbar button",
  jsx: ["SettingsToolbarBtn"],
  base: settingsToolbarBtnBase,
  variants: {
    tone: {
      default: {},
      primary: settingsToolbarBtnPrimary,
      cancel: settingsToolbarBtnCancel,
    },
  },
  defaultVariants: { tone: "default" },
  staticCss: ["*"],
});

export const ftInlineFormPanelRecipe = defineRecipe({
  className: "ftInlineFormPanel",
  description: "Inline CRUD form panel shell",
  jsx: ["FtInlineFormPanel"],
  base: ftInlineFormPanel,
  staticCss: ["*"],
});

export const ftSectionTitleRecipe = defineRecipe({
  className: "ftSectionTitle",
  base: ftSectionTitle,
  staticCss: ["*"],
});

export const ftHintRecipe = defineRecipe({
  className: "ftHint",
  base: ftHint,
  staticCss: ["*"],
});

export const ftTextRecipe = defineRecipe({
  className: "ftText",
  description: "Semantic text color",
  base: {},
  variants: {
    tone: {
      muted: ftTextMuted,
      faint: ftTextFaint,
      secondary: ftTextSecondary,
      dim: ftTextDim,
      danger: ftTextDanger,
      success: ftTextSuccess,
      accent: ftTextAccent,
    },
  },
  staticCss: ["*"],
});

export const appSelectSlotRecipe = defineSlotRecipe({
  className: "appSelect",
  description: "AppSelect (@ark-ui/react Select) parts",
  slots: [
    "root",
    "control",
    "trigger",
    "value",
    "indicator",
    "positioner",
    "content",
    "list",
    "group",
    "groupLabel",
    "item",
    "itemCheck",
  ],
  base: {
    root: {
      display: "block",
      minWidth: "0",
      width: "100%",
    },
    control: { width: "100%" },
    trigger: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "var(--ft-space-3)",
      width: "100%",
      height: "var(--ft-control-h)",
      minHeight: "var(--ft-control-h)",
      boxSizing: "border-box",
      backgroundColor: "var(--ft-glass-bg)",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "var(--ft-border)",
      borderRadius: "var(--ft-radius-md)",
      color: "var(--ft-text)",
      paddingInline: "var(--ft-space-5)",
      paddingBlock: "0",
      fontSize: "var(--ft-font-lg)",
      fontFamily: "inherit",
      lineHeight: "1.2",
      outline: "none",
      cursor: "pointer",
      transition:
        "background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease",
      textAlign: "left",
      appearance: "none",
      _hover: {
        "&:not(:disabled)": {
          backgroundColor: "var(--ft-hover-wash)",
          borderColor: "var(--ft-glass-border)",
        },
      },
      _focusVisible: {
        borderColor: "var(--ft-accent)",
        boxShadow: "0 0 0 2px var(--ft-focus-ring)",
      },
      "&[data-focus]": {
        borderColor: "var(--ft-accent)",
        boxShadow: "0 0 0 2px var(--ft-focus-ring)",
      },
      _open: {
        borderColor: "var(--ft-accent)",
        boxShadow: "0 0 0 2px var(--ft-focus-ring)",
      },
      _disabled: {
        opacity: 0.5,
        cursor: "not-allowed",
      },
    },
    value: {
      flex: "1",
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      "&[data-placeholder]": {
        color: "var(--ft-text-muted)",
      },
    },
    indicator: {
      flexShrink: 0,
      color: "var(--ft-text-muted)",
      display: "inline-flex",
      transition: "transform 0.15s ease",
      ".appSelect__trigger[data-state=open] &": {
        transform: "rotate(180deg)",
        color: "var(--ft-accent-text)",
      },
    },
    positioner: {
      zIndex: "3000 !important",
    },
    content: {
      zIndex: "3000 !important",
      background: "var(--ft-surface)",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "var(--ft-border)",
      borderRadius: "8px",
      boxShadow: "0 12px 40px var(--ft-overlay-scrim)",
      outline: "none",
      overflow: "hidden",
      maxHeight: "var(--available-height, min(280px, 50vh))",
      minWidth: "var(--reference-width, 10rem)",
    },
    list: {
      overflowY: "auto",
      maxHeight: "inherit",
      padding: "4px",
      scrollbarWidth: "thin",
      scrollbarColor: "var(--ft-glass-border) transparent",
    },
    group: {
      "& + &": {
        marginTop: "4px",
        paddingTop: "4px",
        borderTopWidth: "1px",
        borderTopStyle: "solid",
        borderTopColor: "var(--ft-hover-wash)",
      },
    },
    groupLabel: {
      padding: "6px 10px 4px",
      fontSize: "0.7rem",
      fontWeight: "600",
      letterSpacing: "0.02em",
      color: "var(--ft-text-muted)",
      userSelect: "none",
    },
    item: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "8px",
      padding: "8px 10px",
      borderRadius: "6px",
      color: "var(--ft-text)",
      fontSize: "0.875rem",
      cursor: "pointer",
      outline: "none",
      _highlighted: {
        background: "var(--ft-accent-soft)",
        color: "var(--ft-accent-pale)",
      },
      _checked: {
        color: "var(--ft-accent-text)",
      },
      _disabled: {
        opacity: 0.4,
        cursor: "not-allowed",
      },
    },
    itemCheck: {
      flexShrink: 0,
      color: "var(--ft-accent)",
      display: "inline-flex",
      opacity: 0,
      ".appSelect__item[data-state=checked] &": {
        opacity: 1,
      },
    },
  },
  staticCss: ["*"],
});

export const recipes = {
  glassPanel: glassPanelRecipe,
  ftBtn: ftBtnRecipe,
  arkInput: arkInputRecipe,
  settingsToolbarBtn: settingsToolbarBtnRecipe,
  ftInlineFormPanel: ftInlineFormPanelRecipe,
  ftSectionTitle: ftSectionTitleRecipe,
  ftHint: ftHintRecipe,
  ftText: ftTextRecipe,
};

export const slotRecipes = {
  appSelect: appSelectSlotRecipe,
};
