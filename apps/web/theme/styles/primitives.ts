import type { SystemStyleObject } from "@pandacss/dev";

/** Shared style objects — recipes + legacy BEM globalCss both consume these. */

export const glassPanelBase: SystemStyleObject = {
  background: "var(--ft-glass-bg)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--ft-border)",
  borderRadius: "var(--ft-radius-xl)",
  boxShadow: "none",
};

export const glassPanelLight: SystemStyleObject = {
  background: "var(--ft-surface)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--ft-glass-border)",
  borderRadius: "var(--ft-radius-lg)",
};

export const ftBtnBase: SystemStyleObject = {
  boxSizing: "border-box",
  flexShrink: 0,
  height: "var(--ft-control-h)",
  minHeight: "var(--ft-control-h)",
  paddingInline: "var(--ft-space-5)",
  paddingBlock: "0",
  borderRadius: "var(--ft-radius-md)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "transparent",
  fontFamily: "inherit",
  fontSize: "var(--ft-font-md)",
  fontWeight: "600",
  lineHeight: "1",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "var(--ft-space-2)",
  cursor: "pointer",
  whiteSpace: "nowrap",
  touchAction: "manipulation",
  maxWidth: "100%",
  _disabled: {
    cursor: "default",
    opacity: 0.85,
  },
};

export const ftBtnIcon: SystemStyleObject = {
  width: "var(--ft-control-h)",
  paddingInline: "0",
};

export const ftBtnGhost: SystemStyleObject = {
  background: "transparent",
  borderColor: "var(--ft-border-muted)",
  color: "var(--ft-text-muted)",
  fontWeight: "500",
};

export const ftBtnMenu: SystemStyleObject = {
  background: "transparent",
  borderColor: "var(--ft-border-muted)",
  color: "var(--ft-text-secondary)",
  transition:
    "background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease",
  _expanded: {
    background: "var(--ft-border-subtle)",
  },
};

export const ftBtnPanel: SystemStyleObject = {
  paddingInline: "var(--ft-space-3)",
  paddingBlock: "var(--ft-space-1)",
  borderRadius: "var(--ft-radius-sm)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--ft-glass-border)",
  background: "transparent",
  color: "var(--ft-text-dim)",
  cursor: "pointer",
  fontSize: "var(--ft-font-sm)",
  whiteSpace: "nowrap",
  fontFamily: "inherit",
  touchAction: "manipulation",
};

export const ftBtnPanelPrimary: SystemStyleObject = {
  paddingInline: "var(--ft-space-5)",
  paddingBlock: "var(--ft-space-3)",
  borderRadius: "var(--ft-radius-sm)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--ft-accent-border)",
  background: "var(--ft-accent-soft)",
  color: "var(--ft-accent-text)",
  cursor: "pointer",
  fontSize: "var(--ft-font-base)",
  fontWeight: "600",
  fontFamily: "inherit",
  touchAction: "manipulation",
  whiteSpace: "nowrap",
};

export const arkInputBase: SystemStyleObject = {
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
  lineHeight: "1.2",
  outline: "none",
  transition: "all 0.2s ease",
  _hover: {
    backgroundColor: "var(--ft-hover-wash)",
    borderColor: "var(--ft-glass-border)",
  },
  _focus: {
    borderColor: "var(--ft-accent)",
    boxShadow: "0 0 0 2px var(--ft-focus-ring)",
  },
};

export const arkInputCompact: SystemStyleObject = {
  paddingInline: "var(--ft-space-4)",
  paddingBlock: "var(--ft-space-3)",
  fontSize: "var(--ft-font-base)",
  minHeight: "var(--ft-control-h)",
  height: "auto",
  background: "var(--ft-surface)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--ft-accent)",
  borderRadius: "var(--ft-radius-md)",
  color: "var(--ft-text)",
};

export const arkInputPlain: SystemStyleObject = {
  padding: "var(--ft-space-3)",
  fontSize: "var(--ft-font-base)",
  minHeight: "var(--ft-control-h)",
  height: "auto",
  background: "var(--ft-surface)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--ft-glass-border)",
  borderRadius: "var(--ft-radius-sm)",
  color: "var(--ft-text)",
};

export const settingsToolbarBtnBase: SystemStyleObject = {
  boxSizing: "border-box",
  height: "var(--ft-control-h)",
  minHeight: "var(--ft-control-h)",
  paddingInline: "var(--ft-space-5)",
  paddingBlock: "0",
  fontSize: "var(--ft-font-md)",
  borderRadius: "var(--ft-radius-md)",
  cursor: "pointer",
  fontWeight: "600",
  whiteSpace: "nowrap",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  touchAction: "manipulation",
};

export const settingsToolbarBtnPrimary: SystemStyleObject = {
  background: "var(--ft-danger)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--ft-danger)",
  color: "var(--ft-on-rail)",
};

export const settingsToolbarBtnCancel: SystemStyleObject = {
  background: "var(--ft-danger-soft)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--ft-danger-border)",
  color: "var(--ft-danger-text)",
};

export const ftInlineFormPanel: SystemStyleObject = {
  padding: "var(--ft-space-7)",
  display: "flex",
  flexDirection: "column",
  gap: "var(--ft-font-base)",
  background: "var(--ft-glass-bg)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--ft-accent-soft-strong)",
  borderRadius: "var(--ft-radius-md)",
  marginBottom: "var(--ft-space-7)",
};

export const ftSectionTitle: SystemStyleObject = {
  margin: "0",
  fontSize: "var(--ft-font-sm)",
  color: "var(--ft-text-muted)",
  fontWeight: "600",
  letterSpacing: "0.02em",
};

export const ftHint: SystemStyleObject = {
  margin: "0",
  fontSize: "var(--ft-font-sm)",
  color: "var(--ft-text-faint)",
  lineHeight: "1.4",
};

export const ftTextMuted: SystemStyleObject = { color: "var(--ft-text-muted)" };
export const ftTextFaint: SystemStyleObject = { color: "var(--ft-text-faint)" };
export const ftTextSecondary: SystemStyleObject = {
  color: "var(--ft-text-secondary)",
};
export const ftTextDanger: SystemStyleObject = {
  color: "var(--ft-danger-text)",
};
export const ftTextSuccess: SystemStyleObject = { color: "var(--ft-success)" };
export const ftTextAccent: SystemStyleObject = { color: "var(--ft-accent)" };
export const ftTextDim: SystemStyleObject = { color: "var(--ft-text-dim)" };
