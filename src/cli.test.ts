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
  spawnSync(process.execPath, [cli, ...args], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, HOME: dir },
  });

/** A repository with one committed JavaScript file. */
const repo = (): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-cli-"));
  fs.writeFileSync(path.join(dir, "a.js"), "");
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  return dir;
};

/** Nothing changed in the folder: still only a.js, unstaged changes none. */
const untouched = (dir: string): void => {
  assert.deepEqual(
    fs.readdirSync(dir).filter((name) => name !== ".git"),
    ["a.js"],
  );
};

test("--help, anywhere, prints the help and runs nothing", () => {
  const dir = repo();
  [["--help"], ["-h"], ["--install-skill", "-h"], ["--init", "--help"]].forEach(
    (args) => {
      const { status, stdout } = run(dir, ...args);
      assert.equal(status, 0, args.join(" "));
      assert.match(stdout, /^Usage: ts-only/);
      ["--init", "--install-skill", "--version"].forEach((flag) =>
        assert.ok(stdout.includes(flag), `the help names ${flag}`),
      );
    },
  );
  untouched(dir);
});

test("passes in a repository with no files yet, saying it checked none", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-cli-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  const { status, stdout } = run(dir);
  assert.equal(status, 0);
  assert.equal(stdout.trim(), "✓ No JavaScript files found (0 passed)");
});

test("outside a repository it says what to do", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-cli-"));
  const { status, stderr } = run(dir);
  assert.equal(status, 2);
  assert.match(stderr, /^ts-only: this folder is not inside a git repository$/m);
  assert.match(stderr, /Run git init and git add \. first\./);
});

test("--version prints the package's version", () => {
  const { version } = JSON.parse(
    fs.readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8"),
  ) as { version: string };
  const { status, stdout } = run(repo(), "--version");
  assert.equal(status, 0);
  assert.equal(stdout.trim(), version);
});

test("an unknown flag fails, naming it, and runs nothing", () => {
  const dir = repo();
  const check = run(dir, "--verbose");
  assert.equal(check.status, 2);
  assert.match(check.stderr, /--verbose is not an option\. See ts-only --help/);
  const init = run(dir, "--init", "--dry-run");
  assert.equal(init.status, 2);
  assert.match(init.stderr, /--dry-run is not an option of --init/);
  untouched(dir);
});

test("two commands at once fail, and run nothing", () => {
  const dir = repo();
  const { status, stderr } = run(dir, "--init", "--install-skill");
  assert.equal(status, 2);
  assert.match(stderr, /--init and --install-skill are separate commands/);
  untouched(dir);
});

test("an option's value is not taken for a flag or a path", () => {
  const dir = repo();
  const { status, stderr } = run(dir, "--install-skill", "--dir", "agents");
  assert.equal(status, 0, stderr);
  assert.ok(fs.existsSync(path.join(dir, "agents", "ts-only", "SKILL.md")));
});
