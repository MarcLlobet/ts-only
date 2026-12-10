// `ts-only --init` is a module of its own, imported only when that flag is
// given, so the check, which runs on every commit, never loads it.
import fs from "node:fs";
import { countLabel, findJavaScript, IGNORE_FILE } from "./ts-only.ts";

/** Escapes a path so a .gitignore-style line matches only that file. */
const toPattern = (file: string): string =>
  `/${file.replace(/^[#!]|[*?[\]\\]/g, "\\$&")}`;

/**
 * Writes a .tsonlyignore listing every JavaScript file there is today, so that
 * only new ones fail. Returns the files it listed.
 */
export const init = (): string[] => {
  if (fs.existsSync(IGNORE_FILE))
    throw new Error(
      `${IGNORE_FILE} already exists. --init only creates the first one.
To keep a new file as JavaScript, add its path to it. To start over, delete it and run --init again.`,
    );
  const files = findJavaScript();
  fs.writeFileSync(
    IGNORE_FILE,
    [
      "# JavaScript files that existed when ts-only was added.",
      "# Convert them to TypeScript and delete their line.",
      ...files.map(toPattern),
      "",
    ].join("\n"),
  );
  return files;
};

export const run = (): void => {
  const files = init();
  console.info(
    `Created ${IGNORE_FILE} with ${countLabel(files.length)}. New JavaScript files will fail from now on.`,
  );
};
