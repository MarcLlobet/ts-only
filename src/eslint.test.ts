import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// A git hook exports GIT_DIR and friends, which would point the repos below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

const MODULE = pathToFileURL(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "eslint.ts"),
).href;

/** The config as ESLint gets it when it loads it in `dir`: the module reads git when it is imported. */
const loadIn = (dir: string): { name: string; ignores?: string[] }[] =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `const { default: config } = await import(${JSON.stringify(MODULE)}); console.log(JSON.stringify(config));`,
      ],
      { cwd: dir, encoding: "utf8" },
    ),
  ) as { name: string; ignores?: string[] }[];

const dirWith = (files: Record<string, string>, git = true): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-eslint-"));
  Object.entries(files).forEach(([file, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  });
  if (git) {
    execFileSync("git", ["init", "-q"], { cwd: dir });
    execFileSync("git", ["add", "-A"], { cwd: dir });
  }
  return dir;
};

test("the config is the exceptions, then the rule for every JavaScript extension", () => {
  const [exceptions, rule] = loadIn(dirWith({ "a.ts": "" }));
  assert.equal(exceptions?.name, "ts-only/exceptions");
  assert.deepEqual(exceptions?.ignores, []);
  assert.equal(rule?.name, "ts-only");
  assert.deepEqual((rule as { files?: string[] }).files, [
    "**/*.{js,jsx,mjs,cjs}",
  ]);
});

test("the exceptions are what the .tsonlyignore files list, nested ones too", () => {
  const dir = dirWith({
    ".tsonlyignore": ["/legacy.js", ""].join("\n"),
    "packages/old/.tsonlyignore": ["*.js", ""].join("\n"),
    "legacy.js": "",
    "new.js": "",
    "packages/old/x.js": "",
    "packages/new/y.js": "",
  });
  const [exceptions] = loadIn(dir);
  assert.deepEqual([...(exceptions?.ignores ?? [])].sort(), [
    "legacy.js",
    "packages/old/x.js",
  ]);
});

test("outside a git repository nothing is excepted, and loading still works", () => {
  const [exceptions] = loadIn(dirWith({ "a.js": "" }, false));
  assert.deepEqual(exceptions?.ignores, []);
});

test("package.json exports only ESLint's config, and keeps ESLint optional", () => {
  const pkg = JSON.parse(
    fs.readFileSync(
      path.join(
        path.dirname(fileURLToPath(import.meta.url)),
        "../package.json",
      ),
      "utf8",
    ),
  ) as {
    exports: Record<string, unknown>;
    peerDependenciesMeta: Record<string, { optional: boolean }>;
    dependencies?: unknown;
  };
  assert.deepEqual(Object.keys(pkg.exports), ["./eslint", "./package.json"]);
  assert.equal(pkg.peerDependenciesMeta["eslint"]?.optional, true);
  assert.equal(pkg.dependencies, undefined, "still no dependencies");
});
