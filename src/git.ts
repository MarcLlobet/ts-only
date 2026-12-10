// Every git command whose syntax changed between the git versions ts-only
// supports, in one table. Each operation lists its forms newest first, with
// the git release that introduced each. `git --version` is read once, the first
// time a command needs it, and every operation then runs the newest form that
// this git has.
//
// The forms of one operation take the same input and print the same thing, so
// callers never need to know which one ran. Commands that are written the same
// in every supported git (ls-files, check-ignore, commit...) are not listed.
// docs/reference/compatibility.md says which git each feature needs.
import { execFileSync } from "node:child_process";

/** A git release, as `[major, minor]`: 2.25.1 is `[2, 25]`. */
export type GitVersion = readonly [major: number, minor: number];

export type GitForm = {
  /** The first git release with this form. */
  since: GitVersion;
  args: readonly string[];
};

export const GIT_COMMANDS = {
  /** The current branch's name. Prints nothing on a detached HEAD. */
  currentBranch: [
    { since: [2, 22], args: ["branch", "--show-current"] },
    // On a detached HEAD it exits with 1 and prints nothing.
    { since: [1, 7], args: ["symbolic-ref", "--short", "--quiet", "HEAD"] },
  ],
  /** The .git folder. Resolve the result: the old form may print it relative to the current folder. */
  gitDir: [
    { since: [2, 13], args: ["rev-parse", "--absolute-git-dir"] },
    { since: [1, 0], args: ["rev-parse", "--git-dir"] },
  ],
  /** Stages exactly the paths read from stdin, NUL-separated: added, changed or deleted. */
  stagePaths: [
    {
      since: [2, 25],
      // --force: like update-index, stage a listed path even if a .gitignore matches it.
      args: ["add", "--all", "--force", "--pathspec-from-file=-", "--pathspec-file-nul"],
    },
    { since: [1, 0], args: ["update-index", "--add", "--remove", "-z", "--stdin"] },
  ],
  /** Checks out a new branch in a new folder. Append `-b <branch> <folder> <commit>`. */
  worktreeAdd: [
    { since: [2, 17], args: ["worktree", "add", "--quiet"] },
    { since: [2, 5], args: ["worktree", "add"] },
  ],
} as const satisfies Record<string, readonly GitForm[]>;

export type GitOperation = keyof typeof GIT_COMMANDS;

/** `git version 2.39.5 (Apple Git-154)` is `[2, 39]`. */
export const parseGitVersion = (text: string): GitVersion => {
  const [, major = "0", minor = "0"] = /(\d+)\.(\d+)/.exec(text) ?? [];
  return [Number(major), Number(minor)];
};

const atLeast = ([major, minor]: GitVersion, [needMajor, needMinor]: GitVersion) =>
  major > needMajor || (major === needMajor && minor >= needMinor);

const label = (version: GitVersion): string => version.join(".");

/** The arguments for `operation` on git `version`: its newest form that git has. */
export const formFor = (operation: GitOperation, version: GitVersion): readonly string[] => {
  const forms: readonly GitForm[] = GIT_COMMANDS[operation];
  const form = forms.find(({ since }) => atLeast(version, since));
  if (form) return form.args;
  const oldest = forms.at(-1)?.since ?? version;
  throw new Error(
    `needs git ${label(oldest)} or later, and this is git ${label(version)}`,
  );
};

const cache = new Map<"version", GitVersion>();

/** This git's version, read once per run. */
export const gitVersion = (): GitVersion => {
  const known = cache.get("version");
  if (known) return known;
  const version = parseGitVersion(
    execFileSync("git", ["--version"], { encoding: "utf8" }),
  );
  // eslint-disable-next-line functional/immutable-data -- the one cache: git's version, read once
  cache.set("version", version);
  return version;
};

/** The arguments for `operation` on the git that is installed. */
export const gitArgs = (operation: GitOperation): string[] => [
  ...formFor(operation, gitVersion()),
];
