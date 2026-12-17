import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { FlowchartSheet } from "@writechart/core/flowchart";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import * as downloads from "@/features/flowchart/export/download-sheet";
import type { ExportDrawio } from "@/features/flowchart/engine/use-flowchart";
import { ExportMenu } from "@/features/flowchart/export/export-menu";

const sheet = (text: string, width = 165, height = 200): FlowchartSheet => ({
  svg: `<svg width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}"><text>${text}</text></svg>`,
  width,
  height,
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function captureDownloads() {
  const blobs: Blob[] = [];
  const filenames: string[] = [];
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL(blob: Blob) {
        return `blob:export-${blobs.push(blob)}`;
      }
      static revokeObjectURL = vi.fn();
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    filenames.push(this.download);
  });
  return { blobs, filenames };
}

interface HarnessProps {
  readonly sheets?: readonly FlowchartSheet[] | null;
  readonly current?: number;
  readonly available?: boolean;
  readonly exportDrawio?: ExportDrawio | null;
  readonly title?: string;
  readonly onNotice?: (message: string, tone?: "error") => void;
}

function Harness(props: HarnessProps) {
  const [title, setTitle] = useState(props.title ?? "Блок-схема");
  return (
    <>
      <output data-testid="title">{title}</output>
      <ExportMenu
        sheets={props.sheets === undefined ? [sheet("первый")] : props.sheets}
        current={props.current ?? 0}
        available={props.available ?? true}
        exportDrawio={props.exportDrawio ?? null}
        title={title}
        onRename={setTitle}
        onNotice={props.onNotice ?? vi.fn()}
      />
    </>
  );
}

const trigger = () => screen.getByRole("button", { name: "Экспорт" });
async function choose(name: string) {
  fireEvent.click(trigger());
  fireEvent.click(await screen.findByRole("menuitem", { name: new RegExp(`^${name}`, "u") }));
}

test("скачивается только текущий лист с номером в имени файла", async () => {
  const { blobs, filenames } = captureDownloads();
  render(<Harness sheets={[sheet("первый"), sheet("второй")]} current={1} />);
  await choose("SVG");
  await waitFor(() => expect(filenames).toEqual(["Блок-схема-лист-2.svg"]));
  const svg = await blobs[0]?.text();
  expect(svg).toContain(">второй</text>");
  expect(svg).not.toContain(">первый</text>");
});

test("без готовой схемы или при её устаревании «Экспорт» недоступен", () => {
  const { rerender } = render(<Harness sheets={null} />);
  expect(trigger()).toBeDisabled();
  rerender(<Harness sheets={[sheet("прошлая схема")]} available={false} />);
  expect(trigger()).toBeDisabled();
  rerender(<Harness sheets={[sheet("новая схема")]} />);
  expect(trigger()).toBeEnabled();
});

test("экспорт PNG можно повторить после ошибки, второе скачивание не запускается", async () => {
  const { filenames } = captureDownloads();
  const onNotice = vi.fn();
  const pending = Promise.withResolvers<void>();
  const decode = vi.fn(() => pending.promise);
  vi.stubGlobal(
    "Image",
    class {
      decode = decode;
    },
  );
  render(<Harness sheets={[sheet("первый"), sheet("второй")]} onNotice={onNotice} />);
  await choose("PNG");
  await waitFor(() => expect(decode).toHaveBeenCalledOnce());
  expect(trigger()).toHaveAttribute("aria-busy", "true");
  expect(trigger()).toBeDisabled();

  pending.reject(new Error("декодирование не удалось"));
  await waitFor(() =>
    expect(onNotice).toHaveBeenCalledWith(
      expect.stringContaining("Не удалось скачать PNG"),
      "error",
    ),
  );
  expect(filenames).toEqual([]);
  await waitFor(() => expect(trigger()).toBeEnabled());

  await choose("PNG");
  await waitFor(() => expect(decode).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(trigger()).toBeEnabled());
});

test.each(["svg", "png"] as const)(
  "экспорт %s получает только исходный рисунок",
  async (format) => {
    const download = vi.spyOn(downloads, "downloadSheet").mockResolvedValue("downloaded");
    const original = sheet("Начало", 240, 180);
    render(<Harness sheets={[original]} />);
    await choose(format.toUpperCase());
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith(original, format, undefined, "Блок-схема"),
    );
  },
);

test("подписи охвата: «Лист N из M» у SVG и PNG, «Все листы» у draw.io", async () => {
  render(
    <Harness sheets={[sheet("1"), sheet("2"), sheet("3")]} current={1} exportDrawio={vi.fn()} />,
  );
  fireEvent.click(trigger());
  const menu = await screen.findByRole("menu", { name: "Экспорт схемы" });
  expect(within(menu).getByRole("menuitem", { name: /^SVG/u })).toHaveTextContent("Лист 2 из 3");
  expect(within(menu).getByRole("menuitem", { name: /^PNG/u })).toHaveTextContent("Лист 2 из 3");
  expect(within(menu).getByRole("menuitem", { name: /^draw\.io/u })).toHaveTextContent("Все листы");
});

