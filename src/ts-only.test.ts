import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  findJavaScript,
  findUnusedIgnoreLines,
  suggestion,
} from "./ts-only.ts";
import { ignore } from "./ignore.ts";
import { report } from "./report.ts";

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
unused=0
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

test("ignore lists today's JavaScript so only new files fail", () => {
  const dir = repo({
    "a.js": "",
    "src/b.jsx": "",
    "src/#odd[1].js": "",
    "c.ts": "",
  });
  const listed = inRepo(dir, () => ignore());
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
  assert.throws(() => inRepo(dir, () => ignore()), /already exists/);
});

test("reports what git said instead of guessing", () => {
  const dir = repo({ "a.js": "" });
  fs.writeFileSync(path.join(dir, ".git", "HEAD"), "garbage");
  assert.throws(
    () => inRepo(dir, () => findJavaScript()),
    /not inside a git repository|git failed/,
  );
});

test("the CLI accepts several paths and ignore", () => {
  const dir = project();
  assert.equal(run("./cli.ts", ["src/old", "legacy"], dir).status, 1);
  assert.equal(
    run("./cli.ts", ["src/old", "src/vite.config.mjs"], dir).status,
    0,
  );
  const created = run("./cli.ts", ["ignore"], dir);
  assert.equal(created.status, 2, "project() already has a .tsonlyignore");
  assert.match(created.stderr, /already exists/);
  assert.match(created.stderr, /delete it and run `ts-only ignore` again/);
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

const withIgnore = () =>
  repo({
    ".tsonlyignore": `# Kept on purpose
/a.js
/gone.js
legacy/
!legacy/keep.js
/c.ts
pkg/x.js   
`,
    "a.js": "",
    "c.ts": "",
    "legacy/x.js": "",
    "legacy/keep.js": "",
    "pkg/x.js": "",
    "pkg/y.js": "",
    "src/.tsonlyignore": `old/
/missing.js
`,
    "src/old/d.js": "",
  });

test("reports the lines of a .tsonlyignore that match no JavaScript file", () => {
  const unused = inRepo(withIgnore(), () => findUnusedIgnoreLines());
  assert.deepEqual(unused, [
    { file: ".tsonlyignore", line: 3, pattern: "/gone.js" },
    { file: ".tsonlyignore", line: 6, pattern: "/c.ts" },
    { file: "src/.tsonlyignore", line: 2, pattern: "/missing.js" },
  ]);
});

test("a folder that now holds only TypeScript is unused too", () => {
  const dir = repo({
    ".tsonlyignore": "legacy/\n",
    "legacy/x.ts": "",
  });
  assert.deepEqual(
    inRepo(dir, () => findUnusedIgnoreLines()).map(({ pattern }) => pattern),
    ["legacy/"],
  );
});

test("only looks at the .tsonlyignore files inside the paths it is given", () => {
  const dir = withIgnore();
  assert.deepEqual(
    inRepo(dir, () => findUnusedIgnoreLines("src")).map(({ file }) => file),
    ["src/.tsonlyignore"],
  );
  assert.deepEqual(
    inRepo(dir, () => findUnusedIgnoreLines("pkg")),
    [],
  );
});

test("the report lists JavaScript files and unused lines together", () => {
  const { ok, lines } = report(
    ["a.js"],
    [{ file: ".tsonlyignore", line: 3, pattern: "/gone.js" }],
  );
  assert.equal(ok, false);
  assert.deepEqual(lines, [
    "🚨 1 JavaScript file found:",
    `  a.js: ${suggestion("a.js")}`,
    "🚨 1 unused line in .tsonlyignore:",
    "  .tsonlyignore:3: /gone.js matches no JavaScript file. Delete the line.",
  ]);
});

test("the CLI fails on an unused line, and passes once it is deleted", () => {
  const dir = repo({
    ".tsonlyignore": `/legacy.js
/converted.js
`,
    "legacy.js": "",
    "converted.ts": "",
  });
  const failing = run("./cli.ts", [], dir);
  assert.equal(failing.status, 1);
  assert.match(failing.stderr, /1 unused line in \.tsonlyignore/);
  assert.match(
    failing.stderr,
    /\.tsonlyignore:2: \/converted\.js matches no JavaScript file\. Delete the line\./,
  );

  fs.writeFileSync(path.join(dir, ".tsonlyignore"), "/legacy.js\n");
  assert.equal(run("./cli.ts", [], dir).status, 0);
});

test("ignore writes lines that are all in use", () => {
  const dir = repo({ "a.js": "", "src/b.mjs": "" });
  assert.equal(run("./cli.ts", ["ignore"], dir).status, 0);
  assert.equal(run("./cli.ts", [], dir).status, 0);
  fs.rmSync(path.join(dir, "a.js"));
  execFileSync("git", ["add", "-A"], { cwd: dir });
  const afterDelete = run("./cli.ts", [], dir);
  assert.equal(afterDelete.status, 1);
  assert.match(afterDelete.stderr, /\/a\.js matches no JavaScript file/);
});

test("what counts is what git tracks, not what is on disk", () => {
  const dir = repo({
    ".tsonlyignore": "/kept.js\n",
    "gone.js": "",
    "kept.js": "",
    "a.ts": "",
  });
  fs.rmSync(path.join(dir, "gone.js"));
  fs.rmSync(path.join(dir, "kept.js"));
  // Deleted from disk, but the deletion isn't staged: git still tracks both.
  assert.deepEqual(
    inRepo(dir, () => findJavaScript()),
    ["gone.js"],
  );
  assert.deepEqual(
    inRepo(dir, () => findUnusedIgnoreLines()),
    [],
    "/kept.js still matches a tracked file",
  );
  execFileSync("git", ["add", "-A"], { cwd: dir });
  assert.deepEqual(
    inRepo(dir, () => findJavaScript()),
    [],
  );
});

test("a tracked .tsonlyignore that is missing from disk makes no exceptions", () => {
  const dir = repo({ ".tsonlyignore": "/a.js\n", "a.js": "" });
  fs.rmSync(path.join(dir, ".tsonlyignore"));
  assert.deepEqual(
    inRepo(dir, () => findJavaScript()),
    ["a.js"],
  );
  assert.deepEqual(
    inRepo(dir, () => findUnusedIgnoreLines()),
    [],
  );
});

test("the Action annotates the unused line and counts it", () => {
  const dir = repo({
    ".tsonlyignore": `/a.js
/gone.js
`,
    "a.js": "",
  });
  const output = path.join(dir, ".output");
  const result = run("./action.ts", [], dir, { GITHUB_OUTPUT: output });
  assert.equal(result.status, 1);
  assert.match(
    result.stdout,
    /^::error file=\.tsonlyignore,line=2,title=Unused ignore line::\/gone\.js matches no JavaScript file\. Delete the line\.$/m,
  );
  assert.match(fs.readFileSync(output, "utf8"), /^unused=1$/m);
});

test("the old flag names still work, with a warning", () => {
  const dir = repo({ "a.js": "" });
  const old = run("./cli.ts", ["--init"], dir);
  assert.equal(old.status, 0, old.stderr);
  assert.match(old.stderr, /--init is now `ts-only ignore`/);
  assert.ok(fs.existsSync(path.join(dir, ".tsonlyignore")));
});
