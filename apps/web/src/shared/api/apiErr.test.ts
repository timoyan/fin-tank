import ky, { HTTPError } from "ky";
import { describe, expect, it, vi } from "vitest";
import { apiErr, readHttpErrorJson } from "@/shared/api/apiErr";
import { i18n } from "@/shared/i18n";

async function consumedHttpError(
  status: number,
  rawBody: string,
  data: unknown,
  contentType = "application/json",
): Promise<HTTPError> {
  const response = new Response(rawBody, {
    status,
    headers: { "content-type": contentType },
  });
  await response.text(); // simulate ky v2 consuming response.body
  const err = new HTTPError(
    response,
    new Request("https://example.test/api/test", { method: "POST" }),
    {} as never,
  );
  err.data = data;
  return err;
}

describe("readHttpErrorJson", () => {
  it("reads object err.data when response body is already consumed", async () => {
    const err = await consumedHttpError(403, '{"error":"nope"}', {
      error: "nope",
      code: "step_up_required",
    });
    expect(err.response.bodyUsed).toBe(true);
    await expect(readHttpErrorJson(err)).resolves.toEqual({
      error: "nope",
      code: "step_up_required",
    });
  });

  it("parses JSON string err.data when body is already consumed", async () => {
    const err = await consumedHttpError(
      400,
      '{"error":"bad"}',
      '{"error":"bad"}',
      "text/plain",
    );
    await expect(readHttpErrorJson(err)).resolves.toEqual({ error: "bad" });
  });

  it("returns null for non-JSON string, array, or null err.data", async () => {
    const nonJson = await consumedHttpError(500, "boom", "boom", "text/plain");
    await expect(readHttpErrorJson(nonJson)).resolves.toBeNull();

    const arr = await consumedHttpError(400, "[1,2]", [1, 2]);
    await expect(readHttpErrorJson(arr)).resolves.toBeNull();

    const nil = await consumedHttpError(400, "null", null);
    await expect(readHttpErrorJson(nil)).resolves.toBeNull();
  });

  it("returns null when body is consumed and err.data is undefined", async () => {
    const err = await consumedHttpError(400, '{"error":"lost"}', undefined);
    await expect(readHttpErrorJson(err)).resolves.toBeNull();
  });

  it("falls back to response.clone().json() when err.data is undefined and body is unused", async () => {
    const response = new Response(JSON.stringify({ error: "unconsumed" }), {
      status: 400,
    });
    const err = new HTTPError(
      response,
      new Request("https://example.test"),
      {} as never,
    );
    await expect(readHttpErrorJson(err)).resolves.toEqual({
      error: "unconsumed",
    });
  });

  it("reads real ky.post HTTPError from mocked fetch returning 403 JSON", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: "Step-up verification required",
          code: "step_up_required",
        }),
        {
          status: 403,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    let caught: unknown;
    try {
      await ky.post("https://example.test/api/oauth/grants/revoke-all", {
        fetch: mockFetch,
        json: {},
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(HTTPError);
    expect((caught as HTTPError).response.bodyUsed).toBe(true);
    await expect(readHttpErrorJson(caught as HTTPError)).resolves.toEqual({
      error: "Step-up verification required",
      code: "step_up_required",
    });
  });
});

describe("apiErr", () => {
  it("throws Error.message from consumed ky v2 HTTPError err.data", async () => {
    const err = await consumedHttpError(400, '{"error":"ky v2 錯誤"}', {
      error: "ky v2 錯誤",
    });
    await expect(apiErr(err, "fallback")).rejects.toThrow("ky v2 錯誤");
  });

  it("throws Error.message from legacy unconsumed HTTPError JSON body.error", async () => {
    const response = new Response(JSON.stringify({ error: "伺服器說不行" }), {
      status: 400,
    });
    const err = new HTTPError(
      response,
      new Request("https://example.test"),
      {} as never,
    );
    await expect(apiErr(err, "fallback")).rejects.toThrow("伺服器說不行");
  });

  it("rethrows HTTPError when body has no usable error string", async () => {
    const err = await consumedHttpError(
      500,
      "Internal Server Error",
      "Internal Server Error",
      "text/plain",
    );
    await expect(apiErr(err, "fallback")).rejects.toBe(err);
  });

  it("rethrows Error instances", async () => {
    await expect(apiErr(new Error("network"), "fallback")).rejects.toThrow(
      "network",
    );
  });

  it("translates recognized error code via common:apiErrors in active locale", async () => {
    await i18n.changeLanguage("en");
    const enErr = await consumedHttpError(401, "{}", {
      code: "invalid_credentials",
      error: "Raw server error",
    });
    await expect(apiErr(enErr, "fallback")).rejects.toThrow(
      "Invalid email or password.",
    );

    await i18n.changeLanguage("zh-TW");
    const zhErr = await consumedHttpError(401, "{}", {
      code: "invalid_credentials",
      error: "Raw server error",
    });
    await expect(apiErr(zhErr, "fallback")).rejects.toThrow(
      "信箱或密碼不正確。",
    );
  });

  it("wraps non-Error with fallback", async () => {
    await expect(apiErr("x", "fallback")).rejects.toThrow("fallback");
  });
});
