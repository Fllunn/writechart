import { expect, test } from "vitest";
import { needsConfirmation } from "@/lib/replace-confirmation";

test.each([
  ["пустой текст", "  ", "base", "new", false],
  ["текст как при загрузке", "base", "base", "new", false],
  ["текст как у нового примера", "new", "base", "new", false],
  ["изменённый текст", "edited", "base", "new", true],
  ["очистка изменённого текста", "edited", "base", "", true],
])("вопрос о замене: %s → %s", (_, text, base, replacement, expected) => {
  expect(needsConfirmation(text, base, replacement)).toBe(expected);
});
