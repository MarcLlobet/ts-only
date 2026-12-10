import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { gitArgs, type GitOperation } from "./git.ts";
import { isJavaScript, type UnusedLine } from "./report.ts";

export {
  annotation,
  countLabel,
  suggestion,
  unusedLabel,
  unusedMessage,
  type UnusedLine,
} from "./report.ts";

export const IGNORE_FILE = ".tsonlyignore";

/** The git commands the check runs (see src/git.ts). */
export const GIT_NEEDS = [
  "listFiles",
  "checkIgnore",
  "gitDir",
] as const satisfies readonly GitOperation[];

const gitError = (error: unknown, targets: string[]): Error => {
  const { code, stderr, message } = error as NodeJS.ErrnoException & {
    stderr?: Buffer | string;
  };
  if (code === "ENOENT") return new Error("git is not installed");
  const detail = String(stderr ?? "").trim();
  if (/not a git repository/i.test(detail)) {
    return new Error(`${targets.join(", ")} is not inside a git repository`);
  }
  return new Error(`git failed: ${detail || message}`);
};

const gitFiles = (targets: string[], ...options: string[]): string[] => {
  // Outside the try: a git too old or missing explains itself.
  const args = [...gitArgs("listFiles"), ...options, "--", ...targets];
  try {
    return execFileSync(
      "git",
      args,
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

export const findJavaScript = (target: string | string[] = "."): string[] => {
  const targets = toTargets(target);
  const ignored = new Set(
    gitFiles(targets, "--ignored", `--exclude-per-directory=${IGNORE_FILE}`),
  );
  return gitFiles(targets).filter(
    (file) => isJavaScript(file) && !ignored.has(file),
  );
};

/** Every JavaScript file git has in `target`, including the ones a .tsonlyignore lists. */
export const findAllJavaScript = (target: string | string[] = "."): string[] =>
  gitFiles(toTargets(target)).filter(isJavaScript);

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
  // The old form of gitDir may print a relative path; resolving the new one changes nothing.
  const gitDir = path.resolve(
    execFileSync("git", gitArgs("gitDir"), { encoding: "utf8" }).trim(),
  );
  const { stdout, status, stderr } = spawnSync(
    "git",
    [
      "-c",
      `core.excludesFile=${path.resolve(ignoreFile)}`,
      `--git-dir=${gitDir}`,
      `--work-tree=${directory}`,
      ...gitArgs("checkIgnore"),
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

const unusedIn = (ignoreFile: string, javaScript: string[]): UnusedLine[] => {
  const directory = path.posix.dirname(ignoreFile);
  const files = javaScript
    .filter((file) => directory === "." || file.startsWith(`${directory}/`))
    .map((file) => path.posix.relative(directory, file));
  const used = decidingLines(ignoreFile, files);
  return patternLines(fs.readFileSync(ignoreFile, "utf8"))
    .filter(({ line }) => !used.has(line))
    .map(({ line, pattern }) => ({ file: ignoreFile, line, pattern }));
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
  const javaScript = gitFiles(["."]).filter(isJavaScript);
  return ignoreFiles.flatMap((file) => unusedIn(file, javaScript));
};
