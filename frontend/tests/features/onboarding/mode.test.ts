import { test, expect } from "vitest";
import { chooseMode, explanations } from "@/features/onboarding/mode";
test("пустой ввод сразу открывает пример", () => {
  for (const code of ["", " \n\t"])
    expect(explanations[chooseMode(code, true, false)]).toBe(
      "На время обучения открыт пример кода.",
    );
});
test("актуальная схема, ожидание и ошибка с устаревшей схемой", () => {
  expect(chooseMode("a", true, true)).toBe("waiting");
  expect(chooseMode("a", true, false)).toBe("waiting");
  expect(chooseMode("a", false, true)).toBe("document");
  expect(explanations[chooseMode("a", false, false)]).toBe(
    "На время обучения открыт пример кода. Ваш код останется без изменений.",
  );
});
