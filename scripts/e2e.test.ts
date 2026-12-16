import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { INTEGRATIONS, lastRun, type Results } from "../site/tools.ts";
import { readSnippet, snippetIds } from "../site/snippets.ts";
import { versionsIn } from "../e2e/lib/versions.ts";
import { e2eMatrix, e2eResults, imagesIn } from "./e2e.ts";

test("outside a pull request, every integration runs, and the shared claims", () => {
  const ids = e2eMatrix().include.map(({ id }) => id);
  assert.deepEqual(ids, [...INTEGRATIONS.map(({ id }) => id), "shared"]);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
});

const ids = (...files: string[]): string[] =>
  e2eMatrix(files).include.map(({ id }) => id);

test("a pull request runs the integrations whose folders it changes", () => {
  assert.deepEqual(ids("e2e/lefthook/lefthook.test.ts"), ["lefthook"]);
  assert.deepEqual(ids("e2e/pre-commit/versions.json"), ["pre-commit"]);
  assert.deepEqual(ids("docs/snippets/husky-bun/.husky/pre-commit"), ["husky"]);
  assert.deepEqual(
    ids("docs/snippets/gitlab/.gitlab-ci.yml", "e2e/azure/schema.json"),
    ["gitlab", "azure"],
  );
});

test("what every test uses runs them all", () => {
  ["e2e/lib/hooks.ts", "e2e/run.sh", ".github/workflows/e2e.yml"].forEach(
    (file) => assert.equal(ids(file).length, INTEGRATIONS.length + 1, file),
  );
});

test("the command, the documentation and the website run none", () => {
  assert.deepEqual(
    ids("src/cli.ts", "docs/guide/ignoring.md", "site/landing.css", "e2e/node/check.sh", "package.json"),
    [],
  );
});

test("every snippet belongs to one integration, by the name of its folder", () => {
  fs.readdirSync("docs/snippets").forEach((folder) =>
    assert.equal(ids(`docs/snippets/${folder}/x`).length, 1, folder),
  );
});

test("the report records each job by the id in its name", () => {
  const matrix = e2eMatrix(["e2e/husky/x", "e2e/vscode/x"]);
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
    e2eMatrix([`e2e/${id}/x`]).include.map((job) => job.versions);
  assert.deepEqual(versions("bitbucket"), [{ image: "node:24" }]);
  assert.deepEqual(versions("circleci"), [{ image: "cimg/node:lts" }]);
  assert.deepEqual(versions("gitlab"), [{ "gitlab-ci-local": "4.78.0", image: "node:24" }]);
});

// ---- renovate.json, which keeps those versions up to date -----------------

type Manager = { matchStrings: string[] };
const { customManagers } = JSON.parse(
  fs.readFileSync("renovate.json", "utf8"),
) as { customManagers: [Manager, Manager] };
const [versionsManager, imagesManager] = customManagers;

/** What Renovate reads with its patterns: JavaScript's named groups work the same. */
const found = ({ matchStrings }: Manager, text: string): string[] =>
  matchStrings.flatMap((pattern) =>
    [...text.matchAll(new RegExp(pattern, "g"))].map(
      ({ groups: { depName, currentValue } = {} }) => `${depName}:${currentValue}`,
    ),
  );

test("Renovate reads every version the tests install", () => {
  INTEGRATIONS.filter(({ id }) => versionsIn(id).length).forEach(({ id }) =>
    assert.deepEqual(
      found(versionsManager, fs.readFileSync(`e2e/${id}/versions.json`, "utf8")),
      versionsIn(id).map(({ name, version }) => `${name}:${version}`),
    ),
  );
});

test("Renovate reads the image of every snippet that names one", () => {
  const codes = snippetIds().map((id) => readSnippet(id).code);
  const images = codes.flatMap(imagesIn);
  assert.ok(images.length);
  assert.deepEqual(codes.flatMap((code) => found(imagesManager, code)), images);
});

test("a tool that several integrations install has one version", () => {
  const versions = INTEGRATIONS.flatMap(({ id }) => versionsIn(id));
  versions.forEach(({ name, version }) =>
    assert.ok(
      versions.every((other) => other.name !== name || other.version === version),
      `${name} has two versions`,
    ),
  );
});
