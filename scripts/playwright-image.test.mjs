import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  declaredVersion,
  imageVersion,
  lockedVersion,
  readPlaywrightVersions,
} from "./playwright-image.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describe("imageVersion", () => {
  it("reads the version from the image tag", () => {
    expect(
      imageVersion("    container:\n      image: mcr.microsoft.com/playwright:v1.65.1-noble\n"),
    ).toBe("1.65.1");
  });

  it("rejects a workflow without the image", () => {
    expect(() => imageVersion("    runs-on: ubuntu-latest\n")).toThrow("found 0");
  });

  it("rejects a workflow with two images", () => {
    const tag = "image: mcr.microsoft.com/playwright:v1.65.1-noble\n";
    expect(() => imageVersion(tag + tag)).toThrow("found 2");
  });
});

describe("lockedVersion", () => {
  it("reads the playwright resolution and skips @playwright/test", () => {
    const lock = [
      '"@playwright/test@npm:1.65.1":',
      "  version: 1.65.1",
      '  resolution: "@playwright/test@npm:1.65.1"',
      "",
      '"playwright@npm:1.65.1":',
      "  version: 1.65.1",
      '  resolution: "playwright@npm:1.65.1"',
      "",
    ].join("\n");
    expect(lockedVersion(lock)).toBe("1.65.1");
  });

  it("rejects a lockfile without playwright", () => {
    expect(() => lockedVersion('  resolution: "vitest@npm:5.0.0"\n')).toThrow("found 0");
  });
});

describe("declaredVersion", () => {
  it("reads an exact version", () => {
    expect(declaredVersion('{"devDependencies":{"@playwright/test":"1.65.1"}}')).toBe("1.65.1");
  });

  it("rejects a range", () => {
    expect(() => declaredVersion('{"devDependencies":{"@playwright/test":"^1.65.1"}}')).toThrow(
      "exact version",
    );
  });

  it("rejects a package.json without @playwright/test", () => {
    expect(() => declaredVersion('{"devDependencies":{}}')).toThrow("exact version");
  });
});

describe("repository Playwright versions", () => {
  it("match in the CI image tag, yarn.lock and e2e/package.json", () => {
    const versions = readPlaywrightVersions(repoRoot);
    expect(
      versions,
      "Update Playwright in three places at once: e2e/package.json, yarn.lock (yarn install) " +
        "and the mcr.microsoft.com/playwright image tag in .github/workflows/ci.yml",
    ).toEqual({ image: versions.lock, lock: versions.lock, packageJson: versions.lock });
  });
});
