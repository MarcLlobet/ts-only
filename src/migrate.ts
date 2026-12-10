// `ts-only --migrate` renames every JavaScript file git tracks to its
// TypeScript name, in place, with `git mv`: each rename is staged, and the
// file's other changes, staged or not, stay as they were. It commits nothing,
// creates no branch and type-checks nothing. You review the renames like any
// change, run your compiler, and commit when it builds.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { typescriptName } from "./report.ts";
import {
  countLabel,
  findAllJavaScript,
  findUnusedIgnoreLines,
  type UnusedLine,
} from "./ts-only.ts";

export type Migration = {
  renamed: string[];
  /** Kept as JavaScript, because a file with the TypeScript name already exists. */
  taken: string[];
  /** Tracked by git, but not in the folder: nothing to rename. */
  missing: string[];
  /** The .tsonlyignore files whose lines for the renamed files were removed. */
  ignoreFiles: string[];
};

const key = ({ file, line }: UnusedLine): string => `${file}:${line}`;

const isPatternLine = (line: string): boolean =>
  line.trim() !== "" && !/^[#!]/.test(line);

/**
 * Removes these lines from their .tsonlyignore, and the whole file when no
 * pattern is left in it. Returns the files it changed.
 */
const removeLines = (lines: UnusedLine[]): string[] =>
  [...new Set(lines.map(({ file }) => file))].map((file) => {
    const drop = new Set(
      lines.filter((item) => item.file === file).map(({ line }) => line),
    );
    const kept = fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter((_, index) => !drop.has(index + 1));
    if (kept.some(isPatternLine)) fs.writeFileSync(file, kept.join("\n"));
    else fs.rmSync(file);
    return file;
  });

/** Renames the JavaScript files in `paths`, in place. */
export const migrate = (paths: string[]): Migration => {
  const files = findAllJavaScript(paths);
  const taken = files.filter((file) => fs.existsSync(typescriptName(file)));
  const missing = files.filter(
    (file) => !taken.includes(file) && !fs.existsSync(file),
  );
  const renamed = files.filter(
    (file) => !taken.includes(file) && !missing.includes(file),
  );
  // Lines that were already unused stay: only the ones the renames empty go.
  // The whole folder, not `paths`: a renamed path no longer exists afterwards.
  const unusedBefore = new Set(findUnusedIgnoreLines(["."]).map(key));
  renamed.forEach((file) =>
    execFileSync("git", ["mv", "--", file, typescriptName(file)], {
      stdio: ["ignore", "ignore", "pipe"],
    }),
  );
  const ignoreFiles = renamed.length
    ? removeLines(
        findUnusedIgnoreLines(["."]).filter((line) => !unusedBefore.has(key(line))),
      )
    : [];
  return { renamed, taken, missing, ignoreFiles };
};

const listed = (heading: string, files: string[]): string[] =>
  files.length ? [heading, ...files.map((file) => `  ${file}`)] : [];

/** `ts-only --migrate [paths...]` */
export const run = (paths: string[]): void => {
  const { renamed, taken, missing, ignoreFiles } = migrate(paths);
  if (!renamed.length && !taken.length && !missing.length) {
    console.info("No JavaScript files to migrate.");
    return;
  }
  const lines = [
    `Renamed ${countLabel(renamed.length)} to TypeScript, staged as renames.`,
    ...listed(
      `Kept ${countLabel(taken.length)} as JavaScript, because a file with its TypeScript name already exists:`,
      taken,
    ),
    ...listed(
      `Skipped ${countLabel(missing.length)} that git tracks but are not in your folder:`,
      missing,
    ),
    ...listed("Removed the renamed files' lines from:", ignoreFiles),
    "",
    "Nothing is committed: `git status` shows the renames. Run your compiler to see what is left to fix, then commit.",
  ];
  console.info(lines.join("\n"));
};
