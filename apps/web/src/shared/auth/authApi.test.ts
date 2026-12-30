import { HTTPError } from "ky";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  authErrorMessage,
  fetchMe,
  loginRequest,
  logoutRequest,
  prefetchMe,
  registerRequest,
} from "@/shared/auth/authApi";

const get = vi.fn();
const post = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
  },
}));

function jsonChain<T>(data: T) {
  return {
    json: vi.fn().mockResolvedValue(data),
  };
}

function httpError(status: number, body: unknown): HTTPError {
  const request = new Request("http://localhost/api/auth/login", {
    method: "POST",
  });
  const response = new Response(JSON.stringify(body), { status });
  return new HTTPError(response, request, { method: "POST" } as never);
}

describe("authApi", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it("fetchMe returns user on success", async () => {
    get.mockReturnValue(
      jsonChain({ user: { id: "u1", email: "a@b.c", nickname: "A" } }),
    );
    await expect(fetchMe()).resolves.toEqual({
      id: "u1",
      email: "a@b.c",
      nickname: "A",
    });
  });

  it("fetchMe returns null on error", async () => {
    get.mockReturnValue({
      json: vi.fn().mockRejectedValue(new Error("nope")),
    });
    await expect(fetchMe()).resolves.toBeNull();
  });

  it("prefetchMe is consumed once by fetchMe and subsequent calls hit the network", async () => {
    get
      .mockReturnValueOnce(
        jsonChain({ user: { id: "u1", email: "a@b.c", nickname: "First" } }),
      )
      .mockReturnValueOnce(
        jsonChain({ user: { id: "u1", email: "a@b.c", nickname: "Second" } }),
      );

    const p1 = prefetchMe();
    const p2 = prefetchMe();
    expect(p1).toBe(p2);
    expect(get).toHaveBeenCalledTimes(1);

    await expect(fetchMe()).resolves.toEqual({
      id: "u1",
      email: "a@b.c",
      nickname: "First",
    });
    expect(get).toHaveBeenCalledTimes(1);

    await expect(fetchMe()).resolves.toEqual({
      id: "u1",
      email: "a@b.c",
      nickname: "Second",
    });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("logoutRequest clears any pending prefetchMe promise", async () => {
    get
      .mockReturnValueOnce(
        jsonChain({ user: { id: "u1", email: "a@b.c", nickname: "Stale" } }),
      )
      .mockReturnValueOnce(
        jsonChain({ user: { id: "u2", email: "b@b.c", nickname: "Fresh" } }),
      );
    post.mockReturnValueOnce(jsonChain({ ok: true }));

    void prefetchMe();
    expect(get).toHaveBeenCalledTimes(1);

    await logoutRequest();
    await expect(fetchMe()).resolves.toEqual({
      id: "u2",
      email: "b@b.c",
      nickname: "Fresh",
    });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("loginRequest and registerRequest return user", async () => {
    const user = { id: "u1", email: "a@b.c", nickname: "A" };
    post.mockReturnValue(jsonChain({ user }));
    await expect(loginRequest("a@b.c", "password1")).resolves.toEqual(user);
    await expect(
      registerRequest("a@b.c", "password1", "A", "invitetoken"),
    ).resolves.toEqual(user);
  });

  it("loginRequest does not call api when body shape is invalid", async () => {
    await expect(loginRequest("", "password1")).rejects.toMatchObject({
      name: "AuthValidationError",
    });
    expect(post).not.toHaveBeenCalled();
  });

  it("registerRequest does not call api when email is empty", async () => {
    await expect(registerRequest("", "password1", "A")).rejects.toMatchObject({
      name: "AuthValidationError",
    });
    expect(post).not.toHaveBeenCalled();
  });

  it("logoutRequest swallows errors", async () => {
    post.mockReturnValue({
      json: vi.fn().mockRejectedValue(new Error("offline")),
    });
    await expect(logoutRequest()).resolves.toBeUndefined();
  });
});

describe("authErrorMessage", () => {
  it("maps 429 attempt limits", async () => {
    await expect(
      authErrorMessage(
        httpError(429, { error: "Too many attempts; try again later" }),
        "login",
      ),
    ).resolves.toBe("嘗試次數過多，請稍後再試");
  });

  it("maps 401 and invalid password", async () => {
    await expect(
      authErrorMessage(
        httpError(401, { error: "Invalid email or password" }),
        "login",
      ),
    ).resolves.toBe("帳號或密碼錯誤，請再試一次");
  });

  it("maps already registered", async () => {
    await expect(
      authErrorMessage(
        httpError(409, { error: "already registered" }),
        "register",
      ),
    ).resolves.toBe("此 Email 已經註冊，請改用登入");
  });

  it("maps registration closed and invite errors", async () => {
    await expect(
      authErrorMessage(
        httpError(403, { error: "Registration is closed" }),
        "register",
      ),
    ).resolves.toBe("目前未開放註冊");
    await expect(
      authErrorMessage(
        httpError(403, { error: "Invite invalid or already used" }),
        "register",
      ),
    ).resolves.toBe("邀請無效或已使用");
  });

  it("maps nickname and password rules", async () => {
    await expect(
      authErrorMessage(
        httpError(400, { error: "nickname required" }),
        "register",
      ),
    ).resolves.toBe("請輸入暱稱");
    await expect(
      authErrorMessage(
        httpError(400, { error: "nickname too long" }),
        "register",
      ),
    ).resolves.toBe("暱稱最多 32 個字元");
    await expect(
      authErrorMessage(
        httpError(400, { error: "at least 8 characters" }),
        "register",
      ),
    ).resolves.toBe("密碼至少需要 8 個字元");
  });

  it("maps email validation messages", async () => {
    await expect(
      authErrorMessage(
        httpError(400, { error: "valid email required" }),
        "login",
      ),
    ).resolves.toBe("請輸入有效的 Email");
    await expect(
      authErrorMessage(
        httpError(400, { error: "email and password required" }),
        "login",
      ),
    ).resolves.toBe("請輸入 Email 與密碼");
  });

  it("falls back by status and mode", async () => {
    await expect(
      authErrorMessage(httpError(400, {}), "register"),
    ).resolves.toBe("註冊資料不完整或格式錯誤");
    await expect(authErrorMessage(httpError(400, {}), "login")).resolves.toBe(
      "登入資料不完整",
    );
    await expect(authErrorMessage(httpError(503, {}), "login")).resolves.toBe(
      "伺服器暫時無法處理，請稍後再試",
    );
  });

  it("maps 403 email_unverified from consumed ky v2 HTTPError err.data", async () => {
    const request = new Request("http://localhost/api/auth/login", {
      method: "POST",
    });
    const body = { error: "email_unverified" };
    const response = new Response(JSON.stringify(body), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
    await response.text();
    const err = new HTTPError(response, request, { method: "POST" } as never);
    err.data = body;
    expect(err.response.bodyUsed).toBe(true);
    await expect(authErrorMessage(err, "login")).resolves.toBe(
      "此帳號尚未驗證信箱，請先收取驗證信",
    );
  });

  it("maps TypeError and generic Error", async () => {
    await expect(
      authErrorMessage(new TypeError("Failed to fetch"), "login"),
    ).resolves.toBe("無法連線到伺服器，請確認網路或本機服務是否啟動");
    await expect(
      authErrorMessage(new Error("自訂錯誤"), "login"),
    ).resolves.toBe("自訂錯誤");
    await expect(authErrorMessage(null, "register")).resolves.toBe("註冊失敗");
  });
});
