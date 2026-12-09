// lint-staged with the documented configuration, called from a Husky hook.
import assert from "node:assert/strict";
import { test } from "node:test";
import { commit, json, makeRepo, must, sh, snippet, write } from "../lib.ts";
import { install, writePackage } from "./helpers.ts";

const PAGE = "integrations/local";

test("lint-staged: passes staged JavaScript to ts-only, and only then", () => {
  const dir = makeRepo();
  writePackage(dir, json(snippet(PAGE, "package.json", "lint-staged")));
  install(dir, "npm", { tools: ["husky", "lint-staged"] });
  must(dir, "npx husky");
  write(dir, { ".husky/pre-commit": "npx lint-staged\n" });

  // Nothing staged matches the pattern, so ts-only is not run at all.
  write(dir, { "src/index.ts": "export const a = 1;\n" });
  const typescript = commit(dir, "add typescript");
  assert.equal(typescript.status, 0, typescript.output);
  assert.match(typescript.output, /could not find any staged files matching/i);
  assert.doesNotMatch(typescript.output, /No JavaScript files found/);

  // A staged JavaScript file triggers ts-only, which rejects it.
  write(dir, { "legacy.js": "module.exports = 1;\n" });
  const javascript = commit(dir, "add javascript");
  assert.notEqual(javascript.status, 0, javascript.output);
  assert.match(javascript.output, /JavaScript file/);

  // Listed in .tsonlyignore, the same staged file passes.
  write(dir, { ".tsonlyignore": "legacy.js\n" });
  const ignored = commit(dir, "ignore legacy");
  assert.equal(ignored.status, 0, ignored.output);
  assert.equal(
    sh(dir, "git log -1 --format=%s").output.trim(),
    "ignore legacy",
  );
});
