// What `import … from "ts-only"` gives: the check itself, for code that wants
// its answer instead of its exit code. The CLI, the GitHub Action and the ESLint
// plugin (`ts-only/eslint`) are all built on these. What is exported here is
// public: changing it changes the package's major version.
export {
  check,
  findJavaScript,
  findUnusedIgnoreLines,
  IGNORE_FILE,
} from "./ts-only.ts";
export type { Result, UnusedLine } from "./report.ts";
