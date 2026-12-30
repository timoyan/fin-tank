/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyTheme,
  DEFAULT_THEME_PRESET,
  getActiveTheme,
  getLocalThemeSelectionVersion,
  getStoredTheme,
  isThemePreset,
  normalizeThemePreset,
  subscribeTheme,
  THEME_PRESETS,
  THEME_STORAGE_KEY,
} from "@/shared/theme";
import { ftThemePalettes } from "../../../theme/ft-token-values";

describe("shared/theme", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
    const existingMeta = document.querySelector('meta[name="theme-color"]');
    if (existingMeta) existingMeta.remove();
    applyTheme(DEFAULT_THEME_PRESET, { persistLocal: false });
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("defaults to water-drop when nothing is stored", () => {
    expect(DEFAULT_THEME_PRESET).toBe("water-drop");
    expect(getStoredTheme()).toBe("water-drop");
    expect(getActiveTheme()).toBe("water-drop");
  });

  it("validates and normalizes theme presets safely", () => {
    for (const preset of THEME_PRESETS) {
      expect(isThemePreset(preset)).toBe(true);
      expect(normalizeThemePreset(preset)).toBe(preset);
    }
    expect(isThemePreset("neon-purple")).toBe(false);
    expect(isThemePreset("")).toBe(false);
    expect(isThemePreset(null)).toBe(false);
    expect(isThemePreset(123)).toBe(false);
    expect(normalizeThemePreset("invalid-preset")).toBe("water-drop");
    expect(normalizeThemePreset(undefined)).toBe("water-drop");
  });

  it("falls back to water-drop on corrupted localStorage value", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "legacy-broken-theme");
    expect(getStoredTheme()).toBe("water-drop");
  });

  it("applies data-theme, updates meta theme-color, and persists localStorage across all presets", () => {
    for (const preset of THEME_PRESETS) {
      const applied = applyTheme(preset);
      expect(applied).toBe(preset);
      expect(getActiveTheme()).toBe(preset);
      expect(document.documentElement.dataset.theme).toBe(preset);
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(preset);

      const meta = document.querySelector('meta[name="theme-color"]');
      expect(meta).not.toBeNull();
      expect(meta?.getAttribute("content")).toBe(ftThemePalettes[preset].rail);
    }
  });

  it("does not write localStorage when persistLocal is false", () => {
    applyTheme("deep-reservoir", { persistLocal: false });
    expect(document.documentElement.dataset.theme).toBe("deep-reservoir");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("increments local selection version only when userInitiated is true", () => {
    const start = getLocalThemeSelectionVersion();
    applyTheme("warm-paper", { persistLocal: false });
    expect(getLocalThemeSelectionVersion()).toBe(start);

    applyTheme("deep-reservoir", { userInitiated: true });
    expect(getLocalThemeSelectionVersion()).toBe(start + 1);
  });

  it("notifies subscribers on applyTheme and supports unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);

    applyTheme("deep-reservoir");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith("deep-reservoir");

    unsubscribe();
    applyTheme("warm-paper");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
