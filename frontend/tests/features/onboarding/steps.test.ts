import { test, expect } from "vitest";
import { steps, transition, type ActiveStep } from "@/features/onboarding/steps";
test("порядок, начало и завершение", () => {
  expect(steps.map((s) => s.id)).toEqual([
    "code",
    "language",
    "examples",
    "chart",
    "zoom",
    "link",
    "settings",
    "export",
  ]);
  for (const [i, s] of steps.entries()) {
    const current = { step: s.id };
    expect(transition(current, current, "back", "user")?.step).toBe(steps[Math.max(0, i - 1)]?.id);
    expect(transition(current, current, "next", "user")?.step).toBe(steps[i + 1]?.id);
  }
});
test("только соответствующее действие пользователя продвигает шаг один раз", () => {
  const start: ActiveStep = { step: "language" };
  expect(transition(start, start, "language-selected", "tour")).toBe(start);
  expect(transition(start, start, "example-loaded", "user")).toBe(start);
  const next = transition(start, start, "language-selected", "user")!;
  expect(next.step).toBe("examples");
  expect(transition(next, start, "language-selected", "user")).toBe(next);
  const back = transition(next, next, "back", "user")!;
  expect(transition(back, start, "language-selected", "user")).toBe(back);
});
test("события для каждого шага и выход после успешного экспорта", () => {
  expect(steps.map((s) => s.advance)).toEqual([
    null,
    "language-selected",
    "example-loaded",
    null,
    "zoom-finished",
    "lines-shown",
    "settings-closed",
    "export-succeeded",
  ]);
  const last: ActiveStep = { step: "export" };
  expect(transition(last, last, "export-succeeded", "user")).toBeNull();
});
