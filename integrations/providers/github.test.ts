// GitHub Actions: the documented workflows, run by nektos/act in Docker.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  actionFiles,
  clean,
  dirty,
  docsExample,
  docsFragment,
  makeRepo,
  run,
  type Files,
  type Result,
} from "./lib.ts";

const WORKFLOW = ".github/workflows/ts-only.yml";
const REMOTE = "https://github.com/example/fixture.git";
const timeout = 15 * 60 * 1000;

const act = (repo: string): Result =>
  run(
    "act",
    [
      "push",
      "-W",
      WORKFLOW,
      "-P",
      "ubuntu-latest=catthehacker/ubuntu:act-latest",
    ],
    { cwd: repo },
  );

const variants: Record<
  string,
  { workflow: () => string; annotated: boolean; extra?: () => Files }
> = {
  "the Action as documented (MarcLlobet/ts-only@v2)": {
    workflow: () => docsExample(WORKFLOW),
    annotated: true,
  },
  "the Action built from this branch (uses: ./)": {
    workflow: () =>
      docsExample(WORKFLOW).replace("MarcLlobet/ts-only@v2", "./"),
    annotated: true,
    extra: actionFiles,
  },
  "the command line tool as documented (npx ts-only)": {
    // The documented block is a `jobs:` fragment; it needs a name and a trigger.
    workflow: () =>
      [
        "name: cli",
        "on: push",
        docsFragment(["setup-node", "npx ts-only"]),
      ].join("\n"),
    annotated: false,
  },
};

Object.entries(variants).forEach(([name, { workflow, annotated, extra }]) => {
  const repo = (files: Files): string =>
    makeRepo({ ...files, ...extra?.(), [WORKFLOW]: workflow() }, REMOTE);

  test(
    `GitHub Actions, ${name}: a clean repository passes`,
    { timeout },
    () => {
      const { status, output } = act(repo(clean));
      assert.equal(status, 0, output);
      assert.match(output, /Job succeeded/);
    },
  );

  test(`GitHub Actions, ${name}: JavaScript fails the job`, { timeout }, () => {
    const { status, output } = act(repo(dirty));
    assert.notEqual(status, 0, output);
    assert.match(output, /Job failed/);
    assert.match(output, /src\/legacy\.js/);
    if (annotated) {
      assert.match(
        output,
        /::error file=src\/legacy\.js,title=JavaScript file::/,
      );
    }
  });
});
