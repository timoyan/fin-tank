import { HTTPError } from "ky";
import { describe, expect, it } from "vitest";
import {
  isStepUpRequiredError,
  StepUpRequiredError,
} from "@/shared/auth/sessionOpsApi";

async function consumedHttpError(
  status: number,
  data: unknown,
): Promise<HTTPError> {
  const response = new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
  await response.text(); // simulate ky v2 consuming response.body
  const err = new HTTPError(
    response,
    new Request("https://example.test/api/oauth/grants/revoke-all", {
      method: "POST",
    }),
    {} as never,
  );
  err.data = data;
  return err;
}

describe("isStepUpRequiredError", () => {
  it("returns true for StepUpRequiredError instance", async () => {
    await expect(
      isStepUpRequiredError(new StepUpRequiredError()),
    ).resolves.toBe(true);
  });

  it("returns true for consumed ky v2 403 HTTPError with code step_up_required", async () => {
    const err = await consumedHttpError(403, {
      error: "Step-up verification required",
      code: "step_up_required",
    });
    expect(err.response.bodyUsed).toBe(true);
    await expect(isStepUpRequiredError(err)).resolves.toBe(true);
  });

  it("returns false for consumed ky v2 403 HTTPError with csrf_origin_mismatch", async () => {
    const err = await consumedHttpError(403, {
      error: "Invalid request origin",
      code: "csrf_origin_mismatch",
    });
    await expect(isStepUpRequiredError(err)).resolves.toBe(false);
  });

  it("returns true for consumed ky v2 403 HTTPError with error step_up_required", async () => {
    const err = await consumedHttpError(403, {
      error: "step_up_required",
    });
    await expect(isStepUpRequiredError(err)).resolves.toBe(true);
  });

  it("returns false for non-403 HTTPError even with step_up_required code", async () => {
    const err = await consumedHttpError(401, {
      error: "Step-up verification required",
      code: "step_up_required",
    });
    await expect(isStepUpRequiredError(err)).resolves.toBe(false);
  });

  it("returns true for unconsumed mock 403 HTTPError fallback", async () => {
    const response = new Response(
      JSON.stringify({
        error: "Step-up verification required",
        code: "step_up_required",
      }),
      { status: 403, headers: { "content-type": "application/json" } },
    );
    const err = new HTTPError(
      response,
      new Request("https://example.test/api/oauth/grants/revoke-all", {
        method: "POST",
      }),
      {} as never,
    );
    await expect(isStepUpRequiredError(err)).resolves.toBe(true);
  });
});
