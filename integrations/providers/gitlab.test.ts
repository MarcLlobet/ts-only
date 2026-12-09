// GitLab CI: the documented .gitlab-ci.yml, run by gitlab-ci-local with the
// Docker executor. (`gitlab-runner exec` was removed in GitLab Runner 16.)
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
    { ...files, ".gitlab-ci.yml": docsExample(".gitlab-ci.yml") },
    "git@gitlab.com:example/fixture.git",
  );

const job = (dir: string): Result =>
  run("gitlab-ci-local", ["--cwd", dir, "ts-only"]);

test("GitLab CI: a clean repository passes", { timeout }, () => {
  const { status, output } = job(repo(clean));
  assert.equal(status, 0, output);
  assert.match(output, /No JavaScript files found/);
});

test("GitLab CI: JavaScript fails the job", { timeout }, () => {
  const { status, output } = job(repo(dirty));
  assert.notEqual(status, 0, output);
  assert.match(output, /1 JavaScript file found/);
  assert.match(output, /src\/legacy\.js/);
});
