// `ts-only migrate` renames every JavaScript file to its TypeScript name, on a
// new branch, named after the current one plus -ts-only, checked out in its own folder (a git worktree). The user's folder
// and branch are never touched, nothing is pushed, and nothing is type-checked:
// the branch is a first step, and fixing what the compiler reports is theirs.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { option } from "./args.ts";
import { typescriptName } from "./report.ts";
import {
  countLabel,
  findAllJavaScript,
  findUnusedIgnoreLines,
  type UnusedLine,
} from "./ts-only.ts";


const git = (cwd: string, args: string[], input?: string): string => {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      input,
      maxBuffer: 1 << 30,
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    const { stderr, message } = error as Error & { stderr?: string };
    const [name] = args;
    throw new Error(`git ${name} failed: ${String(stderr ?? "").trim() || message}`);
  }
};

const succeeds = (cwd: string, args: string[]): boolean => {
  try {
    execFileSync("git", args, { cwd, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

/**
 * The branch to create: the current one plus `-ts-only`, so `main` becomes
 * `main-ts-only`. On a detached HEAD there is no branch, so the commit names it.
 */
export const defaultBranch = (cwd = process.cwd()): string => {
  // symbolic-ref fails on a detached HEAD. (`git branch --show-current` needs git 2.22.)
  const current = succeeds(cwd, ["symbolic-ref", "--quiet", "HEAD"])
    ? git(cwd, ["symbolic-ref", "--short", "HEAD"])
    : git(cwd, ["rev-parse", "--short", "HEAD"]);
  return `${current}-ts-only`;
};

/** git worktree, which migrate needs, arrived in git 2.5. Everything else it uses is older. */
const MINIMUM_GIT: [number, number] = [2, 5];

const checkGitVersion = (cwd: string): void => {
  const version = git(cwd, ["--version"]);
  const [major = 0, minor = 0] = (version.match(/(\d+)\.(\d+)/) ?? [])
    .slice(1)
    .map(Number);
  const [needMajor, needMinor] = MINIMUM_GIT;
  if (major < needMajor || (major === needMajor && minor < needMinor))
    throw new Error(
      `migrate needs git ${MINIMUM_GIT.join(".")} or later, and this is ${version}`,
    );
};

/**
 * Stages exactly these paths, added, changed or deleted. update-index reads
 * them from stdin, so there is no limit on how many (`git add
 * --pathspec-from-file` does the same, but needs git 2.25).
 */
const stage = (cwd: string, files: string[]): void => {
  if (files.length)
    git(cwd, ["update-index", "--add", "--remove", "-z", "--stdin"], `${files.join("\0")}\0`);
};

/** Runs `fn` with `dir` as the current folder, which the git helpers read from. */
const within = <T>(dir: string, fn: () => T): T => {
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    return fn();
  } finally {
    process.chdir(cwd);
  }
};

const isPatternLine = (line: string): boolean =>
  line.trim() !== "" && !/^[#!]/.test(line);

/**
 * Deletes the .tsonlyignore lines that matched the renamed files, and the whole
 * file when no pattern is left in it. Returns the files it changed.
 */
const dropLines = (unused: UnusedLine[]): string[] => {
  const files = [...new Set(unused.map(({ file }) => file))];
  return files.map((file) => {
    const drop = new Set(
      unused.filter((item) => item.file === file).map(({ line }) => line),
    );
    const kept = fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter((_, index) => !drop.has(index + 1));
    if (kept.some(isPatternLine)) fs.writeFileSync(file, kept.join("\n"));
    else fs.rmSync(file);
    return file;
  });
};

export type Migration = {
  branch: string;
  dir: string;
  renamed: string[];
  /** Files left as they are because their TypeScript name already exists. */
  skipped: string[];
};

type Options = { branch?: string; dir?: string };

/**
 * The branch to create and the folder to check it out in, after checking that
 * neither is taken. `prefix` is where ts-only runs, from the repository's root.
 */
const plan = (
  here: string,
  options: Options,
): { branch: string; worktree: string; prefix: string } => {
  checkGitVersion(here);
  if (!succeeds(here, ["rev-parse", "--verify", "--quiet", "HEAD"]))
    throw new Error("migrate starts from your last commit, and there is none yet");
  // Relative paths from git, never its absolute ones: on Windows an absolute path
  // from git can name the same folder differently (an 8.3 short name like
  // RUNNER~1), and mixing the two forms leads back into the user's own folder.
  const top = path.resolve(here, git(here, ["rev-parse", "--show-cdup"]) || ".");
  const branch = options.branch ?? defaultBranch(here);
  if (succeeds(here, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]))
    throw new Error(
      `the branch ${branch} already exists. Delete it (git worktree remove, then git branch -D ${branch}) or pass --branch <name>`,
    );
  const worktree = path.resolve(
    options.dir ??
      path.join(
        path.dirname(top),
        `${path.basename(top)}-${branch.replace(/[^\w.-]+/g, "-")}`,
      ),
  );
  if (fs.existsSync(worktree))
    throw new Error(`${worktree} already exists. Pass --dir <folder> to use another one`);
  return { branch, worktree, prefix: git(here, ["rev-parse", "--show-prefix"]) };
};

/** Renames the files that can be, in `cwd`, and stages that. Returns those renamed and those left. */
const rename = (cwd: string, files: string[]): [string[], string[]] => {
  const taken = (file: string) => fs.existsSync(path.join(cwd, typescriptName(file)));
  const renamed = files.filter((file) => !taken(file));
  renamed.forEach((file) =>
    fs.renameSync(path.join(cwd, file), path.join(cwd, typescriptName(file))),
  );
  stage(cwd, renamed.flatMap((file) => [file, typescriptName(file)]));
  return [renamed, files.filter(taken)];
};

const commit = (cwd: string, count: number): void => {
  git(cwd, [
    "commit",
    "--quiet",
    // The renamed code is not expected to compile yet, so hooks that check it would only stop the commit.
    "--no-verify",
    "-m",
    `chore: rename ${countLabel(count)} to TypeScript

Created by ts-only migrate. The files are only renamed: run the compiler to see what is left to fix.`,
  ]);
};

/**
 * Creates the branch from the last commit in a worktree, renames the
 * JavaScript files in `paths` there, and commits. Returns undefined, creating
 * nothing, when there is nothing to rename.
 */
export const migrate = (
  paths: string[],
  options: Options = {},
): Migration | undefined => {
  const files = findAllJavaScript(paths);
  if (!files.length) return undefined;
  const here = process.cwd();
  const { branch, worktree, prefix } = plan(here, options);
  git(here, ["worktree", "add", "-b", branch, worktree, "HEAD"]);
  // The files are relative to where ts-only runs, so work from the same folder there.
  const cwd = path.join(worktree, prefix);
  const [renamed, skipped] = rename(cwd, files);
  stage(cwd, within(cwd, () => dropLines(findUnusedIgnoreLines(paths))));
  if (renamed.length) commit(cwd, renamed.length);
  return { branch, dir: worktree, renamed, skipped };
};

/** `ts-only migrate [paths...] [--branch <name>] [--dir <folder>]` */
export const run = (args: string[]): void => {
  const branch = option(args, "--branch", "main-ts-only");
  const dir = option(args, "--dir", "../my-app-migrate");
  // Everything else is a path, except the value that follows --branch or --dir.
  const paths = args.filter(
    (arg, index) =>
      !arg.startsWith("--") &&
      !["--branch", "--dir"].includes(args[index - 1] ?? ""),
  );
  const dirty = git(process.cwd(), ["status", "--porcelain"]) !== "";
  const result = migrate(paths, {
    ...(branch && { branch }),
    ...(dir && { dir }),
  });
  if (!result) {
    console.info("No JavaScript files to migrate.");
    return;
  }
  const where = path.relative(process.cwd(), result.dir) || ".";
  const lines = [
    result.renamed.length
      ? `Renamed ${countLabel(result.renamed.length)} to TypeScript on the branch ${result.branch}.`
      : `Every JavaScript file already has a TypeScript file with its name, so nothing was renamed. The branch ${result.branch} is the same as your last commit.`,
    ...(result.skipped.length
      ? [
          `Kept ${countLabel(result.skipped.length)} as JavaScript, because a TypeScript file with the same name already exists:`,
          ...result.skipped.map((file) => `  ${file}`),
        ]
      : []),
    ...(dirty
      ? ["Your uncommitted changes are not in it: it starts from your last commit."]
      : []),
    "",
    `It is checked out in ${where}, so your folder and branch are untouched.`,
    "The files are only renamed. Run your compiler there to see what is left to fix.",
    "",
    `  cd ${where}`,
    `  git diff --stat HEAD...${result.branch}    # from here, what changed`,
    `  git worktree remove ${where}    # when you no longer need the folder`,
  ];
  console.info(lines.join("\n"));
};
