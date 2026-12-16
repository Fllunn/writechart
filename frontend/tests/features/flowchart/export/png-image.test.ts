import { afterEach, expect, test, vi } from "vitest";
import { calculatePngSize, rasterizePng } from "@/features/flowchart/export/png-image";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("размер для PNG рассчитывается из миллиметров при 300 dpi", () => {
  expect(calculatePngSize({ width: 165, height: 257 })).toEqual({ width: 1949, height: 3035 });
});

test("PNG ограничен по длине стороны и общему количеству пикселей", () => {
  expect(calculatePngSize({ width: 100, height: 1500 })).toBeNull();
  expect(calculatePngSize({ width: 1000, height: 1000 })).toBeNull();
});

function stubImage(decode: () => Promise<void>) {
  const revoke = vi.fn();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = vi.fn(() => "blob:export-preview");
      static revokeObjectURL = revoke;
    },
  );
  vi.stubGlobal(
    "Image",
    class {
      decode = decode;
    },
  );
  return revoke;
}

const svg = () => document.createElementNS("http://www.w3.org/2000/svg", "svg");
const size = { width: 100, height: 200 };

test("при ошибке декодирования экспорт отклоняется и временный URL освобождается", async () => {
  const revoke = stubImage(() => Promise.reject(new Error("декодирование не удалось")));

  await expect(rasterizePng(svg(), size)).rejects.toThrow("декодирование не удалось");
  expect(revoke).toHaveBeenCalledWith("blob:export-preview");
});

test("пустой результат кодирования PNG считается ошибкой", async () => {
  const revoke = stubImage(() => Promise.resolve());
  const drawImage = vi.fn();
  const fillRect = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage,
    fillRect,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(null));

  await expect(rasterizePng(svg(), size)).rejects.toThrow("Не удалось создать PNG");
  expect(fillRect).toHaveBeenCalledWith(0, 0, 100, 200);
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 100, 200);
  expect(revoke).toHaveBeenCalledWith("blob:export-preview");
});
