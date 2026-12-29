import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import type { Transaction } from "@/shared/model/finance/types";
import { usePersonalTxDeepLink } from "./usePersonalTxDeepLink";

const seedTx: Transaction = {
  id: "tx-open",
  date: "2026-11-01",
  amount: -100,
  currency: "TWD",
  exchange_rate: 1,
  category_id: "c1",
  source_funding_id: "cash",
  dest_funding_id: null,
  description: "",
  is_deleted: 0,
  kind: "cash",
  position_id: null,
  quantity: null,
  updated_at: 1,
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const urlUpdates: string[] = [];

function Wrap({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter
        searchParams="tx=tx-open"
        onUrlUpdate={({ searchParams }) => {
          urlUpdates.push(searchParams.toString());
        }}
      >
        {children}
      </NuqsTestingAdapter>
    </QueryClientProvider>
  );
}

type OpenEditFn = (txId: string) => void;
type CloseDrawerFn = () => void;

function baseWs(
  over: Partial<{
    transactions: Transaction[];
    listedTxs: Transaction[];
    remoteTxs: Transaction[] | null;
    remoteLoading: boolean;
    hasRemoteList: boolean;
    drawerOpen: boolean;
    editingTxId: string | null;
    openEdit: OpenEditFn;
    closeDrawer: CloseDrawerFn;
  }> = {},
) {
  return {
    transactions: over.transactions ?? [seedTx],
    listedTxs:
      over.listedTxs ??
      (over.transactions !== undefined ? over.transactions : [seedTx]),
    remoteTxs: over.remoteTxs === undefined ? [seedTx] : over.remoteTxs,
    remoteLoading: over.remoteLoading ?? false,
    hasRemoteList: over.hasRemoteList ?? true,
    drawerOpen: over.drawerOpen ?? false,
    editingTxId: over.editingTxId ?? (null as string | null),
    openEdit: over.openEdit ?? vi.fn<OpenEditFn>(),
    closeDrawer: over.closeDrawer ?? vi.fn<CloseDrawerFn>(),
  };
}

function txCleared() {
  return urlUpdates.some((u) => !new URLSearchParams(u).has("tx"));
}

describe("usePersonalTxDeepLink", () => {
  beforeEach(() => {
    urlUpdates.length = 0;
  });

  it("opens edit when tx id is in URL and row exists", async () => {
    const openEdit = vi.fn<OpenEditFn>();
    renderHook(() => usePersonalTxDeepLink(baseWs({ openEdit })), {
      wrapper: Wrap,
    });

    await waitFor(() => {
      expect(openEdit).toHaveBeenCalledWith("tx-open");
    });
  });

  it("keeps ?tx= on mount while drawer open is still pending", async () => {
    const openEdit = vi.fn<OpenEditFn>();
    renderHook(
      () =>
        usePersonalTxDeepLink(
          baseWs({
            openEdit,
            drawerOpen: false,
            editingTxId: null,
          }),
        ),
      { wrapper: Wrap },
    );

    await waitFor(() => {
      expect(openEdit).toHaveBeenCalledWith("tx-open");
    });

    expect(txCleared()).toBe(false);
  });

  it("clears ?tx= for invalid id when not loading", async () => {
    const openEdit = vi.fn<OpenEditFn>();
    renderHook(
      () =>
        usePersonalTxDeepLink(
          baseWs({
            openEdit,
            transactions: [],
            listedTxs: [],
            remoteTxs: [],
            remoteLoading: false,
            hasRemoteList: true,
          }),
        ),
      { wrapper: Wrap },
    );

    await waitFor(() => {
      expect(txCleared()).toBe(true);
    });
    expect(openEdit).not.toHaveBeenCalled();
  });

  it("does not clear ?tx= before personal reads are ready", async () => {
    setPersonalReadsReady(false);
    const openEdit = vi.fn<OpenEditFn>();
    renderHook(
      () =>
        usePersonalTxDeepLink(
          baseWs({
            openEdit,
            transactions: [],
            listedTxs: [],
            remoteTxs: null,
            remoteLoading: false,
            hasRemoteList: false,
          }),
        ),
      { wrapper: Wrap },
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(openEdit).not.toHaveBeenCalled();
    expect(txCleared()).toBe(false);
    await act(async () => {
      setPersonalReadsReady(true);
    });
    expect(txCleared()).toBe(false);
  });

  it("waits while remoteLoading then opens when row arrives", async () => {
    const openEdit = vi.fn<OpenEditFn>();
    const { rerender } = renderHook(({ ws }) => usePersonalTxDeepLink(ws), {
      initialProps: {
        ws: baseWs({
          openEdit,
          transactions: [],
          listedTxs: [],
          remoteTxs: null,
          remoteLoading: true,
        }),
      },
      wrapper: Wrap,
    });

    await act(async () => {
      await Promise.resolve();
    });
    expect(openEdit).not.toHaveBeenCalled();
    expect(txCleared()).toBe(false);

    await act(async () => {
      rerender({
        ws: baseWs({
          openEdit,
          transactions: [seedTx],
          remoteTxs: [seedTx],
          remoteLoading: false,
        }),
      });
    });

    await waitFor(() => {
      expect(openEdit).toHaveBeenCalledWith("tx-open");
    });
    expect(txCleared()).toBe(false);
  });

  it("clears ?tx= after linked open then drawer closes (save/delete path)", async () => {
    const openEdit = vi.fn<OpenEditFn>();
    const { rerender } = renderHook(({ ws }) => usePersonalTxDeepLink(ws), {
      initialProps: {
        ws: baseWs({
          openEdit,
          drawerOpen: false,
          editingTxId: null,
        }),
      },
      wrapper: Wrap,
    });

    await waitFor(() => {
      expect(openEdit).toHaveBeenCalledWith("tx-open");
    });

    await act(async () => {
      rerender({
        ws: baseWs({
          openEdit,
          drawerOpen: true,
          editingTxId: "tx-open",
        }),
      });
    });

    await act(async () => {
      rerender({
        ws: baseWs({
          openEdit,
          drawerOpen: false,
          editingTxId: null,
        }),
      });
    });

    await waitFor(() => {
      expect(txCleared()).toBe(true);
    });
  });

  it("does not open non-cash kind and clears ?tx= when loaded", async () => {
    const openEdit = vi.fn<OpenEditFn>();
    const buy: Transaction = { ...seedTx, kind: "buy" };
    renderHook(
      () =>
        usePersonalTxDeepLink(
          baseWs({
            openEdit,
            transactions: [buy],
            listedTxs: [buy],
            remoteTxs: [buy],
            remoteLoading: false,
            hasRemoteList: true,
          }),
        ),
      { wrapper: Wrap },
    );

    await waitFor(() => {
      expect(txCleared()).toBe(true);
    });
    expect(openEdit).not.toHaveBeenCalled();
  });
});
