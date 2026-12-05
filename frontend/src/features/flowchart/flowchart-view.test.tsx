import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { FlowchartView } from "./flowchart-view";

const sheet = (text: string, width = 165, height = 200) => ({
  svg: `<svg width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}"><text>${text}</text></svg>`,
  width,
  height,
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
      preparing={false}
    />,
  );

  const figure = screen.getByRole("figure", { name: "Блок-схема" });
  expect(screen.getByText("Начало")).toBeInTheDocument();
  expect(figure.querySelector("a, [href]")).toBeNull();
});

describe("листы", () => {
  test("два листа: один под другим, над каждым «Лист N»", () => {
    render(
      <FlowchartView sheets={[sheet("первый"), sheet("второй")]} stale={false} preparing={false} />,
    );
    const sheets = screen.getAllByTestId("flowchart-sheet");
    expect(sheets).toHaveLength(2);
    expect(within(sheets[0] as HTMLElement).getByText("Лист 1")).toBeInTheDocument();
    expect(within(sheets[0] as HTMLElement).getByText("первый")).toBeInTheDocument();
    expect(within(sheets[1] as HTMLElement).getByText("Лист 2")).toBeInTheDocument();
    expect(within(sheets[1] as HTMLElement).getByText("второй")).toBeInTheDocument();
  });

  test("один лист — без подписи", () => {
    render(<FlowchartView sheets={[sheet("единственный")]} stale={false} preparing={false} />);
    expect(screen.getAllByTestId("flowchart-sheet")).toHaveLength(1);
    expect(screen.queryByText(/Лист \d/)).toBeNull();
  });

  test("книжный и альбомный лист в одном масштабе: доли ширины самого широкого", () => {
    render(
      <FlowchartView
        sheets={[sheet("альбомный", 257, 165), sheet("книжный", 165, 257)]}
        stale={false}
        preparing={false}
      />,
    );
    const [landscape, portrait] = screen.getAllByTestId("flowchart-sheet");
    expect(screen.getByTestId("flowchart-svg").style.maxWidth).toBe("257mm");
    expect(landscape?.style.width).toBe("100%");
    expect(Number.parseFloat(portrait?.style.width ?? "")).toBeCloseTo((165 / 257) * 100, 3);
  });
});
