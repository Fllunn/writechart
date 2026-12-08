// The number of tests in a package must not drop below the PR's base commit (ADR-0023).
// A drop passes only with the `tests-removed` label added by the repository owner.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

export const packages = ["core", "frontend", "backend", "shared"];
export const removalLabel = "tests-removed";

/** Package of a test file path from a Vitest report (absolute, any separator). */
function packageOf(path) {
  const normalized = path.replaceAll("\\", "/");
  const matches = [...normalized.matchAll(/\/(core|frontend|backend|shared)\/(?:src|tests)\//g)];
  return matches.at(-1)?.[1];
}

/**
 * Tests per package in a Vitest JSON report. Skipped and todo tests do not count.
 *
 * @param {{ testResults: { name: string, assertionResults: { status: string }[] }[] }} report
 * @returns {Record<string, number>}
 */
export function countTestsByPackage(report) {
  const counts = Object.fromEntries(packages.map((name) => [name, 0]));
  for (const file of report.testResults) {
    const name = packageOf(file.name);
    if (!name) continue;
    counts[name] += file.assertionResults.filter(
      ({ status }) => status !== "skipped" && status !== "pending" && status !== "todo",
    ).length;
  }
  return counts;
}

/** Packages whose test count dropped. */
export function findDrops(base, pr) {
  return packages
    .filter((name) => pr[name] < base[name])
    .map((name) => ({ package: name, base: base[name], pr: pr[name] }));
}

/**
 * Whether the removal label is on the PR and the owner added it.
 * Uses the last `labeled`/`unlabeled` event for the label, so re-adding by someone else does not count.
 *
 * @param {{ event: string, label?: { name: string }, actor?: { login: string } }[]} events issue events of the PR
 * @param {string} owner
 */
export function removalApprovedByOwner(events, owner) {
  const last = events
    .filter(
      ({ event, label }) =>
        ["labeled", "unlabeled"].includes(event) && label?.name === removalLabel,
    )
    .at(-1);
  return last?.event === "labeled" && last.actor?.login === owner;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function main() {
  const { values } = parseArgs({
    options: {
      base: { type: "string" },
      pr: { type: "string" },
      events: { type: "string" },
      owner: { type: "string" },
    },
  });
  if (!values.base || !values.pr) {
    console.error(
      "usage: test-guard.mjs --base base.json --pr pr.json [--events events.json --owner login]",
    );
    process.exit(2);
  }
  const base = countTestsByPackage(readJson(values.base));
  const pr = countTestsByPackage(readJson(values.pr));
  for (const name of packages) console.log(`${name.padEnd(10)} base ${base[name]}  PR ${pr[name]}`);

  const drops = findDrops(base, pr);
  if (drops.length === 0) return;
  // `gh api --paginate --slurp` returns one array per page.
  const events = values.events ? readJson(values.events).flat() : [];
  if (values.owner && removalApprovedByOwner(events, values.owner)) {
    console.log(
      `\nTests removed in ${drops.map((d) => d.package).join(", ")}; label "${removalLabel}" added by the owner.`,
    );
    return;
  }
  for (const drop of drops) {
    console.error(`${drop.package}: ${drop.pr} tests, base has ${drop.base}`);
  }
  console.error(
    `\nTests were removed. Existing tests are the spec: restore them, or ask the owner to add the "${removalLabel}" label (ADR-0023).`,
  );
  process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
