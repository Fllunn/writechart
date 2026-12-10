import { describe, expect, it } from "vitest";
import { findViolations, importsOf } from "./check-imports.mjs";

function check(path, ...specifiers) {
  const source = specifiers.map((specifier) => `import { x } from "${specifier}";`).join("\n");
  return findViolations([{ path, source }]).map(({ message }) => message);
}

describe("importsOf", () => {
  it("finds static, re-export, side-effect and dynamic imports across lines", () => {
    const source = `import {\n  a,\n} from "./a.ts";
export * from "./b.ts";
export { c } from "./c.ts";
import "./d.css";
const e = await import("./e");`;
    expect(importsOf(source)).toEqual(["./a.ts", "./b.ts", "./c.ts", "./d.css", "./e"]);
  });
});

describe("package boundaries", () => {
  it("forbids core and shared to import frontend or backend", () => {
    expect(check("core/src/a.ts", "@writechart/frontend")).toEqual([
      "core must not import frontend",
    ]);
    expect(check("shared/src/a.ts", "@writechart/backend/x")).toEqual([
      "shared must not import backend",
    ]);
  });

  it("forbids frontend and backend to import each other, also by relative path", () => {
    expect(check("frontend/src/a.ts", "@writechart/backend")).toEqual([
      "frontend must not import backend",
    ]);
    expect(check("backend/src/a.ts", "../../frontend/src/x.ts")).toEqual([
      "backend must not import frontend",
    ]);
  });

  it("requires the package name for an allowed package", () => {
    expect(check("frontend/src/a.ts", "../../core/src/flowchart.ts")).toEqual([
      "import another package by its name @writechart/core, not by path",
    ]);
    expect(check("frontend/src/a.ts", "@writechart/core/flowchart")).toEqual([]);
    expect(check("backend/src/a.ts", "@writechart/shared/health")).toEqual([]);
  });
});

describe("frontend layers", () => {
  it("lets pages import features and lib, features import lib", () => {
    expect(
      check("frontend/src/pages/home.tsx", "@/features/flowchart/view", "@/lib/utils"),
    ).toEqual([]);
    expect(check("frontend/src/features/flowchart/view.tsx", "../../lib/utils")).toEqual([]);
  });

  it("forbids imports up the layers, by alias and by relative path", () => {
    expect(check("frontend/src/lib/utils.ts", "@/features/flowchart/view")).toEqual([
      "lib must not import features",
    ]);
    expect(check("frontend/src/lib/utils.ts", "../pages/home")).toEqual([
      "lib must not import pages",
    ]);
    expect(check("frontend/src/features/flowchart/view.tsx", "@/pages/home")).toEqual([
      "features must not import pages",
    ]);
  });

  it("forbids one feature to import another, but allows its own files", () => {
    expect(check("frontend/src/features/a/x.ts", "@/features/b/y")).toEqual([
      "feature a must not import feature b",
    ]);
    expect(check("frontend/src/features/a/x.ts", "../b/y")).toEqual([
      "feature a must not import feature b",
    ]);
    expect(check("frontend/src/features/a/x.ts", "./export/y", "@/features/a/z")).toEqual([]);
  });
});

describe("backend modules", () => {
  it("lets a module import another module only through its index.ts", () => {
    expect(check("backend/src/modules/a/x.ts", "../b/y.ts")).toEqual([
      "module a imports module b only through its index.ts",
    ]);
    expect(check("backend/src/modules/a/x.ts", "../b/index.ts")).toEqual([]);
    expect(check("backend/src/modules/a/x.ts", "./y.ts", "../../lib/http/z.ts")).toEqual([]);
  });

  it("does not restrict app.ts and lib, which are not modules", () => {
    expect(check("backend/src/app.ts", "./modules/health/health.router.ts")).toEqual([]);
  });
});
