import { describe, expect, test } from "vitest";
import type { Drawing, FlowLine, Point, Shape } from "../../src/drawing.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { convertPython } from "../../src/languages/python.ts";
import { defaultLayoutOptions, layout, type LayoutOptions } from "../../src/layout/layout.ts";
import { textFits } from "../../src/layout/symbols.ts";
import { sampleCode } from "../../src/sample-code.ts";
import { pythonLoopsAndFunctionsExamples } from "../test-support/examples.ts";
import { parsePython } from "../test-support/parse-python.ts";

async function drawingOf(code: string, options?: Partial<LayoutOptions>): Promise<Drawing> {
  const result = convertPython(await parsePython(code));
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return layout(result.program, options);
}

const shapeText = (shape: Shape) =>
  shape.lines.map((line) => line.map((part) => part.text).join("")).join(" ");

function shape(drawing: Drawing, text: string): Shape {
  const found = drawing.shapes.find((s) => shapeText(s) === text);
  if (!found) throw new Error(`Нет фигуры «${text}»: ${drawing.shapes.map(shapeText).join(" | ")}`);
  return found;
}

const centerX = (s: Shape) => s.x + s.width / 2;
const centerY = (s: Shape) => s.y + s.height / 2;
const bottom = (s: Shape) => s.y + s.height;
const right = (s: Shape) => s.x + s.width;
const exitsOf = (drawing: Drawing, s: Shape) => drawing.lines.filter((line) => line.from === s.id);
const last = (line: FlowLine): Point => line.points.at(-1) ?? { x: NaN, y: NaN };

type Direction = "down" | "up" | "left" | "right";
function directions(line: FlowLine): Direction[] {
  return line.points.slice(1).map((point, i) => {
    const previous = line.points[i] ?? point;
    if (point.x > previous.x) return "right";
    if (point.x < previous.x) return "left";
    return point.y > previous.y ? "down" : "up";
  });
}

function exit(drawing: Drawing, s: Shape, label: "да" | "нет"): FlowLine {
  const found = exitsOf(drawing, s).find((line) => line.exit === label);
  if (!found) throw new Error(`У «${shapeText(s)}» нет выхода «${label}»`);
  return found;
}

/** Отрезки пересекаются крест-накрест (касание концами не считается). */
function crosses(a: [Point, Point], b: [Point, Point]): boolean {
  const [h, v] = a[0].y === a[1].y ? [a, b] : [b, a];
  if (h[0].y !== h[1].y || v[0].x !== v[1].x) return false;
  const [x1, x2] = [Math.min(h[0].x, h[1].x), Math.max(h[0].x, h[1].x)];
  const [y1, y2] = [Math.min(v[0].y, v[1].y), Math.max(v[0].y, v[1].y)];
  return v[0].x > x1 && v[0].x < x2 && h[0].y > y1 && h[0].y < y2;
}

const segments = (line: FlowLine) =>
  line.points.slice(1).map((point, i): [Point, Point] => [line.points[i] ?? point, point]);

function hasCrossing(drawing: Drawing): boolean {
  const all = drawing.lines.flatMap(segments);
  return all.some((segment, i) => all.slice(i + 1).some((other) => crosses(segment, other)));
}

const samePoint = (a: Point, b: Point) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;

/** Ищет первые фигуры по направлению линий, включая стыки в середине отрезка. */
function nextShapes(drawing: Drawing, first: FlowLine): string[] {
  const targets = new Set<string>();
  const visited = new Set<FlowLine>();
  const pending = [first];
  for (let line = pending.pop(); line; line = pending.pop()) {
    if (visited.has(line)) continue;
    visited.add(line);
    if (line.to) {
      targets.add(line.to);
      continue;
    }
    const end = last(line);
    for (const candidate of drawing.lines) {
      if (visited.has(candidate) || samePoint(end, last(candidate))) continue;
      const joins = segments(candidate).some(([a, b]) => {
        if (samePoint(end, a)) return true;
        if (a.x === b.x && Math.abs(end.x - a.x) < 1e-6) {
          return end.y > Math.min(a.y, b.y) && end.y < Math.max(a.y, b.y);
        }
        if (a.y === b.y && Math.abs(end.y - a.y) < 1e-6) {
          return end.x > Math.min(a.x, b.x) && end.x < Math.max(a.x, b.x);
        }
        return false;
      });
      if (joins) pending.push(candidate);
    }
  }
  return [...targets];
}

