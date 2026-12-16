import { expect, test } from "vitest";
import { withPngPrintDensity } from "@/features/flowchart/export/png-density";

const withoutDensity =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=";
const with96Dpi =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=";
const decode = (base64: string) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

test.each([
  ["вставляет", withoutDensity],
  ["заменяет", with96Dpi],
])("%s блок плотности PNG без изменения изображения", (_operation, data) => {
  const result = withPngPrintDensity(decode(data));
  const original = decode(withoutDensity);
  const density = new DataView(result.buffer, 33, 21);
  expect(result.slice(0, 33)).toEqual(original.slice(0, 33));
  expect(density.getUint32(0)).toBe(9);
  expect(String.fromCharCode(...result.slice(37, 41))).toBe("pHYs");
  expect(density.getUint32(8)).toBe(11811);
  expect(density.getUint32(12)).toBe(11811);
  expect(density.getUint8(16)).toBe(1);
  expect(density.getUint32(17)).toBe(0x78a53f76);
  expect(result.slice(54)).toEqual(original.slice(33));
});
