// Playwright version sync (ADR-0024): the e2e CI job runs in mcr.microsoft.com/playwright,
// and the image tag must match the installed Playwright, or the browser is not found.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const IMAGE_TAG = /mcr\.microsoft\.com\/playwright:v([^\s"'@]+)-noble/g;
const LOCK_RESOLUTION = /^\s+resolution: "playwright@npm:([^"]+)"$/gm;
const EXACT_VERSION = /^\d+\.\d+\.\d+$/;

/** The one capture of `pattern` in `text`; throws when there is none or more than one. */
function single(text, pattern, what) {
  const found = [...text.matchAll(pattern)].map((match) => match[1]);
  if (found.length !== 1) {
    throw new Error(`Expected exactly one ${what}, found ${found.length}`);
  }
  return found[0];
}

/**
 * Playwright version from the image tag `mcr.microsoft.com/playwright:v<version>-noble` in a workflow.
 *
 * @param {string} workflow
 */
export function imageVersion(workflow) {
  return single(workflow, IMAGE_TAG, "Playwright image tag");
}

/**
 * Installed version of the `playwright` package from yarn.lock.
 *
 * @param {string} lockfile
 */
export function lockedVersion(lockfile) {
  return single(lockfile, LOCK_RESOLUTION, "playwright resolution in yarn.lock");
}

/**
 * Exact version of `@playwright/test` from a package.json; a range such as `^1.2.3` is an error.
 *
 * @param {string} packageJson
 */
export function declaredVersion(packageJson) {
  const range = JSON.parse(packageJson).devDependencies?.["@playwright/test"];
  if (typeof range !== "string" || !EXACT_VERSION.test(range)) {
    throw new Error(`@playwright/test must be an exact version, got ${range}`);
  }
  return range;
}

/** The three places that pin Playwright in the repository. */
export function readPlaywrightVersions(repoRoot) {
  const read = (path) => readFileSync(join(repoRoot, path), "utf8");
  return {
    image: imageVersion(read(".github/workflows/ci.yml")),
    lock: lockedVersion(read("yarn.lock")),
    packageJson: declaredVersion(read("e2e/package.json")),
  };
}
