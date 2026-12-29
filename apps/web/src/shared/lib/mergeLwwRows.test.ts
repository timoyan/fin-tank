import { describe, expect, it } from "vitest";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";

type Row = { id: string; updated_at: number; name: string };

const row = (id: string, updated_at: number, name: string): Row => ({
  id,
  updated_at,
  name,
});

describe("mergeLwwRows", () => {
  it("returns exactly the server rows when the store is empty", () => {
    const server = [row("a", 2, "伺服器"), row("b", 3, "伺服器 B")];
    expect(mergeLwwRows(server, [])).toEqual(server);
  });

  it("treats a non-array payload as empty instead of throwing", () => {
    const store = [row("a", 1, "本地")];
    expect(
      mergeLwwRows({ ledgers: store } as unknown as readonly Row[], store),
    ).toEqual(store);
  });

  it("returns the store rows when the server has nothing yet", () => {
    const store = [row("a", 1, "本地")];
    expect(mergeLwwRows([], store)).toEqual(store);
  });

  it("takes the server row only when it is strictly newer", () => {
    const store = [row("a", 5, "本地新"), row("b", 1, "本地舊")];
    const server = [row("a", 4, "伺服器舊"), row("b", 2, "伺服器新")];

    const merged = mergeLwwRows(server, store);

    expect(merged.find((r) => r.id === "a")?.name).toBe("本地新");
    expect(merged.find((r) => r.id === "b")?.name).toBe("伺服器新");
  });

  it("keeps the local row on an updated_at tie", () => {
    const merged = mergeLwwRows([row("a", 7, "伺服器")], [row("a", 7, "本地")]);
    expect(merged).toEqual([row("a", 7, "本地")]);
  });

  it("keeps a local-only row that has not been pushed yet", () => {
    const merged = mergeLwwRows(
      [row("a", 1, "伺服器")],
      [row("a", 1, "本地"), row("local-only", 9, "未同步")],
    );
    expect(merged.map((r) => r.id).sort()).toEqual(["a", "local-only"]);
  });

  it("never lets a row's updated_at decrease", () => {
    const store = [row("a", 100, "本地")];
    const merged = mergeLwwRows([row("a", 50, "伺服器")], store);
    expect(merged[0].updated_at).toBe(100);
  });

  it("does not mutate either input array", () => {
    const server = [row("a", 2, "伺服器")];
    const store = [row("a", 1, "本地")];
    mergeLwwRows(server, store);
    expect(server).toEqual([row("a", 2, "伺服器")]);
    expect(store).toEqual([row("a", 1, "本地")]);
  });
});
