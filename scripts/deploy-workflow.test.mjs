import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkDeployWorkflow, parseJobs } from "./deploy-workflow.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const onMasterPush = "if: github.event_name == 'push' && github.ref == 'refs/heads/master'";

const jobs = {
  check: ["    runs-on: ubuntu-latest", "    steps:", "      - uses: actions/checkout@v7"],
  e2e: ["    runs-on: ubuntu-latest", "    steps:", "      - run: yarn e2e"],
  package: [
    `    ${onMasterPush}`,
    "    needs: [check, e2e]",
    "    steps:",
    "      - uses: actions/checkout@v7",
    "      - run: yarn install --immutable",
    "      - run: node scripts/compress-static.mjs frontend/dist",
  ],
  deploy: [
    `    ${onMasterPush}`,
    "    needs: package",
    "    environment: production",
    "    steps:",
    "      # No checkout, yarn or node here: the job holds the key.",
    "      - uses: actions/download-artifact@v8",
    "      - env:",
    "          KEY: ${{ secrets.DEPLOY_SSH_KEY }}",
    "        run: rsync -rt -e ssh assets/ host:assets/ # no node",
  ],
};

/** A workflow made of `jobs`, with `changes` replacing or adding job blocks. */
function workflow(changes = {}) {
  const blocks = { ...jobs, ...changes };
  const body = Object.entries(blocks).flatMap(([name, lines]) => [`  ${name}:`, ...lines, ""]);
  return ["name: CI", "", "permissions:", "  contents: read", "", "jobs:", ...body].join("\n");
}

const replace = (job, from, to) => jobs[job].map((line) => line.replace(from, to));
const without = (job, text) => jobs[job].filter((line) => !line.includes(text));

describe("parseJobs", () => {
  it("splits jobs: into job blocks", () => {
    expect(Object.keys(parseJobs(workflow()))).toEqual(["check", "e2e", "package", "deploy"]);
    expect(parseJobs(workflow()).deploy).toContain("environment: production");
  });

  it("drops comment lines and trailing comments", () => {
    const deploy = parseJobs(workflow()).deploy;
    expect(deploy).not.toContain("checkout");
    expect(deploy).not.toContain("no node");
  });

  it("stops at the next top-level key", () => {
    expect(parseJobs(`${workflow()}\nenv:\n  SECRET: \${{ secrets.X }}\n`).deploy).not.toContain(
      "SECRET",
    );
  });

  it("fails without jobs:", () => {
    expect(() => parseJobs("name: CI\n")).toThrow("jobs:");
  });

  it("fails on a line it cannot place", () => {
    expect(() => parseJobs("jobs:\n    runs-on: ubuntu-latest\n")).toThrow("Cannot parse");
  });

  it("fails on a job named twice", () => {
    expect(() => parseJobs("jobs:\n  a:\n    x: 1\n  a:\n    x: 2\n")).toThrow("twice");
  });
});

