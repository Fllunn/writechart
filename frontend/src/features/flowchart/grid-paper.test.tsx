import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import * as downloads from "./export/download-sheet";
import type { FlowchartResponse } from "./flowchart-protocol";
import { FlowchartView } from "./flowchart-view";
import { gridAnchor } from "./grid-anchor";
import { useFlowchart } from "./use-flowchart";

const sheet = {
  width: 240,
  height: 180,
  svg: '<svg viewBox="0 0 240 180"><text>Начало</text></svg>',
};
const props = { preparing: false, stale: false, sheets: [sheet] };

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
  let reply: (data: FlowchartResponse) => void;
  class WorkerStub {
    onmessage?: (event: { data: FlowchartResponse }) => void;
    constructor() {
      reply = (data) => act(() => this.onmessage?.({ data }));
    }
    postMessage = vi.fn();
    terminate = vi.fn();
  }
  vi.stubGlobal("Worker", WorkerStub);
  const { result, rerender } = renderHook(
    (splitSheets: boolean) => useFlowchart("x = 1", { splitSheets }),
    { initialProps: true },
  );
  const success = { type: "result", sheets: [sheet], errors: [], warnings: [] } as const;
  reply!({ type: "ready" });
  rerender(false);
  reply!(success);
  expect(result.current.splitSheets).toBe(true);
  reply!({ ...success, sheets: null });
  expect(result.current).toMatchObject({ splitSheets: true, stale: true, sheets: [sheet] });
  rerender(true);
  reply!(success);
  rerender(false);
  reply!(success);
  expect(result.current.splitSheets).toBe(false);
});

test("у каждого листа свой размер бумаги и общий масштаб", () => {
  render(<FlowchartView {...props} sheets={[sheet, { ...sheet, width: 165, height: 257 }]} />);
  const papers = screen.getAllByTestId("grid-paper");
  expect(papers.map((node) => node.style.aspectRatio)).toEqual(["297 / 210", "210 / 297"]);
  expect(screen.getByTestId("flowchart-svg").parentElement?.style.maxWidth).toBe("297mm");
});

test.each(["svg", "png"] as const)(
  "экспорт %s получает только исходный рисунок",
  async (format) => {
    const download = vi.spyOn(downloads, "downloadSheet").mockResolvedValue("downloaded");
    render(<FlowchartView {...props} />);
    fireEvent.click(screen.getByRole("button", { name: `Скачать ${format.toUpperCase()}` }));
    await waitFor(() => expect(download).toHaveBeenCalledWith(sheet, format, undefined));
  },
);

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
