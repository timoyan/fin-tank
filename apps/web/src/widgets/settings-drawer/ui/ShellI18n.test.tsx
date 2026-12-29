import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { MoreAccountPanel } from "@/pages/more/ui/MoreAccountPanel";
import { i18n, setLocale } from "@/shared/i18n";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { SettingsPanel } from "@/widgets/settings-drawer/ui/SettingsDrawer";

vi.mock("@/shared/model/appContext", () => ({
  useOptionalAppUser: () => null,
  useCatalogSessionEnabled: () => false,
  useApp: () => ({
    user: {
      id: "u1",
      email: "user@example.com",
      nickname: "Alex",
      created_at: 1,
    },
    logout: vi.fn(),
    isTouch: false,
    isMobile: true,
    isOnline: true,
    wsLive: false,
    syncStatus: "synced",
    triggerSync: vi.fn(),
  }),
}));

describe("Shell surfaces i18n (MoreAccountPanel & SettingsPanel)", () => {
  it("renders MoreAccountPanel in English", async () => {
    await setLocale("en");
    render(
      <I18nextProvider i18n={i18n}>
        <MoreAccountPanel />
      </I18nextProvider>,
    );
    expect(screen.getByText("Language")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign out" }),
    ).toBeInTheDocument();
  });

  it("renders SettingsPanel tab labels in English including General", async () => {
    const user = userEvent.setup();
    await setLocale("en");
    const Wrapper = createQueryClientWrapper();
    render(
      <Wrapper>
        <MemoryRouter initialEntries={["/settings"]}>
          <NuqsAdapter>
            <I18nextProvider i18n={i18n}>
              <SettingsPanel variant="page" />
            </I18nextProvider>
          </NuqsAdapter>
        </MemoryRouter>
      </Wrapper>,
    );
    expect(screen.getByRole("tab", { name: "Accounts" })).toBeInTheDocument();
    const generalTab = screen.getByRole("tab", { name: "General" });
    expect(generalTab).toBeInTheDocument();
    await user.click(generalTab);
    expect(generalTab).toHaveAttribute("aria-selected", "true");
    expect(
      await screen.findByTestId("general-settings-tab"),
    ).toBeInTheDocument();
  });
});
