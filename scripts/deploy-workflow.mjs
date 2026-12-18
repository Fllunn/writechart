// Deployment invariants of .github/workflows/ci.yml (ADR-0025): the job holding the deploy key
// runs no code from the repository, and only it gets secrets. The YAML is split into job blocks
// by indentation with regular expressions, without a YAML parser; a line it cannot place is an error.

const JOB_HEADER = /^ {2}([\w-]+):\s*$/;
const ON_MASTER_PUSH = "github.event_name == 'push' && github.ref == 'refs/heads/master'";
const REPOSITORY_CODE = [
  ["actions/checkout", /actions\/checkout/],
  ["setup-node", /setup-node/],
  ["yarn", /\byarn\b/],
  ["npm", /\bnpm\b/],
  ["node", /\bnode\b/],
];

/** The line without a comment: full-line comments become empty, trailing ` # …` is cut. */
function stripComment(line) {
  if (/^\s*#/.test(line)) return "";
  return line.replace(/\s+#.*$/, "");
}

/**
 * Workflow split into job blocks under `jobs:` and the text outside them, comments removed.
 *
 * @param {string} workflow
 * @returns {{ jobs: Record<string, string>, outside: string }}
 */
function splitWorkflow(workflow) {
  const lines = workflow.split(/\r?\n/).map(stripComment);
  const start = lines.indexOf("jobs:");
  if (start === -1) throw new Error("No top-level jobs: in the workflow");
  const end = lines.findIndex((line, index) => index > start && /^\S/.test(line));
  const body = lines.slice(start + 1, end === -1 ? lines.length : end);
  const outside = [...lines.slice(0, start), ...(end === -1 ? [] : lines.slice(end))];

  const jobs = new Map();
  let current;
  for (const line of body) {
    const header = JOB_HEADER.exec(line);
    if (header) {
      if (jobs.has(header[1])) throw new Error(`Job ${header[1]} is named twice`);
      current = header[1];
      jobs.set(current, []);
    } else if (line.trim() !== "") {
      if (current === undefined || !/^ {4}/.test(line)) {
        throw new Error(`Cannot parse the line under jobs: ${line.trim()}`);
      }
      jobs.get(current).push(line);
    }
  }
  return {
    jobs: Object.fromEntries([...jobs].map(([name, block]) => [name, block.join("\n")])),
    outside: outside.join("\n"),
  };
}

/**
 * Job blocks under `jobs:` by job name, without comments.
 *
 * @param {string} workflow
 */
export function parseJobs(workflow) {
  return splitWorkflow(workflow).jobs;
}

/** Job names from `needs: a`, `needs: [a, b]` or a `needs:` list. */
function needsOf(block) {
  const inline = /^ {4}needs:[ \t]*(\S.*)$/m.exec(block);
  if (inline) {
    return inline[1]
      .replace(/^\[|\]$/g, "")
      .split(",")
      .map((name) => name.trim());
  }
  const list = /^ {4}needs:\s*\n((?: {6}- .*\n?)+)/m.exec(block);
  return list ? list[1].split("\n").map((line) => line.replace(/^\s*-\s*/, "").trim()) : [];
}

/** Whether the job-level `if:` is exactly the push-to-master condition. */
function runsOnMasterPush(block) {
  const condition = /^ {4}if:\s*(.+)$/m.exec(block)?.[1].trim();
  return condition?.replace(/^\$\{\{\s*(.*?)\s*\}\}$/, "$1") === ON_MASTER_PUSH;
}

function checkDeploy(deploy) {
  const errors = [];
  if (!/^ {4}environment:\s*production\s*$/m.test(deploy)) {
    errors.push("Job deploy must run in environment: production");
  }
  if (!needsOf(deploy).includes("package")) errors.push("Job deploy must need package");
  for (const [what, pattern] of REPOSITORY_CODE) {
    if (pattern.test(deploy)) {
      errors.push(`Job deploy must not run code from the repository: found ${what}`);
    }
  }
  return errors;
}

const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const REMOTE_ABSOLUTE_PATH = /\$\{?remote\}?:["']?[/~]/;
const LAX_HOST_KEY = /StrictHostKeyChecking=(?!yes\b)/;

/** Server details that must stay in secrets: addresses and absolute paths on the server. */
function checkServerDetails(text) {
  const errors = [];
  const addresses = (text.match(IPV4) ?? []).filter((address) => address !== "127.0.0.1");
  if (addresses.length > 0) {
    errors.push(`The workflow must not name server addresses, found ${addresses.join(", ")}`);
  }
  if (REMOTE_ABSOLUTE_PATH.test(text)) {
    errors.push("Paths on the server must be relative to the deploy user's home");
  }
  if (LAX_HOST_KEY.test(text))
    errors.push("SSH must check the host key: StrictHostKeyChecking=yes");
  return errors;
}

function checkPackage(pack) {
  const needs = needsOf(pack);
  return needs.includes("check") && needs.includes("e2e")
    ? []
    : ["Job package must need check and e2e"];
}

/**
 * Broken deployment rules in a CI workflow, as readable messages; empty when all hold.
 *
 * @param {string} workflow text of .github/workflows/ci.yml
 * @returns {string[]}
 */
export function checkDeployWorkflow(workflow) {
  const { jobs, outside } = splitWorkflow(workflow);
  const errors = [];
  for (const name of ["package", "deploy"]) {
    if (jobs[name] === undefined) errors.push(`Job ${name} is missing`);
    else if (!runsOnMasterPush(jobs[name])) {
      errors.push(`Job ${name} must run only on push to master: if: ${ON_MASTER_PUSH}`);
    }
  }
  if (jobs.deploy !== undefined) errors.push(...checkDeploy(jobs.deploy));
  if (jobs.package !== undefined) errors.push(...checkPackage(jobs.package));
  for (const [name, block] of Object.entries(jobs)) {
    if (name !== "deploy" && block.includes("secrets.")) {
      errors.push(`Only job deploy may use secrets, found in ${name}`);
    }
  }
  if (outside.includes("secrets."))
    errors.push("Only job deploy may use secrets, found outside jobs");
  errors.push(...checkServerDetails([outside, ...Object.values(jobs)].join("\n")));
  return errors;
}
