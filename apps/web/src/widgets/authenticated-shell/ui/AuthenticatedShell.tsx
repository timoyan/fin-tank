import type React from "react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { useShallow } from "zustand/shallow";
import { useUiDrawer } from "@/shared/lib/uiQuery";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import { SkipToMain } from "@/shared/ui/SkipToMain";
import { AiChatDock } from "@/widgets/ai-chat";
import AppHeader from "@/widgets/app-header";

const CommandPalette = lazy(() =>
  import("@/features/command-palette").then((m) => ({
    default: m.CommandPalette,
  })),
);

function ConnectedCommandPalette({
  open,
  onClose,
  onNavigate,
  onOpenRecord,
  onOpenChat,
  onOpenRates,
  onSyncAll,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (to: string) => void;
  onOpenRecord: () => void;
  onOpenChat: () => void;
  onOpenRates: () => void;
  onSyncAll: () => void;
}) {
  const { transactions, categories, fundingLocations } = useFinanceStore(
    useShallow((s) => ({
      transactions: s.transactions,
      categories: s.categories,
      fundingLocations: s.fundingLocations,
    })),
  );

  return (
    <CommandPalette
      open={open}
      onClose={onClose}
      onNavigate={onNavigate}
      onOpenRecord={onOpenRecord}
      onOpenChat={onOpenChat}
      onOpenRates={onOpenRates}
      onSyncAll={onSyncAll}
      transactions={transactions}
      categories={categories}
      fundingLocations={fundingLocations}
    />
  );
}

/** 登入後共用殼：左側欄 + 子路由內容 */
export default function AuthenticatedShell() {
  const navigate = useNavigate();
  const { openDrawer } = useUiDrawer();
  const { triggerSync } = useApp();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [chatOpenNonce, setChatOpenNonce] = useState(0);

  const openPalette = useCallback(() => {
    setPaletteOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    setPaletteOpen(false);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const shellStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "row",
    height: "100%",
    minWidth: 0,
    overflow: "hidden",
    background: "var(--ft-page-bg)",
    position: "relative",
  };

  return (
    <div style={shellStyle}>
      <SkipToMain />
      <AppHeader onOpenCommandPalette={openPalette} />
      <main
        id="main"
        tabIndex={-1}
        style={{ flex: 1, minWidth: 0, minHeight: 0, overflow: "hidden" }}
      >
        <Outlet />
      </main>
      <AiChatDock openRequestNonce={chatOpenNonce} />
      {paletteOpen ? (
        <Suspense fallback={null}>
          <ConnectedCommandPalette
            open={paletteOpen}
            onClose={closePalette}
            onNavigate={(to) => navigate(to)}
            onOpenRecord={() => navigate("/dashboard?action=record")}
            onOpenChat={() => setChatOpenNonce((n) => n + 1)}
            onOpenRates={() => openDrawer("rates")}
            onSyncAll={() => triggerSync("all")}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
