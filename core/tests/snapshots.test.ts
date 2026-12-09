import { describe, expect, test } from "vitest";
import { flowchart } from "../src/flowchart.ts";
import {
  commentExamples,
  cppExamples,
  labExamples,
  scenarioExamples,
  sheetExamples,
} from "./test-support/examples.ts";
import { parseCpp } from "./test-support/parse-cpp.ts";
import { parsePython } from "./test-support/parse-python.ts";

// Эталонные SVG: разница видна в PR, человек принимает её глазами.
// Обновить после намеренной правки раскладки: yarn workspace @writechart/core test -u
describe("эталонные SVG", () => {
  test.each(Object.entries({ ...scenarioExamples, ...labExamples }))("%s", async (name, code) => {
    const result = flowchart(await parsePython(code));
    expect(result.errors).toEqual([]);
    await expect(`${result.sheets?.[0]?.svg ?? ""}\n`).toMatchFileSnapshot(
      `./__snapshots__/${name}.svg`,
    );
  });
});

describe("эталонные SVG с комментариями", () => {
  test.each(Object.entries(commentExamples))("%s", async (name, code) => {
    const result = flowchart(await parsePython(code), { comments: true });
    expect(result.errors).toEqual([]);
    await expect(`${result.sheets?.[0]?.svg ?? ""}
`).toMatchFileSnapshot(`./__snapshots__/${name}.svg`);
  });
});

describe("эталонные SVG листов", () => {
  test.each(Object.entries(sheetExamples))("%s", async (name, code) => {
    const result = flowchart(await parsePython(code), { splitSheets: true });
    expect(result.errors).toEqual([]);
    for (const [index, sheet] of (result.sheets ?? []).entries()) {
      await expect(`${sheet.svg}\n`).toMatchFileSnapshot(
        `./__snapshots__/${name}.sheet-${index + 1}.svg`,
      );
    }
  });
});

describe("эталонные SVG C++", () => {
  test.each(Object.entries(cppExamples))("%s", async (name, code) => {
    const result = flowchart(await parseCpp(code), { language: "cpp" });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    await expect(`${result.sheets?.[0]?.svg ?? ""}
`).toMatchFileSnapshot(`./__snapshots__/${name}.svg`);
  });
});
