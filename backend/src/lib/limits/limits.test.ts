import { describe, expect, test } from "vitest";
import { createConcurrencyGate } from "./concurrency.ts";
import { createRateLimiter } from "./rate-limiter.ts";

const minute = 60_000;
const day = 24 * 60 * minute;

function clock(start = 1_000_000) {
  let time = start;
  return { now: () => time, advance: (ms: number) => (time += ms) };
}

describe("rate limiter", () => {
  test("allows 10 calls a minute, refuses the 11th, allows again after the window", () => {
    const { now, advance } = clock();
    const limiter = createRateLimiter([{ limit: 10, ms: minute }], now);
    for (let i = 0; i < 10; i++) expect(limiter.take("a")).toBe(true);
    expect(limiter.take("a")).toBe(false);
    expect(limiter.take("b")).toBe(true);
    advance(minute);
    expect(limiter.take("a")).toBe(true);
  });

  test("the window slides: calls older than a minute do not count", () => {
    const { now, advance } = clock();
    const limiter = createRateLimiter([{ limit: 2, ms: minute }], now);
    expect(limiter.take("a")).toBe(true);
    advance(minute / 2);
    expect(limiter.take("a")).toBe(true);
    expect(limiter.take("a")).toBe(false);
    advance(minute / 2);
    expect(limiter.take("a")).toBe(true);
    expect(limiter.take("a")).toBe(false);
  });

  test("the day window refuses after 200 calls even when every minute is under its limit", () => {
    const { now, advance } = clock();
    const limiter = createRateLimiter(
      [
        { limit: 10, ms: minute },
        { limit: 200, ms: day },
      ],
      now,
    );
    for (let i = 0; i < 200; i++) {
      if (i % 10 === 0) advance(minute);
      limiter.take("a");
    }
    advance(minute);
    expect(limiter.take("a")).toBe(false);
    advance(day);
    expect(limiter.take("a")).toBe(true);
  });

  test("refused calls are not counted", () => {
    const { now, advance } = clock();
    const limiter = createRateLimiter([{ limit: 1, ms: minute }], now);
    expect(limiter.take("a")).toBe(true);
    advance(minute - 1);
    expect(limiter.take("a")).toBe(false);
    advance(1);
    expect(limiter.take("a")).toBe(true);
  });

  test("forgets keys whose calls are older than the longest window", () => {
    const { now, advance } = clock();
    const limiter = createRateLimiter([{ limit: 1, ms: minute }], now);
    limiter.take("a");
    limiter.take("b");
    expect(limiter.size).toBe(2);
    advance(minute);
    limiter.take("c");
    expect(limiter.size).toBe(1);
  });
});

describe("concurrency gate", () => {
  test("one call at a time per key; the place frees on release", () => {
    const gate = createConcurrencyGate(1);
    const release = gate.tryEnter("a");
    expect(release).toBeTypeOf("function");
    expect(gate.tryEnter("a")).toBeUndefined();
    expect(gate.tryEnter("b")).toBeTypeOf("function");
    release?.();
    release?.();
    const again = gate.tryEnter("a");
    expect(again).toBeTypeOf("function");
    expect(gate.tryEnter("a")).toBeUndefined();
  });

  test("allows up to max calls", () => {
    const gate = createConcurrencyGate(2);
    const first = gate.tryEnter("a");
    expect(gate.tryEnter("a")).toBeTypeOf("function");
    expect(gate.tryEnter("a")).toBeUndefined();
    first?.();
    expect(gate.tryEnter("a")).toBeTypeOf("function");
  });
});