describe("последовательность", () => {
  test("пустая программа: «Начало», линия, «Конец»", async () => {
    const drawing = await drawingOf("");
    expect(drawing.shapes.map(shapeText)).toEqual(["Начало", "Конец"]);
    expect(drawing.lines).toHaveLength(1);
    const start = shape(drawing, "Начало");
    const end = shape(drawing, "Конец");
    expect(start.height).toBeCloseTo((40 / 12) * 3.5);
    expect(end.height).toBe(start.height);
    expect(drawing.lines[0]).toMatchObject({
      from: start.id,
      to: end.id,
      arrows: [],
    });
  });

  test("прямая линия вниз — вертикальная, без стрелки", async () => {
    const drawing = await drawingOf("x = 1\ny = 2");
    const line = exitsOf(drawing, shape(drawing, "x = 1"))[0];
    expect(line && directions(line)).toEqual(["down"]);
    expect(line?.arrows).toEqual([]);
    expect(line?.to).toBe(shape(drawing, "y = 2").id);
  });

  test("фигуры стоят на одной оси, между ними 1,4 кегля", async () => {
    const drawing = await drawingOf("x = 1\ny = 2");
    const [a, b] = [shape(drawing, "x = 1"), shape(drawing, "y = 2")];
    expect(centerX(a)).toBe(centerX(b));
    expect(b.y - bottom(a)).toBeCloseTo(1.4 * 3.5);
  });

  test("вертикальные промежутки масштабируются с кеглем", async () => {
    const style = { ...defaultLayoutOptions.style, size: 4 };
    const drawing = await drawingOf("x = 1\nx = 2\nif x > 0:\n    x = 3", { style });
    expect(shape(drawing, "x = 2").y - bottom(shape(drawing, "x = 1"))).toBeCloseTo(1.4 * 4);
    expect(shape(drawing, "x = 3").y - bottom(shape(drawing, "x > 0"))).toBeCloseTo(3.4 * 4);
  });

  test("прямоугольники на оси ввода и вывода выровнены по серединам скосов", async () => {
    const drawing = await drawingOf(
      "n = int(input())\ns = 0\nwhile n > 0:\n    s += n\n    n -= 1\nprint(s)",
    );
    const input = shape(drawing, "Ввод n");
    const halfSkew = (0.23 * input.width) / 2;
    for (const text of ["s = 0", "s = s + n", "n = n - 1"]) {
      const block = shape(drawing, text);
      expect(block.x).toBeCloseTo(input.x + halfSkew);
      expect(right(block)).toBeCloseTo(right(input) - halfSkew);
    }
    expect(shape(drawing, "Вывод: s").width).toBe(input.width);
    expect(shape(drawing, "Начало").width).toBeCloseTo(0.77 * input.width);
    expect(shape(drawing, "Конец").width).toBeCloseTo(0.77 * input.width);
  });

  test("на стартовой оси терминаторы имеют размер 70,03 × 11,67 мм", async () => {
    const drawing = await drawingOf(sampleCode);
    const process = shape(drawing, "s = 0");
    for (const title of ["Начало", "Конец"]) {
      const terminal = shape(drawing, title);
      expect(terminal.width).toBeCloseTo(70.03);
      expect(terminal.height).toBeCloseTo(11.67);
      expect(terminal.x).toBeCloseTo(process.x);
      expect(terminal.width).toBe(process.width);
      expect(terminal.height).toBe(process.height);
    }
  });

  test("терминаторы выровнены по скосам, когда на оси только ввод", async () => {
    const drawing = await drawingOf("n = int(input())");
    const input = shape(drawing, "Ввод n");
    for (const title of ["Начало", "Конец"]) {
      const terminal = shape(drawing, title);
      expect(terminal.width).toBeCloseTo(0.77 * input.width);
      expect(terminal.height).toBe(input.height);
    }
    expect(gostCheck(drawing)).toEqual([]);
  });

  test("длинный текст в прямоугольнике расширяет параллелограмм на той же оси", async () => {
    const short = await drawingOf("n = int(input())\nx = n");
    const drawing = await drawingOf(
      "n = int(input())\nwhile n > 0:\n    very_long_total_name = count_value + next_count_value",
    );
    const input = shape(drawing, "Ввод n");
    const block = drawing.shapes.find((candidate) => candidate.kind === "process");
    if (!block) throw new Error("нет прямоугольника");
    expect(input.width).toBeGreaterThan(shape(short, "Ввод n").width);
    expect(block.width).toBeCloseTo(0.77 * input.width);
    expect(
      textFits(block.kind, block.width, block.height, block.lines, drawing.style, drawing.rules),
    ).toBe(true);
  });

  test("ось без параллелограмма получает общую ширину по самому широкому блоку", async () => {
    const drawing = await drawingOf("x = 1\ny = very_long_total_name + next_count_value");
    const widths = drawing.shapes.map((block) => block.width);
    expect(new Set(widths).size).toBe(1);
    expect(widths[0]).toBeGreaterThan(drawing.rules.minWidth);
  });

  test("длинный текст в боковой ветке увеличивает общую высоту блоков и терминаторов", async () => {
    const drawing = await drawingOf(
      'x = 1\nif x:\n    print(x)\nelse:\n    print("Длинная строка с пояснением результатов вычисления, которая переносится на несколько строк")',
    );
    const blocks = drawing.shapes.filter((s) => s.kind !== "decision");
    const start = shape(drawing, "Начало");
    expect(start.height).toBeGreaterThan((40 / 12) * 3.5);
    expect(new Set(blocks.map((s) => s.height))).toEqual(new Set([start.height]));
    expect(gostCheck(drawing)).toEqual([]);
  });

  test("левый верхний край схемы у поля", async () => {
    const drawing = await drawingOf("x = 1");
    expect(Math.min(...drawing.shapes.map((s) => s.x))).toBeCloseTo(1.5 * 3.5);
    expect(Math.min(...drawing.shapes.map((s) => s.y))).toBeCloseTo(1.5 * 3.5);
  });
});

