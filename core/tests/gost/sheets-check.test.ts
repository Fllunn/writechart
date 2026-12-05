import { describe, expect, test } from "vitest";
import { checkSheets, type SheetRule } from "../../src/gost/sheets-check.ts";
import { splitSheets, type Sheet } from "../../src/sheets/sheets.ts";
import { assignments, partsOf } from "../sheets/sheets-support.ts";

const rules = (sheets: readonly Sheet[]): SheetRule[] => [
  ...new Set(checkSheets(sheets).map((v) => v.rule)),
];

describe("проверка листов", () => {
  const base = (async () =>
    splitSheets(await partsOf(`print("${"широкая строка ".repeat(5)}")\n${assignments(58)}`))
      .sheets)();

  test("правильные листы — ноль нарушений", async () => {
    expect(await base).toHaveLength(2);
    expect(checkSheets(await base)).toEqual([]);
  });

  test("метка без пары", async () => {
    const [first, ...rest] = await base;
    if (!first) throw new Error("нет листа");
    const broken: Sheet = {
      ...first,
      drawing: { ...first.drawing, connectors: first.drawing.connectors.slice(1) },
    };
    expect(rules([broken, ...rest])).toEqual(["connector-pairs"]);
  });

  test("лист не помещается в рамку", async () => {
    const [first, ...rest] = await base;
    if (!first) throw new Error("нет листа");
    expect(rules([{ ...first, scale: first.scale * 1.2 }, ...rest])).toContain("sheet-fits");
  });

  test("шрифт меньше 2,5 мм", async () => {
    const sheets = (await base).map((sheet) => ({ ...sheet, scale: 0.5 }));
    expect(rules(sheets)).toEqual(["sheet-font"]);
  });

  test("разный масштаб листов", async () => {
    const [first, second] = await base;
    if (!first || !second) throw new Error("нужно два листа");
    expect(rules([first, { ...second, scale: second.scale * 0.99 }])).toEqual(["common-scale"]);
  });

  test("лист с куском без разреза не проверяется на шрифт и общий масштаб", async () => {
    const [first, second] = await base;
    if (!first || !second) throw new Error("нужно два листа");
    expect(rules([first, { ...second, scale: 0.5, own: "tall" }])).toEqual([]);
  });

  test("свой масштаб у листа, который помещается при шрифте 2,5 мм", async () => {
    const [first, second] = await base;
    if (!first || !second) throw new Error("нужно два листа");
    expect(rules([first, { ...second, own: "wide" }])).toEqual(["common-scale"]);
  });
});
