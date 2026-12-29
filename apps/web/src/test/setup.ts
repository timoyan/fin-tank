import "@testing-library/jest-dom/vitest";
import { beforeEach } from "vitest";
import {
  clearPersonalBootSyncArm,
  setPersonalReadsReady,
} from "@/shared/lib/personalReadsGate";

beforeEach(() => {
  clearPersonalBootSyncArm();
  setPersonalReadsReady(true);
});

/** jsdom 未實作 matchMedia；供 useIsNarrow 等 hook 使用 */
if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

/** jsdom 未實作 ResizeObserver；Ark／Floating UI 下拉定位需要 */
if (typeof globalThis.ResizeObserver === "undefined") {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver =
    ResizeObserverStub as unknown as typeof ResizeObserver;
}

/** jsdom Element.scrollTo 不完整；Ark Select 開啟清單會呼叫 */
if (typeof Element !== "undefined" && !Element.prototype.scrollTo) {
  Element.prototype.scrollTo = function scrollTo() {};
}
