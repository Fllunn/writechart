// Bans comments that switch off lint, coverage or type checks (ADR-0023).
// Exceptions go into the protected configs (.oxlintrc.json, vitest.coverage.config.mts), not into code.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Directive comments that turn a check off. */
export const bannedDirectives = [
  "oxlint-disable",
  "eslint-disable",
  "v8 ignore",
  "c8 ignore",
  "istanbul ignore",
  "@ts-ignore",
  "@ts-expect-error",
  "@ts-nocheck",
];

const scannedFolders = ["core", "frontend", "backend", "shared", "e2e", "scripts"];

/** This checker and its test name the directives as data. */
const selfFiles = new Set([
  "scripts/check-disable-comments.mjs",
  "scripts/check-disable-comments.test.mjs",
]);

/**
 * Banned directives found in the given files.
 *
 * @param {{ path: string, source: string }[]} files
 * @returns {{ file: string, line: number, directive: string }[]}
 */
export function findDisableComments(files) {
  const found = [];
  for (const { path, source } of files) {
    if (selfFiles.has(path)) continue;
    source.split("\n").forEach((text, index) => {
      for (const directive of bannedDirectives) {
        if (text.includes(directive)) found.push({ file: path, line: index + 1, directive });
      }
    });
  }
  return found;
}

function sourceFiles() {
  const listed = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  });
  return listed
    .split("\n")
    .filter((path) => /\.(ts|tsx|mts|cts|js|mjs|cjs|jsx)$/.test(path))
    .filter((path) => scannedFolders.includes(path.split("/")[0]) && existsSync(path))
    .map((path) => ({ path, source: readFileSync(path, "utf8") }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = findDisableComments(sourceFiles());
  for (const { file, line, directive } of found) {
    console.error(
      `${file}:${line}: "${directive}" is not allowed; add the exception to the config`,
    );
  }
  if (found.length > 0) {
    console.error(
      `\n${found.length} disable comment(s), see docs/adr/0023-tests-and-ci-protection.md`,
    );
    process.exit(1);
  }
}
