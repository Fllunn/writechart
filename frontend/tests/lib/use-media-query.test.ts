import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { useMediaQuery } from "@/lib/use-media-query";
import { fakeMatchMedia } from "../support/match-media";

let media: ReturnType<typeof fakeMatchMedia> | undefined;
afterEach(() => media?.restore());

test("возвращает текущее значение и следует за изменением", () => {
  media = fakeMatchMedia({ "(max-width: 760px)": true });
  const { result } = renderHook(() => useMediaQuery("(max-width: 760px)"));
  expect(result.current).toBe(true);
  act(() => media?.set("(max-width: 760px)", false));
  expect(result.current).toBe(false);
});

test("без matchMedia — false", () => {
  const original = Object.getOwnPropertyDescriptor(window, "matchMedia");
  Object.defineProperty(window, "matchMedia", { value: undefined, configurable: true });
  const { result } = renderHook(() => useMediaQuery("(max-width: 760px)"));
  expect(result.current).toBe(false);
  if (original) Object.defineProperty(window, "matchMedia", original);
  else Reflect.deleteProperty(window, "matchMedia");
});