describe("checkDeployWorkflow", () => {
  it("accepts a correct workflow", () => {
    expect(checkDeployWorkflow(workflow())).toEqual([]);
  });

  it.each([
    ["package", "Job package is missing"],
    ["deploy", "Job deploy is missing"],
  ])("reports a missing job %s", (job, message) => {
    const text = workflow().replace(`  ${job}:\n${jobs[job].join("\n")}\n`, "");
    expect(Object.keys(parseJobs(text))).not.toContain(job);
    expect(checkDeployWorkflow(text)).toContain(message);
  });

  it("requires environment: production in deploy", () => {
    expect(checkDeployWorkflow(workflow({ deploy: without("deploy", "environment") }))).toContain(
      "Job deploy must run in environment: production",
    );
  });

  it("requires deploy to need package", () => {
    expect(
      checkDeployWorkflow(workflow({ deploy: replace("deploy", "needs: package", "needs: e2e") })),
    ).toContain("Job deploy must need package");
  });

  it.each([
    ["actions/checkout", "      - uses: actions/checkout@v7"],
    ["setup-node", "      - uses: actions/setup-node@v7"],
    ["yarn", "      - run: yarn install --immutable"],
    ["npm", "      - run: npm ci"],
    ["node", "      - run: node build.mjs"],
  ])("forbids %s in deploy", (what, line) => {
    expect(checkDeployWorkflow(workflow({ deploy: [...jobs.deploy, line] }))).toContain(
      `Job deploy must not run code from the repository: found ${what}`,
    );
  });

  it.each(["check", "e2e", "package"])("forbids secrets in %s", (job) => {
    const leak = ["    env:", "      TOKEN: ${{ secrets.DEPLOY_SSH_KEY }}"];
    expect(checkDeployWorkflow(workflow({ [job]: [...leak, ...jobs[job]] }))).toContain(
      `Only job deploy may use secrets, found in ${job}`,
    );
  });

  it("forbids secrets outside jobs", () => {
    const text = workflow().replace("permissions:", "env:\n  T: ${{ secrets.X }}\npermissions:");
    expect(checkDeployWorkflow(text)).toContain(
      "Only job deploy may use secrets, found outside jobs",
    );
  });

  it.each([
    ["needs: [check]", "Job package must need check and e2e"],
    ["needs: e2e", "Job package must need check and e2e"],
  ])("requires package to need check and e2e (%s)", (needs, message) => {
    expect(
      checkDeployWorkflow(workflow({ package: replace("package", "needs: [check, e2e]", needs) })),
    ).toContain(message);
  });

  it.each([
    ["an IPv4 address", "      - run: ssh deploy@203.0.113.7 true", "found 203.0.113.7"],
    ["an absolute path", '        run: rsync -rt dist/ "$remote:/srv/site/"', "relative"],
    ["a home path", "        run: rsync -rt dist/ $remote:~/site/", "relative"],
    ["a lax host key check", "        run: ssh -o StrictHostKeyChecking=no x", "host key"],
    ["accept-new host keys", "        run: ssh -o StrictHostKeyChecking=accept-new x", "host key"],
  ])("forbids server details in deploy: %s", (_what, line, message) => {
    const errors = checkDeployWorkflow(workflow({ deploy: [...jobs.deploy, line] }));
    expect(errors.some((error) => error.includes(message))).toBe(true);
  });

  it("allows the loopback address for checks inside the runner", () => {
    const smoke = "      - run: curl -fsS http://127.0.0.1:3917/api/health/ready";
    expect(checkDeployWorkflow(workflow({ package: [...jobs.package, smoke] }))).toEqual([]);
  });

  it("reads needs written as a list", () => {
    const listed = ["    needs:", "      - check", "      - e2e"];
    const block = [...listed, ...without("package", "needs:")];
    expect(checkDeployWorkflow(workflow({ package: block }))).toEqual([]);
  });

  it.each(["package", "deploy"])("requires the push-to-master condition on %s", (job) => {
    const message = `Job ${job} must run only on push to master: ${onMasterPush}`;
    expect(checkDeployWorkflow(workflow({ [job]: without(job, "if:") }))).toContain(message);
    expect(
      checkDeployWorkflow(workflow({ [job]: replace(job, "&&", "||") })),
      "|| instead of &&",
    ).toContain(message);
    expect(
      checkDeployWorkflow(
        workflow({ [job]: replace(job, "'refs/heads/master'", "'refs/heads/x'") }),
      ),
      "other branch",
    ).toContain(message);
  });
});

describe("repository CI workflow", () => {
  it("keeps the deploy invariants", () => {
    const ci = readFileSync(resolve(repoRoot, ".github/workflows/ci.yml"), "utf8");
    expect(
      checkDeployWorkflow(ci),
      "Jobs package and deploy in .github/workflows/ci.yml break the rules of ADR-0025",
    ).toEqual([]);
  });
});
