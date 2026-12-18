import { expect, test } from "vitest";
import { prepareFlowchart } from "../src/flowchart.ts";
import { languageTemplates } from "../src/sample-code.ts";
import { parseCpp } from "./test-support/parse-cpp.ts";
import { parseCSharp } from "./test-support/parse-csharp.ts";
import { parsePascal } from "./test-support/parse-pascal.ts";
import { parsePython } from "./test-support/parse-python.ts";

const parsers = { python: parsePython, cpp: parseCpp, csharp: parseCSharp, pascal: parsePascal };

for (const language of ["python", "cpp", "csharp", "pascal"] as const) {
  test(`${language} — оси программы и функции совпадают с центром чертежа`, async () => {
    const example = languageTemplates[language].find((item) => item.id === "square");
    if (!example) throw new Error("Нет примера с функцией");
    const root = await parsers[language](example.code);
    for (const comments of [true, false]) {
      const result = prepareFlowchart(root, { language, comments });
      expect(result.errors).toEqual([]);
      const drawing = result.pages?.[0]?.drawing;
      if (!drawing) throw new Error("Нет чертежа");
      const starts = drawing.shapes.filter((shape) => shape.role === "start");
      expect(starts).toHaveLength(2);
      for (const shape of starts) {
        expect(shape.x + shape.width / 2).toBeCloseTo(drawing.width / 2);
      }
    }
  });
}
