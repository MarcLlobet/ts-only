// ESLint with the documented configuration: JavaScript is an error, and what a
// .tsonlyignore lists is not, exactly as for the ts-only command.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clean,
  makeRepo,
  must,
  readSnippet,
  sh,
  write,
} from "../lib/repository.ts";
import { install, writePackage } from "../lib/hooks.ts";

type Report = { filePath: string; messages: { message: string }[] }[];

/** A repository with `files`, tracked by git, the documented config and ESLint installed. */
const project = (
  files: Record<string, string>,
  config = "eslint",
  tools: string[] = [],
): string => {
  const dir = makeRepo({ ...clean, ...files });
  writePackage(dir);
  install(dir, "npm", { tools: ["eslint", "jiti", ...tools] });
  const { file, code } = readSnippet(config);
  write(dir, { [file]: code });
  must(dir, "git add -A");
  return dir;
};

/** The files ESLint reports, relative to the repository. */
const reported = (dir: string): string[] => {
  const { output } = sh(dir, "npx eslint . --format json");
  const report = JSON.parse(output.slice(output.indexOf("["))) as Report;
  return report
    .filter(({ messages }) => messages.length)
    .map(({ filePath }) => filePath.slice(dir.length + 1))
    .sort();
};

test("ESLint reports every JavaScript file, and no TypeScript one", () => {
  const dir = project({
    "a.js": "module.exports = 1;\n",
    "src/b.jsx": "export const b = 1;\n",
    "src/c.mjs": "export const c = 1;\n",
    "src/d.cjs": "module.exports = 1;\n",
  });
  assert.deepEqual(reported(dir), [
    "a.js",
    "src/b.jsx",
    "src/c.mjs",
    "src/d.cjs",
  ]);
  const failed = sh(dir, "npx eslint .");
  assert.equal(failed.status, 1, failed.output);
  assert.match(failed.output, /a\.js is JavaScript\. Rename it to a\.ts/);
  assert.match(failed.output, /ts-only\/no-javascript-files/);
});

test("what the documented .tsonlyignore lists is no error for ESLint, nested files included", () => {
  // The documented file is not named .tsonlyignore here: this repository's own check would read it.
  const dir = project({
    ".tsonlyignore": readSnippet("eslint-ignore").code,
    "packages/old/.tsonlyignore": "*.js\n",
    "legacy.js": "module.exports = 1;\n",
    "vite.config.mjs": "export default {};\n",
    "new.js": "module.exports = 1;\n",
    "packages/old/x.js": "module.exports = 1;\n",
    "packages/old/y.js": "module.exports = 1;\n",
    "packages/new/z.js": "module.exports = 1;\n",
  });
  const eslint = reported(dir);
  assert.deepEqual(eslint, ["new.js", "packages/new/z.js"]);

  // ts-only says the same.
  const command = sh(dir, "npx ts-only");
  assert.equal(command.status, 1, command.output);
  eslint.forEach((file) => assert.match(command.output, new RegExp(file)));
  ["legacy.js", "vite.config.mjs", "packages/old/"].forEach((file) =>
    assert.doesNotMatch(command.output, new RegExp(file)),
  );
});

test("with typescript-eslint, JavaScript is an error next to the TypeScript rules", () => {
  const dir = project(
    {
      "a.js": "module.exports = 1;\n",
      "src/index.ts": [
        "const unused = 1;",
        "export const answer: number = 42;",
        "",
      ].join("\n"),
    },
    "eslint-typescript",
    ["typescript-eslint", "typescript"],
  );
  const failed = sh(dir, "npx eslint .");
  assert.equal(failed.status, 1, failed.output);
  assert.match(failed.output, /a\.js is JavaScript\. Rename it to a\.ts/);
  assert.match(failed.output, /no-unused-vars/);
});
