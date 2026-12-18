import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ConnectAiDialog } from "@/features/ai-connect/connect-ai-dialog";
import { manualSteps } from "@/features/ai-connect/manual-steps";
import { agentPrompt, mcpUrl } from "@/features/ai-connect/mcp-url";

const url = `${window.location.origin}/mcp`;

function open(onNotice = vi.fn()) {
  render(<ConnectAiDialog onNotice={onNotice} />);
  fireEvent.click(screen.getByRole("button", { name: "Подключить AI" }));
  return screen.getByRole("dialog", { name: "Подключить AI" });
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

test("промпт общий: адрес есть, команд отдельных агентов нет", () => {
  const prompt = agentPrompt("https://example.test/mcp");
  expect(prompt).toContain("https://example.test/mcp");
  for (const tool of ["claude mcp add", "Cursor", "mcp.json", "ChatGPT"]) {
    expect(prompt).not.toContain(tool);
  }
});

test("шаги вручную: адрес в каждом, без стрелок", () => {
  const steps = manualSteps("https://example.test/mcp");
  expect(steps.map((step) => step.service)).toEqual([
    "claude.ai и Claude Desktop",
    "ChatGPT",
    "Claude Code",
    "Cursor",
  ]);
  for (const { text } of steps) {
    expect(text).toContain("https://example.test/mcp");
    expect(text).not.toContain("→");
  }
});

test("диалог: промпт и шаги вручную, без отдельного адреса и пометки о сервере", () => {
  const dialog = open();
  expect(within(dialog).getByRole("region", { name: "Промпт для агента" })).toHaveTextContent(
    `Подключи к себе MCP-сервер Writechart: адрес ${url}`,
  );
  expect(within(dialog).getByText("Подключить вручную")).toBeInTheDocument();
  for (const { service } of manualSteps(url)) {
    expect(within(dialog).getByRole("region", { name: service, hidden: true })).toBeInTheDocument();
  }
  expect(within(dialog).queryByLabelText("Адрес MCP-сервера")).not.toBeInTheDocument();
  expect(within(dialog).getAllByRole("button", { name: /Копировать/ })).toHaveLength(1);
  expect(dialog).not.toHaveTextContent("Через MCP код обрабатывается на сервере");
});

test("«Копировать» кладёт промпт в буфер, подпись «Скопировано» на время", async () => {
  vi.useFakeTimers();
  const writeText = vi.fn(() => Promise.resolve());
  stubClipboard(writeText);
  const dialog = open();
  await act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: "Копировать" }));
  });
  expect(writeText).toHaveBeenCalledWith(agentPrompt(url));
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
