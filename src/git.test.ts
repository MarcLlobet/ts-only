import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  COMMAND_NEEDS,
  formFor,
  GIT_COMMANDS,
  gitProblem,
  gitVersion,
  minimumGit,
  parseGitVersion,
  type GitForm,
  type GitOperation,
  type GitVersion,
} from "./git.ts";

// A git hook exports GIT_DIR and friends, which would point the repos below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

const git = (cwd: string, ...args: string[]): string =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

/** What a form prints, or nothing if it fails, as callers read it. */
const run = (cwd: string, args: readonly string[], input?: string): string => {
  const { stdout, status } = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    input,
  });
  return status === 0 ? stdout.trim() : "";
};

const repo = (): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-git-"));
  git(dir, "init", "-q");
  git(dir, "symbolic-ref", "HEAD", "refs/heads/main");
  git(dir, "config", "user.name", "Test");
  git(dir, "config", "user.email", "test@example.com");
  fs.mkdirSync(path.join(dir, "src"));
  ["a.js", "src/b.js", "gone.js"].forEach((file) =>
    fs.writeFileSync(path.join(dir, file), ""),
  );
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "start");
  return dir;
};

const atLeast = ([major, minor]: GitVersion, [a, b]: GitVersion) =>
  major > a || (major === a && minor >= b);

/** The forms of `operation` that the installed git has: on a recent one, all of them. */
const formsHere = (operation: GitOperation): readonly GitForm[] =>
  (GIT_COMMANDS[operation] as readonly GitForm[]).filter(({ since }) =>
    atLeast(gitVersion(), since),
  );

test("reads git's version from what `git --version` prints", () => {
  assert.deepEqual(
    parseGitVersion("git version 2.39.5 (Apple Git-154)"),
    [2, 39],
  );
  assert.deepEqual(parseGitVersion("git version 2.47.1.windows.2"), [2, 47]);
  assert.deepEqual(parseGitVersion("git version 1.8.5"), [1, 8]);
  // Read once: the same answer every time, without asking git again.
  assert.equal(gitVersion(), gitVersion());
});

test("picks the newest form the git version has", () => {
  assert.deepEqual(formFor("currentBranch", [2, 22]), [
    "branch",
    "--show-current",
  ]);
  assert.deepEqual(formFor("currentBranch", [3, 0]), [
    "branch",
    "--show-current",
  ]);
  const [older] = formFor("currentBranch", [2, 21]);
  assert.equal(older, "symbolic-ref");
  assert.deepEqual(formFor("worktreeAdd", [2, 5]), ["worktree", "add"]);
  assert.throws(
    () => formFor("worktreeAdd", [2, 4]),
    /needs git 2\.5 or later, and this is git 2\.4/,
  );
});

test("lists every operation's forms newest first", () => {
  Object.entries(GIT_COMMANDS).forEach(([operation, forms]) => {
    const versions = (forms as readonly GitForm[]).map(({ since }) => since);
    const sorted = [...versions].sort(([a, b], [c, d]) => c - a || d - b);
    assert.deepEqual(versions, sorted, operation);
  });
});

// The forms of an operation must be interchangeable. The old ones still exist in
// new git, so on a recent git every form is run and compared.

test("every form of currentBranch prints the branch, and nothing when detached", () => {
  const dir = repo();
  formsHere("currentBranch").forEach(({ args }) =>
    assert.equal(run(dir, args), "main", args.join(" ")),
  );
  git(dir, "checkout", "-q", "--detach");
  formsHere("currentBranch").forEach(({ args }) =>
    assert.equal(run(dir, args), "", args.join(" ")),
  );
});

test("every form of gitDir names the same folder once resolved", () => {
  const dir = repo();
  const sub = path.join(dir, "src");
  formsHere("gitDir").forEach(({ args }) =>
    assert.equal(
      // .native: on Windows, also expand 8.3 short names like RUNNER~1.
      fs.realpathSync.native(path.resolve(sub, run(sub, args))),
      fs.realpathSync.native(path.join(dir, ".git")),
      args.join(" "),
    ),
  );
});

test("every form of stagePaths stages the same renames and deletions", () => {
  const staged = formsHere("stagePaths").map(({ args }) => {
    const dir = repo();
    fs.renameSync(path.join(dir, "src/b.js"), path.join(dir, "src/b.ts"));
    fs.rmSync(path.join(dir, "gone.js"));
    // Ignored, but listed: it is staged anyway.
    fs.writeFileSync(path.join(dir, ".gitignore"), "*.log\n");
    fs.writeFileSync(path.join(dir, "kept.log"), "");
    // Changed but not listed: left alone.
    fs.writeFileSync(path.join(dir, "a.js"), "changed");
    const paths = ["src/b.js", "src/b.ts", "gone.js", "kept.log"];
    run(dir, args, `${paths.join("\0")}\0`);
    return git(dir, "diff", "--cached", "--name-status", "--no-renames");
  });
  const [first = "", ...others] = staged;
  others.forEach((status) =>
    assert.equal(status, first, "every form stages the same"),
  );
  assert.deepEqual([...first.split("\n")].sort(), [
    "A\tkept.log",
    "A\tsrc/b.ts",
    "D\tgone.js",
    "D\tsrc/b.js",
  ]);
});

