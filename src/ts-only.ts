import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  isJavaScript,
  unusedReason,
  type Result,
  type UnusedLine,
} from "./report.ts";

export {
  annotation,
  countLabel,
  suggestion,
  unusedLabel,
  unusedMessage,
  type UnusedLine,
} from "./report.ts";

export const IGNORE_FILE = ".tsonlyignore";

/** An error with what to do about it, which the CLI prints below the message. */
export class HintedError extends Error {
  readonly hint: string;
  constructor(message: string, hint: string) {
    super(message);
    this.hint = hint;
  }
}

const gitError = (error: unknown, targets: string[]): Error => {
  const { code, stderr, message } = error as NodeJS.ErrnoException & {
    stderr?: Buffer | string;
  };
  if (code === "ENOENT") return new Error("git is not installed");
  const detail = String(stderr ?? "").trim();
  if (/not a git repository/i.test(detail)) {
    const where = targets.join(", ");
    return new HintedError(
      `${where === "." ? "this folder" : where} is not inside a git repository`,
      "ts-only checks the files git tracks. Run git init and git add . first.",
    );
  }
  return new Error(`git failed: ${detail || message}`);
};

const gitFiles = (targets: string[], ...options: string[]): string[] => {
  try {
    return execFileSync(
      "git",
      ["ls-files", "-z", "--cached", ...options, "--", ...targets],
      {
        encoding: "utf8",
        maxBuffer: 1024 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      },
    )
      .split("\0")
      .filter(Boolean);
  } catch (error) {
    throw gitError(error, targets);
  }
};

const toTargets = (target: string | string[]): string[] => {
  const given = [target].flat().filter(Boolean);
  const targets = given.length ? given : ["."];
  const missing = targets.find((item) => !fs.existsSync(item));
  if (missing) throw new Error(`${missing} does not exist`);
  return targets;
};

type Scan = Omit<Result, "unused">;

/** Sorts the files git tracks: JavaScript, JavaScript that a .tsonlyignore lists, and how many there are. */
const scan = (target: string | string[]): Scan => {
  const targets = toTargets(target);
  const listed = new Set(
    gitFiles(targets, "--ignored", `--exclude-per-directory=${IGNORE_FILE}`),
  );
  // In a merge conflict git lists a file once per version.
  const tracked = [...new Set(gitFiles(targets))];
  const javaScript = tracked.filter(isJavaScript);
  return {
    files: javaScript.filter((file) => !listed.has(file)),
    ignored: javaScript.filter((file) => listed.has(file)),
    total: tracked.length,
  };
};

export const findJavaScript = (target: string | string[] = "."): string[] =>
  scan(target).files;

/** The lines of a .tsonlyignore that can match a file: not blank, not a comment, not a `!` re-include. */
const patternLines = (content: string): { line: number; pattern: string }[] =>
  content
    .split(/\r?\n/)
    .map((raw, index) => ({
      line: index + 1,
      pattern: raw.replace(/(?<!\\)\s+$/, ""),
    }))
    .filter(({ pattern }) => pattern && !/^[#!]/.test(pattern));

/** The numbers of the lines that decide what happens to at least one of `files`. */
const decidingLines = (ignoreFile: string, files: string[]): Set<number> => {
  if (!files.length) return new Set();
  const directory = path.resolve(path.dirname(ignoreFile));
  // `--git-dir` may print a relative path, so resolve it (`--absolute-git-dir` needs git 2.13).
  const gitDir = path.resolve(
    execFileSync("git", ["rev-parse", "--git-dir"], { encoding: "utf8" }).trim(),
  );
  const { stdout, status, stderr } = spawnSync(
    "git",
    [
      "-c",
      `core.excludesFile=${path.resolve(ignoreFile)}`,
      `--git-dir=${gitDir}`,
      `--work-tree=${directory}`,
      "check-ignore",
      "--verbose",
      "-z",
      "--no-index",
      "--stdin",
    ],
    { encoding: "utf8", input: `${files.join("\0")}\0`, maxBuffer: 1 << 30 },
  );
  // 0: some file is ignored, 1: none is. Anything else is a failure.
  if (status !== 0 && status !== 1) throw gitError({ stderr }, [ignoreFile]);
  const fields = stdout.split("\0");
  const rows = Array.from({ length: Math.floor(fields.length / 4) }, (_, i) =>
    fields.slice(i * 4, i * 4 + 4),
  );
  return new Set(
    rows
      .filter(
        ([source = ""]) => path.resolve(source) === path.resolve(ignoreFile),
      )
      .map(([, line = ""]) => Number(line)),
  );
};

const unusedIn = (ignoreFile: string, tracked: string[]): UnusedLine[] => {
  const directory = path.posix.dirname(ignoreFile);
  const files = tracked
    .filter((file) => directory === "." || file.startsWith(`${directory}/`))
    .map((file) => path.posix.relative(directory, file));
  const used = decidingLines(ignoreFile, files.filter(isJavaScript));
  return patternLines(fs.readFileSync(ignoreFile, "utf8"))
    .filter(({ line }) => !used.has(line))
    .map(({ line, pattern }) => ({
      file: ignoreFile,
      line,
      pattern,
      reason: unusedReason(pattern, files),
    }));
};

const isInside = (file: string, target: string): boolean => {
  const root = path.posix.normalize(target);
  return root === "." || file === root || file.startsWith(`${root}/`);
};

/**
 * The lines of every .tsonlyignore that match no JavaScript file git tracks, so
 * they can be deleted. Only the files inside `target` are looked at.
 */
export const findUnusedIgnoreLines = (
  target: string | string[] = ".",
): UnusedLine[] => {
  const targets = toTargets(target);
  const ignoreFiles = gitFiles(["."], "--others", "--exclude-standard").filter(
    (file) =>
      path.posix.basename(file) === IGNORE_FILE &&
      targets.some((item) => isInside(file, item)) &&
      // A list of exceptions that isn't there makes no exceptions, and has no lines to check.
      fs.existsSync(file),
  );
  if (!ignoreFiles.length) return [];
  const tracked = gitFiles(["."]);
  return ignoreFiles.flatMap((file) => unusedIn(file, tracked));
};

/** Everything the CLI reports about `target`. */
export const check = (target: string | string[] = "."): Result => ({
  ...scan(target),
  unused: findUnusedIgnoreLines(target),
});
