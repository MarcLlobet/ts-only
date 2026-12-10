// Every git command ts-only runs, in one table. Each operation lists its forms
// newest first, with the git release that introduced each; most have one form,
// a few changed syntax over the years. `git --version` is read once per run,
// and every operation then runs the newest form that this git has.
//
// The forms of one operation take the same input and print the same thing, so
// callers never need to know which one ran. `COMMAND_NEEDS` lists the
// operations each command uses, so the CLI can say before it starts that a
// git is too old, and the minimum git of every command is computed from here.
// docs/reference/compatibility.md lists those minimums.
import { execFileSync } from "node:child_process";

/** A git release, as `[major, minor]`: 2.25.1 is `[2, 25]`. */
export type GitVersion = readonly [major: number, minor: number];

export type GitForm = {
  /** The first git release with this form that works for ts-only. */
  since: GitVersion;
  args: readonly string[];
};

export const GIT_COMMANDS = {
  /** The tracked files, NUL-separated. Append ls-files options, then `--` and paths. */
  listFiles: [
    // git 1.7 does not apply a folder pattern from a nested exclude file; 1.8.5 does.
    { since: [1, 8], args: ["ls-files", "-z", "--cached"] },
  ],
  /**
   * Which exclude line decides each path read from stdin. Global options
   * (`-c`, `--git-dir`, `--work-tree`) go before these arguments.
   */
  checkIgnore: [
    // --no-index arrived in 1.8.5, but until 2.0 a pattern with a slash in the
    // middle (`pkg/x.js`) did not match from core.excludesFile.
    {
      since: [2, 0],
      args: ["check-ignore", "--verbose", "-z", "--no-index", "--stdin"],
    },
  ],
  /** The .git folder. Resolve the result: the old form may print it relative to the current folder. */
  gitDir: [
    { since: [2, 13], args: ["rev-parse", "--absolute-git-dir"] },
    { since: [1, 0], args: ["rev-parse", "--git-dir"] },
  ],
  /**
   * The way from the current folder up to the repository's root (`../../`, or
   * nothing at the root). Relative, so it is in the same form as the current
   * folder: an absolute path from git can name the same folder differently
   * (a Windows 8.3 short name, a symlink).
   */
  toRoot: [{ since: [1, 0], args: ["rev-parse", "--show-cdup"] }],
  /** The current folder from the repository's root (`src/app/`, or nothing at the root). */
  fromRoot: [{ since: [1, 0], args: ["rev-parse", "--show-prefix"] }],
  /** Exits with 0 if the ref appended to it exists, printing nothing otherwise. */
  refExists: [{ since: [1, 0], args: ["rev-parse", "--verify", "--quiet"] }],
  /** The current commit's short hash. */
  shortCommit: [{ since: [1, 0], args: ["rev-parse", "--short", "HEAD"] }],
  /** The current branch's name. Prints nothing on a detached HEAD. */
  currentBranch: [
    { since: [2, 22], args: ["branch", "--show-current"] },
    // On a detached HEAD it exits with 1 and prints nothing.
    { since: [1, 7], args: ["symbolic-ref", "--short", "--quiet", "HEAD"] },
  ],
  /** One line per uncommitted change: nothing when the work tree is clean. */
  changes: [{ since: [1, 7], args: ["status", "--porcelain"] }],
  /** Stages exactly the paths read from stdin, NUL-separated: added, changed or deleted. */
  stagePaths: [
    {
      since: [2, 25],
      // --force: like update-index, stage a listed path even if a .gitignore matches it.
      args: [
        "add",
        "--all",
        "--force",
        "--pathspec-from-file=-",
        "--pathspec-file-nul",
      ],
    },
    {
      since: [1, 0],
      args: ["update-index", "--add", "--remove", "-z", "--stdin"],
    },
  ],
  /** Checks out a new branch in a new folder. Append `-b <branch> <folder> <commit>`. */
  worktreeAdd: [
    { since: [2, 17], args: ["worktree", "add", "--quiet"] },
    { since: [2, 5], args: ["worktree", "add"] },
  ],
  /** Commits what is staged, skipping hooks. Append the message. */
  commit: [{ since: [1, 0], args: ["commit", "--quiet", "--no-verify", "-m"] }],
} as const satisfies Record<string, readonly GitForm[]>;

export type GitOperation = keyof typeof GIT_COMMANDS;

const formsOf = (operation: GitOperation): readonly GitForm[] =>
  GIT_COMMANDS[operation];

