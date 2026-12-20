// `ts-only/eslint`: an ESLint rule that reports a JavaScript file as an error,
// so an editor shows it as it is written. What counts as JavaScript is the
// check's own answer (src/ts-only.ts): the files git tracks, minus the ones a
// .tsonlyignore lists. ESLint only runs the rule on the files it is told to
// lint, so the recommended config asks for every JavaScript extension.
import path from "node:path";
import type { Rule } from "eslint";
import { findJavaScript } from "./ts-only.ts";
import { suggestion } from "./report.ts";
import { packageVersion } from "./version.ts";

/** How long the list of JavaScript files is reused: one lint run, not a whole editor session. */
const FRESH_MS = 1000;

type Listed = { at: number; files: Set<string> };

const cache = new Map<string, Listed>();

/** The absolute paths of the JavaScript files git tracks under the current folder. */
const listed = (cwd: string): Set<string> => {
  const known = cache.get(cwd);
  if (known && Date.now() - known.at < FRESH_MS) return known.files;
  const files = new Set(
    findJavaScript(".").map((file) => path.resolve(cwd, file)),
  );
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
      if (!listed(cwd).has(path.resolve(context.filename))) return;
      const file = path
        .relative(cwd, context.filename)
        .split(path.sep)
        .join("/");
      context.report({
        node,
        loc: { line: 1, column: 0 },
        messageId: "javascript",
        data: { file, hint: suggestion(file) },
      });
    },
  }),
};

const plugin = {
  meta: { name: "ts-only", version: packageVersion() },
  rules: { "no-javascript-files": noJavaScriptFiles },
};

export default {
  ...plugin,
  configs: {
    /** Every JavaScript file ESLint can be given, with the rule as an error. */
    recommended: [
      {
        name: "ts-only/recommended",
        files: ["**/*.{js,jsx,mjs,cjs}"],
        plugins: { "ts-only": plugin },
        rules: { "ts-only/no-javascript-files": "error" },
      },
    ],
  },
};