test("every form of worktreeAdd checks out the new branch in the folder", () => {
  formsHere("worktreeAdd").forEach(({ args }) => {
    const dir = repo();
    const folder = `${dir}-tree`;
    run(dir, [...args, "-b", "copy", folder, "HEAD"]);
    assert.equal(
      git(folder, "symbolic-ref", "--short", "HEAD"),
      "copy",
      args.join(" "),
    );
    assert.ok(fs.existsSync(path.join(folder, "a.js")));
  });
});

// ---- what each command needs -------------------------------------------------

/** Each command and the module that runs it. */
const MODULES = {
  check: "ts-only.ts",
  ignore: "ignore.ts",
  migrate: "migrate.ts",
  skill: "skill.ts",
} as const satisfies Record<keyof typeof COMMAND_NEEDS, string>;

const SRC = path.dirname(fileURLToPath(import.meta.url));

/**
 * The git operations a module asks for, with the modules it imports: what its
 * COMMAND_NEEDS has to list. Only static imports count, as the CLI's lazy imports
 * are other commands.
 */
const operationsUsed = (
  file: string,
  seen: readonly string[] = [],
): string[] => {
  if (seen.includes(file)) return [];
  const source = fs.readFileSync(path.join(SRC, file), "utf8");
  const own = [...source.matchAll(/gitArgs\("(\w+)"\)/g)].map(
    ([, name = ""]) => name,
  );
  const imported = [
    ...source.matchAll(/^import[^;]*? from "\.\/([\w-]+\.ts)";/gms),
  ]
    .map(([, name = ""]) => name)
    .flatMap((name) => operationsUsed(name, [...seen, file]));
  return [...new Set([...own, ...imported])];
};

test("COMMAND_NEEDS lists exactly the git operations each command's code runs", () => {
  Object.entries(MODULES).forEach(([command, file]) =>
    assert.deepEqual(
      [
        ...new Set<string>(
          COMMAND_NEEDS[command as keyof typeof COMMAND_NEEDS],
        ),
      ].sort(),
      [...operationsUsed(file)].sort(),
      `${command}: COMMAND_NEEDS in src/git.ts, and src/${file}`,
    ),
  );
});

test("the git each command needs, as the compatibility page says", () => {
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(COMMAND_NEEDS).map(([command, needs]) => [
        command,
        minimumGit(needs),
      ]),
    ),
    { check: [2, 0], ignore: [2, 0], migrate: [2, 5], skill: undefined },
  );
  const page = fs.readFileSync(
    path.join(SRC, "../docs/reference/compatibility.md"),
    "utf8",
  );
  assert.match(page, /2\.0 to 2\.4.*✅.*❌/);
  assert.match(page, /2\.5 or later.*✅.*✅/);
});

test("says which git a command needs, and what is missing", () => {
  assert.equal(
    gitProblem("ts-only migrate", COMMAND_NEEDS.migrate, [2, 56]),
    undefined,
  );
  assert.equal(
    gitProblem("ts-only migrate", COMMAND_NEEDS.migrate, [2, 5]),
    undefined,
  );
  assert.equal(
    gitProblem("ts-only migrate", COMMAND_NEEDS.migrate, [2, 4]),
    "ts-only migrate needs git 2.5 or later, and this is git 2.4. It is missing `git worktree add`.",
  );
  assert.equal(
    gitProblem("ts-only", COMMAND_NEEDS.check, [1, 9]),
    "ts-only needs git 2.0 or later, and this is git 1.9. It is missing `git check-ignore`.",
  );
  assert.equal(
    gitProblem("ts-only skill", COMMAND_NEEDS.skill, [0, 1]),
    undefined,
  );
});

test("without git, a command that runs it says so, and skill still works", () => {
  const cli = path.join(SRC, "cli.ts");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-nogit-"));
  // A PATH with no git on it: the CLI itself runs on this Node.js, by its full path.
  const env = { ...process.env, PATH: path.join(dir, "empty"), HOME: dir };
  const check = spawnSync(process.execPath, [cli], {
    cwd: dir,
    encoding: "utf8",
    env,
  });
  assert.equal(check.status, 2);
  assert.match(check.stderr, /^ts-only: git is not installed/);
  const skill = spawnSync(process.execPath, [cli, "skill"], {
    cwd: dir,
    encoding: "utf8",
    env,
  });
  assert.equal(skill.status, 0, skill.stderr);
});
