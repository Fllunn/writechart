// Не больше `max` одновременных вызовов на ключ (IP).

export interface ConcurrencyGate {
  /** Занять место: функция освобождения или `undefined`, если мест нет. */
  tryEnter(key: string): (() => void) | undefined;
}

export function createConcurrencyGate(max: number): ConcurrencyGate {
  const active = new Map<string, number>();
  return {
    tryEnter(key) {
      const count = active.get(key) ?? 0;
      if (count >= max) return undefined;
      active.set(key, count + 1);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const left = (active.get(key) ?? 1) - 1;
        if (left > 0) active.set(key, left);
        else active.delete(key);
      };
    },
  };
}
