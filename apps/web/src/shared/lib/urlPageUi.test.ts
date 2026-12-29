import { describe, expect, it } from "vitest";
import {
  canonicalizeSearchForPath,
  mapLocationForViewport,
  mapTxEditDeepLink,
  normalizeSearchForPath,
  sanitizeSearchForPath,
} from "@/shared/lib/urlPageUi";

describe("mapTxEditDeepLink", () => {
  it("redirects tx query from dashboard to personal", () => {
    expect(mapTxEditDeepLink("/dashboard", "?tx=tx-1")).toEqual({
      pathname: "/personal",
      search: "?tx=tx-1",
    });
  });

  it("keeps global shell params when redirecting", () => {
    expect(mapTxEditDeepLink("/dashboard", "?tx=tx-1&drawer=rates")).toEqual({
      pathname: "/personal",
      search: "?tx=tx-1&drawer=rates",
    });
  });

  it("no-op on /personal", () => {
    expect(mapTxEditDeepLink("/personal", "?tx=tx-1")).toEqual({
      pathname: "/personal",
      search: "?tx=tx-1",
    });
  });
});

describe("sanitizeSearchForPath", () => {
  it("strips share keys on /dashboard and keeps path semantics (search only)", () => {
    expect(
      sanitizeSearchForPath("/dashboard", "?shareTab=portfolio&book=pbook_x"),
    ).toBe("");
  });

  it("strips personal tab on /share", () => {
    expect(sanitizeSearchForPath("/share", "?tab=invest&book=pbook_x")).toBe(
      "?book=pbook_x",
    );
  });

  it("strips personal loan on /share and /dashboard", () => {
    expect(sanitizeSearchForPath("/share", "?loan=loan1&book=pbook_x")).toBe(
      "?book=pbook_x",
    );
    expect(
      sanitizeSearchForPath("/dashboard", "?loan=loan1&drawer=rates"),
    ).toBe("?drawer=rates");
  });

  it("strips personal tx edit on /dashboard and keeps on /personal", () => {
    expect(sanitizeSearchForPath("/dashboard", "?tx=tx-1&drawer=rates")).toBe(
      "?drawer=rates",
    );
    expect(sanitizeSearchForPath("/personal", "?tx=tx-1")).toBe("?tx=tx-1");
  });

  it("keeps loan on /personal", () => {
    expect(sanitizeSearchForPath("/personal", "?loan=loan1&tab=loans")).toBe(
      "?loan=loan1&tab=loans",
    );
  });

  it("strips share keys on /personal", () => {
    expect(
      sanitizeSearchForPath("/personal", "?tab=tanks&shareTab=portfolio"),
    ).toBe("?tab=tanks");
  });

  it("keeps global shell keys on any path", () => {
    expect(
      sanitizeSearchForPath("/dashboard", "?drawer=settings&settingsTab=tanks"),
    ).toBe("?drawer=settings&settingsTab=tanks");
  });

  it("treats /schedule like workspace with no page-bound keys", () => {
    expect(
      sanitizeSearchForPath("/schedule", "?tab=invest&shareTab=portfolio"),
    ).toBe("");
    expect(
      sanitizeSearchForPath("/schedule", "?drawer=settings&settingsTab=banks"),
    ).toBe("?drawer=settings&settingsTab=banks");
  });

  it("keeps invite adjacent keys until handled", () => {
    expect(
      sanitizeSearchForPath("/dashboard", "?invite=tok&shareTab=ledgers"),
    ).toBe("?invite=tok");
    expect(sanitizeSearchForPath("/personal", "?bookInvite=tok&book=x")).toBe(
      "?bookInvite=tok",
    );
  });

  it("keeps share keys on /share", () => {
    expect(
      sanitizeSearchForPath("/share", "?shareTab=portfolio&book=pbook_x"),
    ).toBe("?shareTab=portfolio&book=pbook_x");
  });

  it("keeps tab on /more and strips irrelevant page keys", () => {
    expect(
      sanitizeSearchForPath(
        "/more",
        "?tab=schedule&shareTab=portfolio&loan=l1",
      ),
    ).toBe("?tab=schedule");
  });
});

