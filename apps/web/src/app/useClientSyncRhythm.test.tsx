import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  renderHook,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import {
  createMemoryRouter,
  MemoryRouter,
  RouterProvider,
} from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  sharedPollInputs,
  useClientSyncRhythm,
} from "@/app/useClientSyncRhythm";
import { queryKeys } from "@/shared/api/queryKeys";
import type { AuthUser } from "@/shared/auth/authApi";
import {
  clearPersonalBootSyncArm,
  getPersonalReadsReady,
  setPersonalReadsReady,
} from "@/shared/lib/personalReadsGate";
import {
  getShareLedgerReadsReady,
  setShareLedgerReadsReady,
} from "@/shared/lib/shareLedgerReadsGate";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  PortfolioBook,
  PortfolioMember,
} from "@/shared/model/finance/types";
import {
  connectLedgerPushWs,
  isLedgerPushWsConnected,
  nudgeLedgerPushWsReconnect,
} from "@/shared/sync/ledgerPushWs";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";
import { needsAnySharedPoll } from "@/shared/sync/syncScope";

const runClientSync = vi.fn();

vi.mock("@/shared/sync/runClientSync", () => ({
  runClientSync: (...args: unknown[]) => runClientSync(...args),
  applyDueSchedules: vi.fn(),
}));

const useSyncWhileVisible = vi.fn();

vi.mock("@/shared/sync/syncWhileVisible", () => ({
  useSyncWhileVisible: (...args: unknown[]) => useSyncWhileVisible(...args),
}));

vi.mock("@/shared/sync/ledgerPushWs", () => ({
  connectLedgerPushWs: vi.fn(() => ({ close: vi.fn() })),
  closeLedgerPushWs: vi.fn(),
  isLedgerPushWsConnected: vi.fn(() => false),
  nudgeLedgerPushWsReconnect: vi.fn(),
}));

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: vi.fn(() => ({
      json: vi.fn().mockResolvedValue({ rates: {}, updated_at: Date.now() }),
    })),
  },
}));

const me: AuthUser = { id: "u1", email: "a@b.com", nickname: "N" };

function wrapperFor(path = "/", client?: QueryClient) {
  const queryClient =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  return function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
      </QueryClientProvider>
    );
  };
}

function RhythmHost({ user }: { user: AuthUser | null }) {
  useClientSyncRhythm(user);
  return null;
}

function renderRhythmAt(path: string, user: AuthUser | null = me) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [{ path: "*", element: <RhythmHost user={user} /> }],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}

