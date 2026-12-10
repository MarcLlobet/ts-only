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

/** A repository with one commit, in a folder of its own so its worktree lands next to it. */
const committed = (files: Record<string, string>): string => {
  const dir = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-migrate-")),
    "app",
  );
  Object.entries(files).forEach(([file, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  });
  git(dir, "init", "-q");
  // `git init -b` needs git 2.28, and these tests run on older ones too.
  git(dir, "symbolic-ref", "HEAD", "refs/heads/main");
  git(dir, "config", "user.name", "Test");
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "start");
  return dir;
};

test("migrate renames the JavaScript on a new branch, in its own folder", () => {
  const dir = committed({
    "a.js": "export const a = 1;\n",
    "src/b.jsx": "",
    "src/c.mjs": "",
    "src/d.cjs": "",
    "taken.js": "",
    "taken.ts": "",
    "keep.ts": "",
    ".tsonlyignore": ["# legacy", "/src/b.jsx", "/taken.js", "/src/c.mjs", ""].join("\n"),
    "lib/.tsonlyignore": "/old.js\n",
    "lib/old.js": "",
  });
  const result = run(dir, "migrate");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Renamed 5 JavaScript files to TypeScript on the branch main-ts-only/);
  assert.match(result.stdout, /taken\.js/);
  assert.match(result.stdout, /\.\.[\\/]app-main-ts-only\b/);

  // The user's folder and branch are untouched.
  assert.ok(fs.existsSync(path.join(dir, "a.js")));
  assert.equal(git(dir, "status", "--porcelain"), "");
  assert.notEqual(git(dir, "symbolic-ref", "--short", "HEAD"), "main-ts-only");

  const worktree = path.join(path.dirname(dir), "app-main-ts-only");
  assert.deepEqual([...git(worktree, "ls-files").split("\n")].sort(), [
    ".tsonlyignore",
    "a.ts",
    "keep.ts",
    "lib/old.ts",
    "src/b.tsx",
    "src/c.mts",
    "src/d.cts",
    "taken.js",
    "taken.ts",
  ]);
  // What was committed: a checkout can change line endings (core.autocrlf on Windows).
  assert.equal(git(worktree, "show", "HEAD:a.ts"), "export const a = 1;");
  // Its lines are gone; a file with no pattern left is deleted.
  assert.equal(git(worktree, "show", "HEAD:.tsonlyignore"), "# legacy\n/taken.js");
  assert.equal(git(worktree, "status", "--porcelain"), "");
  assert.match(git(worktree, "log", "-1", "--format=%s"), /rename 5 JavaScript files/);
  assert.match(git(dir, "diff", "--name-status", "-M", "HEAD...main-ts-only"), /R100\ta\.js\ta\.ts/);

  // Running it again does not overwrite the branch.
  const again = run(dir, "migrate");
  assert.equal(again.status, 2);
  assert.match(again.stderr, /main-ts-only already exists/);
});

test("migrate takes paths, a branch and a folder", () => {
  const dir = committed({ "a.js": "", "web/b.js": "" });
  const other = path.join(path.dirname(dir), "elsewhere");
  const result = run(dir, "migrate", "web", "--branch", "to-ts", "--dir", other);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual([...git(other, "ls-files").split("\n")].sort(), ["a.js", "web/b.ts"]);
  assert.equal(git(other, "symbolic-ref", "--short", "HEAD"), "to-ts");
});

test("migrate creates nothing when there is no JavaScript", () => {
  const dir = committed({ "a.ts": "" });
  const result = run(dir, "migrate");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No JavaScript files to migrate/);
  assert.equal(git(dir, "branch", "--list", "main-ts-only"), "");
});

test("help lists every command, and a folder named like one is still checked", () => {
  const dir = committed({ "migrate/x.js": "" });
  ["help", "--help", "-h"].forEach((flag) => {
    const { status, stdout } = run(dir, flag);
    assert.equal(status, 0);
    ["check", "ignore", "migrate", "skill", "help"].forEach((command) =>
      assert.match(stdout, new RegExp(`ts-only \\[?${command}\\b`)),
    );
  });
  assert.equal(run(dir, "./migrate").status, 1);
  assert.equal(run(dir, "check", "migrate").status, 1);
});

test("the branch is named after the current one, or the commit without one", () => {
  const dir = committed({ "a.js": "" });
  git(dir, "checkout", "-q", "-b", "feature/login");
  assert.equal(run(dir, "migrate").status, 0);
  assert.ok(git(dir, "rev-parse", "--verify", "refs/heads/feature/login-ts-only"));
  assert.ok(fs.existsSync(path.join(path.dirname(dir), "app-feature-login-ts-only")));

  git(dir, "checkout", "-q", "--detach");
  const sha = git(dir, "rev-parse", "--short", "HEAD");
  const detached = run(dir, "migrate");
  assert.equal(detached.status, 0, detached.stderr);
  assert.match(detached.stdout, new RegExp(`branch ${sha}-ts-only`));
});

test("migrate works from a subfolder", () => {
  const dir = committed({
    "web/a.js": "",
    "web/.tsonlyignore": "/a.js\n",
    "root.js": "",
  });
  const result = run(path.join(dir, "web"), "migrate");
  assert.equal(result.status, 0, result.stderr);
  const worktree = path.join(path.dirname(dir), "app-main-ts-only");
  assert.deepEqual([...git(worktree, "ls-files").split("\n")].sort(), ["root.js", "web/a.ts"]);
  assert.equal(git(worktree, "status", "--porcelain"), "");
});
