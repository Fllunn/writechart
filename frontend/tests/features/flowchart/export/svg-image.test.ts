import { expect, test } from "vitest";
import { prepareExportSvg } from "@/features/flowchart/export/svg-image";

test("автономный SVG сохраняет лист, белый фон и безопасный текст", () => {
  const source =
    '<svg xmlns="http://www.w3.org/2000/svg" width="165mm" height="257mm" viewBox="0 0 231 360"><g font-family="Tinos"><text>Счёт:&nbsp;&lt;α&gt; &amp; «текст»</text></g></svg>';

  const xml = new XMLSerializer().serializeToString(prepareExportSvg(source));
  const svg = new DOMParser().parseFromString(xml, "image/svg+xml").documentElement;

  expect(svg.localName).toBe("svg");
  expect(svg.getAttribute("width")).toBe("165mm");
  expect(svg.getAttribute("height")).toBe("257mm");
  expect(svg.getAttribute("viewBox")).toBe("0 0 231 360");
  expect(svg.querySelector("g")?.getAttribute("font-family")).toBe("Tinos");
  expect(svg.querySelector("text")?.textContent).toBe("Счёт:\u00a0<α> & «текст»");
  expect(svg.querySelector("rect")?.getAttribute("fill")).toBe("#fff");
  expect(svg.querySelector("rect")?.getAttribute("height")).toBe("360");

  const css = svg.querySelector("style")?.textContent ?? "";
  const urls = Array.from(css.matchAll(/url\(([^)]+)\)/g), (match) => match[1]);
  expect(css).toContain("font-family: Tinos");
  expect(urls).toHaveLength(8);
  for (const url of urls) expect(url).toMatch(/^data:.*;base64,/);
  expect(svg.querySelector("metadata")?.textContent).toContain("SIL OPEN FONT LICENSE");
});

test("автономный SVG с формулой содержит встроенный шрифт математических знаков", () => {
  const source =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><text>√x ∛x ⌈x⌉ ⌊x⌋</text></svg>';
  const svg = prepareExportSvg(source, "data:font/woff2;base64,d09GMgAA");
  const style = svg.querySelector("style")?.textContent ?? "";
  expect(style).toMatch(/font-family: "Noto Sans Math";[^}]+src: url\(data:.*;base64,/);
  expect(style).toContain("unicode-range: U+221A-221B, U+2308-230B");
  expect(svg.querySelector("metadata")?.textContent).toContain("Copyright 2022 Google LLC.");
});
