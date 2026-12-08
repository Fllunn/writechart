// Protected paths from .github/CODEOWNERS (ADR-0023): the single list shared by GitHub and the agent hook.
import { readFileSync } from "node:fs";
import { join, matchesGlob } from "node:path";

/**
 * Glob patterns from a CODEOWNERS file, without the leading `/`.
 * Only root-anchored patterns are allowed, so GitHub and this parser read them the same way.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function parseCodeowners(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => {
      const [pattern] = line.split(/\s+/);
      if (!pattern.startsWith("/")) {
        throw new Error(`CODEOWNERS pattern must start with "/": ${pattern}`);
      }
      return pattern.slice(1);
    });
}

/** Patterns from the repository's .github/CODEOWNERS. */
export function readProtectedPatterns(repoRoot) {
  return parseCodeowners(readFileSync(join(repoRoot, ".github/CODEOWNERS"), "utf8"));
}

/**
 * Whether a repository-relative path (with `/`) falls under a protected pattern.
 *
 * @param {string} path
 * @param {string[]} patterns
 */
export function isProtected(path, patterns) {
  return patterns.some((pattern) => matchesGlob(path, pattern));
}
