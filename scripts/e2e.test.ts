import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { INTEGRATIONS, lastRun, pinnedVersion, SHARED, type Results } from "../site/tools.ts";
import { e2eMatrix, e2eResults } from "./e2e.ts";

test("outside a pull request, every integration runs, and the shared claims", () => {
  const ids = e2eMatrix().include.map(({ id }) => id);
  assert.deepEqual(ids, [...INTEGRATIONS.map(({ id }) => id), "shared"]);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
});

const ids = (labels: string[], files: string[]): string[] =>
  e2eMatrix(labels, files).include.map(({ id }) => id);

test("a labelled update runs only that integration", () => {
  const { include } = e2eMatrix(
    ["dependencies", "integration:husky"],
    ["site/tools.ts"],
  );
  assert.deepEqual(include, [
    {
      id: "husky",
      name: "Husky",
      files: "e2e/hooks/husky.test.ts",
      setup: ["bun"],
      versions: { husky: pinnedVersion("husky") },
    },
  ]);
  assert.throws(
    () => e2eMatrix(["integration:nope"], []),
    /No integration nope/,
  );
});

test("a label doesn't hide what else the pull request changes", () => {
  assert.deepEqual(
    ids(["integration:husky"], ["site/tools.ts", "docs/snippets/gitlab/.gitlab-ci.yml"]),
    ["gitlab", "husky"],
  );
  assert.ok(ids(["integration:husky"], ["src/cli.ts"]).length > 1);
});

test("a change to one integration runs only that one", () => {
  const only: Record<string, string[]> = {
    "docs/snippets/lefthook/lefthook.yml": ["lefthook"],
    "docs/snippets/husky-bun/.husky/pre-commit": ["husky"],
    "docs/snippets/github-actions/.github/workflows/ts-only.yml": ["github"],
    "docs/snippets/workspaces-yarn/Terminal": ["workspaces"],
    "docs/snippets/monorepo-package/package.json": ["workspaces"],
    "e2e/hooks/pre-commit.test.ts": ["pre-commit"],
    "e2e/providers/gitlab.test.ts": ["gitlab"],
    "e2e/schemas/vscode-tasks.json": ["vscode", "shared"],
    "action.yml": ["github"],
    "src/action.ts": ["github"],
  };
  Object.entries(only).forEach(([file, expected]) =>
    assert.deepEqual(ids([], [file]), expected, file),
  );
});

test("ts-only itself, what all tests use, or an unknown file runs them all", () => {
  ["src/cli.ts", "e2e/lib.ts", "package.json", ".github/workflows/e2e.yml", "e2e/hooks/new.test.ts"].forEach(
    (file) => assert.equal(ids([], [file]).length, INTEGRATIONS.length + 1, file),
  );
});

test("text, the website and unit tests run none", () => {
  assert.deepEqual(
    ids([], ["docs/guide/introduction.md", "site/landing.css", "README.md", "src/cli.test.ts", "e2e/node/check.sh"]),
    [],
  );
});

test("every snippet belongs to one integration", () => {
  fs.readdirSync("docs/snippets").forEach((folder) =>
    assert.equal(ids([], [`docs/snippets/${folder}/x`]).length, 1, folder),
  );
});

test("every end-to-end test names an integration that lists its file", () => {
  const files = fs
    .readdirSync("e2e", { recursive: true, encoding: "utf8" })
    .map((file) => `e2e/${file.replaceAll("\\", "/")}`)
    .filter((file) => file.endsWith(".test.ts"));
  files.forEach((file) => {
    const code = fs.readFileSync(file, "utf8");
    const owners = [...INTEGRATIONS, SHARED]
      .filter(({ check }) => check.evidence.includes(file))
      .map(({ id }) => id);
    assert.ok(owners.length, `${file} belongs to no integration`);
    // `test("[id] …"`, or a name built from the ids of a list (`${name} …`).
    const names = [...code.matchAll(/\btest\(\s*["'`](.*)/g)].map(
      ([, name = ""]) => name,
    );
    names.forEach((name) => {
      const id = /^\[([\w-]+)\] /.exec(name)?.at(1);
      assert.ok(
        id ? owners.includes(id) : /^(\$\{name\}|\[\$\{\w+\}\]) /.test(name),
        `${file}: "${name}" has to start with the [id] of an integration that lists it`,
      );
    });
  });
});

test("the report records each job by the id in its name", () => {
  const matrix = e2eMatrix(["integration:husky", "integration:vscode"], []);
  const results = e2eResults(
    [
      { name: "Plan", conclusion: "success", html_url: "u0", completed_at: "t0" },
      { name: "Husky [husky]", conclusion: "failure", html_url: "u1", completed_at: "2026-12-10T10:00:00Z" },
    ],
    "run-url",
    matrix,
  );
  assert.deepEqual(Object.keys(results.integrations), ["husky"]);
  assert.equal(results.integrations.husky?.status, "failure");
  assert.equal(results.run, "run-url");
});

test("the pages show each integration's last run", () => {
  const results: Results = {
    run: "r",
    integrations: {
      husky: { status: "success", url: "https://x/1", finishedAt: "2026-12-10T10:00:00Z", versions: { husky: "9.1.7" } },
      vscode: { status: "cancelled", url: "https://x/2", finishedAt: "2026-12-09T10:00:00Z", versions: {} },
    },
  };
  assert.equal(lastRun("husky", results), "✅ Passed [2026-12-10](https://x/1) with husky 9.1.7");
  assert.equal(lastRun("vscode", results), "⚪ Cancelled [2026-12-09](https://x/2)");
  assert.equal(lastRun("lefthook", results), "Not run yet");
  assert.equal(lastRun("husky"), "Not run yet");
});

test("an image-based integration records the image its configuration names", () => {
  const versions = (id: string) =>
    e2eMatrix([`integration:${id}`], []).include.map((job) => job.versions);
  assert.deepEqual(versions("bitbucket"), [{ image: "node:24" }]);
  assert.deepEqual(versions("circleci"), [{ image: "cimg/node:lts" }]);
  assert.deepEqual(versions("gitlab"), [{ "gitlab-ci-local": "4.78.0", image: "node:24" }]);
});
