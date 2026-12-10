import assert from "node:assert/strict";
import { test } from "node:test";
import { INTEGRATIONS, lastRun, type Results } from "../site/tools.ts";
import { e2eMatrix, e2eResults } from "./e2e.ts";

test("without labels, every integration runs, and the shared claims", () => {
  const ids = e2eMatrix().include.map(({ id }) => id);
  assert.deepEqual(ids, [...INTEGRATIONS.map(({ id }) => id), "shared"]);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
});

test("a pull request labelled integration:<id> runs only those", () => {
  const { include } = e2eMatrix(["dependencies", "integration:husky"]);
  const [{ versions: { husky = "" } } = { versions: {} }] = include;
  assert.deepEqual(include, [
    {
      id: "husky",
      name: "Husky",
      files: "e2e/hooks/husky.test.ts",
      setup: ["bun"],
      versions: { husky },
    },
  ]);
  assert.throws(() => e2eMatrix(["integration:nope"]), /No integration nope/);
});

test("the report records each job by the id in its name", () => {
  const matrix = e2eMatrix(["integration:husky", "integration:vscode"]);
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
    e2eMatrix([`integration:${id}`]).include.map((job) => job.versions);
  assert.deepEqual(versions("bitbucket"), [{ image: "node:24" }]);
  assert.deepEqual(versions("circleci"), [{ image: "cimg/node:lts" }]);
  assert.deepEqual(versions("gitlab"), [{ "gitlab-ci-local": "4.78.0", image: "node:24" }]);
});