/** `git version 2.39.5 (Apple Git-154)` is `[2, 39]`. */
export const parseGitVersion = (text: string): GitVersion => {
  const [, major = "0", minor = "0"] = /(\d+)\.(\d+)/.exec(text) ?? [];
  return [Number(major), Number(minor)];
};

export const atLeast = (
  [major, minor]: GitVersion,
  [needMajor, needMinor]: GitVersion,
): boolean => major > needMajor || (major === needMajor && minor >= needMinor);

export const versionLabel = (version: GitVersion): string => version.join(".");

/** The oldest git that has a form of `operation`. */
const oldestFor = (operation: GitOperation): GitVersion =>
  formsOf(operation).reduce<GitVersion>(
    (oldest, { since }) => (atLeast(oldest, since) ? since : oldest),
    [Infinity, Infinity],
  );

/**
 * The oldest git that runs every one of `operations`: what a command declaring
 * them needs. Undefined when they are none, so the command needs no git at all.
 */
export const minimumGit = (
  operations: readonly GitOperation[],
): GitVersion | undefined =>
  operations
    .map(oldestFor)
    .reduce<GitVersion | undefined>(
      (newest, version) =>
        newest && atLeast(newest, version) ? newest : version,
      undefined,
    );

/** The arguments for `operation` on git `version`: its newest form that git has. */
export const formFor = (
  operation: GitOperation,
  version: GitVersion,
): readonly string[] => {
  const form = formsOf(operation).find(({ since }) => atLeast(version, since));
  if (form) return form.args;
  throw new Error(
    `needs git ${versionLabel(oldestFor(operation))} or later, and this is git ${versionLabel(version)}`,
  );
};

const cache = new Map<"version", GitVersion>();

const readVersion = (): GitVersion => {
  try {
    return parseGitVersion(
      execFileSync("git", ["--version"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      throw new Error("git is not installed");
    throw error;
  }
};

/** This git's version, read once per run. */
export const gitVersion = (): GitVersion => {
  const known = cache.get("version");
  if (known) return known;
  const version = readVersion();
  // eslint-disable-next-line functional/immutable-data -- the one cache: git's version, read once
  cache.set("version", version);
  return version;
};

/** The arguments for `operation` on the git that is installed. */
export const gitArgs = (operation: GitOperation): string[] => [
  ...formFor(operation, gitVersion()),
];

/** How the oldest form of `operation` is named: `git worktree add`. */
const commandName = (operation: GitOperation): string => {
  const { args = [] } = formsOf(operation).at(-1) ?? {};
  const end = args.findIndex((arg) => arg.startsWith("-"));
  return `\`git ${args.slice(0, end < 0 ? args.length : end).join(" ")}\``;
};

/**
 * Why git `version` cannot run `command`, which declares `operations`: the git
 * it needs and the commands it is missing. Undefined when it can.
 */
export const gitProblem = (
  command: string,
  operations: readonly GitOperation[],
  version: GitVersion,
): string | undefined => {
  const needed = minimumGit(operations);
  if (!needed || atLeast(version, needed)) return undefined;
  const missing = operations
    .filter((operation) => !atLeast(version, oldestFor(operation)))
    .map(commandName);
  return `${command} needs git ${versionLabel(needed)} or later, and this is git ${versionLabel(version)}. It is missing ${[...new Set(missing)].join(", ")}.`;
};

/**
 * Stops `command` before it starts when the installed git lacks one of the
 * operations it declares. Asks git nothing when `operations` is empty, so a
 * command that runs no git works without it.
 */
export const requireGit = (
  command: string,
  operations: readonly GitOperation[],
): void => {
  if (!operations.length) return;
  const problem = gitProblem(command, operations, gitVersion());
  if (problem) throw new Error(problem);
};

const CHECK_NEEDS = [
  "listFiles",
  "checkIgnore",
  "gitDir",
] as const satisfies readonly GitOperation[];

/**
 * The operations each command runs, itself and through the modules it imports
 * (`src/git.test.ts` fails when this and the code disagree). `ignore` lists
 * the check's because it reads the same files; `skill` copies files and runs
 * no git.
 */
export const COMMAND_NEEDS = {
  check: CHECK_NEEDS,
  ignore: CHECK_NEEDS,
  migrate: [
    ...CHECK_NEEDS,
    "toRoot",
    "fromRoot",
    "refExists",
    "currentBranch",
    "shortCommit",
    "changes",
    "stagePaths",
    "worktreeAdd",
    "commit",
  ],
  skill: [],
} as const satisfies Record<string, readonly GitOperation[]>;

export type GitCommand = keyof typeof COMMAND_NEEDS;
