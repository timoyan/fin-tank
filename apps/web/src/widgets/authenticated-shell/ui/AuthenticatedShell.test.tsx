import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import AuthenticatedShell from "./AuthenticatedShell";

const openDrawer = vi.fn();
const closeDrawer = vi.fn();
const triggerSync = vi.fn();

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    user: { id: "u1", email: "demo@example.com", nickname: "Demo" },
    logout: vi.fn(async () => {}),
    syncStatus: "synced",
    wsLive: false,
    triggerSync,
  }),
}));

vi.mock("@/shared/lib/uiQuery", () => ({
  useUiDrawer: () => ({
    drawer: null,
    openDrawer,
    closeDrawer,
  }),
}));

vi.mock("@/shared/lib/pwa/pwaUpdate", () => ({
  usePwaUpdate: () => ({
    needRefresh: false,
    updateServiceWorker: vi.fn(),
  }),
}));

vi.mock("@/widgets/ai-chat", () => ({
  AiChatDock: ({ openRequestNonce }: { openRequestNonce?: number }) => (
    <div data-testid="ai-chat-nonce" data-nonce={String(openRequestNonce ?? 0)}>
      {openRequestNonce && openRequestNonce > 0 ? "聊聊已開啟" : null}
    </div>
  ),
}));

function renderShell() {
  return render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <AuthenticatedShell />
    </MemoryRouter>,
  );
}

describe("AuthenticatedShell command palette integration", () => {
  beforeEach(() => {
    openDrawer.mockReset();
    closeDrawer.mockReset();
    triggerSync.mockReset();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      transactions: [],
      categories: [],
      fundingLocations: [],
      rates: { rates: { TWD: 1 }, updated_at: 0 },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("toggles command palette with Cmd/Ctrl+K and ignores IME composition", async () => {
    renderShell();

    // Ignored during IME composition
    fireEvent.keyDown(window, { key: "k", ctrlKey: true, isComposing: true });
    expect(screen.queryByRole("dialog", { name: "全域命令面板" })).toBeNull();

    // Opens with Ctrl+K
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(
      await screen.findByRole("dialog", { name: "全域命令面板" }),
    ).toBeInTheDocument();

    // Closes with Meta+K
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "全域命令面板" })).toBeNull();
    });
  });

  it("opens command palette from AppHeader quick search button", async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole("button", { name: /快速搜尋/ }));
    expect(
      await screen.findByRole("dialog", { name: "全域命令面板" }),
    ).toBeInTheDocument();
  });

  it("increments openRequestNonce and opens AiStreamPractice when selecting 開啟聊聊", async () => {
    const user = userEvent.setup();
    renderShell();

    expect(screen.getByTestId("ai-chat-nonce")).toHaveAttribute(
      "data-nonce",
      "0",
    );

    await user.click(screen.getByRole("button", { name: /快速搜尋/ }));
    await screen.findByRole("dialog", { name: "全域命令面板" });

    await user.click(screen.getByRole("option", { name: /開啟聊聊/ }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "全域命令面板" })).toBeNull();
    });
    expect(screen.getByTestId("ai-chat-nonce")).toHaveAttribute(
      "data-nonce",
      "1",
    );
    expect(screen.getByText("聊聊已開啟")).toBeInTheDocument();
  });
});
