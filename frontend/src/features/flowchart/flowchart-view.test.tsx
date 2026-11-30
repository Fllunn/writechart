import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { FlowchartView } from "./flowchart-view";

test("очистка SVG удаляет ссылки и сохраняет текст схемы", () => {
  render(
    <FlowchartView
      svg={'<svg><a href="#block"><text>Подпись</text></a><text id="block">Начало</text></svg>'}
      stale={false}
      preparing={false}
    />,
  );

  const figure = screen.getByRole("figure", { name: "Блок-схема" });
  expect(screen.getByText("Начало")).toBeInTheDocument();
  expect(figure.querySelector("a, [href]")).toBeNull();
});
