// Shared pieces of the Git hook tests: read the documented snippets, build a
// throwaway repository, install the packed CLI plus a tool, and commit for real.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type Result = { status: number | null; output: string };

const root = path.resolve(import.meta.dirname, "../..");

/** The environment of a user's shell: no GIT_* from an enclosing hook, no npm_* from a package script. */
const cleanEnv = (): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.startsWith("GIT_") && !name.startsWith("npm_"),
    ),
  );

export const sh = (
  cwd: string,
  command: string,
  env: NodeJS.ProcessEnv = {},
): Result => {
  const { status, stdout, stderr } = spawnSync("sh", ["-c", command], {
    cwd,
    encoding: "utf8",
    env: { ...cleanEnv(), CI: "1", ...env },
  });
  return { status, output: `${stdout}${stderr}` };
};

export const must = (
  cwd: string,
  command: string,
  env?: NodeJS.ProcessEnv,
): Result => {
  const result = sh(cwd, command, env);
  assert.equal(result.status, 0, [command, result.output].join("\n"));
  return result;
};

export const available = (command: string): boolean =>
  sh(root, `command -v ${command}`).status === 0;

// ---- the documentation --------------------------------------------------

export type Example = { lang: string; label: string; code: string };

export const examples = (page: string): Example[] =>
  [
    ...fs
      .readFileSync(path.join(root, "docs", `${page}.md`), "utf8")
      .matchAll(/^```(\S*)(?: \[([^\]]+)\])?\n([\s\S]*?)\n```$/gm),
  ].map(([, lang = "", label = "", code = ""]) => ({ lang, label, code }));

/** The one documented snippet with this label (and containing `needle`, when a label repeats). */
export const snippet = (page: string, label: string, needle = ""): string => {
  const found = examples(page).filter(
    (example) => example.label === label && example.code.includes(needle),
  );
  assert.equal(
    found.length,
    1,
    `expected one "${label}" example containing "${needle}" in docs/${page}.md, found ${found.length}`,
  );
  return found.map(({ code }) => code).join("");
};

/** A text file ends with a line break. */
export const eol = (text: string): string => [text, ""].join("\n");

export const json = (code: string): Record<string, unknown> =>
  JSON.parse(code) as Record<string, unknown>;

// ---- the package under test --------------------------------------------

const tarballs = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-pack-"));

/** The CLI as it would be published: `npm pack` of the current build (run `pnpm run build` first). */
export const pack = (): string => {
  assert.ok(
    fs.existsSync(path.join(root, "dist/cli.js")),
    "dist/ is missing: run `pnpm run build` first",
  );
  const { output } = must(
    root,
    `npm pack --ignore-scripts --silent --pack-destination ${tarballs}`,
  );
  const name = output.trim().split("\n").at(-1) ?? "";
  return path.join(tarballs, name);
};

// ---- a throwaway repository ---------------------------------------------

export const write = (dir: string, files: Record<string, string>): void =>
  Object.entries(files).forEach(([file, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  });

export const makeRepo = (files: Record<string, string> = {}): string => {
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-hooks-")),
  );
  must(
    dir,
    [
      "git init -q -b main",
      "git config user.name Test",
      "git config user.email test@example.com",
      "git config commit.gpgsign false",
    ].join(" && "),
  );
  write(dir, { ".gitignore": "node_modules\n", ...files });
  return dir;
};

export const readJson = (dir: string, file: string): Record<string, unknown> =>
  json(fs.readFileSync(path.join(dir, file), "utf8"));

export const PACKAGE = { name: "hooks-test", version: "1.0.0", private: true };

export const writePackage = (
  dir: string,
  extra: Record<string, unknown> = {},
): void =>
  write(dir, {
    "package.json": eol(JSON.stringify({ ...PACKAGE, ...extra }, null, 2)),
  });

// ---- package managers ---------------------------------------------------

export type Manager = "npm" | "pnpm" | "yarn" | "bun";

const ADD: Record<Manager, (packages: string) => string> = {
  npm: (packages) => `npm install --save-dev ${packages}`,
  pnpm: (packages) => `pnpm add --save-dev ${packages}`,
  yarn: (packages) => `yarn add --dev ${packages}`,
  bun: (packages) => `bun add --dev ${packages}`,
};

type InstallOptions = { tools: string[]; tarball: string; flags: string };

/** Install the packed CLI and the given tools as devDependencies, like a user would. */
export const install = (
  dir: string,
  manager: Manager,
  { tools = [], tarball = pack(), flags = "" }: Partial<InstallOptions> = {},
): void => {
  const target = manager === "yarn" ? `ts-only@file:${tarball}` : tarball;
  must(dir, `${ADD[manager]([target, ...tools].join(" "))} ${flags}`);
};

// ---- the three behaviours every hook must have ---------------------------

/** Stage everything and try to commit, the way a user does. */
export const commit = (dir: string, message: string): Result =>
  sh(dir, `git add -A && git commit -q -m ${JSON.stringify(message)}`);

export const headMessage = (dir: string): string =>
  must(dir, "git log -1 --format=%s").output.trim();

/**
 * (a) a TypeScript file commits, (b) a JavaScript file is rejected with
 * ts-only's message, (c) listing it in .tsonlyignore lets it through.
 * `attempt` is how the hook is triggered; by default a real `git commit`,
 * whose resulting history is checked too.
 */
export const assertBlocksJavaScript = (
  dir: string,
  attempt?: (message: string) => Result,
): void => {
  const run = attempt ?? ((message: string) => commit(dir, message));
  const head = (expected: string): void => {
    if (!attempt) assert.equal(headMessage(dir), expected);
  };

  write(dir, { "src/index.ts": "export const a = 1;\n" });
  const typescript = run("add typescript");
  assert.equal(typescript.status, 0, typescript.output);
  head("add typescript");

  write(dir, { "legacy.js": "module.exports = 1;\n" });
  const javascript = run("add javascript");
  assert.notEqual(javascript.status, 0, javascript.output);
  assert.match(javascript.output, /JavaScript file/);
  head("add typescript");

  write(dir, { ".tsonlyignore": "legacy.js\n" });
  const ignored = run("ignore legacy");
  assert.equal(ignored.status, 0, ignored.output);
  head("ignore legacy");
};
