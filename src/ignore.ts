// `ts-only --ignore` lives in its own module so the check, which is what runs
// on every commit and in the GitHub Action, never loads it. The CLI imports it
// only when --ignore is given.
import fs from "node:fs";
import { findJavaScript, IGNORE_FILE } from "./ts-only.ts";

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
      `${ignoreFile} already exists. --ignore only creates the first one.
To keep a new file as JavaScript, add its path to it. To start over, delete it and run --ignore again.`,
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
