import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { expect, test } from "vitest";
import { routes } from "@/routes";
import { editorText } from "./support/code-editor";
import { stubWorker } from "./support/fake-worker";

// В jsdom нет Web Worker: схема здесь не строится, проверяется только страница.
stubWorker();

test("главная страница показывает заголовок, поле кода и выбор языка", async () => {
  const router = createMemoryRouter(routes, { initialEntries: ["/"] });

  render(<RouterProvider router={router} />);

  expect(screen.getByRole("heading", { level: 1, name: "Writechart" })).toBeInTheDocument();
  expect(screen.getByText("Строим схему…")).toBeInTheDocument();
  expect(editorText()).toContain("while i <= n:");
  fireEvent.click(screen.getByRole("button", { name: "Язык: Python" }));
  const menu = await screen.findByRole("menu", { name: "Выбор языка" });
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => item.textContent),
  ).toEqual(["Python", "Pascal", "C++", "C#"]);
});
