// Shared by every end-to-end test: read the documented examples, build throwaway
// git repositories around them, pack the CLI, and run real tools.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type Result = { status: number | null; output: string };
export type Files = Record<string, string>;

export const root = path.resolve(import.meta.dirname, "..");

/** What a user's shell has: no GIT_* from an enclosing git hook, no npm_* from a package script. */
const cleanEnv = (): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.startsWith("GIT_") && !name.startsWith("npm_"),
    ),
  );

export const run = (
  command: string,
  args: string[],
  { cwd, env }: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
): Result => {
  const { status, stdout, stderr, error } = spawnSync(command, args, {
    cwd,
    env: { ...cleanEnv(), ...env },
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return {
    status: error ? null : status,
    output: `${stdout}${stderr}${error ? String(error) : ""}`,
  };
};

export const sh = (
  cwd: string,
  command: string,
  env: NodeJS.ProcessEnv = {},
): Result => run("sh", ["-c", command], { cwd, env: { CI: "1", ...env } });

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
  return path.join(tarballs, output.trim().split("\n").at(-1) ?? "");
};

// ---- a throwaway repository ---------------------------------------------

export const write = (dir: string, files: Files): void =>
  Object.entries(files).forEach(([file, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  });

/** An initialised repository holding `files`, nothing committed. */
export const makeRepo = (files: Files = {}): string => {
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-e2e-")),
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

/** Stage everything and try to commit, the way a user does. */
export const commit = (dir: string, message: string): Result =>
  sh(dir, `git add -A && git commit -q -m ${JSON.stringify(message)}`);

/** A repository with `files` committed; `origin` points at a plausible URL because some runners read it. */
export const committedRepo = (files: Files, remote: string): string => {
  const dir = makeRepo(files);
  must(dir, `git remote add origin ${remote}`);
  assert.equal(commit(dir, "fixture").status, 0);
  return dir;
};

export const clean: Files = {
  "package.json": eol(JSON.stringify({ name: "fixture", private: true })),
  "src/index.ts": "export const answer: number = 42;\n",
};
export const dirty: Files = {
  ...clean,
  "src/legacy.js": "module.exports = 42;\n",
};
