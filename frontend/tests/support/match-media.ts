import { vi } from "vitest";

interface FakeList {
  matches: boolean;
  readonly listeners: Set<() => void>;
}

/**
 * Подмена `window.matchMedia` в jsdom: `set(query, value)` меняет результат и оповещает
 * подписчиков. Возвращает функцию снятия подмены.
 */
export function fakeMatchMedia(initial: Readonly<Record<string, boolean>> = {}) {
  const lists = new Map<string, FakeList>();
  const list = (query: string) => {
    let entry = lists.get(query);
    if (!entry) {
      entry = { matches: initial[query] ?? false, listeners: new Set() };
      lists.set(query, entry);
    }
    return entry;
  };
  const original = window.matchMedia;
  window.matchMedia = vi.fn((query: string) => {
    const entry = list(query);
    return {
      get matches() {
        return entry.matches;
      },
      media: query,
      onchange: null,
      addEventListener: (_: string, listener: () => void) => entry.listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => entry.listeners.delete(listener),
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    } as unknown as MediaQueryList;
  });
  return {
    set(query: string, value: boolean) {
      const entry = list(query);
      entry.matches = value;
      for (const listener of entry.listeners) listener();
    },
    restore() {
      window.matchMedia = original;
    },
  };
}
