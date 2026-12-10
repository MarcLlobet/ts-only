// One test per tool the documentation shows. Each snippet is parsed and checked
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
import { fences } from "./docs-build.ts";
import { expandIncludes } from "./includes.ts";
import { readSnippet, snippet } from "./snippets.ts";
import { compatibilityTable, TOOLS } from "./tools.ts";

// A git hook exports GIT_DIR and friends, which would point the repo below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

// The Markdown of a page, with its snippets in place, as the site renders it.
const page = (name: string): string =>
  expandIncludes(fs.readFileSync(`docs/${name}.md`, "utf8"), {
    snippet: readSnippet,
    table: compatibilityTable,
  });

type Step = { uses?: string; run?: string; script?: string };

const yamlOf = <T>(id: string): T => parseYaml(snippet(id)) as T;
const jsonOf = <T>(id: string): T => JSON.parse(snippet(id)) as T;

const runs = (command: unknown): boolean =>
  typeof command === "string" && /\bnpx ts-only\b/.test(command);

const CI_PROVIDERS: Record<string, () => void> = {
  github: () => {
    const { on, jobs } = yamlOf<{
      on: Record<string, unknown>;
      jobs: Record<string, { steps: Step[] }>;
    }>("github-actions");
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
  gitlab: () => {
    const jobs = Object.values(
      yamlOf<Record<string, { script?: string[] }>>("gitlab"),
    );
    assert.ok(jobs.some((job) => job.script?.some(runs)));
  },
  circleci: () => {
    const { jobs, workflows } = yamlOf<{
      jobs: Record<string, { steps: (string | Step)[] }>;
      workflows: Record<string, { jobs: string[] }>;
    }>("circleci");
    const { steps } = jobs["ts-only"] as { steps: (string | Step)[] };
    const checkout = steps.indexOf("checkout");
    const run = steps.findIndex(
      (step) => typeof step === "object" && runs(step.run),
    );
    assert.ok(checkout >= 0 && run > checkout, "check out, then run ts-only");
    assert.deepEqual(workflows["checks"]?.jobs, ["ts-only"]);
  },
  bitbucket: () => {
    const { pipelines } = yamlOf<{
      pipelines: { default: { step: { script: string[] } }[] };
    }>("bitbucket");
    const [entry] = pipelines.default;
    assert.ok(entry?.step.script.some(runs));
  },
  azure: () => {
    const config = yamlOf<{ steps: Step[]; trigger: unknown; pr: unknown }>(
      "azure",
    );
    assert.ok(config.steps.some((step) => runs(step.script)));
    assert.ok(config.trigger && config.pr);
  },
  jenkins: () => {
    const code = snippet("jenkins");
    assert.match(code, /^pipeline \{/);
    assert.match(code, /sh 'npx ts-only'/);
  },
};

test("every CI provider with a snippet has a test, and the other way round", () => {
  const providers = TOOLS.filter(
    ({ group, snippet: folder }) => group === "CI" && folder,
  ).map(({ id }) => id);
  assert.deepEqual([...providers].sort(), Object.keys(CI_PROVIDERS).sort());
});

Object.entries(CI_PROVIDERS).forEach(([id, check]) =>
  test(`${id}: the snippet runs ts-only`, check),
);

test("lefthook runs ts-only on pre-commit", () => {
  const config = yamlOf<{
    "pre-commit": { commands: Record<string, { run: string }> };
  }>("lefthook");
  assert.ok(runs(config["pre-commit"].commands["ts-only"]?.run));
});

test("pre-commit runs ts-only on the whole repository", () => {
  const { repos } = yamlOf<{
    repos: {
      hooks: { entry: string; pass_filenames: boolean; language: string }[];
    }[];
  }>("pre-commit");
  const [repo] = repos;
  const [hook] = repo?.hooks ?? [];
  assert.ok(runs(hook?.entry));
  assert.equal(hook?.pass_filenames, false);
  assert.equal(hook?.language, "system");
});

test("simple-git-hooks, lint-staged and the script run ts-only", () => {
  assert.ok(
    runs(
      jsonOf<{ "simple-git-hooks": Record<string, string> }>(
        "simple-git-hooks",
      )["simple-git-hooks"]["pre-commit"],
    ),
  );
  assert.equal(
    jsonOf<{ "lint-staged": Record<string, string> }>("lint-staged")[
      "lint-staged"
    ]["*.{js,jsx,mjs,cjs}"],
    "ts-only",
  );
  assert.equal(
    jsonOf<{ scripts: Record<string, string> }>("scripts").scripts[
      "check:ts-only"
    ],
    "ts-only",
  );
});

test("every Husky hook runs ts-only", () => {
  ["npm", "pnpm", "yarn", "bun"].forEach((manager) =>
    assert.match(
      snippet(`husky-${manager}`),
      /\bts-only\n$/,
      `${manager}: the hook calls ts-only`,
    ),
  );
});

test("the VS Code task runs ts-only", () => {
  const { tasks } = jsonOf<{ tasks: { command: string }[] }>("vscode");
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
    .map(page)
    .flatMap((markdown) =>
      fences(markdown).filter(({ lang }) => lang !== "text"),
    )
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
  // A repository with a commit and an author, like a user's: `ts-only migrate`
  // starts from the last commit and commits its renames.
  [
    ["init", "-q"],
    ["config", "user.name", "Docs"],
    ["config", "user.email", "docs@example.com"],
    ["add", "-A"],
    ["commit", "-q", "-m", "start"],
  ].forEach((args) => execFileSync("git", args, { cwd: dir }));

  const unique = new Map(
    documentedArguments().map((args) => [args.join(" "), args]),
  );
  const invocations = [...unique.values()].filter(
    (args) => !args.includes("ignore"),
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

  // ignore creates the file once, then refuses.
  assert.deepEqual([run(["ignore"]).status, run(["ignore"]).status], [0, 2]);
});
