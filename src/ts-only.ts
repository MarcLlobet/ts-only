import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isJavaScript, type UnusedLine } from "./report.ts";

export {
  annotation,
  countLabel,
  suggestion,
  unusedLabel,
  unusedMessage,
  type UnusedLine,
} from "./report.ts";

const IGNORE_FILE = ".tsonlyignore";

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

export const findJavaScript = (target: string | string[] = "."): string[] => {
  const targets = toTargets(target);
  const ignored = new Set(
    gitFiles(targets, "--ignored", `--exclude-per-directory=${IGNORE_FILE}`),
  );
  return gitFiles(targets).filter(
    (file) => isJavaScript(file) && !ignored.has(file) && fs.existsSync(file),
  );
};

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
  const gitDir = execFileSync("git", ["rev-parse", "--absolute-git-dir"], {
    encoding: "utf8",
  }).trim();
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

const ancestors = (folder: string): string[] =>
  folder === "." ? ["."] : [folder, ...ancestors(path.posix.dirname(folder))];

/**
 * The .tsonlyignore files that are on disk but that git ignores. ts-only would
 * read them, but a CI checkout doesn't have them, so what they hide would fail
 * there. A new file that git has not been told about yet is fine.
 */
const hiddenIgnoreFiles = (
  tracked: string[],
  visible: string[],
  targets: string[],
): string[] => {
  const known = new Set(visible);
  const folders = new Set(
    tracked.flatMap((file) => ancestors(path.posix.dirname(file))),
  );
  return [...folders]
    .map((folder) =>
      folder === "." ? IGNORE_FILE : `${folder}/${IGNORE_FILE}`,
    )
    .filter(
      (file) =>
        targets.some((item) => isInside(file, item)) &&
        fs.existsSync(file) &&
        !known.has(file),
    );
};

const hiddenMessage = (files: string[]): string => {
  const [is, it, they] =
    files.length > 1 ? ["are", "them", "they"] : ["is", "it", "it"];
  return `${files.join(", ")} ${is} ignored by git (see .gitignore), so a CI checkout won't have ${it} and the files ${they} hide will fail there. Remove ${it} from .gitignore and commit ${it}.`;
};

/**
 * The lines of every .tsonlyignore that match no JavaScript file git tracks, so
 * they can be deleted. Only the files inside `target` are looked at. Fails if a
 * .tsonlyignore is ignored by git, because then CI would not see it.
 */
export const findUnusedIgnoreLines = (
  target: string | string[] = ".",
): UnusedLine[] => {
  const targets = toTargets(target);
  const tracked = gitFiles(["."]);
  const visible = gitFiles(["."], "--others", "--exclude-standard");
  const hidden = hiddenIgnoreFiles(tracked, visible, targets);
  if (hidden.length) throw new Error(hiddenMessage(hidden));
  const ignoreFiles = visible.filter(
    (file) =>
      path.posix.basename(file) === IGNORE_FILE &&
      targets.some((item) => isInside(file, item)),
  );
  if (!ignoreFiles.length) return [];
  const javaScript = tracked.filter(
    (file) => isJavaScript(file) && fs.existsSync(file),
  );
  return ignoreFiles.flatMap((file) => unusedIn(file, javaScript));
};

/** Escapes a path so a .gitignore-style line matches only that file. */
const toPattern = (file: string): string =>
  `/${file.replace(/^[#!]|[*?[\]\\]/g, "\\$&")}`;

/**
 * Writes a .tsonlyignore listing every JavaScript file there is today, so that
 * only new ones fail. Returns the files it listed.
 */
export const init = (): string[] => {
  const ignoreFile = IGNORE_FILE;
  if (fs.existsSync(ignoreFile))
    throw new Error(
      `${ignoreFile} already exists. --init only creates the first one.
To keep a new file as JavaScript, add its path to it. To start over, delete it and run --init again.`,
    );
  const files = findJavaScript();
  fs.writeFileSync(
    ignoreFile,
    [
      "# JavaScript files that existed when ts-only was added.",
      "# Convert them to TypeScript and delete their line.",
      ...files.map(toPattern),
    ].join("\n") + "\n",
  );
  return files;
};
