import assert from "node:assert/strict";
import test from "node:test";
import { guardStorage } from "../lib/storage";

test("blocked storage is replaced by memory", () => {
  const page = Object.defineProperty({}, "localStorage", {
    configurable: true,
    get() {
      throw new Error("blocked");
    },
  }) as Window;
  guardStorage(page);
  assert.equal(page.localStorage.getItem("a"), null);
  page.localStorage.setItem("a", "1");
  assert.equal(page.localStorage.getItem("a"), "1");
  page.localStorage.removeItem("a");
  assert.equal(page.localStorage.length, 0);
});

test("working storage is left alone", () => {
  const kept = new Map<string, string>();
  const real = {
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  const page = { localStorage: real } as unknown as Window;
  guardStorage(page);
  assert.equal(page.localStorage, real);
  assert.equal(kept.size, 0);
});
