import { describe, expect, test } from "vitest";
import type { Comment, Drawing, FlowLine, Shape } from "../../src/drawing.ts";
import { gostCheck, type GostRule } from "../../src/gost/gost-check.ts";
import { convertCpp } from "../../src/languages/cpp.ts";
import { convertPython } from "../../src/languages/python.ts";
import { checkSheets } from "../../src/gost/sheets-check.ts";
import { layout, layoutParts } from "../../src/layout/layout.ts";
import { splitSheets } from "../../src/sheets/sheets.ts";
import {
  commentExamples,
  cppExamples,
  labExamples,
  scenarioExamples,
  sheetExamples,
} from "../test-support/examples.ts";
import { parseCpp } from "../test-support/parse-cpp.ts";
import { parsePython } from "../test-support/parse-python.ts";

async function drawingOf(code: string): Promise<Drawing> {
  const result = convertPython(await parsePython(code));
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return layout(result.program);
}

const rules = (drawing: Drawing): GostRule[] => [...new Set(gostCheck(drawing).map((v) => v.rule))];

describe("на всех примерах — ноль нарушений", () => {
  test.each(Object.entries({ ...scenarioExamples, ...labExamples }))("%s", async (_name, code) => {
    expect(gostCheck(await drawingOf(code))).toEqual([]);
  });
});

describe("на примерах C++ — ноль нарушений", () => {
  test.each(Object.entries(cppExamples))("%s", async (_name, code) => {
    const result = convertCpp(await parseCpp(code));
    if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
    expect(gostCheck(layout(result.program))).toEqual([]);
  });
});

