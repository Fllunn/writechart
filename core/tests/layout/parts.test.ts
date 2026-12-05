import { describe, expect, test } from "vitest";
import { convertPython } from "../../src/languages/python.ts";
import { layout, layoutParts } from "../../src/layout/layout.ts";
import { pythonLoopsAndFunctionsExamples } from "../test-support/examples.ts";
import { parsePython } from "../test-support/parse-python.ts";

async function programOf(code: string) {
  const result = convertPython(await parsePython(code));
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return result.program;
}

describe("чертежи частей программы", () => {
  test("частей столько, сколько программ: основная и каждая подпрограмма", async () => {
    const program = await programOf(pythonLoopsAndFunctionsExamples.subprograms);
    const { parts } = layoutParts(program);
    expect(parts).toHaveLength(1 + (program.subprograms?.length ?? 0));
    expect(parts.length).toBeGreaterThan(1);
  });

  test("чертёж целиком совпадает с layout, фигуры частей — те же фигуры", async () => {
    const program = await programOf(pythonLoopsAndFunctionsExamples.subprograms);
    const { whole, parts } = layoutParts(program);
    expect(whole).toEqual(layout(program));
    expect(parts.flatMap((part) => part.shapes.map((s) => s.id))).toEqual(
      whole.shapes.map((s) => s.id),
    );
  });

  test("у программы без def одна часть, равная чертежу целиком", async () => {
    const program = await programOf("x = 1\nprint(x)");
    const { whole, parts } = layoutParts(program);
    expect(parts).toEqual([whole]);
  });
});
