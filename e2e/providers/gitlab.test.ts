// GitLab CI: the documented .gitlab-ci.yml, run by gitlab-ci-local with the
// Docker executor. (`gitlab-runner exec` was removed in GitLab Runner 16.)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clean,
  committedRepo,
  dirty,
  run,
  snippet,
  type Files,
  type Result,
} from "../lib.ts";

const timeout = 15 * 60 * 1000;

const job = (files: Files): Result =>
  run("gitlab-ci-local", ["ts-only"], {
    cwd: committedRepo(
      {
        ...files,
        ".gitlab-ci.yml": snippet("integrations/ci", ".gitlab-ci.yml"),
      },
      "git@gitlab.com:example/fixture.git",
    ),
  });

test("GitLab CI: a clean repository passes", { timeout }, () => {
  const { status, output } = job(clean);
  assert.equal(status, 0, output);
  assert.match(output, /No JavaScript files found/);
});

test("GitLab CI: JavaScript fails the job", { timeout }, () => {
  const { status, output } = job(dirty);
  assert.notEqual(status, 0, output);
  assert.match(output, /1 JavaScript file found/);
  assert.match(output, /src\/legacy\.js/);
});
