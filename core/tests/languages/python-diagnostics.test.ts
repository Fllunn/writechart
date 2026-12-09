import { expect, test } from "vitest";
import { flowchart } from "../../src/flowchart.ts";
import { parsePython } from "../test-support/parse-python.ts";

const doubleQuoted = 'if text == "подсказка: # (\\"пример\\")" # заметка: заголовок';
const singleQuoted = "if text == 'подсказка: # (\\'пример\\')' # заметка: заголовок";

test.each([
  ["LF и двойные кавычки", "\n", doubleQuoted],
  ["LF и одинарные кавычки", "\n", singleQuoted],
  ["CRLF и двойные кавычки", "\r\n", doubleQuoted],
  ["CRLF и одинарные кавычки", "\r\n", singleQuoted],
])("пропуск двоеточия после литерала с комментарием виден при %s", async (_, newline, header) => {
  const code = ['text = "пример"', header, "    print(text)", ""].join(newline);
  const result = flowchart(await parsePython(code));

  expect(result.sheets).toBeNull();
  expect(result.errors).toEqual([{ line: 2, message: "Строка 2: не хватает «:»" }]);
});
