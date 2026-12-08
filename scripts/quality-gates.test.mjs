import { describe, expect, it } from "vitest";
import {
  lintFixture,
  readOxlintConfig,
  readRepoFile,
  rulesFor,
} from "./test-support/lint-fixture.mjs";

const fontDataFile = "core/src/layout/fonts/tinos.ts";

/** Diagnostic code of a config rule: `max-lines` → `eslint(max-lines)`, `vitest/x` → `vitest(x)`. */
function diagnosticCode(rule) {
  const [plugin, name] = rule.includes("/") ? rule.split("/") : ["eslint", rule];
  return `${plugin}(${name})`;
}

/** Overrides of existing violations: every override after the one for font data. */
function splitBaseline(config) {
  const start = config.overrides.findIndex((o) => o.files.includes(fontDataFile)) + 1;
  return {
    baseline: config.overrides.slice(start),
    configWithoutBaseline: { ...config, overrides: config.overrides.slice(0, start) },
  };
}

function lines(count, line) {
  return Array.from({ length: count }, (_, index) => line(index)).join("\n");
}

function rulesOf(path, source) {
  return rulesFor(lintFixture({ [path]: source }), path);
}

describe("lintFixture", () => {
  it("reports rules from the repository config", () => {
    expect(rulesOf("core/src/a.ts", "debugger;\nexport const a = 1;\n")).toEqual([
      "eslint(no-debugger)",
    ]);
  });

  it("reports nothing for clean code", () => {
    expect(lintFixture({ "core/src/a.ts": "export const a = 1;\n" })).toEqual([]);
  });
});

describe("size and complexity", () => {
  it("limits a file to 300 lines of code", () => {
    const code = lines(301, (i) => `export const a${i} = ${i};`);
    expect(rulesOf("core/src/big.ts", code)).toContain("eslint(max-lines)");
    expect(rulesOf("core/tests/big.test.ts", code)).toContain("eslint(max-lines)");
  });

  it("does not count blank lines and comments toward the file limit", () => {
    const code = lines(300, (i) => `export const a${i} = ${i};\n\n// note ${i}`);
    expect(rulesOf("core/src/big.ts", code)).not.toContain("eslint(max-lines)");
  });

  it("limits a source function to 80 lines of code", () => {
    const body = lines(80, (i) => `  console.log(${i});`);
    const code = `export function long(): void {\n${body}\n}\n`;
    expect(rulesOf("core/src/long.ts", code)).toContain("eslint(max-lines-per-function)");
  });

  it("does not limit function length in tests", () => {
    const body = lines(90, (i) => `  it("case ${i}", () => expect(${i}).toBe(${i}));`);
    const code = `import { describe, expect, it } from "vitest";\ndescribe("long", () => {\n${body}\n});\n`;
    expect(rulesOf("core/tests/long.test.ts", code)).not.toContain(
      "eslint(max-lines-per-function)",
    );
  });

  it("limits cyclomatic complexity to 20", () => {
    const body = lines(20, (i) => `  if (x === ${i}) return ${i};`);
    const code = `export function pick(x: number): number {\n${body}\n  return -1;\n}\n`;
    expect(rulesOf("core/src/pick.ts", code)).toContain("eslint(complexity)");
  });

  it("limits block nesting to 4", () => {
    const code = `export function deep(x: number): number {
  if (x > 0) { if (x > 1) { if (x > 2) { if (x > 3) { if (x > 4) { return 5; } } } } }
  return 0;
}\n`;
    expect(rulesOf("core/src/deep.ts", code)).toContain("eslint(max-depth)");
  });

  it("limits callback nesting to 4", () => {
    const code = `const run = (f: () => void): void => f();
export function nested(): void {
  run(() => run(() => run(() => run(() => run(() => undefined)))));
}\n`;
    expect(rulesOf("core/src/nested.ts", code)).toContain("eslint(max-nested-callbacks)");
  });

  it("forbids else after return", () => {
    const code = `export function sign(x: number): number {
  if (x > 0) {
    return 1;
  } else {
    return -1;
  }
}\n`;
    expect(rulesOf("core/src/sign.ts", code)).toContain("eslint(no-else-return)");
  });
});

describe("existing violations", () => {
  const { baseline, configWithoutBaseline } = splitBaseline(readOxlintConfig());

  it("lists one file per override with only rules switched off", () => {
    expect(baseline.length).toBeGreaterThan(0);
    for (const override of baseline) {
      expect(override.files).toHaveLength(1);
      expect(new Set(Object.values(override.rules))).toEqual(new Set(["off"]));
    }
  });

  it("keeps only rules the file still violates", () => {
    const files = Object.fromEntries(
      baseline.map(({ files: [path] }) => [path, readRepoFile(path)]),
    );
    const diagnostics = lintFixture(files, configWithoutBaseline);
    for (const {
      files: [path],
      rules,
    } of baseline) {
      const reported = new Set(rulesFor(diagnostics, path));
      for (const rule of Object.keys(rules)) {
        expect(reported, `${path}: ${rule} is no longer violated`).toContain(diagnosticCode(rule));
      }
    }
  });
});

describe("module boundaries", () => {
  it("forbids import cycles", () => {
    const diagnostics = lintFixture({
      "core/src/a.ts": 'import { b } from "./b.ts";\nexport const a = (): number => b() + 1;\n',
      "core/src/b.ts": 'import { a } from "./a.ts";\nexport const b = (): number => a() - 1;\n',
    });
    expect(rulesFor(diagnostics, "core/src/a.ts")).toContain("import(no-cycle)");
  });
});

describe("test quality", () => {
  const header = 'import { describe, expect, it } from "vitest";\n';
  const cases = {
    "vitest(no-disabled-tests)": 'it.skip("s", () => expect(1).toBe(1));',
    "vitest(no-focused-tests)": 'it.only("o", () => expect(1).toBe(1));',
    "vitest(expect-expect)": 'it("n", () => { console.log(1); });',
    "vitest(no-conditional-expect)":
      'it("c", () => { if (Date.now() > 0) { expect(1).toBe(1); } });',
    "vitest(no-standalone-expect)": 'describe("d", () => { expect(1).toBe(1); });',
  };

  for (const [rule, test] of Object.entries(cases)) {
    it(`reports ${rule}`, () => {
      expect(rulesOf("core/tests/a.test.ts", header + test)).toContain(rule);
    });
  }

  it("accepts a plain test with an assertion", () => {
    expect(
      rulesOf(
        "core/tests/a.test.ts",
        `import { expect, it } from "vitest";
it("ok", () => expect(1).toBe(1));
`,
      ),
    ).toEqual([]);
  });
});
