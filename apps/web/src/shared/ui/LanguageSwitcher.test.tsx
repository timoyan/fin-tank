import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it } from "vitest";
import { getActiveLocale, i18n, LOCALE_STORAGE_KEY } from "@/shared/i18n";
import { LanguageSwitcher } from "./LanguageSwitcher";

describe("LanguageSwitcher", () => {
  afterEach(() => {
    window.localStorage.removeItem(LOCALE_STORAGE_KEY);
  });

  it("renders native language labels and switches locale on selection", async () => {
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher variant="compact" />
      </I18nextProvider>,
    );

    const trigger = screen.getByRole("combobox", { name: "語言" });
    expect(trigger).toHaveTextContent("繁體中文");

    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "English" }));

    await waitFor(() => {
      expect(getActiveLocale()).toBe("en");
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
      expect(document.documentElement.lang).toBe("en");
    });
  });
});
