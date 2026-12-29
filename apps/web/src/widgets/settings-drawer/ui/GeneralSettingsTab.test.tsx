import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it } from "vitest";
import { getActiveLocale, i18n, LOCALE_STORAGE_KEY } from "@/shared/i18n";
import { GeneralSettingsTab } from "./GeneralSettingsTab";

describe("GeneralSettingsTab", () => {
  afterEach(() => {
    window.localStorage.removeItem(LOCALE_STORAGE_KEY);
  });

  it("switches UI copy live from zh-TW to en", async () => {
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <GeneralSettingsTab />
      </I18nextProvider>,
    );

    expect(screen.getByRole("heading", { name: "語言" })).toBeInTheDocument();

    const trigger = screen.getByRole("combobox", { name: "語言" });
    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "English" }));

    await waitFor(() => {
      expect(getActiveLocale()).toBe("en");
      expect(
        screen.getByRole("heading", { name: "Language" }),
      ).toBeInTheDocument();
    });
  });
});
