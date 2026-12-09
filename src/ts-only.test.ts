import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findJavaScript, init, suggestion } from "./ts-only.ts";

// A git hook exports GIT_DIR, GIT_INDEX_FILE and friends, which would make the
// throwaway repos below point at the repository being committed to.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

const repo = (files: Record<string, string>, untracked: string[] = []) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-"));
  Object.entries(files).forEach(([file, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  untracked.forEach((file) => fs.writeFileSync(path.join(dir, file), ""));
  return dir;
};

const inRepo = <T>(dir: string, fn: () => T): T => {
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    return fn();
  } finally {
    process.chdir(cwd);
  }
};

const project = () =>
  repo(
    {
      ".tsonlyignore": `legacy/*
!legacy/keep.js
*.config.mjs
`,
      "src/.tsonlyignore": "old/\n",
      "a.js": "",
      "b.ts": "",
      "legacy/x.js": "",
      "legacy/keep.js": "",
      "src/c.jsx": "",
      "src/old/d.js": "",
      "src/vite.config.mjs": "",
    },
    ["untracked.js"],
  );

test("finds tracked JavaScript, honouring .tsonlyignore like .gitignore", () => {
  const dir = project();
  assert.deepEqual(
    inRepo(dir, () => findJavaScript()),
    ["a.js", "legacy/keep.js", "src/c.jsx"],
  );
  assert.deepEqual(
    inRepo(dir, () => findJavaScript("src")),
    ["src/c.jsx"],
  );
  assert.deepEqual(
    inRepo(dir, () => findJavaScript("a.js")),
    ["a.js"],
  );
});

test("explains a missing path or a folder outside git", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-"));
  assert.throws(
    () => inRepo(dir, () => findJavaScript("nope")),
    /does not exist/,
  );
  assert.throws(
    () => inRepo(dir, () => findJavaScript()),
    /not inside a git repository/,
  );
});

test("suggests the TypeScript file name", () => {
  assert.match(suggestion("src/app.jsx"), /^Rename it to app\.tsx,/);
  assert.match(suggestion("vite.config.mjs"), /vite\.config\.mts/);
});

const run = (script: string, args: string[], cwd: string, env = {}) =>
  spawnSync(
    "node",
    [fileURLToPath(new URL(script, import.meta.url)), ...args],
    {
      cwd,
      encoding: "utf8",
      env: { ...process.env, ...env },
    },
  );

test("the CLI takes an optional path and exits with 1 when JavaScript is found", () => {
  const dir = project();
  const all = run("./cli.ts", [], dir);
  assert.equal(all.status, 1);
  assert.match(all.stderr, /3 JavaScript files found/);
  assert.match(all.stderr, /a\.js: Rename it to a\.ts/);

  assert.equal(run("./cli.ts", ["src/old"], dir).status, 0);
  assert.equal(run("./cli.ts", ["missing"], dir).status, 2);
});

test("the Action annotates each file and writes the outputs", () => {
  const dir = project();
  const output = path.join(dir, ".output");
  const result = run("./action.ts", [], dir, {
    INPUT_PATH: "src",
    GITHUB_OUTPUT: output,
  });
  assert.equal(result.status, 1);
  assert.match(
    result.stdout,
    /^::error file=src\/c\.jsx,title=JavaScript file::/m,
  );
  assert.equal(
    fs.readFileSync(output, "utf8"),
    `count=1
files=["src/c.jsx"]
`,
  );
});

test("checks several paths at once without repeating files", () => {
  const dir = project();
  assert.deepEqual(
    inRepo(dir, () => findJavaScript(["src", "a.js", "src/c.jsx"])),
    ["a.js", "src/c.jsx"],
  );
  assert.throws(
    () => inRepo(dir, () => findJavaScript(["src", "nope"])),
    /nope does not exist/,
  );
});

test("--init lists today's JavaScript so only new files fail", () => {
  const dir = repo({
    "a.js": "",
    "src/b.jsx": "",
    "src/#odd[1].js": "",
    "c.ts": "",
  });
  const listed = inRepo(dir, () => init());
  assert.deepEqual([...listed].sort(), ["a.js", "src/#odd[1].js", "src/b.jsx"]);
  assert.deepEqual(
    inRepo(dir, () => findJavaScript()),
    [],
  );

  fs.writeFileSync(path.join(dir, "new.js"), "");
  execFileSync("git", ["add", "new.js"], { cwd: dir });
  assert.deepEqual(
    inRepo(dir, () => findJavaScript()),
    ["new.js"],
  );
  assert.throws(() => inRepo(dir, () => init()), /already exists/);
});

test("reports what git said instead of guessing", () => {
  const dir = repo({ "a.js": "" });
  fs.writeFileSync(path.join(dir, ".git", "HEAD"), "garbage");
  assert.throws(
    () => inRepo(dir, () => findJavaScript()),
    /not inside a git repository|git failed/,
  );
});

test("the CLI accepts several paths and --init", () => {
  const dir = project();
  assert.equal(run("./cli.ts", ["src/old", "legacy"], dir).status, 1);
  assert.equal(
    run("./cli.ts", ["src/old", "src/vite.config.mjs"], dir).status,
    0,
  );
  const created = run("./cli.ts", ["--init"], dir);
  assert.equal(created.status, 2, "project() already has a .tsonlyignore");
  assert.match(created.stderr, /already exists/);
  assert.match(created.stderr, /delete it and run --init again/);
});

test("explains what a config file needs", () => {
  assert.match(
    suggestion("eslint.config.mjs"),
    /eslint\.config\.mts.*jiti.*22\.18/,
  );
  assert.match(
    suggestion("scripts/check.mjs"),
    /^Rename it to check\.mts, or add it to \.tsonlyignore if it has to stay JavaScript\.$/,
  );
});
