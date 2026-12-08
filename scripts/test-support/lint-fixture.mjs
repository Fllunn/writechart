import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const oxlintBin = join(repoRoot, "node_modules/oxlint/bin/oxlint");

/**
 * Lints fixture files with the repository's .oxlintrc.json and returns the diagnostics.
 * Files are written to a temporary directory with the same relative paths, so path-based
 * overrides in the config (`frontend/src/lib/**` and so on) apply to them as in the repo.
 *
 * @param {Record<string, string>} files relative path → source code
 * @param {object} [config] config to use instead of the repository's .oxlintrc.json
 * @returns {{ rule: string, file: string }[]}
 */
export function lintFixture(files, config = readOxlintConfig()) {
  const dir = mkdtempSync(join(tmpdir(), "writechart-lint-"));
  try {
    writeFileSync(join(dir, ".oxlintrc.json"), JSON.stringify(config));
    for (const [path, source] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), source);
    }
    const output = runOxlint(dir, Object.keys(files));
    return JSON.parse(output).diagnostics.map((diagnostic) => ({
      rule: diagnostic.code,
      file: diagnostic.filename.replaceAll("\\", "/"),
    }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The repository's .oxlintrc.json; full-line `//` comments are allowed in it. */
export function readOxlintConfig() {
  const text = readFileSync(join(repoRoot, ".oxlintrc.json"), "utf8");
  const json = text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("//"))
    .join("\n");
  return JSON.parse(json);
}

/** Source of a repository file, for linting it as a fixture. */
export function readRepoFile(path) {
  return readFileSync(join(repoRoot, path), "utf8");
}

/** Rules reported for one fixture file. */
export function rulesFor(diagnostics, file) {
  return diagnostics.filter((diagnostic) => diagnostic.file === file).map(({ rule }) => rule);
}

function runOxlint(cwd, paths) {
  const args = [oxlintBin, "-c", ".oxlintrc.json", "--format", "json", ...paths];
  try {
    return execFileSync(process.execPath, args, { cwd, encoding: "utf8" });
  } catch (error) {
    // oxlint exits with 1 when it reports errors; the JSON report is still on stdout.
    if (typeof error.stdout === "string" && error.stdout.includes('"diagnostics"')) {
      return error.stdout;
    }
    throw error;
  }
}
