// GitLab CI: the documented .gitlab-ci.yml, run by gitlab-ci-local with the
// Docker executor. (`gitlab-runner exec` was removed in GitLab Runner 16.)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clean,
  committedRepo,
  dirty,
  installPacked,
  run,
  snippet,
  type Files,
  type Result,
} from "../lib.ts";

const timeout = 15 * 60 * 1000;

const job = (files: Files): Result => {
  const dir = installPacked(
    committedRepo(
      {
        ...files,
        ".gitlab-ci.yml": snippet("gitlab"),
      },
      "git@gitlab.com:example/fixture.git",
    ),
  );
  // The job only gets the files git doesn't ignore. npx also looks for a package in
  // the folders above, so this branch's is mounted at the root of the container.
  return run(
    "gitlab-ci-local",
    ["--volume", `${dir}/node_modules:/node_modules:ro`, "ts-only"],
    { cwd: dir },
  );
};

test("[gitlab] a clean repository passes", { timeout }, () => {
  const { status, output } = job(clean);
  assert.equal(status, 0, output);
  assert.match(output, /No JavaScript files found/);
});

test("[gitlab] JavaScript fails the job", { timeout }, () => {
  const { status, output } = job(dirty);
  assert.notEqual(status, 0, output);
  assert.match(output, /1 JavaScript file found/);
  assert.match(output, /src\/legacy\.js/);
});
