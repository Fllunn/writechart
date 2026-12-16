import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

describe("скачивание", () => {
  test("кнопка скачивает только выбранный лист с его номером в имени файла", async () => {
    const { blobs, filenames } = captureDownloads();
    render(
      <FlowchartView sheets={[sheet("первый"), sheet("второй")]} stale={false} preparing={false} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Скачать SVG, лист 2" }));

    await waitFor(() => expect(filenames).toEqual(["writechart-sheet-2.svg"]));
    const svg = await blobs[0].text();
    expect(svg).toContain(">второй</text>");
    expect(svg).not.toContain(">первый</text>");
  });

  test("при отсутствии готовой схемы или при её устаревании скачивание недоступно", () => {
    const { rerender } = render(<FlowchartView sheets={null} stale={false} preparing />);
    expect(screen.queryByRole("button", { name: /Скачать/ })).not.toBeInTheDocument();

    rerender(<FlowchartView sheets={[sheet("прошлая схема")]} stale preparing={false} />);
    expect(screen.getByRole("button", { name: "Скачать SVG" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Скачать PNG" })).toBeDisabled();

    rerender(<FlowchartView sheets={[sheet("новая схема")]} stale={false} preparing={false} />);
    expect(screen.getByRole("button", { name: "Скачать SVG" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Скачать PNG" })).toBeEnabled();
  });

  test("экспорт PNG можно повторить после ошибки", async () => {
    const { filenames } = captureDownloads();
    const pending = Promise.withResolvers<void>();
    const decode = vi.fn(() => pending.promise);
    vi.stubGlobal(
      "Image",
      class {
        decode = decode;
      },
    );
    render(
      <FlowchartView sheets={[sheet("первый"), sheet("второй")]} stale={false} preparing={false} />,
    );
    const first = screen.getByRole("button", { name: "Скачать PNG, лист 1" });
    const second = screen.getByRole("button", { name: "Скачать PNG, лист 2" });
    fireEvent.click(first);

    await waitFor(() => expect(decode).toHaveBeenCalledOnce());
    expect(screen.getByRole("status")).toHaveTextContent("Подготавливаем PNG");
    expect(first).toBeDisabled();
    expect(second).toBeDisabled();
    fireEvent.click(second);
    expect(decode).toHaveBeenCalledOnce();

    pending.reject(new Error("декодирование не удалось"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось скачать PNG");
    expect(filenames).toEqual([]);
    expect(first).toBeEnabled();

    fireEvent.click(second);
    await waitFor(() => expect(decode).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(second).toBeEnabled());
  });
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
