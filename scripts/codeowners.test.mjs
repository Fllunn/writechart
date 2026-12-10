import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { isProtected, parseCodeowners, readProtectedPatterns } from "./codeowners.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const patterns = readProtectedPatterns(repoRoot);
const trackedFiles = execFileSync("git", ["ls-files"], { cwd: repoRoot, encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

describe("parseCodeowners", () => {
  it("reads patterns and skips comments and blank lines", () => {
    expect(parseCodeowners("# note\n\n/a/** @owner\n/b.json @owner\n")).toEqual(["a/**", "b.json"]);
  });

  it("rejects patterns that GitHub would read as unanchored", () => {
    expect(() => parseCodeowners("*.js @owner\n")).toThrow('must start with "/"');
  });
});

describe("repository CODEOWNERS", () => {
  it("matches at least one tracked file with every pattern", () => {
    for (const pattern of patterns) {
      expect(
        trackedFiles.some((file) => isProtected(file, [pattern])),
        pattern,
      ).toBe(true);
    }
  });

  it("protects gate files", () => {
    for (const path of [
      ".github/workflows/ci.yml",
      ".github/CODEOWNERS",
      ".oxlintrc.json",
      "vitest.coverage.config.mts",
      "frontend/vite.config.ts",
      "core/vitest.config.ts",
      "scripts/check-imports.mjs",
      "scripts/quality-gates.test.mjs",
      "package.json",
      "core/tsconfig.lib.json",
      "tsconfig.base.json",
      "AGENTS.md",
      "frontend/AGENTS.md",
      ".claude/settings.json",
      ".codex/config.toml",
    ]) {
      expect(isProtected(path, patterns), path).toBe(true);
    }
  });

  it("leaves application code, tests and package manifests open", () => {
    for (const path of [
      "core/package.json",
      "core/src/flowchart.ts",
      "core/tests/new-feature.test.ts",
      "frontend/src/pages/home-page.tsx",
      "docs/adr/0022-quality-gates.md",
    ]) {
      expect(isProtected(path, patterns), path).toBe(false);
    }
  });
});
