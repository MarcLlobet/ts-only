// GitHub Actions: the documented workflow, with `uses: MarcLlobet/ts-only@v2`
// pointed at this branch's own Action, run by nektos/act in Docker.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  clean,
  committedRepo,
  dirty,
  root,
  run,
  snippet,
  type Files,
  type Result,
} from "../lib.ts";

const WORKFLOW = ".github/workflows/ts-only.yml";
const timeout = 15 * 60 * 1000;

// The Action's own sources: `uses: ./` then runs the code of this branch.
const actionFiles: Files = Object.fromEntries(
  [
    "action.yml",
    "package.json",
    ...fs
      .readdirSync(path.join(root, "src"))
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
      .map((file) => `src/${file}`),
  ].map((file) => [file, fs.readFileSync(path.join(root, file), "utf8")]),
);

const act = (files: Files): Result =>
  run(
    "act",
    [
      "push",
      "-W",
      WORKFLOW,
      "-P",
      "ubuntu-latest=catthehacker/ubuntu:act-latest",
    ],
    {
      cwd: committedRepo(
        {
          ...files,
          ...actionFiles,
          [WORKFLOW]: snippet("integrations/ci", WORKFLOW).replace(
            "MarcLlobet/ts-only@v2",
            "./",
          ),
        },
        "https://github.com/example/fixture.git",
      ),
    },
  );

test("GitHub Actions: a clean repository passes", { timeout }, () => {
  const { status, output } = act(clean);
  assert.equal(status, 0, output);
  assert.match(output, /Job succeeded/);
});

test(
  "GitHub Actions: JavaScript fails the job with an annotation",
  { timeout },
  () => {
    const { status, output } = act(dirty);
    assert.notEqual(status, 0, output);
    assert.match(output, /Job failed/);
    assert.match(
      output,
      /::error file=src\/legacy\.js,title=JavaScript file::/,
    );
  },
);
