import { flowchart, type SyntaxNode } from "@writechart/core/flowchart";
import { expect, test, vi } from "vitest";
import { downloadFile } from "@/features/flowchart/export/download-file";
import { downloadSheet } from "@/features/flowchart/export/download-sheet";
import { rasterizePng } from "@/features/flowchart/export/png-image";

vi.mock("@/features/flowchart/export/download-file", () => ({ downloadFile: vi.fn() }));
vi.mock("@/features/flowchart/export/png-image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/flowchart/export/png-image")>()),
  rasterizePng: vi.fn(),
}));

test("PNG получает SVG с подписью и стрелкой из общего чертежа", async () => {
  const position = { row: 0, column: 0 };
  const module: SyntaxNode = {
    type: "module",
    text: "",
    children: [],
    namedChildren: [],
    childForFieldName: () => null,
    startPosition: position,
    endPosition: position,
    isMissing: false,
    hasError: false,
  };
  const { sheets } = flowchart(module, {
    appearance: { arrows: "all", startLabel: "Старт", endLabel: "Стоп" },
  });
  const sheet = sheets?.[0];
  if (!sheet) throw new Error("Нет листа для экспорта");
  const pixel = atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=",
  );
  vi.mocked(rasterizePng).mockResolvedValue(
    new Blob([Uint8Array.from(pixel, (char) => char.charCodeAt(0))], { type: "image/png" }),
  );

  await expect(downloadSheet(sheet, "png", 2)).resolves.toBe("downloaded");
  const svg = vi.mocked(rasterizePng).mock.calls[0]?.[0];
  expect(svg?.textContent).toContain("Старт");
  expect(svg?.textContent).toContain("Стоп");
  expect(svg?.querySelectorAll('polygon[stroke-miterlimit="10"]')).toHaveLength(1);
  expect(downloadFile).toHaveBeenCalledWith(
    expect.objectContaining({ type: "image/png" }),
    "writechart-sheet-2.png",
  );
});