describe("useClientSyncRhythm", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    runClientSync.mockReset();
    runClientSync.mockResolvedValue(undefined);
    useSyncWhileVisible.mockReset();
    vi.mocked(isLedgerPushWsConnected).mockReturnValue(false);
    clearPersonalBootSyncArm();
    setPersonalReadsReady(true);
    setShareLedgerReadsReady(false);
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => true,
    });
    useFinanceStore.setState({
      ledgers: [],
      ledgerMembers: [],
      portfolioBooks: [],
      portfolioMembers: [],
    });
  });

  it("does not call runClientSync without a user", async () => {
    renderHook(() => useClientSyncRhythm(null), { wrapper: wrapperFor() });
    await act(async () => {
      await Promise.resolve();
    });
    expect(runClientSync).not.toHaveBeenCalled();
  });

  it("nudgeLedgerPushWsReconnect on manual triggerSync while online", async () => {
    const { result } = renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor(),
    });
    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalled();
    });
    vi.mocked(nudgeLedgerPushWsReconnect).mockClear();
    act(() => {
      result.current.triggerSync("all");
    });
    expect(nudgeLedgerPushWsReconnect).toHaveBeenCalled();
  });

  it("gates personal reads until the first sync settles", async () => {
    let resolveSync!: () => void;
    runClientSync.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSync = resolve;
        }),
    );

    renderHook(() => useClientSyncRhythm(me), { wrapper: wrapperFor() });

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalled();
    });
    expect(getPersonalReadsReady()).toBe(false);

    await act(async () => {
      resolveSync();
    });
    await waitFor(() => {
      expect(getPersonalReadsReady()).toBe(true);
    });
  });

  it("opens the reads gate without invalidate; later personal sync invalidates", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    let resolveSync!: () => void;
    runClientSync.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSync = resolve;
        }),
    );

    const { result } = renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });

    await waitFor(() => expect(runClientSync).toHaveBeenCalled());
    expect(getPersonalReadsReady()).toBe(false);

    await act(async () => {
      resolveSync();
    });
    await waitFor(() => expect(getPersonalReadsReady()).toBe(true));
    expect(invalidateSpy).not.toHaveBeenCalled();

    runClientSync.mockResolvedValue(undefined);
    await act(async () => {
      result.current.triggerSync("personal");
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalled();
    });
  });

  it("first settle invalidates persisted rows before opening the reads gate", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(queryKeys.shared.ledgers.list, { ledgers: [] });
    const readyDuringInvalidate: boolean[] = [];
    const invalidateSpy = vi
      .spyOn(client, "invalidateQueries")
      .mockImplementation((async () => {
        readyDuringInvalidate.push(getPersonalReadsReady());
        return undefined;
      }) as typeof client.invalidateQueries);

    let resolveSync!: () => void;
    runClientSync.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSync = resolve;
        }),
    );

    renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });

    await waitFor(() => expect(runClientSync).toHaveBeenCalled());
    await act(async () => {
      resolveSync();
    });
    await waitFor(() => expect(getPersonalReadsReady()).toBe(true));
    expect(invalidateSpy).toHaveBeenCalled();
    expect(readyDuringInvalidate.length).toBeGreaterThan(0);
    expect(readyDuringInvalidate.every((ready) => ready === false)).toBe(true);
  });

  it("triggerSync distinguishes all, personal, and ledgers", async () => {
    const { result } = renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor(),
    });

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "all",
        userId: "u1",
      });
    });

    await act(async () => {
      result.current.triggerSync("personal");
    });
    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "personal",
        userId: "u1",
      });
    });

    await act(async () => {
      result.current.triggerSync("ledgers");
    });
    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "ledgers",
        userId: "u1",
      });
    });
  });

  it("shouldPoll is true when only multi-member portfolio books need freshness", async () => {
    const book: PortfolioBook = {
      id: "B1",
      name: "B1",
      currency: "TWD",
      status: "open",
      owner_user_id: "u1",
      sharing_paused: 0,
      sharing_paused_at: null,
      updated_at: 1,
      is_deleted: 0,
    };
    const members: PortfolioMember[] = [
      {
        book_id: "B1",
        user_id: "u1",
        role: "editor",
        nickname: null,
        updated_at: 1,
      },
      {
        book_id: "B1",
        user_id: "u2",
        role: "editor",
        nickname: null,
        updated_at: 1,
      },
    ];
    useFinanceStore.setState({
      ledgers: [],
      ledgerMembers: [],
      portfolioBooks: [book],
      portfolioMembers: members,
    });

    renderHook(() => useClientSyncRhythm(me), { wrapper: wrapperFor() });

    await waitFor(() => {
      expect(useSyncWhileVisible).toHaveBeenCalled();
    });
    const opts = useSyncWhileVisible.mock.calls.at(-1)?.[0] as {
      shouldPoll: () => boolean;
    };
    expect(opts.shouldPoll()).toBe(true);
  });

  it("sharedPollInputs merges RQ list when store is empty", () => {
    useFinanceStore.setState({
      ledgers: [],
      ledgerMembers: [],
      portfolioBooks: [],
      portfolioMembers: [],
    });
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const book: PortfolioBook = {
      id: "B-rq",
      name: "RQ",
      currency: "TWD",
      status: "open",
      owner_user_id: "u1",
      sharing_paused: 0,
      sharing_paused_at: null,
      updated_at: 1,
      is_deleted: 0,
    };
    qc.setQueryData(queryKeys.shared.portfolio.books, [book]);
    const snap = sharedPollInputs(qc);
    expect(snap.books).toEqual([expect.objectContaining({ id: "B-rq" })]);
    expect(
      needsAnySharedPoll(
        snap.ledgers,
        snap.ledgerMembers,
        snap.books,
        snap.portfolioMembers,
      ),
    ).toBe(true);
  });

  it("sharedPollInputs reads raw catalog GET bodies without throwing", () => {
    useFinanceStore.setState({
      ledgers: [],
      ledgerMembers: [],
      portfolioBooks: [],
      portfolioMembers: [],
    });
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    qc.setQueryData(queryKeys.shared.ledgers.list, {
      ledgers: [
        {
          id: "L-raw",
          name: "帳本",
          start_date: "2026-01-01",
          end_date: null,
          note: null,
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 2,
          is_deleted: 0,
        },
      ],
    });
    qc.setQueryData(queryKeys.shared.portfolio.books, {
      portfolioBooks: [
        {
          id: "B-raw",
          name: "投資",
          currency: "TWD",
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 2,
          is_deleted: 0,
        },
      ],
    });

    const snap = sharedPollInputs(qc);
    expect(snap.ledgers.map((row) => row.id)).toEqual(["L-raw"]);
    expect(snap.books.map((row) => row.id)).toEqual(["B-raw"]);
  });

  it("onFocusSync pulls ledgers while on /share", async () => {
    renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/share"),
    });

    await waitFor(() => {
      expect(useSyncWhileVisible).toHaveBeenCalled();
    });
    const opts = useSyncWhileVisible.mock.calls.at(-1)?.[0] as {
      onFocusSync: () => void;
    };

    runClientSync.mockClear();
    await act(async () => {
      opts.onFocusSync();
    });
    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "ledgers",
        userId: "u1",
      });
    });
  });

  it("onFocusSync skips ledgers on /share when push is connected", async () => {
    vi.mocked(isLedgerPushWsConnected).mockReturnValue(true);
    renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/share"),
    });

    await waitFor(() => {
      expect(useSyncWhileVisible).toHaveBeenCalled();
    });
    const opts = useSyncWhileVisible.mock.calls.at(-1)?.[0] as {
      onFocusSync: () => void;
    };

    runClientSync.mockClear();
    await act(async () => {
      opts.onFocusSync();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(runClientSync).not.toHaveBeenCalled();
  });

  it("invalidates per sync scope: personal, ledgers, all", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    const { result } = renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });

    // Boot settle is the first of the session: it opens the gate only.
    await waitFor(() => expect(getPersonalReadsReady()).toBe(true));
    expect(invalidateSpy).not.toHaveBeenCalled();

    const invalidatedKeys = () =>
      invalidateSpy.mock.calls.map((c) =>
        JSON.stringify((c[0] as { queryKey: unknown }).queryKey),
      );

    await act(async () => {
      result.current.triggerSync("personal");
    });
    await waitFor(() => expect(invalidateSpy).toHaveBeenCalled());
    expect(invalidatedKeys()).toEqual([JSON.stringify(queryKeys.personal.all)]);

    invalidateSpy.mockClear();
    await act(async () => {
      result.current.triggerSync("ledgers");
    });
    await waitFor(() => expect(invalidateSpy).toHaveBeenCalled());
    expect(invalidatedKeys()).toEqual([JSON.stringify(queryKeys.shared.all)]);

    invalidateSpy.mockClear();
    await act(async () => {
      result.current.triggerSync("all");
    });
    await waitFor(() => expect(invalidateSpy).toHaveBeenCalledTimes(2));
    expect(invalidatedKeys().sort()).toEqual(
      [
        JSON.stringify(queryKeys.personal.all),
        JSON.stringify(queryKeys.shared.all),
      ].sort(),
    );
  });

  it("quiet P4 pull (invalidate []) does not fall back to scope-root wipe", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    const { result } = renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });
    await waitFor(() => expect(getPersonalReadsReady()).toBe(true));
    invalidateSpy.mockClear();

    runClientSync.mockResolvedValue({
      serverTime: 1,
      invalidate: [],
    });
    await act(async () => {
      result.current.triggerSync("personal");
    });
    await waitFor(() => expect(runClientSync).toHaveBeenCalled());
    // Allow microtasks; quiet pull must not invalidate
    await act(async () => {
      await Promise.resolve();
    });
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it("honors pull invalidate domains instead of scope roots when present", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    const { result } = renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });
    await waitFor(() => expect(getPersonalReadsReady()).toBe(true));
    invalidateSpy.mockClear();

    runClientSync.mockResolvedValue({
      serverTime: 1,
      invalidate: ["funding", "ledgers"],
    });
    await act(async () => {
      result.current.triggerSync("all");
    });
    await waitFor(() => expect(invalidateSpy).toHaveBeenCalled());
    const keys = invalidateSpy.mock.calls.map((c) =>
      JSON.stringify((c[0] as { queryKey: unknown }).queryKey),
    );
    expect(keys).toContain(JSON.stringify(queryKeys.personal.catalog.banks));
    expect(keys).toContain(JSON.stringify(queryKeys.shared.ledgers.all));
    expect(keys).not.toContain(JSON.stringify(queryKeys.personal.all));
  });

  it("a first ledgers settle opens the gate without invalidating either family", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    let resolveSync!: () => void;
    runClientSync.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSync = resolve;
        }),
    );

    const { result } = renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });
    await waitFor(() => expect(runClientSync).toHaveBeenCalled());
    expect(getPersonalReadsReady()).toBe(false);

    await act(async () => {
      result.current.triggerSync("ledgers");
      resolveSync();
    });
    await waitFor(() => expect(getPersonalReadsReady()).toBe(true));
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it("a sync error opens the gate without invalidating", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    runClientSync.mockRejectedValue(new Error("offline"));

    renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });

    await waitFor(() => expect(getPersonalReadsReady()).toBe(true));
    expect(invalidateSpy).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("clears personal and shared in-memory cache when user logs out", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const removeSpy = vi.spyOn(client, "removeQueries");

    const { rerender } = renderHook(
      ({ user }: { user: AuthUser | null }) => useClientSyncRhythm(user),
      {
        initialProps: { user: me as AuthUser | null },
        wrapper: wrapperFor("/", client),
      },
    );

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalled();
    });
    removeSpy.mockClear();

    rerender({ user: null });

    await waitFor(() => expect(removeSpy).toHaveBeenCalledTimes(2));
    expect(
      removeSpy.mock.calls.map((c) =>
        JSON.stringify((c[0] as { queryKey: unknown }).queryKey),
      ),
    ).toEqual([
      JSON.stringify(queryKeys.personal.all),
      JSON.stringify(queryKeys.shared.all),
    ]);
  });

  it("entering /share heals once with ledgers pullSince=0; re-entry is incremental", async () => {
    const { router } = renderRhythmAt("/share");

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "ledgers",
        userId: "u1",
        pullSince: 0,
      });
    });
    await waitFor(() => expect(getShareLedgerReadsReady()).toBe(true));

    runClientSync.mockClear();
    await act(async () => {
      await router.navigate("/");
    });
    await act(async () => {
      await router.navigate("/share");
    });

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "ledgers",
        userId: "u1",
      });
    });
    expect(runClientSync.mock.calls.map((c) => c[0])).toEqual([
      { scope: "ledgers", userId: "u1" },
    ]);
    await waitFor(() => expect(getShareLedgerReadsReady()).toBe(true));
  });

  it("does not unlock shareLedgerReadsReady on write push sync (skipPull=true), only on following pull", async () => {
    const { result } = renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/"),
    });

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "all",
        userId: "u1",
      });
    });

    runClientSync.mockClear();
    setShareLedgerReadsReady(false);

    act(() => {
      result.current.triggerSync("all", { skipPull: true });
    });

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "all",
        userId: "u1",
        skipPull: true,
      });
    });
    expect(getShareLedgerReadsReady()).toBe(false);

    act(() => {
      result.current.triggerSync("all");
    });

    await waitFor(() => {
      expect(runClientSync).toHaveBeenLastCalledWith({
        scope: "all",
        userId: "u1",
      });
    });
    await waitFor(() => expect(getShareLedgerReadsReady()).toBe(true));
  });

  it("unlocks shareLedgerReadsReady when boot all + /share ledgers + triggerSync(all) merge into all", async () => {
    let resolveBoot!: () => void;
    let resolveMerged!: () => void;
    runClientSync
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveBoot = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveMerged = resolve;
          }),
      );

    const { result } = renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/share"),
    });

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledTimes(1);
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "all",
        userId: "u1",
      });
    });

    expect(getShareLedgerReadsReady()).toBe(false);

    // While boot "all" is in-flight, /share queued "ledgers" (pullSince: 0).
    // Calling triggerSync("all") merges pending into "all" (pullSince: 0).
    act(() => {
      result.current.triggerSync("all");
    });

    await act(async () => {
      resolveBoot();
      await Promise.resolve();
    });

    // Boot settled via openingReads guard — share reads stay gated until follow-up settles.
    expect(getShareLedgerReadsReady()).toBe(false);
    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledTimes(2);
      expect(runClientSync).toHaveBeenLastCalledWith({
        scope: "all",
        userId: "u1",
        pullSince: 0,
      });
    });

    await act(async () => {
      resolveMerged();
      await Promise.resolve();
    });

    await waitFor(() => expect(getShareLedgerReadsReady()).toBe(true));
  });

  it("offline /share visit does not burn heal; heals after online", async () => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    renderRhythmAt("/share");
    await act(async () => {
      await Promise.resolve();
    });
    const healCalls = runClientSync.mock.calls.filter(
      (c) =>
        typeof c[0] === "object" &&
        c[0] != null &&
        (c[0] as { pullSince?: number }).pullSince === 0,
    );
    expect(healCalls).toHaveLength(0);

    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => true,
    });
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "ledgers",
        userId: "u1",
        pullSince: 0,
      });
    });
  });

  it("re-entering /share skips incremental sync when push is connected", async () => {
    const { router } = renderRhythmAt("/share");

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "ledgers",
        userId: "u1",
        pullSince: 0,
      });
    });

    vi.mocked(isLedgerPushWsConnected).mockReturnValue(true);
    runClientSync.mockClear();
    await act(async () => {
      await router.navigate("/");
    });
    await act(async () => {
      await router.navigate("/share");
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(runClientSync).not.toHaveBeenCalled();
  });

  it("logout clears /share heal so the next login heals again", async () => {
    const { rerender } = renderHook(
      ({ user }: { user: AuthUser | null }) => useClientSyncRhythm(user),
      {
        initialProps: { user: me as AuthUser | null },
        wrapper: wrapperFor("/share"),
      },
    );

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "ledgers",
        userId: "u1",
        pullSince: 0,
      });
    });

    clearPersonalBootSyncArm();
    runClientSync.mockClear();
    rerender({ user: null });
    await act(async () => {
      await Promise.resolve();
    });

    rerender({ user: me });
    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "ledgers",
        userId: "u1",
        pullSince: 0,
      });
    });
  });

  it("ledger_dirty invalidates ledgers without sync pull", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    setPersonalReadsReady(true);
    runClientSync.mockResolvedValue({ invalidate: [] });

    renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });
    await waitFor(() => {
      expect(vi.mocked(connectLedgerPushWs)).toHaveBeenCalled();
    });
    const handlers = vi.mocked(connectLedgerPushWs).mock.calls.at(-1)?.[0] as {
      onLedgerDirty?: (ids: string[], at: number) => void;
    };
    runClientSync.mockClear();
    invalidateSpy.mockClear();

    await act(async () => {
      handlers.onLedgerDirty?.(["L1"], 1);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 350));
    });

    expect(runClientSync).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: queryKeys.shared.ledgers.all,
    });
  });

  it("portfolio_dirty invalidates portfolio without sync pull", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    setPersonalReadsReady(true);
    runClientSync.mockResolvedValue({ invalidate: [] });

    renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });
    await waitFor(() => {
      expect(vi.mocked(connectLedgerPushWs)).toHaveBeenCalled();
    });
    const handlers = vi.mocked(connectLedgerPushWs).mock.calls.at(-1)?.[0] as {
      onPortfolioDirty?: (ids: string[], at: number) => void;
    };
    runClientSync.mockClear();
    invalidateSpy.mockClear();

    await act(async () => {
      handlers.onPortfolioDirty?.(["B1"], 1);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 350));
    });

    expect(runClientSync).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: queryKeys.shared.portfolio.all,
    });
  });

  it("burst ledger+portfolio dirty coalesces to one invalidate wave", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    setPersonalReadsReady(true);
    runClientSync.mockResolvedValue({ invalidate: [] });

    renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });
    await waitFor(() => {
      expect(vi.mocked(connectLedgerPushWs)).toHaveBeenCalled();
    });
    const handlers = vi.mocked(connectLedgerPushWs).mock.calls.at(-1)?.[0] as {
      onLedgerDirty?: (ids: string[], at: number) => void;
      onPortfolioDirty?: (ids: string[], at: number) => void;
    };
    runClientSync.mockClear();
    invalidateSpy.mockClear();

    await act(async () => {
      handlers.onLedgerDirty?.(["L1"], 1);
      handlers.onPortfolioDirty?.(["B1"], 2);
      handlers.onLedgerDirty?.(["L2"], 3);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 350));
    });

    expect(runClientSync).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: queryKeys.shared.ledgers.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: queryKeys.shared.portfolio.all,
    });
  });

  it("onPoll still triggers ledgers sync when push is disconnected", async () => {
    renderHook(() => useClientSyncRhythm(me), { wrapper: wrapperFor() });

    await waitFor(() => {
      expect(useSyncWhileVisible).toHaveBeenCalled();
    });
    const opts = useSyncWhileVisible.mock.calls.at(-1)?.[0] as {
      onPoll: () => void;
      shouldPoll: () => boolean;
    };

    runClientSync.mockClear();
    await act(async () => {
      opts.onPoll();
    });
    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "ledgers",
        userId: "u1",
      });
    });
  });

  it("shouldPoll is false when push is connected even if shared books need poll", async () => {
    const book: PortfolioBook = {
      id: "B1",
      name: "B1",
      currency: "TWD",
      status: "open",
      owner_user_id: "u1",
      sharing_paused: 0,
      sharing_paused_at: null,
      updated_at: 1,
      is_deleted: 0,
    };
    const members: PortfolioMember[] = [
      {
        book_id: "B1",
        user_id: "u1",
        role: "editor",
        nickname: null,
        updated_at: 1,
      },
      {
        book_id: "B1",
        user_id: "u2",
        role: "editor",
        nickname: null,
        updated_at: 1,
      },
    ];
    useFinanceStore.setState({
      ledgers: [],
      ledgerMembers: [],
      portfolioBooks: [book],
      portfolioMembers: members,
    });
    vi.mocked(isLedgerPushWsConnected).mockReturnValue(true);

    renderHook(() => useClientSyncRhythm(me), { wrapper: wrapperFor() });

    await waitFor(() => {
      expect(useSyncWhileVisible).toHaveBeenCalled();
    });
    const opts = useSyncWhileVisible.mock.calls.at(-1)?.[0] as {
      shouldPoll: () => boolean;
    };
    expect(opts.shouldPoll()).toBe(false);
  });

  it("personal_dirty invalidates personal domains without sync pull", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    setPersonalReadsReady(true);
    runClientSync.mockResolvedValue({ invalidate: [] });

    renderHook(() => useClientSyncRhythm(me), {
      wrapper: wrapperFor("/", client),
    });
    await waitFor(() => {
      expect(vi.mocked(connectLedgerPushWs)).toHaveBeenCalled();
    });
    const handlers = vi.mocked(connectLedgerPushWs).mock.calls.at(-1)?.[0] as {
      onPersonalDirty?: (domains: string[], at: number) => void;
    };
    runClientSync.mockClear();
    invalidateSpy.mockClear();

    await act(async () => {
      handlers.onPersonalDirty?.(
        ["transactions", "stats", "funding", "ledgers"],
        1,
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 350));
    });

    expect(runClientSync).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: queryKeys.personal.transactions.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: queryKeys.personal.stats.all,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: queryKeys.personal.catalog.funding,
    });
    expect(invalidateSpy).not.toHaveBeenCalledWith({
      queryKey: queryKeys.shared.ledgers.all,
    });
  });

  it("write-triggered sync passes skipPull when push is connected", async () => {
    vi.mocked(isLedgerPushWsConnected).mockReturnValue(true);
    renderHook(() => useClientSyncRhythm(me), { wrapper: wrapperFor() });

    await waitFor(() => expect(runClientSync).toHaveBeenCalled());
    runClientSync.mockClear();

    await act(async () => {
      requestSyncOnWrite(0);
    });

    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "all",
        userId: "u1",
        skipPull: true,
      });
    });
  });

  it("onFocusSync skips personal sync when push is connected", async () => {
    vi.mocked(isLedgerPushWsConnected).mockReturnValue(true);
    renderHook(() => useClientSyncRhythm(me), { wrapper: wrapperFor("/") });

    await waitFor(() => {
      expect(useSyncWhileVisible).toHaveBeenCalled();
    });
    const opts = useSyncWhileVisible.mock.calls.at(-1)?.[0] as {
      onFocusSync: () => void;
    };

    runClientSync.mockClear();
    await act(async () => {
      opts.onFocusSync();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(runClientSync).not.toHaveBeenCalled();
  });

  it("onFocusSync still personal-syncs when push is down", async () => {
    vi.mocked(isLedgerPushWsConnected).mockReturnValue(false);
    renderHook(() => useClientSyncRhythm(me), { wrapper: wrapperFor("/") });

    await waitFor(() => {
      expect(useSyncWhileVisible).toHaveBeenCalled();
    });
    await waitFor(() => expect(getPersonalReadsReady()).toBe(true));
    // Past focus cooldown after boot settle.
    const realNow = Date.now();
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(realNow + 10_000);
    const opts = useSyncWhileVisible.mock.calls.at(-1)?.[0] as {
      onFocusSync: () => void;
    };

    runClientSync.mockClear();
    await act(async () => {
      opts.onFocusSync();
    });
    await waitFor(() => {
      expect(runClientSync).toHaveBeenCalledWith({
        scope: "personal",
        userId: "u1",
      });
    });
    nowSpy.mockRestore();
  });
});