describe("canonicalizeSearchForPath", () => {
  it("strips invalid tab on /more and clears settingsTab when tab is not settings", () => {
    expect(canonicalizeSearchForPath("/more", "?tab=invalid")).toBe("");
    expect(canonicalizeSearchForPath("/more", "?tab=schedule")).toBe(
      "?tab=schedule",
    );
    expect(
      canonicalizeSearchForPath("/more", "?settingsTab=categories&tab=rates"),
    ).toBe("?tab=rates");
    expect(
      canonicalizeSearchForPath(
        "/more",
        "?settingsTab=categories&tab=settings",
      ),
    ).toBe("?settingsTab=categories&tab=settings");
    expect(canonicalizeSearchForPath("/more", "?settingsTab=categories")).toBe(
      "",
    );
  });

  it("adds shareTab=portfolio when only book is set on /share", () => {
    expect(canonicalizeSearchForPath("/share", "?book=pbook_x")).toBe(
      "?book=pbook_x&shareTab=portfolio",
    );
  });

  it("adds shareTab=ledgers when ledger is set on /share", () => {
    expect(canonicalizeSearchForPath("/share", "?ledger=ledger-1")).toBe(
      "?ledger=ledger-1&shareTab=ledgers",
    );
  });

  it("prefers portfolio intent and clears ledger keys when both present", () => {
    expect(
      canonicalizeSearchForPath(
        "/share",
        "?book=pbook_x&ledger=ledger-1&shareTab=ledgers",
      ),
    ).toBe("?book=pbook_x&shareTab=portfolio");
  });

  it("rewrites personal tab=portfolio to invest", () => {
    expect(canonicalizeSearchForPath("/personal", "?tab=portfolio")).toBe(
      "?tab=invest",
    );
  });

  it("ensures tab=loans when loan is set on /personal", () => {
    expect(canonicalizeSearchForPath("/personal", "?loan=loan1")).toBe(
      "?loan=loan1&tab=loans",
    );
    expect(canonicalizeSearchForPath("/personal", "?tab=tx&loan=loan1")).toBe(
      "?tab=loans&loan=loan1",
    );
  });

  it("prefers tx edit over loan on /personal", () => {
    expect(
      canonicalizeSearchForPath("/personal", "?tx=tx-1&loan=loan1&tab=loans"),
    ).toBe("?tx=tx-1");
  });

  it("does not invent share keys on /dashboard", () => {
    expect(canonicalizeSearchForPath("/dashboard", "?book=pbook_x")).toBe(
      "?book=pbook_x",
    );
  });
});

describe("normalizeSearchForPath", () => {
  it("matches contract examples", () => {
    expect(
      normalizeSearchForPath("/share", "?shareTab=portfolio&book=pbook_x"),
    ).toBe("?shareTab=portfolio&book=pbook_x");

    expect(
      normalizeSearchForPath("/dashboard", "?shareTab=portfolio&book=pbook_x"),
    ).toBe("");

    expect(normalizeSearchForPath("/share", "?book=pbook_x")).toBe(
      "?book=pbook_x&shareTab=portfolio",
    );

    expect(normalizeSearchForPath("/share", "?tab=invest&book=pbook_x")).toBe(
      "?book=pbook_x&shareTab=portfolio",
    );

    expect(
      normalizeSearchForPath("/personal", "?tab=tanks&shareTab=portfolio"),
    ).toBe("?tab=tanks");

    expect(
      normalizeSearchForPath(
        "/dashboard",
        "?drawer=settings&settingsTab=tanks",
      ),
    ).toBe("?drawer=settings&settingsTab=tanks");
  });

  it("strips page keys but keeps drawer when mixed on dashboard", () => {
    expect(
      normalizeSearchForPath(
        "/dashboard",
        "?drawer=rates&shareTab=portfolio&book=x",
      ),
    ).toBe("?drawer=rates");
  });
});

