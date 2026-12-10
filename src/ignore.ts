// `ts-only ignore` lives in its own module so the check, which is what runs
// on every commit and in the GitHub Action, never loads it. The CLI imports it
// only when `ignore` is given.
import fs from "node:fs";
import type { GitOperation } from "./git.ts";
import {
  countLabel,
  findJavaScript,
  GIT_NEEDS as CHECK_GIT_NEEDS,
  IGNORE_FILE,
} from "./ts-only.ts";

/** The git commands `ignore` runs: the check's, which it uses (see src/git.ts). */
export const GIT_NEEDS = [
  ...CHECK_GIT_NEEDS,
] as const satisfies readonly GitOperation[];

/** Escapes a path so a .gitignore-style line matches only that file. */
const toPattern = (file: string): string =>
  `/${file.replace(/^[#!]|[*?[\]\\]/g, "\\$&")}`;

/**
 * Writes a .tsonlyignore listing every JavaScript file there is today, so that
 * only new ones fail. Returns the files it listed.
 */
export const ignore = (): string[] => {
  const ignoreFile = IGNORE_FILE;
  if (fs.existsSync(ignoreFile))
    throw new Error(
      `${ignoreFile} already exists. \`ts-only ignore\` only creates the first one.
To keep a new file as JavaScript, add its path to it. To start over, delete it and run \`ts-only ignore\` again.`,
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

export const run = (): void => {
  const files = ignore();
  console.info(
    `Created ${IGNORE_FILE} with ${countLabel(files.length)}. New JavaScript files will fail from now on.`,
  );
};