describe("ветвление", () => {
  test("if без else: «да» вниз к телу, «нет» вправо и вниз в линию под ветвлением со стрелкой", async () => {
    const drawing = await drawingOf("if x > 0:\n    print(x)\ny = 1");
    const decision = shape(drawing, "x > 0");
    const body = shape(drawing, "Вывод: x");
    expect(decision.kind).toBe("decision");
    expect(centerX(body)).toBe(centerX(decision));
    expect(body.y - bottom(decision)).toBeCloseTo(3.4 * 3.5);
    const yes = exit(drawing, decision, "да");
    expect(yes.points[0]).toEqual({ x: centerX(decision), y: bottom(decision) });
    expect(yes.to).toBe(body.id);
    const no = exit(drawing, decision, "нет");
    expect(no.points[0]).toEqual({ x: right(decision), y: centerY(decision) });
    expect(directions(no)).toEqual(["right", "down", "left"]);
    expect(last(no).x).toBe(centerX(decision));
    expect(last(no).y).toBeGreaterThan(bottom(body));
    expect(no.arrows).toEqual([3]);
    expect(shape(drawing, "y = 1").y).toBeGreaterThan(last(no).y);
  });

  test("ветка «нет» с телом стоит правее ветки «да»", async () => {
    const drawing = await drawingOf("if a:\n    x = 1\nelse:\n    x = 2");
    const [yes, no] = [shape(drawing, "x = 1"), shape(drawing, "x = 2")];
    expect(no.x).toBeGreaterThan(right(yes));
    const merge = exitsOf(drawing, no)[0];
    expect(merge && directions(merge)).toEqual(["down", "left"]);
    expect(merge?.arrows).toEqual([2]);
  });

  test("if, elif, else: в ветке «нет» ромба a — ромб b со своей веткой «нет»", async () => {
    const drawing = await drawingOf("if a:\n    x = 1\nelif b:\n    x = 2\nelse:\n    x = 3");
    const [a, b] = [shape(drawing, "a"), shape(drawing, "b")];
    expect(exit(drawing, a, "нет").to).toBe(b.id);
    expect(b.x).toBeGreaterThan(right(a));
    expect(exit(drawing, b, "нет").to).toBe(shape(drawing, "x = 3").id);
    expect(shape(drawing, "x = 3").x).toBeGreaterThan(right(shape(drawing, "x = 2")));
  });

  test("подписи: у нижнего выхода «да», у правого «нет»", async () => {
    const drawing = await drawingOf("if x > 0:\n    print(x)");
    const decision = shape(drawing, "x > 0");
    expect(
      exitsOf(drawing, decision)
        .map((line) => line.exit ?? "")
        .sort((a, b) => a.localeCompare(b)),
    ).toEqual(["да", "нет"]);
    const yes = drawing.labels.find((label) => label.text === "да");
    const no = drawing.labels.find((label) => label.text === "нет");
    if (!yes || !no) throw new Error("нет подписей выходов ромба");
    expect(drawing.labelScale).toBeCloseTo(11 / 12);
    expect(yes.x).toBeGreaterThan(centerX(decision));
    expect(yes.y).toBeGreaterThan(bottom(decision));
    expect(yes.y).toBeLessThan(shape(drawing, "Вывод: x").y);
    expect(no.x).toBeGreaterThan(right(decision));
    expect(no.y).toBeLessThan(centerY(decision));
  });

  test("короткие условия дают одинаковые ромбы минимального размера", async () => {
    const drawing = await drawingOf("if a:\n    x = 1\nelse:\n    if b:\n        x = 2");
    const diamonds = drawing.shapes.filter((item) => item.kind === "decision");
    expect(diamonds).toHaveLength(2);
    for (const diamond of diamonds) {
      expect(diamond.width).toBeCloseTo(9.3 * 3.5);
      expect(diamond.height).toBeCloseTo(5 * 3.5);
    }
  });

  test("условия стартового примера дают ромбы 37,24 × 20,02 мм", async () => {
    const drawing = await drawingOf(sampleCode);
    const diamonds = drawing.shapes.filter((item) => item.kind === "decision");
    expect(diamonds).toHaveLength(2);
    for (const diamond of diamonds) {
      expect(diamond.width).toBeCloseTo(37.24);
      expect(diamond.height).toBeCloseTo(20.02);
    }
    expect(gostCheck(drawing)).toEqual([]);
  });

  test("длинное условие в боковой ветке увеличивает все ромбы схемы", async () => {
    const drawing = await drawingOf(
      "while a:\n    if b:\n        x = 1\n    else:\n        if average_temperature > maximum_allowed_temperature:\n            x = 2",
    );
    const diamonds = drawing.shapes.filter((item) => item.kind === "decision");
    expect(diamonds).toHaveLength(3);
    expect(new Set(diamonds.map((item) => item.width)).size).toBe(1);
    expect(new Set(diamonds.map((item) => item.height)).size).toBe(1);
    for (const diamond of diamonds) {
      expect(diamond.height).toBeGreaterThan(5 * 3.5);
      expect(
        textFits(
          diamond.kind,
          diamond.width,
          diamond.height,
          diamond.lines,
          drawing.style,
          drawing.rules,
        ),
      ).toBe(true);
    }
  });
});

