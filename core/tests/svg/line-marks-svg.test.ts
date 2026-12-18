import { describe, expect, test } from "vitest";
import type { Drawing } from "../../src/drawing.ts";
import { flowchart } from "../../src/flowchart.ts";
import { convertPython } from "../../src/languages/python.ts";
import { layout } from "../../src/layout/layout.ts";
import { renderSvg } from "../../src/svg/render-svg.ts";
import { sheetExamples } from "../test-support/examples.ts";
import { parsePython } from "../test-support/parse-python.ts";

async function drawingOf(code: string): Promise<Drawing> {
  const structure = convertPython(await parsePython(code), { comments: false });
  if (!structure.ok) throw new Error(structure.errors.map((e) => e.message).join("\n"));
  return layout(structure.program);
}

interface LineMark {
  readonly from?: string;
  readonly to?: string;
}

/** Пути линий — `path` первой группы SVG: контуры фигур и соединителей лежат в других группах. */
function lineMarks(svg: string): LineMark[] {
  const lines = /^<svg [^>]*><g [^>]*>(.*?)<\/g>/.exec(svg)?.[1] ?? "";
  return [...lines.matchAll(/<path [^>]*>/g)].map(([tag]) => {
    const from = /data-from="([^"]*)"/.exec(tag)?.[1];
    const to = /data-to="([^"]*)"/.exec(tag)?.[1];
    return { ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) };
  });
}

const blockIds = (svg: string) =>
  new Set([...svg.matchAll(/data-block-id="([^"]*)"/g)].map(([, id]) => id));

const withoutMarks = (svg: string) => svg.replaceAll(/ data-(?:from|to)="[^"]*"/g, "");

const branch = "x = int(input())\nif x > 0:\n    print(1)\nelse:\n    print(2)\nprint(3)";

describe("пометки линий в SVG", () => {
  test("ветвление: обе линии ромба помечены его id и блоком, в который входят", async () => {
    const drawing = await drawingOf(branch);
    const svg = renderSvg(drawing);
    const decision = drawing.shapes.find((shape) => shape.kind === "decision");
    const fromDecision = lineMarks(svg).filter((mark) => mark.from === decision?.id);
    expect(fromDecision).toHaveLength(2);
    const ids = blockIds(svg);
    for (const mark of fromDecision) expect(ids.has(mark.to ?? "")).toBe(true);
  });

  test("каждая линия несёт from и to своего FlowLine, по порядку", async () => {
    const drawing = await drawingOf(branch);
    const expected = drawing.lines.map((line) => ({
      ...(line.from === undefined ? {} : { from: line.from }),
      ...(line.to === undefined ? {} : { to: line.to }),
    }));
    expect(lineMarks(renderSvg(drawing))).toEqual(expected);
  });

  test("линия, входящая в линию: есть data-from, нет data-to", async () => {
    const drawing = await drawingOf(branch);
    const index = drawing.lines.findIndex((line) => line.from !== undefined && !line.to);
    expect(index).toBeGreaterThanOrEqual(0);
    const mark = lineMarks(renderSvg(drawing))[index];
    expect(mark?.from).toBe(drawing.lines[index]?.from);
    expect(mark).not.toHaveProperty("to");
  });

  test("лист с соединителем: линия от соединителя без data-from, data-to — блок листа", async () => {
    const result = flowchart(await parsePython(sheetExamples["sheets-40"] ?? ""), {
      splitSheets: true,
    });
    const svg = result.sheets?.[1]?.svg ?? "";
    const ids = blockIds(svg);
    const marks = lineMarks(svg);
    const fromConnector = marks.filter((mark) => mark.from === undefined && mark.to !== undefined);
    expect(fromConnector.length).toBeGreaterThan(0);
    const marked = marks.flatMap((mark) => [mark.from, mark.to]).filter((id) => id !== undefined);
    expect(marked.filter((id) => !ids.has(id))).toEqual([]);
  });

  test("наконечники стрелок не помечены", async () => {
    const svg = renderSvg(await drawingOf(branch));
    expect(svg).toContain("<polygon");
    for (const [tag] of svg.matchAll(/<polygon [^>]*>/g)) {
      expect(tag).not.toMatch(/data-(?:from|to)=/);
    }
  });

  test("пометки не добавляют элементов и не меняют рисунок", async () => {
    const drawing = await drawingOf(branch);
    const unmarked: Drawing = {
      ...drawing,
      lines: drawing.lines.map(({ from: _from, to: _to, ...line }) => line),
    };
    const svg = renderSvg(drawing);
    expect(svg).toContain("data-from=");
    expect(withoutMarks(svg)).toBe(renderSvg(unmarked));
  });
});
