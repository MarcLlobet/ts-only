import assert from "node:assert/strict";
import os from "node:os";
import { test } from "node:test";
import { currentFolder, inGitHook, painter } from "./terminal.ts";

const terminal = { isTTY: true, hasColors: () => true };
const pipe = { isTTY: false, hasColors: () => false };
const RED = "\u001b[31mx\u001b[0m";

test("colours go to a terminal, unless NO_COLOR, and to a pipe only if forced", () => {
  assert.equal(painter(terminal, {})("red", "x"), RED);
  assert.equal(painter(terminal, { NO_COLOR: "1" })("red", "x"), "x");
  assert.equal(painter(terminal, { FORCE_COLOR: "0" })("red", "x"), "x");
  assert.equal(painter(pipe, {})("red", "x"), "x");
  assert.equal(painter(pipe, { FORCE_COLOR: "1" })("red", "x"), RED);
});

test("labels get a background with room around the text", () => {
  assert.equal(
    painter(terminal, {})("pass", "PASS"),
    "\u001b[30;42m PASS \u001b[0m",
  );
});

test("knows when git runs it as a hook", () => {
  assert.equal(inGitHook({}), false);
  assert.equal(inGitHook({ GIT_INDEX_FILE: ".git/index" }), true);
  assert.equal(inGitHook({ GIT_EXEC_PATH: "/usr/lib/git-core" }), true);
});

test("shows the current folder, whole when it is not in the home folder", () => {
  const folder = currentFolder();
  assert.ok(
    folder.startsWith("~") ? process.cwd().startsWith(os.homedir()) : folder === process.cwd(),
  );
});
