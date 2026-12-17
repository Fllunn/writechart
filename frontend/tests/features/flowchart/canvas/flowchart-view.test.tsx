import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { FlowchartView } from "@/features/flowchart/canvas/flowchart-view";

const sheet = (text: string, width = 165, height = 200) => ({
  svg: `<svg width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}"><text>${text}</text></svg>`,
  width,
  height,
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("очистка SVG удаляет ссылки и сохраняет текст схемы", () => {
  render(
    <FlowchartView
      sheets={[
        {
          svg: '<svg><a href="#block"><text>Подпись</text></a><text id="block">Начало</text></svg>',
          width: 100,
          height: 100,
        },
      ]}
      stale={false}
    />,
  );

  const figure = screen.getByRole("figure", { name: "Блок-схема" });
  expect(screen.getByText("Начало")).toBeInTheDocument();
  expect(figure.querySelector("a, [href]")).toBeNull();
});

test("у листов нет кнопок скачивания: скачивание — в меню «Экспорт»", () => {
  render(<FlowchartView sheets={[sheet("первый"), sheet("второй")]} stale={false} />);
  expect(screen.queryByRole("button", { name: /Скачать/u })).toBeNull();
});

test("устаревшая схема бледнее, текст схемы на месте", () => {
  render(<FlowchartView sheets={[sheet("прошлая схема")]} stale />);
  expect(screen.getByTestId("flowchart-svg")).toHaveClass("opacity-40");
  expect(screen.getByText("прошлая схема")).toBeInTheDocument();
});

test("щелчок по холсту мимо блока сообщает о пустом месте", () => {
  const onBlankClick = vi.fn();
  render(<FlowchartView sheets={[sheet("лист")]} stale={false} onBlankClick={onBlankClick} />);
  fireEvent.click(screen.getByText("лист"));
  expect(onBlankClick).toHaveBeenCalledOnce();
});

describe("листы", () => {
  test("два листа: один под другим, над каждым «Лист N»", () => {
    render(<FlowchartView sheets={[sheet("первый"), sheet("второй")]} stale={false} />);
    const sheets = screen.getAllByTestId("flowchart-sheet");
    expect(sheets).toHaveLength(2);
    expect(within(sheets[0] as HTMLElement).getByText("Лист 1")).toBeInTheDocument();
    expect(within(sheets[0] as HTMLElement).getByText("первый")).toBeInTheDocument();
    expect(within(sheets[1] as HTMLElement).getByText("Лист 2")).toBeInTheDocument();
    expect(within(sheets[1] as HTMLElement).getByText("второй")).toBeInTheDocument();
  });

  test("один лист — без подписи", () => {
    render(<FlowchartView sheets={[sheet("единственный")]} stale={false} />);
    expect(screen.getAllByTestId("flowchart-sheet")).toHaveLength(1);
    expect(screen.queryByText(/Лист \d/)).toBeNull();
  });

  test("книжный и альбомный лист в одном масштабе: доли ширины самого широкого", () => {
    render(
      <FlowchartView
        sheets={[sheet("альбомный", 257, 165), sheet("книжный", 165, 257)]}
        stale={false}
      />,
    );
    const [landscape, portrait] = screen.getAllByTestId("flowchart-sheet");
    expect(screen.getByTestId("flowchart-svg").style.maxWidth).toBe("257mm");
    expect(landscape?.style.width).toBe("100%");
    expect(Number.parseFloat(portrait?.style.width ?? "")).toBeCloseTo((165 / 257) * 100, 3);
  });
});