describe("mapLocationForViewport", () => {
  it("maps /schedule and settings/rates drawers to /more?tab=... on mobile", () => {
    expect(mapLocationForViewport(true, "/schedule", "")).toEqual({
      pathname: "/more",
      search: "?tab=schedule",
    });
    expect(
      mapLocationForViewport(
        true,
        "/dashboard",
        "?drawer=settings&settingsTab=tanks",
      ),
    ).toEqual({
      pathname: "/more",
      search: "?settingsTab=tanks&tab=settings",
    });
    expect(mapLocationForViewport(true, "/personal", "?drawer=rates")).toEqual({
      pathname: "/more",
      search: "?tab=rates",
    });
    expect(
      mapLocationForViewport(true, "/dashboard", "?drawer=report"),
    ).toEqual({
      pathname: "/dashboard",
      search: "?drawer=report",
    });
    expect(
      mapLocationForViewport(true, "/settings", "?settingsTab=categories"),
    ).toEqual({
      pathname: "/more",
      search: "?settingsTab=categories&tab=settings",
    });
  });

  it("does not rewrite desktop /schedule or rates drawer", () => {
    expect(mapLocationForViewport(false, "/schedule", "")).toEqual({
      pathname: "/schedule",
      search: "",
    });
    expect(mapLocationForViewport(false, "/retirement", "")).toEqual({
      pathname: "/retirement",
      search: "",
    });
    expect(
      mapLocationForViewport(true, "/retirement", "?drawer=rates"),
    ).toEqual({
      pathname: "/more",
      search: "?tab=rates",
    });
    expect(mapLocationForViewport(true, "/retirement", "")).toEqual({
      pathname: "/more",
      search: "?tab=retirement",
    });
    expect(
      mapLocationForViewport(false, "/dashboard", "?drawer=rates"),
    ).toEqual({
      pathname: "/dashboard",
      search: "?drawer=rates",
    });
  });

  it("maps desktop settings onto /settings", () => {
    expect(
      mapLocationForViewport(false, "/dashboard", "?drawer=settings"),
    ).toEqual({
      pathname: "/settings",
      search: "",
    });
    expect(
      mapLocationForViewport(
        false,
        "/personal",
        "?drawer=settings&settingsTab=tanks",
      ),
    ).toEqual({
      pathname: "/settings",
      search: "?settingsTab=tanks",
    });
  });

  it("maps /more?tab=... back to desktop paths", () => {
    expect(mapLocationForViewport(false, "/more", "?tab=schedule")).toEqual({
      pathname: "/schedule",
      search: "",
    });
    expect(mapLocationForViewport(false, "/more", "?tab=retirement")).toEqual({
      pathname: "/retirement",
      search: "",
    });
    expect(
      mapLocationForViewport(false, "/more", "?settingsTab=tanks&tab=settings"),
    ).toEqual({
      pathname: "/settings",
      search: "?settingsTab=tanks",
    });
    expect(mapLocationForViewport(false, "/more", "?tab=rates")).toEqual({
      pathname: "/dashboard",
      search: "?drawer=rates",
    });
    expect(
      mapLocationForViewport(
        false,
        "/more",
        "?settingsTab=categories&tab=rates",
      ),
    ).toEqual({
      pathname: "/dashboard",
      search: "?drawer=rates",
    });
    expect(mapLocationForViewport(false, "/more", "?tab=account")).toEqual({
      pathname: "/dashboard",
      search: "",
    });
    expect(mapLocationForViewport(false, "/more", "")).toEqual({
      pathname: "/dashboard",
      search: "",
    });
  });

  it("keeps personal tab and share selection across viewport mapping", () => {
    expect(mapLocationForViewport(true, "/personal", "?tab=tanks")).toEqual({
      pathname: "/personal",
      search: "?tab=tanks",
    });
    expect(mapLocationForViewport(false, "/share", "?ledger=abc")).toEqual({
      pathname: "/share",
      search: "?ledger=abc",
    });
  });
});

describe("dashboard action query hygiene", () => {
  it("keeps ?action=record on /dashboard and / and preserves sibling global params", () => {
    expect(normalizeSearchForPath("/dashboard", "?action=record")).toBe(
      "?action=record",
    );
    expect(
      normalizeSearchForPath("/dashboard", "?action=record&drawer=rates"),
    ).toBe("?action=record&drawer=rates");
    expect(normalizeSearchForPath("/", "?action=record")).toBe(
      "?action=record",
    );
    expect(normalizeSearchForPath("/", "?action=record&drawer=rates")).toBe(
      "?action=record&drawer=rates",
    );
  });

  it("strips invalid or empty ?action on /dashboard and /", () => {
    expect(normalizeSearchForPath("/dashboard", "?action=invalid")).toBe("");
    expect(normalizeSearchForPath("/", "?action=invalid")).toBe("");
    expect(normalizeSearchForPath("/dashboard", "?action=&drawer=rates")).toBe(
      "?drawer=rates",
    );
  });

  it("strips ?action=record on non-dashboard paths", () => {
    expect(
      normalizeSearchForPath("/personal", "?action=record&tab=tanks"),
    ).toBe("?tab=tanks");
    expect(normalizeSearchForPath("/share", "?action=record&ledger=abc")).toBe(
      "?ledger=abc&shareTab=ledgers",
    );
    expect(normalizeSearchForPath("/more", "?action=record&tab=settings")).toBe(
      "?tab=settings",
    );
    expect(normalizeSearchForPath("/schedule", "?action=record")).toBe("");
  });
});