describe("цикл while", () => {
  test("перед while в последовательности есть дополнительный отрезок для возврата", async () => {
    const drawing = await drawingOf("x = 1\nwhile x > 0:\n    x = 0");
    const before = shape(drawing, "x = 1");
    const decision = shape(drawing, "x > 0");
    expect(decision.y - bottom(before)).toBeCloseTo(2.8 * 3.5);
    const back = exitsOf(drawing, shape(drawing, "x = 0"))[0];
    if (!back) throw new Error("нет линии возврата");
    expect(last(back).y - bottom(before)).toBeCloseTo(1.4 * 3.5);
    expect(decision.y - last(back).y).toBeCloseTo(1.4 * 3.5);
  });

  test("простой цикл: тело под ромбом, возврат слева вверх в линию над ромбом, «нет» справа вниз", async () => {
    const drawing = await drawingOf("while i <= n:\n    i = i + 1\nprint(i)");
    const decision = shape(drawing, "i ≤ n");
    const body = shape(drawing, "i = i + 1");
    expect(centerX(body)).toBe(centerX(decision));
    expect(body.y - bottom(decision)).toBeCloseTo(3.4 * 3.5);
    expect(exit(drawing, decision, "да").to).toBe(body.id);

    const back = exitsOf(drawing, body)[0];
    if (!back) throw new Error("нет линии возврата");
    expect(directions(back)).toEqual(["down", "left", "up", "right"]);
    expect(last(back).x).toBe(centerX(decision));
    expect(last(back).y).toBeLessThan(decision.y);
    // Стрелки в конце отрезка влево и отрезка вверх; на входе вправо — нет.
    expect(back.arrows).toEqual([2, 3]);
    expect(Math.min(...back.points.map((p) => p.x))).toBeLessThan(decision.x);

    const no = exit(drawing, decision, "нет");
    expect(directions(no)).toEqual(["right", "down", "left"]);
    expect(last(no).x).toBe(centerX(decision));
    expect(last(no).y).toBeGreaterThan(Math.max(...back.points.map((p) => p.y)));
    expect(no.arrows).toEqual([3]);
    expect(shape(drawing, "Вывод: i").y).toBeGreaterThan(last(no).y);
  });

  test("вложенный цикл: возврат внешнего левее внутреннего на шаг, линии не пересекаются", async () => {
    const drawing = await drawingOf("while i < n:\n    while j < n:\n        j += 1\n    i += 1");
    expect(shape(drawing, "j < n").y - bottom(shape(drawing, "i < n"))).toBeCloseTo(4.8 * 3.5);
    const innerBack = exitsOf(drawing, shape(drawing, "j = j + 1"))[0];
    const outerBack = exitsOf(drawing, shape(drawing, "i = i + 1"))[0];
    if (!innerBack || !outerBack) throw new Error("нет линий возврата");
    const leftmost = (line: FlowLine) => Math.min(...line.points.map((p) => p.x));
    expect(leftmost(innerBack) - leftmost(outerBack)).toBeCloseTo(1.5 * 3.5);
    const all = drawing.lines.flatMap(segments);
    for (const [i, a] of all.entries())
      for (const b of all.slice(i + 1)) expect(crosses(a, b)).toBe(false);
  });

  test("после «да» ветвления остаётся место для стыка возврата", async () => {
    const drawing = await drawingOf("if x > 0:\n    while y > 0:\n        y -= 1");
    expect(shape(drawing, "y > 0").y - bottom(shape(drawing, "x > 0"))).toBeCloseTo(4.8 * 3.5);
  });
});

