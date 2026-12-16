import { expect, test } from "vitest";
import { defaultLayoutOptions } from "../../src/layout/options.ts";
import {
  blockHeight,
  blockWidth,
  decisionSize,
  symbolLines,
  textFits,
  wrapText,
} from "../../src/layout/symbols.ts";
import { joinText } from "../../src/text.ts";

const { style, rules } = defaultLayoutOptions;

test("при переносе индексы и знаки остаются рядом с операндами", () => {
  const expression = joinText(
    "x log",
    [{ kind: "sub", text: "a + b" }],
    "(x) + ",
    [{ kind: "math", text: "√" }],
    "longName + x",
    [{ kind: "sup", text: "n + m" }],
  );
  const lines = wrapText(expression, 11, style);
  expect(lines).toContainEqual([
    { kind: "text", text: "log" },
    { kind: "sub", text: "a + b" },
    { kind: "text", text: "(x)" },
  ]);
  expect(lines).toContainEqual([{ kind: "text", text: "√longName" }]);
  expect(lines.at(-1)).toEqual([
    { kind: "text", text: "+ x" },
    { kind: "sup", text: "n + m" },
  ]);
});

test("длинная математическая подпись помещается в процесс и ромб", () => {
  const formula = joinText(
    "результат = log",
    [{ kind: "sub", text: "a + b" }],
    "(x) + sqrt + log",
    [{ kind: "sub", text: "2" }],
    "(y) + x",
    [{ kind: "sup", text: "n + 1" }],
    " + ещё_одна_длинная_переменная",
  );
  const process = symbolLines("process", formula, style, rules);
  const height = blockHeight(process, style, rules);
  const width = blockWidth("process", process, height, style, rules);
  expect(process.length).toBeGreaterThan(1);
  expect(textFits("process", width, height, process, style, rules)).toBe(true);
  const diamond = symbolLines("decision", formula, style, rules);
  const bounds = decisionSize(diamond, style, rules);
  expect(diamond.length).toBeGreaterThan(1);
  expect(textFits("decision", bounds.width, bounds.height, diamond, style, rules)).toBe(true);
});
