import { expect, test } from "vitest";
import { renderDrawio } from "../src/drawio/render-drawio.ts";
import {
  arrowOnEverySegment,
  arrowsOf,
  labelRect,
  type Drawing,
  type Shape,
} from "../src/drawing.ts";
import { prepareFlowchart, renderFlowchart, type FlowchartOptions } from "../src/flowchart.ts";
import { textWidth } from "../src/layout/fonts/font-metrics.ts";
import { textFits } from "../src/layout/symbols.ts";
import { parsePython } from "./test-support/parse-python.ts";

async function prepare(code: string, options?: FlowchartOptions) {
  const { pages, errors, warnings } = prepareFlowchart(await parsePython(code), options);
  if (!pages) throw new Error(errors.map(({ message }) => message).join("\n"));
  return { pages, errors, warnings };
}

async function drawingOf(code: string, options?: FlowchartOptions): Promise<Drawing> {
  const { pages } = await prepare(code, options);
  const page = pages[0];
  if (!page) throw new Error("Нет чертежа");
  return page.drawing;
}

function expectArrowsOnEverySegment(drawing: Drawing): void {
  expect(drawing.lines.map(({ arrows }) => arrows)).toEqual(
    drawing.lines.map(({ points }) => arrowsOf(points, arrowOnEverySegment)),
  );
}

test("стрелки добавляются на прямой связи и на каждом отрезке возврата", async () => {
  const code = "x = 0\nwhile x < 3:\n    x += 1\nprint(x)";
  const standard = await drawingOf(code);
  const all = await drawingOf(code, { appearance: { arrows: "all" } });
  expect(standard.lines[0]?.arrows).toEqual([]);
  expect(all.lines[0]?.arrows).toEqual([1]);
  expect(all.lines.some(({ points, arrows }) => points.length > 3 && arrows.length > 2)).toBe(true);
  expectArrowsOnEverySegment(all);
  expect(
    arrowsOf(
      [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ],
      arrowOnEverySegment,
    ),
  ).toEqual([]);
});

test("явное правило раскладки действует при включённом режиме всех стрелок", async () => {
  const { lines } = await drawingOf("x = 1", {
    appearance: { arrows: "all" },
    layout: { arrowRule: () => false },
  });
  expect(lines.map(({ arrows }) => arrows)).toEqual([[], []]);
});

const program = "def walk(x):\n    if x == 0:\n        return\n    walk(x - 1)";

test.each([
  ["lowercase", "да", "нет"],
  ["capitalized", "Да", "Нет"],
  ["signs", "+", "−"],
] as const)(
  "пара %s сохраняет смысл выходов, когда вниз идёт ветка «нет»",
  async (branchLabels, yes, no) => {
    const drawing = await drawingOf(program, { appearance: { branchLabels } });
    const decision = drawing.shapes.find(({ kind }) => kind === "decision");
    if (!decision) throw new Error("Нет решения");
    const exits = drawing.lines.filter(({ from }) => from === decision.id);
    expect(exits.find(({ exit }) => exit === "нет")?.points[0]?.y).toBeCloseTo(
      decision.y + decision.height,
    );
    expect(exits.find(({ exit }) => exit === "да")?.points[0]?.y).toBeCloseTo(
      decision.y + decision.height / 2,
    );
    const labels = drawing.labels.toSorted((left, right) => left.y - right.y);
    expect(labels.map(({ text }) => text)).toEqual([yes, no]);
    expect(labels.map((label) => labelRect(drawing, label).width)).toEqual(
      [yes, no].map((text) =>
        textWidth(drawing.style.font, text, drawing.style.size * drawing.labelScale),
      ),
    );
  },
);

const textOf = ({ lines }: Shape) => lines.map((line) => line.map(({ text }) => text).join(""));

test("терминаторы подпрограммы сохраняют сигнатуру и переносят длинную подпись", async () => {
  const startLabel = "Старт вычисления суммы положительных элементов последовательности";
  const drawing = await drawingOf(program, { appearance: { startLabel, endLabel: "Стоп" } });
  const starts = drawing.shapes.filter(({ role }) => role === "start");
  const ends = drawing.shapes.filter(({ role }) => role === "end");
  expect(starts).toHaveLength(2);
  expect(starts[0]?.lines.length).toBeGreaterThan(1);
  expect(starts.map((shape) => textOf(shape).join(" "))).toEqual([
    startLabel,
    `${startLabel} walk(x)`,
  ]);
  expect(ends.map(textOf)).toEqual([["Стоп"], ["Стоп"]]);
  expect(
    starts.every((shape) =>
      textFits(shape.kind, shape.width, shape.height, shape.lines, drawing.style, drawing.rules),
    ),
  ).toBe(true);
});

test("явные стандартные настройки и пустые подписи сохраняют результат по ГОСТ", async () => {
  const code = "x = 1\nif x:\n    print(x)";
  const standard = await prepare(code);
  const explicit = await prepare(code, {
    appearance: { arrows: "gost", branchLabels: "lowercase", startLabel: " ", endLabel: "" },
  });
  expect(explicit).toEqual(standard);
  expect(renderFlowchart(explicit)).toEqual(renderFlowchart(standard));
  expect(renderDrawio(explicit.pages)).toBe(renderDrawio(standard.pages));
});

test("оформление сохраняется у соединителей и в SVG и draw.io с разбиением", async () => {
  const result = await prepare("x = 1\nif x:\n    print(x)\n" + "x += 1\n".repeat(120), {
    splitSheets: true,
    appearance: { arrows: "all", branchLabels: "signs", startLabel: "Старт", endLabel: "Стоп" },
  });
  expect(result.pages.length).toBeGreaterThan(1);
  const drawings = result.pages.map(({ drawing }) => drawing);
  expect(drawings.flatMap(({ connectors }) => connectors).length).toBeGreaterThan(0);
  for (const drawing of drawings) expectArrowsOnEverySegment(drawing);

  const svg =
    renderFlowchart(result)
      .sheets?.map((sheet) => sheet.svg)
      .join("") ?? "";
  const xml = renderDrawio(result.pages);
  for (const label of ["Старт", "Стоп", "+", "−"]) {
    expect(svg).toContain(`>${label}</text>`);
    expect(xml).toContain(`value="${label}"`);
  }
  const arrowCount = drawings.flatMap(({ lines }) => lines).flatMap(({ arrows }) => arrows).length;
  expect(svg.match(/stroke-miterlimit="10"/g)).toHaveLength(arrowCount);
  expect(xml.match(/endArrow=classic;/g)).toHaveLength(arrowCount);
});
