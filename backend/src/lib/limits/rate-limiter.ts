// Лимит вызовов на ключ (IP) в скользящих окнах. Счётчики в памяти процесса: процесс один,
// перезапуск их сбрасывает (design, «Лимиты»).

export interface RateWindow {
  /** Сколько вызовов разрешено в окне. */
  readonly limit: number;
  /** Длина окна, мс. */
  readonly ms: number;
}

export interface RateLimiter {
  /** Засчитать вызов: `true`, если он укладывается во все окна; отказ не засчитывается. */
  take(key: string): boolean;
  /** Число ключей в памяти; старые удаляются раз в самое короткое окно. */
  readonly size: number;
}

export function createRateLimiter(
  windows: readonly RateWindow[],
  now: () => number = Date.now,
): RateLimiter {
  const longest = Math.max(...windows.map(({ ms }) => ms));
  const shortest = Math.min(...windows.map(({ ms }) => ms));
  /** Время засчитанных вызовов ключа по возрастанию, только за самое длинное окно. */
  const calls = new Map<string, number[]>();
  let lastSweep = now();

  function sweep(time: number): void {
    if (time - lastSweep < shortest) return;
    lastSweep = time;
    for (const [key, times] of calls) {
      if ((times.at(-1) ?? 0) <= time - longest) calls.delete(key);
    }
  }

  return {
    take(key) {
      const time = now();
      sweep(time);
      const times = (calls.get(key) ?? []).filter((at) => at > time - longest);
      const allowed = windows.every(
        ({ limit, ms }) => times.filter((at) => at > time - ms).length < limit,
      );
      if (allowed) times.push(time);
      if (times.length > 0) calls.set(key, times);
      else calls.delete(key);
      return allowed;
    },
    get size() {
      return calls.size;
    },
  };
}
