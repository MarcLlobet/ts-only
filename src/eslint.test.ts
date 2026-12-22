import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import plugin from "./eslint.ts";

// A git hook exports GIT_DIR and friends, which would point the repos below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

const HERE = path.dirname(fileURLToPath(import.meta.url));
// The compatibility jobs run these tests without installing anything.
const eslintUrl = (): string | undefined => {
  try {
    return pathToFileURL(createRequire(import.meta.url).resolve("eslint")).href;
  } catch {
    return undefined;
  }
};
const ESLINT = eslintUrl() ?? "";
const WITH_ESLINT = {
  skip: ESLINT === "" && "ESLint is not installed here; e2e/eslint runs it",
};
const PLUGIN = pathToFileURL(path.join(HERE, "eslint.ts")).href;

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

/**
 * Runs `steps` in a Node.js process started in `dir`, as ESLint is when an
 * editor starts it: each step may edit files, and `lint()` says which files
 * ESLint reports. Prints one list per `lint()`.
 */
const session = (dir: string, steps: string): string[][] => {
  const script = path.join(dir, "..", `${path.basename(dir)}-session.mjs`);
  fs.writeFileSync(
    script,
    `import fs from "node:fs";
import { ESLint } from ${JSON.stringify(ESLINT)};
import plugin from ${JSON.stringify(PLUGIN)};
const eslint = new ESLint({ cwd: process.cwd(), overrideConfigFile: true, overrideConfig: plugin.configs.recommended });
const out = [];
const lint = async () => {
  const results = await eslint.lintFiles(["."]);
  out.push(results.filter((r) => r.messages.length).map((r) => r.filePath.slice(process.cwd().length + 1) + ": " + r.messages.map((m) => m.message).join("; ")).sort());
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
${steps}
console.log(JSON.stringify(out));
`,
  );
  return JSON.parse(
    execFileSync(process.execPath, [script], { cwd: dir, encoding: "utf8" }),
  ) as string[][];
};

/** The files of the lines a session reported (`file: message`). */
const names = (lines: string[] = []): string[] =>
  lines.map((line) => {
    const [name = ""] = line.split(":");
    return name;
  });

const fix = (file: string, to: string): string =>
  `${file} is JavaScript. Rename it to ${to}, or add it to .tsonlyignore if it has to stay JavaScript.`;

test(
  "reports each JavaScript file git tracks, with its TypeScript name",
  WITH_ESLINT,
  () => {
    const dir = dirWith({
      "a.js": "",
      "src/b.jsx": "",
      "src/c.mjs": "",
      "src/d.cjs": "",
      "e.ts": "export {};\n",
    });
    assert.deepEqual(session(dir, "await lint();"), [
      [
        `a.js: ${fix("a.js", "a.ts")}`,
        `src/b.jsx: ${fix("src/b.jsx", "b.tsx")}`,
        `src/c.mjs: ${fix("src/c.mjs", "c.mts")}`,
        `src/d.cjs: ${fix("src/d.cjs", "d.cts")}`,
      ],
    ]);
  },
);

test(
  "agrees with the check: a .tsonlyignore line, nested ones too, and an untracked file are no error",
  WITH_ESLINT,
  () => {
    const dir = dirWith({
      ".tsonlyignore": ["/legacy.js", ""].join("\n"),
      "packages/old/.tsonlyignore": ["*.js", ""].join("\n"),
      "legacy.js": "",
      "new.js": "",
      "packages/old/x.js": "",
      "packages/new/y.js": "",
    });
    fs.writeFileSync(path.join(dir, "scratch.js"), "");
    const [reported] = session(dir, "await lint();");
    assert.deepEqual(names(reported), ["new.js", "packages/new/y.js"]);
  },
);

test(
  "a line added to a .tsonlyignore counts a moment later, without restarting ESLint",
  WITH_ESLINT,
  () => {
    const dir = dirWith({ "a.js": "", "b.js": "" });
    const [before, after] = session(
      dir,
      `await lint();
fs.writeFileSync(".tsonlyignore", ${JSON.stringify(["/a.js", ""].join("\n"))});
await wait(1100);
await lint();`,
    );
    assert.deepEqual(names(before), ["a.js", "b.js"]);
    assert.deepEqual(names(after), ["b.js"]);
  },
);

test(
  "outside a git repository every JavaScript file is reported, and nothing throws",
  WITH_ESLINT,
  () => {
    const dir = dirWith({ "a.js": "", "b.ts": "" }, false);
    const [reported] = session(dir, "await lint();");
    assert.deepEqual(names(reported), ["a.js"]);
  },
);

test("the plugin names its rule and its version, and recommends it for every JavaScript extension", () => {
  assert.deepEqual(Object.keys(plugin.rules), ["no-javascript-files"]);
  assert.equal(plugin.meta.name, "ts-only");
  assert.match(plugin.meta.version, /^\d+\.\d+\.\d+/);
  const [config] = plugin.configs.recommended;
  assert.deepEqual(config?.files, ["**/*.{js,jsx,mjs,cjs}"]);
  assert.equal(config?.rules?.["ts-only/no-javascript-files"], "error");
});

test("package.json exports only ESLint's plugin, and keeps ESLint optional", () => {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(HERE, "../package.json"), "utf8"),
  ) as {
    exports: Record<string, unknown>;
    peerDependenciesMeta: Record<string, { optional: boolean }>;
    dependencies?: unknown;
  };
  assert.deepEqual(Object.keys(pkg.exports), ["./eslint", "./package.json"]);
  assert.equal(pkg.peerDependenciesMeta["eslint"]?.optional, true);
  assert.equal(pkg.dependencies, undefined, "still no dependencies");
});
