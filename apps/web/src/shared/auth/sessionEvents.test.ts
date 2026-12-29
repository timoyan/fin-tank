import { afterEach, describe, expect, it, vi } from "vitest";
import {
  notifySessionExpired,
  notifySessionLogout,
  onSessionExpired,
  onSessionLogout,
  shouldTriggerSessionExpired,
} from "@/shared/auth/sessionEvents";

describe("shouldTriggerSessionExpired", () => {
  it("returns false for credential and unauthenticated auth endpoints", () => {
    const excluded = [
      "/api/auth/login",
      "/api/auth/login/",
      "https://fin-tank.example/api/auth/login?next=/dashboard",
      "/api/auth/register",
      "/api/auth/step-up/",
      "/api/auth/step-up/password",
      "/api/auth/step-up/passkey/verify",
      "/api/auth/passkey/login/",
      "/api/auth/passkey/login/options",
      "/api/auth/passkey/login/verify",
      "/api/auth/change-password",
      "/api/auth/verify-email",
      "/api/auth/reset-password",
      "/api/auth/forgot-password",
      "/api/auth/resend-verification",
    ];
    for (const url of excluded) {
      expect(shouldTriggerSessionExpired(url), url).toBe(false);
    }
  });

  it("returns true for /api/auth/me and normal authenticated API endpoints", () => {
    const included = [
      "/api/auth/me",
      "https://fin-tank.example/api/auth/me",
      "/api/sync",
      "/api/transactions",
      "/api/auth/sessions",
      "/api/auth/logout-other-devices",
      "/api/chat",
    ];
    for (const url of included) {
      expect(shouldTriggerSessionExpired(url), url).toBe(true);
    }
  });
});

describe("sessionEvents listeners and BroadcastChannel", () => {
  const originalBroadcastChannel = globalThis.BroadcastChannel;

  afterEach(() => {
    globalThis.BroadcastChannel = originalBroadcastChannel;
    vi.restoreAllMocks();
  });

  it("notifies subscribed listeners and stops after unsubscribe", () => {
    const listener = vi.fn();
    const unsub = onSessionExpired(listener);

    notifySessionExpired("revoked");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith("revoked");

    unsub();
    notifySessionExpired("again");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("propagates expired and logout events over BroadcastChannel 'fin-tank-auth'", () => {
    const instances: FakeBroadcastChannel[] = [];
    class FakeBroadcastChannel {
      name: string;
      onmessage: ((event: MessageEvent) => void) | null = null;
      postMessage = vi.fn((data: unknown) => {
        for (const other of instances) {
          if (other !== this && other.name === this.name && other.onmessage) {
            other.onmessage({ data } as MessageEvent);
          }
        }
      });
      close = vi.fn();
      constructor(name: string) {
        this.name = name;
        instances.push(this);
      }
    }

    globalThis.BroadcastChannel =
      FakeBroadcastChannel as unknown as typeof BroadcastChannel;

    const expiredListener = vi.fn();
    const logoutListener = vi.fn();
    const offExpired = onSessionExpired(expiredListener);
    const offLogout = onSessionLogout(logoutListener);

    expect(instances[0]?.name).toBe("fin-tank-auth");

    const sibling = new FakeBroadcastChannel("fin-tank-auth");
    sibling.postMessage({ type: "expired", reason: "other-tab" });
    expect(expiredListener).toHaveBeenCalledWith("other-tab");

    sibling.postMessage({ type: "logout" });
    expect(logoutListener).toHaveBeenCalledTimes(1);

    notifySessionExpired("local");
    expect(instances[0]?.postMessage).toHaveBeenCalledWith({
      type: "expired",
      reason: "local",
    });

    notifySessionLogout();
    expect(instances[0]?.postMessage).toHaveBeenCalledWith({
      type: "logout",
    });

    offExpired();
    expect(instances[0]?.close).not.toHaveBeenCalled();

    offLogout();
    expect(instances[0]?.close).toHaveBeenCalledTimes(1);
  });

  it("works safely when BroadcastChannel is undefined", () => {
    globalThis.BroadcastChannel =
      undefined as unknown as typeof BroadcastChannel;

    const listener = vi.fn();
    const unsub = onSessionExpired(listener);
    expect(() => notifySessionExpired()).not.toThrow();
    expect(() => notifySessionLogout()).not.toThrow();
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();
  });
});
