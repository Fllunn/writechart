import { describe, expect, test } from "vitest";
import { segmentThroughShape, type Comment, type Drawing, type Shape } from "../../src/drawing.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { convertPython } from "../../src/languages/python.ts";
import { commentSize } from "../../src/layout/comments.ts";
import { defaultLayoutOptions, layout, type LayoutOptions } from "../../src/layout/layout.ts";
import { lineWidth } from "../../src/layout/symbols.ts";
import { symbolRules } from "../../src/layout/symbol-geometry.ts";
import { parsePython } from "../test-support/parse-python.ts";

async function drawingOf(code: string, options?: Partial<LayoutOptions>): Promise<Drawing> {
  const result = convertPython(await parsePython(code), { comments: true });
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return layout(result.program, options);
}

const shapeText = (s: Shape) => s.lines.map((line) => line.map((p) => p.text).join("")).join(" ");
const commentText = (c: Comment) =>
  c.lines.map((line) => line.map((p) => p.text).join("")).join(" ");

function shape(drawing: Drawing, text: string): Shape {
  const found = drawing.shapes.find((s) => shapeText(s) === text);
  if (!found) throw new Error(`Нет фигуры «${text}»`);
  return found;
}

function comment(drawing: Drawing, text: string): Comment {
  const found = drawing.comments.find((c) => commentText(c) === text);
  if (!found) throw new Error(`Нет комментария «${text}»`);
  return found;
}

type Rect = Pick<Shape, "x" | "y" | "width" | "height">;
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Пунктир не проходит через фигуры, комментарий не накрывает фигуры, линии и другие комментарии. */
function expectClear(drawing: Drawing): void {
  for (const c of drawing.comments) {
    for (const s of drawing.shapes) {
      expect(overlap(c, s), `${commentText(c)} и ${shapeText(s)}`).toBe(false);
      const [p, q] = c.leader;
      // Пунктир начинается на контуре своей фигуры — внутри её описанного прямоугольника.
      if (p && q && s.id !== c.target)
        expect(segmentThroughShape([p, q], s), `пунктир через ${shapeText(s)}`).toBe(false);
    }
    for (const other of drawing.comments) {
      if (other !== c) expect(overlap(c, other)).toBe(false);
    }
    for (const line of drawing.lines) {
      line.points.slice(1).forEach((q, i) => {
        const p = line.points[i] ?? q;
        const box = {
          x: Math.min(p.x, q.x),
          y: Math.min(p.y, q.y),
          width: Math.abs(p.x - q.x),
          height: Math.abs(p.y - q.y),
        };
        const inside =
          box.x < c.x + c.width &&
          c.x < box.x + box.width &&
          box.y < c.y + c.height &&
          c.y < box.y + box.height;
        expect(inside, `линия через комментарий ${commentText(c)}`).toBe(false);
      });
    }
  }
}

describe("размер комментария", () => {
  const style = defaultLayoutOptions.style;
  const long = ["это очень длинный комментарий, который должен переноситься по словам"];

  test("строки не шире 60 мм при кегле 3,5", () => {
    const size = commentSize({ style, rules: symbolRules(3.5) }, long);
    expect(size.lines.length).toBeGreaterThan(1);
    for (const line of size.lines) expect(lineWidth(line, style)).toBeLessThanOrEqual(60 + 1e-6);
  });

  test("при кегле 7 предел вдвое шире", () => {
    const big = { ...style, size: 7, lineHeight: 1.25 * 7 };
    const size = commentSize({ style: big, rules: symbolRules(7) }, long);
    for (const line of size.lines) expect(lineWidth(line, big)).toBeLessThanOrEqual(120 + 1e-6);
    expect(Math.max(...size.lines.map((line) => lineWidth(line, big)))).toBeGreaterThan(60);
  });

  test("строки кода — отдельные строки текста", () => {
    const size = commentSize({ style, rules: symbolRules(3.5) }, ["выводим", "результат"]);
    expect(size.lines.map((line) => line.map((p) => p.text).join(""))).toEqual([
      "выводим",
      "результат",
    ]);
  });
});

