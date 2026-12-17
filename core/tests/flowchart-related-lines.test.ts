import { describe, expect, test } from "vitest";
import type { Shape } from "../src/drawing.ts";
import { convertPython } from "../src/languages/python.ts";
import { layout, layoutParts } from "../src/layout/layout.ts";
import { splitSheets } from "../src/sheets/sheets.ts";
import type { Program, Step } from "../src/structure.ts";
import { sheetExamples } from "./test-support/examples.ts";
import { parsePython } from "./test-support/parse-python.ts";

/** Связанная строка шага для теста: его строка + 1000, чтобы не совпасть с диапазоном. */
const tagged = (step: Step): Step => ({ ...step, relatedLines: [step.line + 1000] });

async function taggedProgram(code: string): Promise<Program> {
  const structure = convertPython(await parsePython(code), { comments: false });
  if (!structure.ok) throw new Error(structure.errors.map((e) => e.message).join("\n"));
  const { program } = structure;
  return {
    ...program,
    body: program.body.map(tagged),
    subprograms: program.subprograms?.map((sub) => ({ ...sub, body: sub.body.map(tagged) })),
  };
}

const relatedOf = (shapes: readonly Shape[]) =>
  new Map(shapes.map((shape) => [shape.id, shape.relatedLines]));

describe("связанные строки фигуры", () => {
  test("фигура получает relatedLines своего шага, терминаторы — нет", async () => {
    const drawing = layout(await taggedProgram("n = int(input())\nif n > 0:\n    print(n)"));
    const byKind = drawing.shapes.map(({ kind, role, sourceLine, relatedLines }) => ({
      kind,
      role,
      sourceLine,
      relatedLines,
    }));
    expect(byKind.filter(({ role }) => role)).toEqual([
      { kind: "terminator", role: "start", sourceLine: undefined, relatedLines: undefined },
      { kind: "terminator", role: "end", sourceLine: undefined, relatedLines: undefined },
    ]);
    expect(byKind.find(({ kind }) => kind === "data")?.relatedLines).toEqual([1001]);
    expect(byKind.find(({ kind }) => kind === "decision")?.relatedLines).toEqual([1002]);
  });

  test("шаг без связанных строк даёт фигуру без поля", async () => {
    const structure = convertPython(await parsePython("x = 1"), { comments: false });
    if (!structure.ok) throw new Error("разбор");
    const process = layout(structure.program).shapes.find(({ kind }) => kind === "process");
    expect(process).toBeDefined();
    expect(process).not.toHaveProperty("relatedLines");
  });

  test("при разбиении на листы фигура сохраняет поле, соединители его не имеют", async () => {
    const parts = layoutParts(await taggedProgram(sheetExamples["sheets-40"] ?? ""));
    const { sheets } = splitSheets(parts);
    expect(sheets.length).toBeGreaterThan(1);
    const whole = relatedOf(parts.whole.shapes);
    const onSheets = sheets.flatMap(({ drawing }) => drawing.shapes);
    expect(onSheets.filter(({ relatedLines }) => relatedLines).length).toBeGreaterThan(0);
    expect(onSheets.map(({ id, relatedLines }) => [id, relatedLines])).toEqual(
      onSheets.map(({ id }) => [id, whole.get(id)]),
    );
    const connectors = sheets.flatMap(({ drawing }) => drawing.connectors);
    expect(connectors.length).toBeGreaterThan(0);
    expect(connectors.filter((connector) => "relatedLines" in connector)).toEqual([]);
  });
});
