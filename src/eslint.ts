// `ts-only/eslint`: a flat config that makes every JavaScript file an error in
// ESLint, so an editor shows it as it is written. It is a list of config
// objects and no plugin: spread it into your own, `[...tsOnly]`.
//
// What a `.tsonlyignore` lists is left out, and that is asked of git the way
// the check asks it (src/ts-only.ts), so ESLint, the command and CI always agree.
// It reads that answer when the config is loaded, from the folder ESLint runs in.
import { execFileSync } from "node:child_process";
import type { Linter } from "eslint";
import { IGNORE_FILE } from "./ts-only.ts";

/** The tracked files a .tsonlyignore lists, relative to the current folder. None without git. */
const exceptions = (): string[] => {
  try {
    return execFileSync(
      "git",
      [
        "ls-files",
        "-z",
        "--cached",
        "--ignored",
        `--exclude-per-directory=${IGNORE_FILE}`,
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    )
      .split("\0")
      .filter(Boolean);
  } catch {
    // Not in a repository, or no git: the files are not excepted, so they show.
    return [];
  }
};

const config: Linter.Config[] = [
  { name: "ts-only/exceptions", ignores: exceptions() },
  {
    name: "ts-only",
    files: ["**/*.{js,jsx,mjs,cjs}"],
    rules: {
      // Every file is a Program, so each JavaScript file ESLint is given is an error.
      "no-restricted-syntax": [
        "error",
        {
          selector: "Program",
          message: `This is JavaScript. Rename it to TypeScript, or list it in ${IGNORE_FILE} if it has to stay.`,
        },
      ],
    },
  },
];

export default config;