describe("правило стрелок — параметр", () => {
  test("своё правило ставит стрелки на все линии", async () => {
    const drawing = await drawingOf("x = 1", { arrowRule: () => true });
    expect(drawing.lines.every((line) => line.arrows.length === line.points.length - 1)).toBe(true);
  });
});

describe("маршруты переходов", () => {
  test("обычный возврат while повторяет вычисление вызова в условии", async () => {
    const drawing = await drawingOf("while check(x):\n    print(x)");
    const call = drawing.shapes.find(
      (block) => block.kind !== "decision" && shapeText(block).includes("check(x)"),
    );
    const [back] = exitsOf(drawing, shape(drawing, "Вывод: x"));
    if (!call || !back) throw new Error("нет вычисления условия или линии возврата");
    expect(nextShapes(drawing, back)).toEqual([call.id]);
  });

  test("break в ветке обходит остаток тела ближайшего цикла", async () => {
    const drawing = await drawingOf(
      "while active:\n    while ready:\n        if done:\n            break\n        print(1)\n    print(2)\nprint(3)",
    );
    const decision = shape(drawing, "done");
    expect(nextShapes(drawing, exit(drawing, decision, "да"))).toEqual([
      shape(drawing, "Вывод: 2").id,
    ]);
    expect(nextShapes(drawing, exit(drawing, decision, "нет"))).toEqual([
      shape(drawing, "Вывод: 1").id,
    ]);
  });

  test("continue в while возвращает к вычислению вызова в условии", async () => {
    const drawing = await drawingOf(
      "while check(x):\n    if skip:\n        continue\n    print(x)",
    );
    const call = drawing.shapes.find(
      (block) => block.kind !== "decision" && shapeText(block).includes("check(x)"),
    );
    if (!call) throw new Error("нет отдельного блока вызова check(x)");
    expect(nextShapes(drawing, exit(drawing, shape(drawing, "skip"), "да"))).toEqual([call.id]);
  });

  test("левый выход if ведёт к возврату цикла без пересечения линий", async () => {
    const drawing = await drawingOf(
      "for item in items:\n    if skip:\n        continue\n    print(item)",
    );
    const condition = shape(drawing, "skip");
    const yes = exit(drawing, condition, "да");
    const no = exit(drawing, condition, "нет");
    expect(directions(yes)[0]).toBe("left");
    expect(directions(no)).toEqual(["down"]);
    expect(nextShapes(drawing, yes)).toEqual([shape(drawing, "item in items").id]);
    expect(no.to).toBe(shape(drawing, "Вывод: item").id);
    expect(hasCrossing(drawing)).toBe(false);
    expect(gostCheck(drawing)).toEqual([]);
  });

  test.each([
    ["and", "да", "нет", "Вывод: 0"],
    ["or", "нет", "да", "Вывод: x"],
  ] as const)(
    "в условии с %s вызов доступен только из нужной ветки",
    async (operator, branchWithCall, branchWithoutCall, skippedDestination) => {
      const drawing = await drawingOf(`if ready ${operator} check(x):\n    print(x)\nprint(0)`);
      const decision = shape(drawing, "ready");
      const call = drawing.shapes.find(
        (block) => block.kind !== "decision" && shapeText(block).includes("check(x)"),
      );
      if (!call) throw new Error("нет отдельного блока вызова check(x)");
      expect(nextShapes(drawing, exit(drawing, decision, branchWithCall))).toEqual([call.id]);
      expect(nextShapes(drawing, exit(drawing, decision, branchWithoutCall))).toEqual([
        shape(drawing, skippedDestination).id,
      ]);
    },
  );
});

