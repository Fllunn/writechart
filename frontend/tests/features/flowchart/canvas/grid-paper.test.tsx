import { render, renderHook, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { FlowchartView } from "@/features/flowchart/canvas/flowchart-view";
import { gridAnchor } from "@/features/flowchart/canvas/grid-anchor";
import { useFlowchart } from "@/features/flowchart/engine/use-flowchart";
import { lastWorker, stubWorker } from "../../../support/fake-worker";

const sheet = {
  width: 240,
  height: 180,
  svg: '<svg viewBox="0 0 240 180"><text>Начало</text></svg>',
};
const props = { stale: false, sheets: [sheet] };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("переключение разбиения меняет только бумагу для одного изображения", () => {
  const view = render(<FlowchartView {...props} splitSheets={false} />);
  const paper = screen.getByTestId("grid-paper");
  expect(paper.style.aspectRatio).toBe("240 / 297");
  view.rerender(<FlowchartView {...props} splitSheets />);
  expect(screen.getByTestId("grid-paper").style.aspectRatio).toBe("297 / 210");
  expect(screen.getByText("Начало").closest("svg")?.outerHTML).toBe(sheet.svg);
});

test("пока результат не готов и при ошибке остаётся режим последней успешной схемы", () => {
  stubWorker();
  const { result, rerender } = renderHook(
    (splitSheets: boolean) => useFlowchart("x = 1", { splitSheets }),
    { initialProps: true },
  );
  const success = { type: "result", sheets: [sheet], errors: [], warnings: [] } as const;
  lastWorker().reply({ type: "ready" });
  rerender(false);
  lastWorker().reply(success);
  expect(result.current.splitSheets).toBe(true);
  lastWorker().reply({ ...success, sheets: null });
  expect(result.current).toMatchObject({ splitSheets: true, stale: true, sheets: [sheet] });
  rerender(true);
  lastWorker().reply(success);
  rerender(false);
  lastWorker().reply(success);
  expect(result.current.splitSheets).toBe(false);
});

test("у каждого листа свой размер бумаги и общий масштаб", () => {
  render(<FlowchartView {...props} sheets={[sheet, { ...sheet, width: 165, height: 257 }]} />);
  const papers = screen.getAllByTestId("grid-paper");
  expect(papers.map((node) => node.style.aspectRatio)).toEqual(["297 / 210", "210 / 297"]);
  expect(screen.getByTestId("flowchart-svg").parentElement?.style.maxWidth).toBe("297mm");
});

test("сетка по умолчанию выключена, включение показывает её с прежней привязкой", () => {
  const view = render(<FlowchartView {...props} />);
  expect(screen.getByTestId("paper-grid")).not.toBeVisible();
  view.rerender(<FlowchartView {...props} grid />);
  const grid = screen.getByTestId("paper-grid");
  expect(grid).toBeVisible();
  expect(grid.className).toContain("[background-position:var(--grid-x)_var(--grid-y)]");
  expect(screen.getByTestId("grid-paper").style.getPropertyValue("--cell")).not.toBe("");
});

test("сетка не попадает в SVG листа", () => {
  render(<FlowchartView {...props} grid />);
  expect(screen.getByText("Начало").closest("svg")?.outerHTML).toBe(sheet.svg);
});

test("привязка учитывает порядок блоков, направление выхода и округление SVG", () => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  expect(gridAnchor(node)).toBeUndefined();
  node.innerHTML = '<g data-block-id="a"><g/></g><g data-block-id="b"><g/></g>';
  const outlines = node.querySelectorAll("g > g");
  const boxes = [
    { x: 5, y: 30, width: 10, height: 10 },
    { x: 10, y: 1, width: 10, height: 9 },
  ];
  outlines.forEach((g, index) => Object.assign(g, { getBBox: () => boxes[index] }));
  expect(gridAnchor(node)).toEqual({ x: 15, y: 10 });
  const path = document.createElementNS(node.namespaceURI, "path");
  path.setAttribute("stroke-linecap", "butt");
  path.setAttribute("d", "M 15 10 L 15 5 M 15 10 L 20 10 M 10 40 L 10 44");
  node.append(path);
  expect(gridAnchor(node)).toEqual({ x: 10, y: 40 });
  path.setAttribute("d", "M 10 40 L 10 44 M 15 10.01 L 15 17");
  expect(gridAnchor(node)).toEqual({ x: 15, y: 10.01 });
});
