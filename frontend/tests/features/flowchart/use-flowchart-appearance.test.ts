import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import {
  appearanceStorageKey,
  useFlowchartAppearance,
} from "@/features/flowchart/use-flowchart-appearance";
import { breakStorage } from "../../support/memory-storage";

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
  breakStorage();
  const { result } = renderHook(useFlowchartAppearance);
  expect(result.current.settings.preset).toBe("gost");
  act(() => result.current.update({ ...result.current.settings, preset: "custom" }));
  expect(result.current.settings.preset).toBe("custom");
});
