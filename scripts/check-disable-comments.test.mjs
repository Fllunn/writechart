import { describe, expect, it } from "vitest";
import { bannedDirectives, findDisableComments } from "./check-disable-comments.mjs";

describe("findDisableComments", () => {
  for (const directive of bannedDirectives) {
    it(`reports ${directive}`, () => {
      const source = `export const a = 1;\n// ${directive} next line\nexport const b = 2;\n`;
      expect(findDisableComments([{ path: "core/src/a.ts", source }])).toEqual([
        { file: "core/src/a.ts", line: 2, directive },
      ]);
    });
  }

  it("reports block comments too", () => {
    const source = "/* oxlint-disable */\nexport const a = 1;\n";
    expect(findDisableComments([{ path: "e2e/tests/a.spec.ts", source }])).toHaveLength(1);
  });

  it("accepts clean code", () => {
    expect(
      findDisableComments([{ path: "core/src/a.ts", source: "export const a = 1;\n" }]),
    ).toEqual([]);
  });

  it("skips the checker and its test, which name the directives as data", () => {
    const source = "// @ts-ignore\n";
    expect(
      findDisableComments([
        { path: "scripts/check-disable-comments.mjs", source },
        { path: "scripts/check-disable-comments.test.mjs", source },
      ]),
    ).toEqual([]);
  });
});
