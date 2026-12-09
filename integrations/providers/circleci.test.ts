// CircleCI: the documented config, run by `circleci local execute` (jobs only:
// local execute does not run workflows).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clean,
  dirty,
  docsExample,
  makeRepo,
  run,
  type Files,
  type Result,
} from "./lib.ts";

const timeout = 15 * 60 * 1000;

const repo = (files: Files): string =>
  makeRepo(
    { ...files, ".circleci/config.yml": docsExample(".circleci/config.yml") },
    "git@github.com:example/fixture.git",
  );

const job = (dir: string): Result =>
  run("circleci", ["local", "execute", "--job", "ts-only"], { cwd: dir });

test("CircleCI: a clean repository passes", { timeout }, () => {
  const { status, output } = job(repo(clean));
  assert.equal(status, 0, output);
  assert.match(output, /No JavaScript files found/);
});

test("CircleCI: JavaScript fails the job", { timeout }, () => {
  const { status, output } = job(repo(dirty));
  assert.notEqual(status, 0, output);
  assert.match(output, /1 JavaScript file found/);
  assert.match(output, /src\/legacy\.js/);
});
