import { readFileSync } from "node:fs";
import { relative, sep } from "node:path";

const { total, ...files } = JSON.parse(readFileSync("coverage/coverage-summary.json", "utf8"));
const metrics = ["lines", "branches", "functions", "statements"];

function printRow(name, percentages) {
  const cells = percentages.map((value) => String(value).padStart(10));
  console.log([name.padEnd(10), ...cells].join(" | "));
}

printRow("Coverage %", metrics);
printRow(
  "Project",
  metrics.map((metric) => total[metric].pct),
);
for (const name of ["core", "frontend", "backend", "shared"]) {
  const summaries = Object.entries(files)
    .filter(([file]) => relative(".", file).split(sep)[0] === name)
    .map(([, summary]) => summary);

  const percentages = metrics.map((metric) => {
    let covered = 0;
    let count = 0;
    for (const summary of summaries) {
      covered += summary[metric].covered;
      count += summary[metric].total;
    }
    return count ? Math.floor((10000 * covered) / count) / 100 : 100;
  });
  printRow(name, percentages);
}