describe("находит каждое правило на испорченном чертеже", () => {
  const base = drawingOf(
    "x = int(input())\nwhile x > 0:\n    if x % 2 == 0:\n        print(x)\n    x -= 1\n",
  );

  const mapShape = (drawing: Drawing, index: number, change: (shape: Shape) => Shape): Drawing => ({
    ...drawing,
    shapes: drawing.shapes.map((shape, i) => (i === index ? change(shape) : shape)),
  });
  const mapLine = (
    drawing: Drawing,
    index: number,
    change: (line: FlowLine) => FlowLine,
  ): Drawing => ({
    ...drawing,
    lines: drawing.lines.map((line, i) => (i === index ? change(line) : line)),
  });
  const decisionIndex = (drawing: Drawing) =>
    drawing.shapes.findIndex((shape) => shape.kind === "decision");

  test("запрещённый символ", async () => {
    const drawing = mapShape(await base, 1, (shape) => ({
      ...shape,
      kind: "document" as Shape["kind"],
    }));
    expect(rules(drawing)).toContain("allowed-symbol");
  });

  test("блок уже минимальной ширины", async () => {
    expect(rules(mapShape(await base, 1, (shape) => ({ ...shape, width: 20 })))).toContain(
      "symbol-size",
    );
  });

  test("ромб с прежней пропорцией 2 : 1 отклоняется", async () => {
    const drawing = await base;
    const spoiled = mapShape(drawing, decisionIndex(drawing), (shape) => ({
      ...shape,
      width: 2 * shape.height,
    }));
    expect(rules(spoiled)).toContain("symbol-size");
  });

  test("ромбы разного размера отклоняются при правильной пропорции", async () => {
    const drawing = await base;
    const spoiled = mapShape(drawing, decisionIndex(drawing), (shape) => ({
      ...shape,
      width: shape.width * 1.25,
      height: shape.height * 1.25,
    }));
    expect(rules(spoiled)).toContain("symbol-size");
  });

  test("соседние блоки одной оси разной ширины", async () => {
    expect(
      rules(mapShape(await base, 1, (shape) => ({ ...shape, width: shape.width + 3 }))),
    ).toContain("column-width");
  });

  test("блоки разной высоты", async () => {
    expect(
      rules(mapShape(await base, 1, (shape) => ({ ...shape, height: shape.height + 2 }))),
    ).toContain("block-height");
    expect(
      rules(mapShape(await base, 0, (shape) => ({ ...shape, height: shape.height + 2 }))),
    ).toContain("block-height");
  });

  test("у ромба не два выхода «да» и «нет»", async () => {
    const drawing = await base;
    const decision = drawing.shapes[decisionIndex(drawing)];
    const noIndex = drawing.lines.findIndex(
      (line) => line.from === decision?.id && line.exit === "нет",
    );
    expect(rules(mapLine(drawing, noIndex, ({ exit: _exit, ...line }) => line))).toContain(
      "decision-exits",
    );
  });

  test("у фигуры нет входа", async () => {
    const drawing = await base;
    const target = drawing.shapes[1]?.id;
    const spoiled = { ...drawing, lines: drawing.lines.filter((line) => line.to !== target) };
    expect(rules(spoiled)).toContain("has-entry");
  });

  test("у фигуры нет выхода", async () => {
    const drawing = await base;
    const target = drawing.shapes[1]?.id;
    const spoiled = { ...drawing, lines: drawing.lines.filter((line) => line.from !== target) };
    expect(rules(spoiled)).toContain("has-exit");
  });

  test("косая линия", async () => {
    const drawing = mapLine(await base, 0, (line) => ({
      ...line,
      points: line.points.map((p, i) => (i === 0 ? { x: p.x + 3, y: p.y } : p)),
    }));
    expect(rules(drawing)).toContain("orthogonal-lines");
  });

  test("стрелка не по правилу", async () => {
    expect(
      rules(
        mapLine(await base, 0, (line) => ({ ...line, arrows: line.arrows.length > 0 ? [] : [1] })),
      ),
    ).toContain("arrows");
  });

  test("фигуры пересекаются", async () => {
    const drawing = await base;
    const first = drawing.shapes[0];
    expect(
      rules(mapShape(drawing, 1, (shape) => ({ ...shape, y: first?.y ?? shape.y }))),
    ).toContain("shapes-overlap");
  });

  test("линия проходит через фигуру", async () => {
    const drawing = await base;
    const shape = drawing.shapes[1];
    if (!shape) throw new Error("нет фигуры");
    const through: FlowLine = {
      points: [
        { x: shape.x - 2, y: shape.y + shape.height / 2 },
        { x: shape.x + shape.width + 2, y: shape.y + shape.height / 2 },
      ],
      arrows: [],
    };
    expect(rules({ ...drawing, lines: [...drawing.lines, through] })).toContain(
      "line-through-shape",
    );
  });

  test("текст не помещается", async () => {
    const drawing = mapShape(await base, 1, (shape) => ({
      ...shape,
      lines: [[{ kind: "text", text: "очень длинная строка, которая не влезет в символ" }]],
    }));
    expect(rules(drawing)).toContain("text-fits");
  });
});

describe("правила комментариев", () => {
  async function commented(code: string): Promise<Drawing> {
    const result = convertPython(await parsePython(code), { comments: true });
    if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
    return layout(result.program);
  }

  test.each(Object.entries(commentExamples))("%s — ноль нарушений", async (_name, code) => {
    expect(gostCheck(await commented(code))).toEqual([]);
  });

  const base = commented("x = 1  # начальное значение\nif x > 0:  # проверка\n    print(x)\ny = 2");
  const mapComment = (drawing: Drawing, change: (c: Comment) => Comment): Drawing => ({
    ...drawing,
    comments: drawing.comments.map((c, i) => (i === 0 ? change(c) : c)),
  });

  test("пунктир не начинается на контуре фигуры", async () => {
    const drawing = mapComment(await base, (c) => ({
      ...c,
      leader: c.leader.map((p, i) => (i === 0 ? { x: p.x + 2, y: p.y } : p)),
    }));
    expect(rules(drawing)).toEqual(["comment-attached"]);
  });

  test("пунктир не доходит до середины скобки", async () => {
    const drawing = mapComment(await base, (c) => ({ ...c, y: c.y + 1 }));
    expect(rules(drawing)).toContain("comment-attached");
  });

  test("комментарий накрывает фигуру", async () => {
    const drawing = await base;
    const target = drawing.shapes.find((s) => s.id === drawing.comments[0]?.target);
    const moved = mapComment(drawing, (c) => ({
      ...c,
      x: (target?.x ?? 0) + 1,
      leader: c.leader.map((p, i) => (i === 1 ? { x: (target?.x ?? 0) + 1, y: p.y } : p)),
    }));
    expect(rules(moved)).toContain("comment-overlap");
  });

  test("комментарий накрывает другой комментарий", async () => {
    const drawing = await base;
    const [first, second] = drawing.comments;
    if (!first || !second) throw new Error("нужно два комментария");
    const stacked: Drawing = { ...drawing, comments: [first, { ...first, target: second.target }] };
    expect(rules(stacked)).toContain("comment-overlap");
  });

  test("линия проходит через комментарий", async () => {
    const drawing = await base;
    const c = drawing.comments[0];
    if (!c) throw new Error("нет комментария");
    const line = {
      points: [
        { x: c.x + c.width / 2, y: c.y - 5 },
        { x: c.x + c.width / 2, y: c.y + c.height + 5 },
      ],
      arrows: [],
    };
    expect(rules({ ...drawing, lines: [...drawing.lines, line] })).toEqual(["comment-overlap"]);
  });

  test("текст не помещается в комментарий", async () => {
    const drawing = mapComment(await base, (c) => ({ ...c, width: 2 }));
    expect(rules(drawing)).toContain("text-fits");
  });
});

