import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { FlowchartView } from "@/features/flowchart/canvas/flowchart-view";

const sheet = { svg: "<svg/>", width: 100, height: 100 };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("одна кнопка скачивает один .drawio для всего предпросмотра", async () => {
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
  const exportDrawio = vi.fn(async () => xml);
  render(
    <FlowchartView
      sheets={[sheet, sheet]}
      stale={false}
      preparing={false}
      exportDrawio={exportDrawio}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Скачать .drawio" }));

  await waitFor(() => expect(files).toHaveLength(1));
  expect(files[0]?.name).toBe("writechart.drawio");
  expect(files[0]?.blob.type).toBe("application/vnd.jgraph.mxfile");
  await expect(files[0]?.blob.text()).resolves.toBe(xml);
});

test("для устаревшей схемы или пока строится новая экспорт недоступен", () => {
  const { rerender } = render(
    <FlowchartView sheets={[sheet]} stale preparing={false} exportDrawio={null} />,
  );
  expect(screen.getByRole("button", { name: "Скачать .drawio" })).toBeDisabled();
  rerender(<FlowchartView sheets={[sheet]} stale={false} preparing={false} exportDrawio={null} />);
  expect(screen.getByRole("button", { name: "Скачать .drawio" })).toBeDisabled();
});

test("ошибка скачивания видна рядом со схемой, повтор доступен", async () => {
  const pending = Promise.withResolvers<string | null>();
  const exportDrawio = vi
    .fn(async (): Promise<string | null> => null)
    .mockImplementationOnce(() => pending.promise);
  render(
    <FlowchartView sheets={[sheet]} stale={false} preparing={false} exportDrawio={exportDrawio} />,
  );
  const button = screen.getByRole("button", { name: "Скачать .drawio" });
  fireEvent.click(button);
  expect(button).toBeDisabled();
  pending.reject(new Error("XML недоступен"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось скачать .drawio");
  expect(screen.getByTestId("flowchart-sheet")).toBeInTheDocument();

  fireEvent.click(button);
  await waitFor(() => expect(button).toBeEnabled());
  expect(exportDrawio).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