test("один лист — без подписей охвата; начало скачивания называет лист и формат", async () => {
  captureDownloads();
  const onNotice = vi.fn();
  render(<Harness onNotice={onNotice} />);
  fireEvent.click(trigger());
  expect(await screen.findByRole("menuitem", { name: "SVG" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("menuitem", { name: "SVG" }));
  await waitFor(() =>
    expect(onNotice).toHaveBeenCalledWith("Скачивание началось: SVG, лист 1 из 1."),
  );
});

test("имя файла из названия: запрещённые символы заменены", async () => {
  const { filenames } = captureDownloads();
  render(<Harness title="Лаб: 3/4." />);
  await choose("SVG");
  await waitFor(() => expect(filenames).toEqual(["Лаб- 3-4.svg"]));
});

test("draw.io: один файл с именем из названия для всей схемы", async () => {
  const files: { blob: Blob; name: string }[] = [];
  let blob: Blob | undefined;
  vi.stubGlobal("URL", {
    createObjectURL(value: Blob) {
      blob = value;
      return "blob:drawio";
    },
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (blob) files.push({ blob, name: this.download });
  });
  const xml = "<mxfile><diagram/><diagram/></mxfile>";
  const onNotice = vi.fn();
  render(
    <Harness
      sheets={[sheet("1"), sheet("2"), sheet("3")]}
      title="Сортировка"
      exportDrawio={vi.fn(async () => xml)}
      onNotice={onNotice}
    />,
  );
  await choose("draw.io");
  await waitFor(() => expect(files).toHaveLength(1));
  expect(files[0]?.name).toBe("Сортировка.drawio");
  expect(files[0]?.blob.type).toBe("application/vnd.jgraph.mxfile");
  await expect(files[0]?.blob.text()).resolves.toBe(xml);
  expect(onNotice).toHaveBeenCalledWith("Скачивание началось: draw.io, все листы.");
});

test("draw.io недоступен без готового чертежа; ответ прежнего предпросмотра не скачивается", async () => {
  const { filenames } = captureDownloads();
  const { rerender } = render(<Harness exportDrawio={null} />);
  fireEvent.click(trigger());
  expect(await screen.findByRole("menuitem", { name: /^draw\.io/u })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  rerender(<Harness exportDrawio={vi.fn(async () => null)} />);
  fireEvent.click(screen.getByRole("menuitem", { name: /^draw\.io/u }));
  await waitFor(() => expect(trigger()).toBeEnabled());
  expect(filenames).toEqual([]);
});

test("ошибка подготовки draw.io: уведомление, повтор доступен", async () => {
  captureDownloads();
  const onNotice = vi.fn();
  const pending = Promise.withResolvers<string | null>();
  const exportDrawio = vi
    .fn(async (): Promise<string | null> => "<mxfile/>")
    .mockImplementationOnce(() => pending.promise);
  render(<Harness exportDrawio={exportDrawio} onNotice={onNotice} />);
  await choose("draw.io");
  expect(trigger()).toBeDisabled();
  pending.reject(new Error("XML недоступен"));
  await waitFor(() =>
    expect(onNotice).toHaveBeenCalledWith(
      expect.stringContaining("Не удалось скачать draw.io"),
      "error",
    ),
  );
  await waitFor(() => expect(trigger()).toBeEnabled());
  await choose("draw.io");
  await waitFor(() => expect(exportDrawio).toHaveBeenCalledTimes(2));
});

test("PNG слишком большой — уведомление об ошибке", async () => {
  vi.spyOn(downloads, "downloadSheet").mockResolvedValue("png-too-large");
  const onNotice = vi.fn();
  render(<Harness onNotice={onNotice} />);
  await choose("PNG");
  await waitFor(() =>
    expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("слишком большая"), "error"),
  );
});

async function openName() {
  fireEvent.click(trigger());
  fireEvent.click(await screen.findByRole("menuitem", { name: /Переименовать/u }));
  return screen.getByRole("textbox", { name: "Название схемы" });
}

test("переименование: Enter сохраняет, меню остаётся открытым", async () => {
  render(<Harness />);
  const field = await openName();
  fireEvent.change(field, { target: { value: "Лабораторная 3" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(screen.getByTestId("title")).toHaveTextContent("Лабораторная 3");
  expect(screen.getByRole("menu", { name: "Экспорт схемы" })).toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: /«Лабораторная 3»/u })).toBeInTheDocument();
});

test("переименование: Escape отменяет, пустое название не сохраняется, уход фокуса сохраняет", async () => {
  render(<Harness />);
  let field = await openName();
  fireEvent.change(field, { target: { value: "Другое" } });
  fireEvent.keyDown(field, { key: "Escape" });
  expect(screen.getByTestId("title")).toHaveTextContent("Блок-схема");
  fireEvent.click(screen.getByRole("menuitem", { name: /Переименовать/u }));
  field = screen.getByRole("textbox", { name: "Название схемы" });
  fireEvent.change(field, { target: { value: "   " } });
  fireEvent.blur(field);
  expect(screen.getByTestId("title")).toHaveTextContent("Блок-схема");
  fireEvent.click(screen.getByRole("menuitem", { name: /Переименовать/u }));
  field = screen.getByRole("textbox", { name: "Название схемы" });
  fireEvent.change(field, { target: { value: "Цикл" } });
  fireEvent.blur(field);
  expect(screen.getByTestId("title")).toHaveTextContent("Цикл");
});