describe("цикл for на чертеже", () => {
  test.each(["", "else:\n    print(1)\n"])(
    "ветка с непосредственным break обходит тело и не пересекает линии цикла (%j)",
    async (otherwise) => {
      const drawing = await drawingOf(
        `a = [3, 4, 5]\nfor item in a:\n    if a == 3:\n        break\n    print(a)\n${otherwise}print(0)`,
      );
      const condition = shape(drawing, "a = 3");
      const loop = shape(drawing, "item in a");
      const body = shape(drawing, "Вывод: a");
      const after = shape(drawing, "Вывод: 0");
      const yes = exit(drawing, condition, "да");
      const no = exit(drawing, condition, "нет");
      const exhausted = exit(drawing, loop, "нет");
      const elseBlock = otherwise ? shape(drawing, "Вывод: 1") : undefined;
      const normalExit = elseBlock ? exitsOf(drawing, elseBlock)[0] : exhausted;
      if (!normalExit) throw new Error("нет обычного выхода из цикла");
      expect(directions(yes)[0]).toBe("right");
      expect(directions(no)[0]).toBe("down");
      expect(body.y - bottom(condition)).toBeCloseTo(11.9);
      expect(last(no).y).toBeCloseTo(body.y);
      expect(nextShapes(drawing, yes)).toEqual([after.id]);
      expect(nextShapes(drawing, no)).toEqual([body.id]);
      expect(nextShapes(drawing, exhausted)).toEqual([elseBlock?.id ?? after.id]);
      expect(last(yes).y).toBeLessThan(last(normalExit).y);
      expect(hasCrossing(drawing)).toBe(false);
      expect(gostCheck(drawing)).toEqual([]);
    },
  );

  test("первый вход сверху, возврат слева, выходы ведут в тело и за цикл", async () => {
    const drawing = await drawingOf(pythonLoopsAndFunctionsExamples.numericFor);
    const loop = shape(drawing, "i от 0 до 5, шаг 1");
    const body = shape(drawing, "Вывод: i");
    const yes = exit(drawing, loop, "да");
    const no = exit(drawing, loop, "нет");
    expect(directions(yes)[0]).toBe("down");
    expect(directions(no)[0]).toBe("right");
    expect(nextShapes(drawing, yes)).toEqual([body.id]);
    expect(nextShapes(drawing, no)).toEqual([shape(drawing, "Вывод: 7").id]);
    expect(
      drawing.lines.some((line) => samePoint(last(line), { x: centerX(loop), y: loop.y })),
    ).toBe(true);
    expect(
      drawing.lines.some((line) => samePoint(last(line), { x: loop.x, y: centerY(loop) })),
    ).toBe(true);
  });

  test("нормальный выход проходит через else, а досрочный — мимо", async () => {
    const drawing = await drawingOf(pythonLoopsAndFunctionsExamples.forElse);
    const loop = shape(drawing, "name in names");
    expect(nextShapes(drawing, exit(drawing, shape(drawing, "name ≠ «Маша»"), "да"))).toEqual([
      loop.id,
    ]);
    expect(nextShapes(drawing, exit(drawing, loop, "нет"))).toEqual([
      shape(drawing, "Вывод: «Не нашли»").id,
    ]);
    const [earlyExit] = exitsOf(drawing, shape(drawing, "Вывод: «Нашли»"));
    if (!earlyExit) throw new Error("нет линии досрочного выхода");
    expect(nextShapes(drawing, earlyExit)).toEqual([shape(drawing, "Вывод: «После»").id]);
    expect(drawing.shapes.map(shapeText).join(" ")).not.toMatch(/\b(break|continue)\b/);
    expect(gostCheck(drawing)).toEqual([]);
  });

  test("выход из вложенного for остаётся в теле внешнего цикла", async () => {
    const drawing = await drawingOf(
      "for i in items:\n    for j in group:\n        if done:\n            break\n        print(j)\n    print(i)\nprint(0)",
    );
    const afterInner = shape(drawing, "Вывод: i");
    expect(nextShapes(drawing, exit(drawing, shape(drawing, "done"), "да"))).toEqual([
      afterInner.id,
    ]);
    expect(nextShapes(drawing, exit(drawing, shape(drawing, "j in group"), "нет"))).toEqual([
      afterInner.id,
    ]);
    expect(nextShapes(drawing, exit(drawing, shape(drawing, "i in items"), "нет"))).toEqual([
      shape(drawing, "Вывод: 0").id,
    ]);
  });

  test("continue из else внутреннего for возвращает во внешний цикл", async () => {
    const drawing = await drawingOf(
      "for i in items:\n    for j in group:\n        break\n    else:\n        continue\n    print(i)\nprint(0)",
    );
    const inner = shape(drawing, "j in group");
    expect(nextShapes(drawing, exit(drawing, inner, "да"))).toEqual([
      shape(drawing, "Вывод: i").id,
    ]);
    expect(nextShapes(drawing, exit(drawing, inner, "нет"))).toEqual([
      shape(drawing, "i in items").id,
    ]);
    expect(gostCheck(drawing)).toEqual([]);
  });
});

