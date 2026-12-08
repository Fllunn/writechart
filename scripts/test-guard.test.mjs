import { describe, expect, it } from "vitest";
import { countTestsByPackage, findDrops, removalApprovedByOwner } from "./test-guard.mjs";

function report(files) {
  return {
    testResults: Object.entries(files).map(([name, statuses]) => ({
      name,
      assertionResults: statuses.map((status) => ({ status })),
    })),
  };
}

const counts = (core, frontend = 0, backend = 0, shared = 0) => ({
  core,
  frontend,
  backend,
  shared,
});

describe("countTestsByPackage", () => {
  it("counts tests per package from absolute paths in either separator style", () => {
    const result = countTestsByPackage(
      report({
        "D:/repo/core/tests/a.test.ts": ["passed", "failed"],
        "D:\\repo\\frontend\\src\\b.test.tsx": ["passed"],
        "/home/runner/work/repo/base/backend/src/c.test.ts": ["passed"],
        "/w/repo/shared/src/d.test.ts": ["passed"],
      }),
    );
    expect(result).toEqual(counts(2, 1, 1, 1));
  });

  it("does not count skipped and todo tests", () => {
    expect(
      countTestsByPackage(report({ "/r/core/tests/a.test.ts": ["passed", "skipped", "todo"] })),
    ).toEqual(counts(1));
  });

  it("ignores files outside the four packages", () => {
    expect(countTestsByPackage(report({ "/r/scripts/a.test.mjs": ["passed"] }))).toEqual(counts(0));
  });
});

describe("findDrops", () => {
  it("passes an unchanged or growing count", () => {
    expect(findDrops(counts(5, 3), counts(5, 3))).toEqual([]);
    expect(findDrops(counts(5, 3), counts(6, 3))).toEqual([]);
  });

  it("reports a package with fewer tests", () => {
    expect(findDrops(counts(5, 3), counts(5, 2))).toEqual([
      { package: "frontend", base: 3, pr: 2 },
    ]);
  });

  it("allows moving tests between files of one package", () => {
    const base = countTestsByPackage(report({ "/r/core/tests/big.test.ts": ["passed", "passed"] }));
    const pr = countTestsByPackage(
      report({
        "/r/core/tests/big-a.test.ts": ["passed"],
        "/r/core/tests/big-b.test.ts": ["passed"],
      }),
    );
    expect(findDrops(base, pr)).toEqual([]);
  });
});

describe("removalApprovedByOwner", () => {
  const labeled = (login) => ({
    event: "labeled",
    label: { name: "tests-removed" },
    actor: { login },
  });
  const unlabeled = (login) => ({
    event: "unlabeled",
    label: { name: "tests-removed" },
    actor: { login },
  });

  it("accepts the label added by the owner", () => {
    expect(removalApprovedByOwner([labeled("owner")], "owner")).toBe(true);
  });

  it("rejects the label added by someone else", () => {
    expect(removalApprovedByOwner([labeled("dev")], "owner")).toBe(false);
  });

  it("rejects a label the owner added, removed, and someone else added again", () => {
    expect(
      removalApprovedByOwner([labeled("owner"), unlabeled("dev"), labeled("dev")], "owner"),
    ).toBe(false);
  });

  it("rejects a removed label and other labels", () => {
    expect(removalApprovedByOwner([labeled("owner"), unlabeled("owner")], "owner")).toBe(false);
    const other = { event: "labeled", label: { name: "docs" }, actor: { login: "owner" } };
    expect(removalApprovedByOwner([other], "owner")).toBe(false);
    expect(removalApprovedByOwner([], "owner")).toBe(false);
  });
});
