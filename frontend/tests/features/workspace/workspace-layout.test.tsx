import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { WorkspaceLayout } from "@/features/workspace/workspace-layout";
import type { WorkspaceTab } from "@/features/workspace/use-workspace";

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      Нажато {count}
    </button>
  );
}

interface HarnessProps {
  readonly phone?: boolean;
  readonly codeError?: boolean;
  readonly expanded?: boolean;
  readonly onCollapse?: () => void;
}

function Harness({ phone = false, codeError = false, expanded = false, onCollapse }: HarnessProps) {
  const [tab, setTab] = useState<WorkspaceTab>("code");
  return (
    <WorkspaceLayout
      topbar={<header>Шапка</header>}
      code={<Counter />}
      chart={
        <div>
          <button type="button">Холст</button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<button type="button">Масштаб</button>} />
            <DropdownMenuContent>
              <DropdownMenuItem>100%</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      }
      phone={phone}
      tab={tab}
      onTab={setTab}
      expanded={expanded}
      onCollapse={onCollapse ?? (() => {})}
      codeError={codeError}
      ratio={39}
      onRatio={() => {}}
    />
  );
}

test("широкий экран: обе области видны, есть разделитель, вкладок нет", () => {
  render(<Harness />);
  expect(screen.getByRole("region", { name: "Код" })).toBeVisible();
  expect(screen.getByRole("region", { name: "Схема" })).toBeVisible();
  expect(screen.getByRole("separator")).toBeInTheDocument();
  expect(screen.queryByRole("tab")).toBeNull();
});

test("телефон: вкладки, переключение не размонтирует область кода", () => {
  render(<Harness phone />);
  expect(screen.getByRole("tab", { name: "Код" })).toHaveAttribute("aria-selected", "true");
  expect(screen.queryByRole("separator")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Нажато 0" }));
  fireEvent.click(screen.getByRole("tab", { name: "Схема" }));
  const code = document.getElementById("code-pane");
  expect(code).not.toBeVisible();
  expect(code).toHaveAttribute("inert");
  expect(screen.getByRole("tabpanel", { name: "Схема" })).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "Код" }));
  expect(screen.getByRole("button", { name: "Нажато 1" })).toBeVisible();
});

test("отметка ошибки на вкладке «Код»", () => {
  const { rerender } = render(<Harness phone />);
  expect(screen.queryByRole("img", { name: "Ошибка" })).toBeNull();
  rerender(<Harness phone codeError />);
  expect(screen.getByRole("img", { name: "Ошибка" })).toBeInTheDocument();
});

test("развёрнутая схема: область кода скрыта, Escape в области схемы сворачивает", () => {
  const onCollapse = vi.fn();
  render(<Harness expanded onCollapse={onCollapse} />);
  expect(document.getElementById("code-pane")).not.toBeVisible();
  expect(screen.queryByRole("separator")).toBeNull();
  fireEvent.keyDown(screen.getByRole("button", { name: "Холст" }), { key: "Escape" });
  expect(onCollapse).toHaveBeenCalledOnce();
});

test("Escape в меню из портала не сворачивает схему", async () => {
  const onCollapse = vi.fn();
  render(<Harness expanded onCollapse={onCollapse} />);
  fireEvent.click(screen.getByRole("button", { name: "Масштаб" }));
  const item = await screen.findByRole("menuitem", { name: "100%" });
  fireEvent.keyDown(item, { key: "Escape" });
  expect(onCollapse).not.toHaveBeenCalled();
});

test("Escape без развёртывания ничего не делает", () => {
  const onCollapse = vi.fn();
  render(<Harness onCollapse={onCollapse} />);
  fireEvent.keyDown(screen.getByRole("button", { name: "Холст" }), { key: "Escape" });
  expect(onCollapse).not.toHaveBeenCalled();
});
