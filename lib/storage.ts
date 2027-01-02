/**
 * Some privacy settings block saved data, and then even reading
 * `localStorage` throws. Keep it in memory instead, so the game still plays;
 * progress then lasts until the page is closed.
 */
export function guardStorage(target: Window) {
  try {
    const key = "wreckwood-storage-check";
    target.localStorage.setItem(key, "1");
    target.localStorage.removeItem(key);
  } catch {
    const kept = new Map<string, string>();
    const memory: Storage = {
      get length() {
        return kept.size;
      },
      clear: () => kept.clear(),
      getItem: (key) => kept.get(String(key)) ?? null,
      key: (index) => [...kept.keys()][index] ?? null,
      removeItem: (key) => void kept.delete(String(key)),
      setItem: (key, value) => void kept.set(String(key), String(value)),
    };
    try {
      Object.defineProperty(target, "localStorage", {
        configurable: true,
        value: memory,
      });
    } catch {
      // Nothing more can be done in this browser.
    }
  }
}

if (typeof window !== "undefined") guardStorage(window);
