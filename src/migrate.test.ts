import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// A git hook exports GIT_DIR and friends, which would point the repos below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
const run = (dir: string, ...args: string[]) =>
  spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: "utf8" });
const git = (dir: string, ...args: string[]): string =>
  execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();

/** A repository with these files committed. */
const committed = (files: Record<string, string>): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-migrate-"));
  Object.entries(files).forEach(([file, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  });
  git(dir, "init", "-q");
  git(dir, "config", "user.name", "Test");
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "start");
  return dir;
};

/** What is staged: one `<status>\t<path>[\t<new path>]` line each, renames detected. */
const staged = (dir: string): string[] => [
  ...git(dir, "diff", "--cached", "--name-status", "-M")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.replace(/^R\d+/, "R")),
].sort();

test("--migrate renames each JavaScript file in place, staged as a rename", () => {
  const dir = committed({
    "a.js": "export const a = 1;\n",
    "src/b.jsx": "export const b = <b />;\n",
    "src/c.mjs": "export const c = 3;\n",
    "src/d.cjs": "module.exports = 4;\n",
    "keep.ts": "",
  });
  const result = run(dir, "--migrate");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Renamed 4 JavaScript files to TypeScript, staged as renames\.$/m);
  assert.doesNotMatch(result.stdout, /Kept|Skipped/);
  assert.deepEqual(staged(dir), [
    "R\ta.js\ta.ts",
    "R\tsrc/b.jsx\tsrc/b.tsx",
    "R\tsrc/c.mjs\tsrc/c.mts",
    "R\tsrc/d.cjs\tsrc/d.cts",
  ]);
  // Nothing committed, no branch made.
  assert.equal(git(dir, "rev-list", "--count", "HEAD"), "1");
  // (for-each-ref, because `git branch --format` needs git 2.13.)
  assert.equal(
    git(dir, "for-each-ref", "--format=%(refname:short)", "refs/heads"),
    git(dir, "symbolic-ref", "--short", "HEAD"),
  );
  assert.equal(run(dir).status, 0, "the check passes after it");
});

test("--migrate keeps the file's other changes where they were", () => {
  const dir = committed({ "a.js": "one\n" });
  const edited = ["one", "two", ""].join("\n");
  fs.writeFileSync(path.join(dir, "a.js"), edited);
  assert.equal(run(dir, "--migrate").status, 0);
  // The rename is staged; the edit is not, and is still in the file.
  assert.equal(git(dir, "show", ":a.ts"), "one");
  assert.equal(fs.readFileSync(path.join(dir, "a.ts"), "utf8"), edited);
});

test("--migrate renames a staged file that is not committed yet", () => {
  const dir = committed({ "a.ts": "" });
  fs.writeFileSync(path.join(dir, "new.js"), "");
  git(dir, "add", "new.js");
  const result = run(dir, "--migrate");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(staged(dir), ["A\tnew.ts"]);
});

test("--migrate lists what it kept and skipped, not what it renamed", () => {
  const dir = committed({ "a.js": "", "taken.js": "", "taken.ts": "", "gone.js": "" });
  fs.rmSync(path.join(dir, "gone.js"));
  const result = run(dir, "--migrate");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Renamed 1 JavaScript file to TypeScript/m);
  assert.match(result.stdout, /^Kept 1 JavaScript file as JavaScript.*\n {2}taken\.js$/m);
  assert.match(result.stdout, /^Skipped 1 JavaScript file that git tracks.*\n {2}gone\.js$/m);
  assert.doesNotMatch(result.stdout, /^ {2}a\.js$/m);
});

test("--migrate removes the renamed files' .tsonlyignore lines, and only those", () => {
  const dir = committed({
    "a.js": "",
    "kept.js": "",
    "kept.ts": "",
    ".tsonlyignore": ["# legacy", "/a.js", "/kept.js", "/stale.js", ""].join("\n"),
    "lib/old.js": "",
    "lib/.tsonlyignore": "/old.js\n",
  });
  const result = run(dir, "--migrate");
  assert.equal(result.status, 0, result.stderr);
  // /stale.js was unused before: the check reports it; migrate leaves it to you.
  assert.equal(
    fs.readFileSync(path.join(dir, ".tsonlyignore"), "utf8"),
    ["# legacy", "/kept.js", "/stale.js", ""].join("\n"),
  );
  // A file with no pattern left is deleted.
  assert.ok(!fs.existsSync(path.join(dir, "lib/.tsonlyignore")));
  assert.match(result.stdout, /^Removed the renamed files' lines from:\n {2}\.tsonlyignore\n {2}lib\/\.tsonlyignore$/m);
});

test("--migrate takes paths, from the folder it runs in", () => {
  const dir = committed({
    "a.js": "",
    "web/b.js": "",
    "web/c.js": "",
    "web/.tsonlyignore": ["/b.js", "/c.js", ""].join("\n"),
  });
  const result = run(path.join(dir, "web"), "--migrate", "b.js");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(staged(dir), ["R\tweb/b.js\tweb/b.ts"]);
  // The renamed file's line goes, even though the path given was the file itself.
  assert.equal(fs.readFileSync(path.join(dir, "web/.tsonlyignore"), "utf8"), "/c.js\n");
});

test("--migrate with no JavaScript says so and changes nothing", () => {
  const dir = committed({ "a.ts": "" });
  const result = run(dir, "--migrate");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No JavaScript files to migrate/);
  assert.deepEqual(staged(dir), []);
});
