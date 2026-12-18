import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ConnectAiDialog } from "@/features/ai-connect/connect-ai-dialog";
import { mcpUrl } from "@/features/ai-connect/mcp-url";

const url = `${window.location.origin}/mcp`;

function open(onNotice = vi.fn()) {
  render(<ConnectAiDialog onNotice={onNotice} />);
  fireEvent.click(screen.getByRole("button", { name: "Подключить ИИ" }));
  return screen.getByRole("dialog", { name: "Подключить ИИ" });
}

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

afterEach(() => {
  vi.useRealTimers();
});

test("адрес MCP — тот же сайт и путь /mcp", () => {
  expect(mcpUrl("https://example.test")).toBe("https://example.test/mcp");
});

test("диалог: адрес, шаги Claude, ChatGPT, Cursor и пометка о сервере", () => {
  const dialog = open();
  expect(within(dialog).getByLabelText("Адрес MCP-сервера")).toHaveTextContent(url);
  for (const name of ["Claude", "ChatGPT", "Cursor"]) {
    expect(within(dialog).getByRole("region", { name })).toBeInTheDocument();
  }
  expect(within(dialog).getByRole("region", { name: "Claude" })).toHaveTextContent(
    `claude mcp add --transport http writechart ${url}`,
  );
  expect(dialog).toHaveTextContent("Через MCP код обрабатывается на сервере");
});

test("«Копировать» кладёт полный адрес в буфер, подпись «Скопировано» на время", async () => {
  vi.useFakeTimers();
  const writeText = vi.fn(() => Promise.resolve());
  stubClipboard(writeText);
  const dialog = open();
  await act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: "Копировать" }));
  });
  expect(writeText).toHaveBeenCalledWith(url);
  expect(within(dialog).getByRole("button", { name: "Скопировано" })).toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(1400);
  });
  expect(within(dialog).getByRole("button", { name: "Копировать" })).toBeInTheDocument();
});

test("запрет буфера — уведомление про Ctrl+C", async () => {
  const onNotice = vi.fn();
  stubClipboard(() => Promise.reject(new Error("запрещено")));
  const dialog = open(onNotice);
  await act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: "Копировать" }));
  });
  expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("Ctrl+C"));
  expect(within(dialog).getByRole("button", { name: "Копировать" })).toBeInTheDocument();
});
