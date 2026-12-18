import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ConnectAiDialog } from "@/features/ai-connect/connect-ai-dialog";
import { manualSteps } from "@/features/ai-connect/manual-steps";
import {
  agentPrompt,
  mcpUrl,
  newChatNote,
  usageHint,
  usagePrompt,
} from "@/features/ai-connect/mcp-url";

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

test("промпты без тире и стрелок", () => {
  for (const text of [agentPrompt("https://example.test/mcp"), usagePrompt, usageHint]) {
    expect(text).not.toMatch(/[—–→]| - /);
  }
});

test("промпт подключения просит сказать про новый чат", () => {
  expect(agentPrompt("https://example.test/mcp")).toContain("открыть новый чат");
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
  expect(within(dialog).getAllByRole("button", { name: /Копировать/ })).toHaveLength(2);
  expect(dialog).not.toHaveTextContent("Через MCP код обрабатывается на сервере");
});

test("диалог: заметка про новый чат и пример промпта для работы", () => {
  const dialog = open();
  const usage = within(dialog).getByRole("region", { name: "Как пользоваться" });
  expect(usage).toHaveTextContent("Используй MCP-сервер writechart (инструмент build_flowchart)");
  expect(usage).toHaveTextContent(usageHint);
  const connect = within(dialog).getByRole("region", { name: "Промпт для агента" });
  expect(connect).toHaveTextContent(newChatNote);
});

test.each([
  ["Промпт для агента", agentPrompt(url)],
  ["Как пользоваться", usagePrompt],
])("«Копировать» в «%s» кладёт свой промпт, подпись «Скопировано» на время", async (name, text) => {
  vi.useFakeTimers();
  const writeText = vi.fn(() => Promise.resolve());
  stubClipboard(writeText);
  const block = within(open()).getByRole("region", { name });
  await act(async () => {
    fireEvent.click(within(block).getByRole("button", { name: "Копировать" }));
  });
  expect(writeText).toHaveBeenCalledWith(text);
  expect(within(block).getByRole("button", { name: "Скопировано" })).toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(1400);
  });
  expect(within(block).getByRole("button", { name: "Копировать" })).toBeInTheDocument();
});

test("запрет буфера — уведомление про Ctrl+C", async () => {
  const onNotice = vi.fn();
  stubClipboard(() => Promise.reject(new Error("запрещено")));
  const block = within(open(onNotice)).getByRole("region", { name: "Промпт для агента" });
  await act(async () => {
    fireEvent.click(within(block).getByRole("button", { name: "Копировать" }));
  });
  expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("Ctrl+C"));
  expect(within(block).getByRole("button", { name: "Копировать" })).toBeInTheDocument();
});
