import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { appearanceStorageKey, useFlowchartAppearance } from "./use-flowchart-appearance";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

test("запоминает выбранный и собственный набор независимо", () => {
  const { result, unmount } = renderHook(useFlowchartAppearance);
  expect(result.current.settings.preset).toBe("gost");
  const custom = { ...result.current.settings.custom, endLabel: "Стоп" };
  act(() => result.current.update({ preset: "gost", custom }));
  unmount();
  expect(renderHook(useFlowchartAppearance).result.current.settings).toEqual({
    preset: "gost",
    custom,
  });
});

test.each(["{", '{"preset":"custom","custom":{}}'])(
  "сбрасывает повреждённый набор %s",
  (source) => {
    localStorage.setItem(appearanceStorageKey, source);
    expect(renderHook(useFlowchartAppearance).result.current.settings.preset).toBe("gost");
  },
);

test("панель работает при недоступном хранилище", () => {
  const unavailable = () => {
    throw new Error("storage unavailable");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(unavailable);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(unavailable);
  const { result } = renderHook(useFlowchartAppearance);
  expect(result.current.settings.preset).toBe("gost");
  act(() => result.current.update({ ...result.current.settings, preset: "custom" }));
  expect(result.current.settings.preset).toBe("custom");
});
