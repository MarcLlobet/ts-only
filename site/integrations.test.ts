// One test per tool the documentation shows. Each example is parsed and checked
// for the thing that matters: it runs ts-only, in the right place. The commands
// the pages tell people to type are run against the real CLI too.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

// A git hook exports GIT_DIR and friends, which would point the repo below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

const read = (page: string): string =>
  fs.readFileSync(`docs/${page}.md`, "utf8");

type Example = { lang: string; label: string; code: string };
type Step = { uses?: string; run?: string; script?: string };

const examples = (page: string): Example[] =>
  [
    ...read(page).matchAll(/^```(\S*)(?: \[([^\]]+)\])?\n([\s\S]*?)\n```$/gm),
  ].map(([, lang = "", label = "", code = ""]) => ({ lang, label, code }));

const ci = examples("integrations/ci");
const local = examples("integrations/local");

const example = (list: Example[], label: string): Example => {
  const found = list.find((item) => item.label === label);
  assert.ok(found, `the example ${label} is missing from the documentation`);
  return found;
};

const yamlOf = <T>(label: string, list = ci): T =>
  parseYaml(example(list, label).code) as T;

const runs = (command: unknown): boolean =>
  typeof command === "string" && /\bnpx ts-only\b/.test(command);

const headings = (page: string): string[] =>
  [...read(page).matchAll(/^## (.+)$/gm)].map(([, title = ""]) => title);

const CI_PROVIDERS: Record<string, () => void> = {
  "GitHub Actions": () => {
    const { on, jobs } = yamlOf<{
      on: Record<string, unknown>;
      jobs: Record<string, { steps: Step[] }>;
    }>(".github/workflows/ts-only.yml");
    const { steps } = jobs["ts-only"] as { steps: Step[] };
    const uses = steps.map((step) => step.uses ?? "");
    const checkout = uses.findIndex((use) =>
      use.startsWith("actions/checkout"),
    );
    const action = uses.findIndex((use) => use === "MarcLlobet/ts-only@v2");
    assert.ok(
      checkout >= 0 && action > checkout,
      "check out, then run the Action",
    );
    assert.ok("pull_request" in on);
  },
  "GitLab CI": () => {
    const jobs = Object.values(
      yamlOf<Record<string, { script?: string[] }>>(".gitlab-ci.yml"),
    );
    assert.ok(jobs.some((job) => job.script?.some(runs)));
  },
  CircleCI: () => {
    const { jobs, workflows } = yamlOf<{
      jobs: Record<string, { steps: (string | Step)[] }>;
      workflows: Record<string, { jobs: string[] }>;
    }>(".circleci/config.yml");
    const { steps } = jobs["ts-only"] as { steps: (string | Step)[] };
    const checkout = steps.indexOf("checkout");
    const run = steps.findIndex(
      (step) => typeof step === "object" && runs(step.run),
    );
    assert.ok(checkout >= 0 && run > checkout, "check out, then run ts-only");
    assert.deepEqual(workflows["checks"]?.jobs, ["ts-only"]);
  },
  "Bitbucket Pipelines": () => {
    const { pipelines } = yamlOf<{
      pipelines: { default: { step: { script: string[] } }[] };
    }>("bitbucket-pipelines.yml");
    const [entry] = pipelines.default;
    assert.ok(entry?.step.script.some(runs));
  },
  "Azure Pipelines": () => {
    const config = yamlOf<{ steps: Step[]; trigger: unknown; pr: unknown }>(
      "azure-pipelines.yml",
    );
    assert.ok(config.steps.some((step) => runs(step.script)));
    assert.ok(config.trigger && config.pr);
  },
  Jenkins: () => {
    const { code } = example(ci, "Jenkinsfile");
    assert.match(code, /^pipeline \{/);
    assert.match(code, /sh 'npx ts-only'/);
  },
};

test("every CI provider the page documents has a test, and the other way round", () => {
  const documented = headings("integrations/ci").filter(
    (title) => title !== "Any other CI",
  );
  assert.deepEqual([...documented].sort(), Object.keys(CI_PROVIDERS).sort());
});

Object.entries(CI_PROVIDERS).forEach(([name, check]) =>
  test(`${name}: the example runs ts-only`, check),
);

test("lefthook runs ts-only on pre-commit", () => {
  const config = yamlOf<{
    "pre-commit": { commands: Record<string, { run: string }> };
  }>("lefthook.yml", local);
  assert.ok(runs(config["pre-commit"].commands["ts-only"]?.run));
});

test("pre-commit runs ts-only on the whole repository", () => {
  const { repos } = yamlOf<{
    repos: {
      hooks: { entry: string; pass_filenames: boolean; language: string }[];
    }[];
  }>(".pre-commit-config.yaml", local);
  const [repo] = repos;
  const [hook] = repo?.hooks ?? [];
  assert.ok(runs(hook?.entry));
  assert.equal(hook?.pass_filenames, false);
  assert.equal(hook?.language, "system");
});

test("simple-git-hooks, lint-staged and the script run ts-only", () => {
  const jsons = local
    .filter((item) => item.lang === "json" && item.label === "package.json")
    .map((item) => JSON.parse(item.code));
  const pick = (key: string) => jsons.find((json) => key in json)?.[key];
  assert.ok(runs(pick("simple-git-hooks")["pre-commit"]));
  assert.equal(pick("lint-staged")["*.{js,jsx,mjs,cjs}"], "ts-only");
  assert.equal(pick("scripts")["check:ts-only"], "ts-only");
});

test("the VS Code task runs ts-only", () => {
  const { tasks } = JSON.parse(example(local, ".vscode/tasks.json").code) as {
    tasks: { command: string }[];
  };
  const [task] = tasks;
  assert.ok(runs(task?.command));
});

// Every `ts-only <arguments>` the documentation shows, run for real.
const INVOCATION = /(?:^|[\s"])ts-only((?:[ \t]+[^\s"#]+)*)/gm;

const documentedArguments = (): string[][] =>
  [
    "guide/getting-started",
    "guide/monorepos",
    "integrations/local",
    "integrations/ci",
    "reference/cli",
  ]
    .flatMap((page) => examples(page).filter(({ lang }) => lang !== "text"))
    .map(({ code }) => code)
    .flatMap((code) => [...code.matchAll(INVOCATION)])
    .map(([, args = ""]) => args.trim().split(/\s+/).filter(Boolean));

test("every documented command is accepted by the CLI", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-docs-"));
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  const run = (args: string[]) =>
    spawnSync("node", [cli, ...args], { cwd: dir, encoding: "utf8" });
  ["src/app.js", "apps/web/index.ts", "packages/ui/index.ts"].forEach(
    (file) => {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), "");
    },
  );
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });

  const unique = new Map(
    documentedArguments().map((args) => [args.join(" "), args]),
  );
  const invocations = [...unique.values()].filter(
    (args) => !args.includes("--init"),
  );
  assert.ok(
    invocations.some((args) => args.length === 2),
    "the pages show a command with several paths",
  );
  invocations.forEach((args) => {
    const { status, stderr } = run(args);
    assert.ok(
      status === 0 || status === 1,
      `ts-only ${args.join(" ")} exited with ${status}: ${stderr}`,
    );
  });

  // --init creates the file once, then refuses.
  assert.deepEqual([run(["--init"]).status, run(["--init"]).status], [0, 2]);
});