describe("возвраты из подпрограмм", () => {
  test("после проверки обычное продолжение идёт прямо вниз, возврат выходит справа", async () => {
    const drawing = await drawingOf(
      "def walk(x):\n    if x == 0:\n        return\n    walk(x - 1)",
    );
    const condition = shape(drawing, "x = 0");
    const call = shape(drawing, "walk(x - 1)");
    const end = drawing.shapes.filter((block) => block.role === "end").at(-1);
    if (!end) throw new Error("нет конца подпрограммы");
    const yes = exit(drawing, condition, "да");
    const no = exit(drawing, condition, "нет");
    expect(directions(yes)[0]).toBe("right");
    expect(directions(no)).toEqual(["down"]);
    expect(nextShapes(drawing, yes)).toEqual([end.id]);
    expect(no.to).toBe(call.id);
    expect(call.y - bottom(condition)).toBeCloseTo(11.9);
    const join = last(yes);
    expect(yes.arrows).toContain(yes.points.length - 1);
    expect(join.y - bottom(call)).toBeCloseTo(4.9);
    expect(end.y - join.y).toBeCloseTo(4.9);
    expect(hasCrossing(drawing)).toBe(false);
    expect(gostCheck(drawing)).toEqual([]);
  });

  test("«нет» выходит слева, если правый возврат пересекает выход из цикла", async () => {
    const drawing = await drawingOf(
      "def f(x):\n    for i in items:\n        if x:\n            print(x)\n        else:\n            return\n        break\n    print(0)",
    );
    const condition = shape(drawing, "x");
    const end = drawing.shapes.filter((block) => block.role === "end").at(-1);
    const yes = exit(drawing, condition, "да");
    const no = exit(drawing, condition, "нет");
    expect(directions(yes)).toEqual(["down"]);
    expect(yes.to).toBe(shape(drawing, "Вывод: x").id);
    expect(directions(no)[0]).toBe("left");
    expect(nextShapes(drawing, no)).toEqual([end?.id]);
    expect(hasCrossing(drawing)).toBe(false);
    expect(gostCheck(drawing)).toEqual([]);
  });

  test("возврат со значением и голый return ведут к собственным терминаторам", async () => {
    const drawing = await drawingOf(pythonLoopsAndFunctionsExamples.subprograms);
    const ends = drawing.shapes.filter((block) => block.role === "end").sort((a, b) => a.y - b.y);
    expect(ends).toHaveLength(3);
    const [fromReturn] = exitsOf(drawing, shape(drawing, "Возврат x + 1"));
    if (!fromReturn) throw new Error("нет линии от блока возврата");
    expect(nextShapes(drawing, fromReturn)).toEqual([ends[1]?.id]);
    expect(nextShapes(drawing, exit(drawing, shape(drawing, "x < 0"), "да"))).toEqual([
      ends[2]?.id,
    ]);
    expect(gostCheck(drawing)).toEqual([]);
  });

  test("обе прерванные ветки идут к концу подпрограммы", async () => {
    const drawing = await drawingOf(
      "def f(x):\n    if x:\n        return\n    else:\n        return\n    print(x)\nf(1)",
    );
    const end = drawing.shapes.filter((block) => block.role === "end").at(-1);
    const condition = shape(drawing, "x");
    expect(nextShapes(drawing, exit(drawing, condition, "да"))).toEqual([end?.id]);
    expect(nextShapes(drawing, exit(drawing, condition, "нет"))).toEqual([end?.id]);
    expect(drawing.shapes.some((block) => shapeText(block) === "Вывод: x")).toBe(false);
    expect(gostCheck(drawing)).toEqual([]);
  });
});

describe("неподдерживаемая конструкция", () => {
  test("процесс с пунктиром, первая строка и пометка", async () => {
    const drawing = await drawingOf("with open(path) as file:\n    print(file)");
    const block = drawing.shapes.find((s) => s.dashed);
    expect(block?.kind).toBe("process");
    expect(block && shapeText(block)).toBe("with open(path) as file: пока не поддерживается");
  });
});
