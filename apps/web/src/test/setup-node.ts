import { beforeEach } from "vitest";
import {
  clearPersonalBootSyncArm,
  setPersonalReadsReady,
} from "@/shared/lib/personalReadsGate";

beforeEach(() => {
  clearPersonalBootSyncArm();
  setPersonalReadsReady(true);
});

if (typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  globalThis.localStorage = storage;
}

if (typeof globalThis.sessionStorage === "undefined") {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  globalThis.sessionStorage = storage;
}

if (typeof globalThis.window === "undefined") {
  // Polyfill window for zustand persist & web storage in node environment
  // @ts-expect-error lightweight Node polyfill for zustand persist
  globalThis.window = globalThis;
}