describe("комментарий обычного блока", () => {
  test("справа от блока, по центру, пунктир от правого края", async () => {
    const drawing = await drawingOf("x = 1  # начальное значение");
    const block = shape(drawing, "x = 1");
    const c = comment(drawing, "начальное значение");
    expect(c.target).toBe(block.id);
    expect(c.x).toBeCloseTo(block.x + block.width + defaultLayoutOptions.side);
    expect(c.y + c.height / 2).toBeCloseTo(block.y + block.height / 2);
    expect(c.leader).toEqual([
      { x: block.x + block.width, y: block.y + block.height / 2 },
      { x: c.x, y: block.y + block.height / 2 },
    ]);
  });

  test("у блока «Данные» пунктир начинается на скошенной стороне", async () => {
    const drawing = await drawingOf("print(x)  # вывод");
    const block = shape(drawing, "Вывод: x");
    const [start] = comment(drawing, "вывод").leader;
    expect(start?.x).toBeLessThan(block.x + block.width);
    expect(start?.x).toBeGreaterThan(block.x + block.width / 2);
  });

  test("в теле while выход «нет» проходит правее комментария", async () => {
    const drawing = await drawingOf("while x > 0:\n    x = x - 1  # уменьшаем\nprint(x)");
    const c = comment(drawing, "уменьшаем");
    const decision = shape(drawing, "x > 0");
    const no = drawing.lines.find((line) => line.from === decision.id && line.exit === "нет");
    const laneX = Math.max(...(no?.points.map((p) => p.x) ?? []));
    expect(laneX).toBeGreaterThan(c.x + c.width);
    expectClear(drawing);
    expect(gostCheck(drawing)).toEqual([]);
  });

  test("высокий комментарий раздвигает соседей", async () => {
    const code = "a = 1\n# раз\n# два\n# три\n# четыре\n# пять\nb = 2\nc = 3  # рядом";
    const drawing = await drawingOf(code);
    const tall = comment(drawing, "раз два три четыре пять");
    expect(tall.height).toBeGreaterThan(shape(drawing, "b = 2").height);
    expectClear(drawing);
    expect(gostCheck(drawing)).toEqual([]);
  });

  test("комментарий у «Начала» подпрограммы и у возврата", async () => {
    const drawing = await drawingOf(
      "# площадь\n# круга\n# по радиусу\ndef area(r):\n    return 3.14 * r * r  # формула\n\nprint(area(2))",
    );
    expect(comment(drawing, "площадь круга по радиусу").target).toBe(
      shape(drawing, "Начало area(r)").id,
    );
    comment(drawing, "формула");
    expectClear(drawing);
    expect(gostCheck(drawing)).toEqual([]);
  });
});

describe("комментарий ромба и шестиугольника", () => {
  const cases = {
    "if с веткой справа":
      "if x > 0:  # положительное\n    print(x)\nelse:\n    y = -x  # модуль\n    print(y)",
    while: "while x > 0:  # пока есть цифры\n    x = x // 10",
    for: "for i in range(5):  # пять чисел\n    print(i)",
    elif: "if a:\n    print(1)\nelif b:  # второе условие\n    print(2)\nelse:\n    print(3)",
    "высокий у ромба":
      "if x:  # раз\n    # два\n    y = 1\nwhile x:  # очень длинный комментарий у цикла, который займёт несколько строк текста справа\n    x = x - 1",
  };

  test.each(Object.entries(cases))(
    "%s: пунктир от верхней правой стороны, без пересечений",
    async (_, code) => {
      const drawing = await drawingOf(code);
      expect(drawing.comments.length).toBeGreaterThan(0);
      for (const c of drawing.comments) {
        const target = drawing.shapes.find((s) => s.id === c.target);
        if (!target || (target.kind !== "decision" && target.kind !== "preparation")) continue;
        const [start, end] = c.leader;
        expect(start?.y).toBeGreaterThan(target.y);
        expect(start?.y).toBeLessThan(target.y + target.height / 2);
        expect(start?.x).toBeGreaterThan(target.x + target.width / 2);
        expect(end?.y).toBeCloseTo(c.y + c.height / 2);
        expect(c.x).toBeGreaterThan(target.x + target.width);
      }
      expectClear(drawing);
      expect(gostCheck(drawing)).toEqual([]);
    },
  );
});
