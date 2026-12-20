import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as api from "./index.ts";
import plugin from "./eslint.ts";

// A git hook exports GIT_DIR and friends, which would point the repos below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ESLINT = pathToFileURL(
  createRequire(import.meta.url).resolve("eslint"),
).href;

/** A repository with these files; the ones in `untracked` are not added to git. */
const repo = (
  files: Record<string, string>,
  untracked: string[] = [],
): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-eslint-"));
  Object.entries(files).forEach(([file, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync(
    "git",
    ["add", "-A", ...untracked.flatMap((file) => ["--", `:!${file}`])],
    {
      cwd: dir,
    },
  );
  return dir;
};

/**
 * What ESLint says about every file of `dir`, as `file: messages`, run as a
 * user would: from the repository, with the plugin's recommended config.
 */
const lint = (dir: string): Record<string, string[]> => {
  const script = path.join(dir, "..", `${path.basename(dir)}-lint.mjs`);
  fs.writeFileSync(
    script,
    `import { ESLint } from ${JSON.stringify(ESLINT)};
import plugin from ${JSON.stringify(pathToFileURL(path.join(HERE, "eslint.ts")).href)};
const eslint = new ESLint({ cwd: process.cwd(), overrideConfigFile: true, overrideConfig: plugin.configs.recommended });
const results = await eslint.lintFiles(["."]);
console.log(JSON.stringify(Object.fromEntries(results.map((r) => [r.filePath.slice(process.cwd().length + 1), r.messages.map((m) => m.message)]))));
`,
  );
  return JSON.parse(
    execFileSync(process.execPath, [script], { cwd: dir, encoding: "utf8" }),
  ) as Record<string, string[]>;
};

test("the package's entry point exports the check", () => {
  assert.deepEqual(Object.keys(api).sort(), [
    "IGNORE_FILE",
    "check",
    "findJavaScript",
    "findUnusedIgnoreLines",
  ]);
});

test("reports each JavaScript file git tracks, with how to fix it", () => {
  const dir = repo({
    "a.js": "",
    "src/b.jsx": "",
    "src/c.mjs": "",
    "src/d.cjs": "",
    "e.ts": "export {};\n",
  });
  assert.deepEqual(lint(dir), {
    "a.js": [
      "a.js is JavaScript. Rename it to a.ts, or add it to .tsonlyignore if it has to stay JavaScript.",
    ],
    "src/b.jsx": [
      "src/b.jsx is JavaScript. Rename it to b.tsx, or add it to .tsonlyignore if it has to stay JavaScript.",
    ],
    "src/c.mjs": [
      "src/c.mjs is JavaScript. Rename it to c.mts, or add it to .tsonlyignore if it has to stay JavaScript.",
    ],
    "src/d.cjs": [
      "src/d.cjs is JavaScript. Rename it to d.cts, or add it to .tsonlyignore if it has to stay JavaScript.",
    ],
  });
});

test("agrees with the check: a .tsonlyignore line and an untracked file are no error", () => {
  const dir = repo(
    {
      ".tsonlyignore": "/legacy.js\n",
      "legacy.js": "",
      "new.js": "",
      "scratch.js": "",
    },
    ["scratch.js"],
  );
  const messages = lint(dir);
  assert.deepEqual(messages["legacy.js"], []);
  assert.equal(messages["new.js"]?.length, 1);
  assert.equal(messages["scratch.js"]?.length, 0, "git does not track it");
  // The same answer the CLI and the Action get.
  assert.deepEqual(
    Object.keys(messages).filter((file) => messages[file]?.length),
    ["new.js"],
  );
});

test("the plugin names its rule, its version and a recommended config", () => {
  assert.deepEqual(Object.keys(plugin.rules), ["no-javascript-files"]);
  assert.equal(plugin.meta.name, "ts-only");
  assert.match(plugin.meta.version, /^\d+\.\d+\.\d+/);
  const [config] = plugin.configs.recommended;
  assert.deepEqual(config?.files, ["**/*.{js,jsx,mjs,cjs}"]);
  assert.equal(config?.rules["ts-only/no-javascript-files"], "error");
});

test("package.json exposes the entry points and keeps ESLint optional", () => {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(HERE, "../package.json"), "utf8"),
  ) as {
    exports: Record<string, unknown>;
    peerDependenciesMeta: Record<string, { optional: boolean }>;
    dependencies?: unknown;
  };
  assert.deepEqual(Object.keys(pkg.exports), [
    ".",
    "./eslint",
    "./package.json",
  ]);
  assert.equal(pkg.peerDependenciesMeta["eslint"]?.optional, true);
  assert.equal(pkg.dependencies, undefined, "still no dependencies");
});
