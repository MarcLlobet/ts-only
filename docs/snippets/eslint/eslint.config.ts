import { execFileSync } from "node:child_process";

// The JavaScript files a .tsonlyignore lists: the command's own answer, nested files included.
const exceptions = execFileSync(
  "git",
  [
    "ls-files",
    "-z",
    "--cached",
    "--ignored",
    "--exclude-per-directory=.tsonlyignore",
  ],
  { cwd: import.meta.dirname, encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);

export default [
  { ignores: exceptions },
  {
    name: "ts-only",
    files: ["**/*.{js,jsx,mjs,cjs}"],
    rules: {
      // Every file is a Program, so every JavaScript file ESLint is given is an error.
      "no-restricted-syntax": [
        "error",
        {
          selector: "Program",
          message:
            "This is JavaScript. Rename it to TypeScript, or list it in .tsonlyignore if it has to stay.",
        },
      ],
    },
  },
];
