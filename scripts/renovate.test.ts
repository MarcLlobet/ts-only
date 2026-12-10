import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { INTEGRATIONS, TOOLS } from "../site/tools.ts";
import { readSnippet } from "../site/snippets.ts";
import { RENOVATE_FILE, renovateConfig, renovateJson } from "./renovate.ts";

type Manager = { managerFilePatterns: string[]; matchStrings: string[] };
type Rule = { matchFileNames: string[]; matchDepNames?: string[]; addLabels: string[] };
const { customManagers, packageRules } = renovateConfig() as {
  customManagers: [Manager, Manager];
  packageRules: Rule[];
};
const [pinsManager, imagesManager] = customManagers;

/** What Renovate reads with these patterns: JavaScript's named groups work the same. */
const found = (patterns: string[], text: string) =>
  patterns.flatMap((pattern) =>
    [...text.matchAll(new RegExp(pattern, "g"))].map(({ groups = {} }) => groups),
  );

test("renovate.json is what site/tools.ts generates", () => {
  assert.equal(
    fs.readFileSync(RENOVATE_FILE, "utf8"),
    renovateJson(),
    "run `pnpm run renovate:update`",
  );
});

test("Renovate reads every pinned version in site/tools.ts, and only those", () => {
  const pins = INTEGRATIONS.flatMap(({ check }) => check.pins ?? []);
  const read = found(pinsManager.matchStrings, fs.readFileSync("site/tools.ts", "utf8"));
  assert.deepEqual(
    [...read.map(({ datasource, depName, currentValue }) => `${datasource} ${depName} ${currentValue}`)].sort(),
    [...pins.map(({ datasource, name, version }) => `${datasource} ${name} ${version}`)].sort(),
  );
});

test("a package pinned for several integrations has one version", () => {
  const pins = INTEGRATIONS.flatMap(({ check }) => check.pins ?? []);
  pins.forEach(({ name, version }) =>
    assert.ok(
      pins.every((other) => other.name !== name || other.version === version),
      `${name} is pinned at two versions`,
    ),
  );
});

test("Renovate reads the image of every documented configuration that names one", () => {
  const images = Object.fromEntries(
    TOOLS.flatMap(({ id, snippet }) => {
      if (!snippet) return [];
      const [image] = found(imagesManager.matchStrings, readSnippet(snippet).code);
      return image ? [[id, `${image.depName}:${image.currentValue}`]] : [];
    }),
  );
  assert.deepEqual(images, {
    gitlab: "node:24",
    circleci: "cimg/node:lts",
    bitbucket: "node:24",
    jenkins: "node:24",
  });
});

test("every update is labelled with each integration it touches", () => {
  const labels = (file: string, dep?: string) => [
    ...packageRules
      .filter(
        ({ matchFileNames, matchDepNames }) =>
          matchFileNames.some((pattern) =>
            pattern.endsWith("/**") ? file.startsWith(pattern.slice(0, -2)) : file === pattern,
          ) &&
          (!matchDepNames || (dep !== undefined && matchDepNames.includes(dep))),
      )
      .flatMap(({ addLabels }) => addLabels),
  ].sort();
  assert.deepEqual(labels("site/tools.ts", "husky"), ["integration:husky", "integration:lint-staged"]);
  assert.deepEqual(labels("site/tools.ts", "pre-commit"), ["integration:pre-commit"]);
  assert.deepEqual(labels("docs/snippets/bitbucket/bitbucket-pipelines.yml"), ["integration:bitbucket"]);
});
