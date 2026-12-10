// Module boundaries that oxlint cannot express by import string alone (ADR-0022).
// Each import is resolved to the path it points at, so aliases and relative paths obey the same rules.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";

const packages = ["core", "shared", "frontend", "backend"];

/** Packages each package must not import, by name or by path. */
const forbiddenPackages = {
  core: ["frontend", "backend"],
  shared: ["frontend", "backend"],
  frontend: ["backend"],
  backend: ["frontend"],
};

/** Frontend layers: a layer imports only layers with a lower rank. */
const frontendLayers = { lib: 1, features: 2, pages: 3 };

const importPattern =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\bexport\s+\*\s+from\s*)["']([^"']+)["']/g;

/** Import specifiers found in a source file. */
export function importsOf(source) {
  return [...source.matchAll(importPattern)].map((match) => match[1]);
}

/**
 * Resolves an import to a repository path: `{ package, path }`, where `path` is set for imports
 * of files inside the repository and is undefined for a package imported by name.
 */
function resolveImport(file, specifier) {
  const workspace = /^@writechart\/([^/]+)/.exec(specifier);
  if (workspace) return { package: workspace[1] };
  if (specifier.startsWith("@/") && file.startsWith("frontend/")) {
    return { package: "frontend", path: posix.join("frontend/src", specifier.slice(2)) };
  }
  if (specifier.startsWith(".")) {
    const path = posix.join(posix.dirname(file), specifier);
    return { package: path.split("/")[0], path };
  }
  return undefined;
}

function frontendPlace(path) {
  const [, layer, name] = /^frontend\/src\/([^/]+)(?:\/([^/]+))?/.exec(path) ?? [];
  return { layer, name };
}

function backendModule(path) {
  return /^backend\/src\/modules\/([^/]+)\/(.+)$/.exec(path)?.slice(1);
}

function packageViolation(file, from, target) {
  if (forbiddenPackages[from]?.includes(target.package)) {
    return `${from} must not import ${target.package}`;
  }
  if (target.path && target.package !== from) {
    return `import another package by its name @writechart/${target.package}, not by path`;
  }
  return undefined;
}

function frontendViolation(file, target) {
  const source = frontendPlace(file);
  const imported = frontendPlace(target.path);
  const sourceRank = frontendLayers[source.layer];
  const importedRank = frontendLayers[imported.layer];
  if (sourceRank && importedRank && importedRank > sourceRank) {
    return `${source.layer} must not import ${imported.layer}`;
  }
  if (
    source.layer === "features" &&
    imported.layer === "features" &&
    source.name !== imported.name
  ) {
    return `feature ${source.name} must not import feature ${imported.name}`;
  }
  return undefined;
}

function backendViolation(file, target) {
  const source = backendModule(file);
  const imported = backendModule(target.path);
  if (!source || !imported || source[0] === imported[0]) return undefined;
  if (/^index\.[jt]s$/.test(imported[1])) return undefined;
  return `module ${source[0]} imports module ${imported[0]} only through its index.ts`;
}

/**
 * Boundary violations in the given files.
 *
 * @param {{ path: string, source: string }[]} files repository-relative paths with `/`
 * @returns {{ file: string, specifier: string, message: string }[]}
 */
export function findViolations(files) {
  const violations = [];
  for (const { path: file, source } of files) {
    const from = file.split("/")[0];
    if (!packages.includes(from)) continue;
    for (const specifier of importsOf(source)) {
      const target = resolveImport(file, specifier);
      if (!target) continue;
      const message =
        packageViolation(file, from, target) ??
        (target.path && from === "frontend" ? frontendViolation(file, target) : undefined) ??
        (target.path && from === "backend" ? backendViolation(file, target) : undefined);
      if (message) violations.push({ file, specifier, message });
    }
  }
  return violations;
}

function sourceFiles() {
  const listed = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  });
  return listed
    .split("\n")
    .filter((path) => /\.(ts|tsx|mts|js|mjs)$/.test(path))
    .filter((path) => packages.includes(path.split("/")[0]) && existsSync(path))
    .map((path) => ({ path, source: readFileSync(path, "utf8") }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const violations = findViolations(sourceFiles());
  for (const { file, specifier, message } of violations) {
    console.error(`${file}: "${specifier}": ${message}`);
  }
  if (violations.length > 0) {
    console.error(
      `\n${violations.length} module boundary violation(s), see docs/adr/0022-quality-gates.md`,
    );
    process.exit(1);
  }
}
