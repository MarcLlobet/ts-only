// `ts-only/eslint`: an ESLint rule that reports a JavaScript file as an error,
// so an editor shows it as it is written. What counts as JavaScript is the
// check's own answer (src/ts-only.ts): the files git tracks, minus the ones a
// .tsonlyignore lists, so ESLint, the command and CI always agree. ESLint only
// runs a rule on the files it is told to lint, so the recommended config asks
// for every JavaScript extension.
import path from "node:path";
import type { Linter, Rule } from "eslint";
import { suggestion } from "./report.ts";
import { findJavaScript } from "./ts-only.ts";
import { packageVersion } from "./version.ts";

/** How long the list is reused: one lint run, not a whole editor session, so a new .tsonlyignore line counts. */
const FRESH_MS = 1000;

type Listed = { at: number; files?: Set<string> };

const cache = new Map<string, Listed>();

/**
 * The absolute paths of the JavaScript files under `cwd` that fail the check.
 * Undefined without git, or outside a repository: there is no list to ask, so
 * every JavaScript file ESLint is given is reported rather than skipped.
 */
const failing = (cwd: string): Set<string> | undefined => {
  const known = cache.get(cwd);
  if (known && Date.now() - known.at < FRESH_MS) return known.files;
  const files = (() => {
    try {
      return new Set(
        findJavaScript(".").map((file) => path.resolve(cwd, file)),
      );
    } catch {
      return undefined;
    }
  })();
  // eslint-disable-next-line functional/immutable-data -- a cache is state
  cache.set(cwd, { at: Date.now(), files });
  return files;
};

const noJavaScriptFiles: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow JavaScript files: the ones git tracks that no .tsonlyignore lists",
    },
    schema: [],
    messages: { javascript: "{{ file }} is JavaScript. {{ hint }}" },
  },
  create: (context) => ({
    Program: (node) => {
      const cwd = process.cwd();
      const file = path.resolve(context.filename);
      const listed = failing(cwd);
      if (
        listed ? !listed.has(file) : path.relative(cwd, file).startsWith("..")
      )
        return;
      const name = path.relative(cwd, file).split(path.sep).join("/");
      context.report({
        node,
        loc: { line: 1, column: 0 },
        messageId: "javascript",
        data: { file: name, hint: suggestion(name) },
      });
    },
  }),
};

type TsOnly = {
  meta: { name: string; version: string };
  rules: Record<string, Rule.RuleModule>;
  configs: { recommended: Linter.Config[] };
};

const plugin = {
  meta: { name: "ts-only", version: packageVersion() },
  rules: { "no-javascript-files": noJavaScriptFiles },
};

const recommended: Linter.Config[] = [
  {
    name: "ts-only/recommended",
    files: ["**/*.{js,jsx,mjs,cjs}"],
    plugins: { "ts-only": plugin },
    rules: { "ts-only/no-javascript-files": "error" },
  },
];

const tsOnly: TsOnly = { ...plugin, configs: { recommended } };

export default tsOnly;