describe("правила соединителей", () => {
  // Две линии: прямая x = 10 и поворот; соединитель ставим справа от всех фигур.
  const base = drawingOf("x = 1\ny = 2");
  const right = (drawing: Drawing) => Math.max(...drawing.shapes.map((s) => s.x + s.width)) + 20;
  const withConnectors = (drawing: Drawing, connectors: Drawing["connectors"]): Drawing => ({
    ...drawing,
    connectors,
  });

  test("правильно стоящий соединитель на конце линии — ноль нарушений", async () => {
    const drawing = await base;
    const x = right(drawing);
    const line: FlowLine = {
      points: [
        { x, y: 0 },
        { x, y: 10 },
      ],
      arrows: [],
    };
    const result = withConnectors({ ...drawing, lines: [...drawing.lines, line] }, [
      { x, y: 13.5, diameter: 7, label: "А", role: "out" },
    ]);
    expect(gostCheck(result)).toEqual([]);
  });

  test("разный диаметр", async () => {
    const drawing = await base;
    const x = right(drawing);
    const result = withConnectors(drawing, [
      { x, y: 10, diameter: 7, label: "А", role: "out" },
      { x: x + 20, y: 10, diameter: 6, label: "Б", role: "out" },
    ]);
    expect(rules(result)).toEqual(["connector-size"]);
  });

  test("линия проходит через соединитель", async () => {
    const drawing = await base;
    const x = right(drawing);
    const line: FlowLine = {
      points: [
        { x, y: 0 },
        { x, y: 30 },
      ],
      arrows: [],
    };
    const result = withConnectors({ ...drawing, lines: [...drawing.lines, line] }, [
      { x, y: 10, diameter: 7, label: "А", role: "out" },
    ]);
    expect(rules(result)).toEqual(["line-through-connector"]);
  });

  test("соединитель накрывает фигуру и другой соединитель", async () => {
    const drawing = await base;
    const shape = drawing.shapes[1];
    if (!shape) throw new Error("нет фигуры");
    const x = right(drawing);
    expect(
      rules(
        withConnectors(drawing, [
          { x: shape.x + 1, y: shape.y + 1, diameter: 7, label: "А", role: "out" },
        ]),
      ),
    ).toEqual(["shapes-overlap"]);
    expect(
      rules(
        withConnectors(drawing, [
          { x, y: 10, diameter: 7, label: "А", role: "out" },
          { x: x + 3, y: 10, diameter: 7, label: "Б", role: "in" },
        ]),
      ),
    ).toEqual(["shapes-overlap"]);
  });
});

describe("листы примеров разбиения — ноль нарушений", () => {
  test.each(Object.entries(sheetExamples))("%s", async (_name, code) => {
    const result = convertPython(await parsePython(code));
    if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
    const { sheets } = splitSheets(layoutParts(result.program));
    for (const sheet of sheets) expect(gostCheck(sheet.drawing)).toEqual([]);
    expect(checkSheets(sheets)).toEqual([]);
  });
});
