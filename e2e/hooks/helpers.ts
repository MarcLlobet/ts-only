// Pieces specific to the Git hook tests: install the packed CLI plus a tool with a
// package manager, and check the three behaviours every hook must have.
import assert from "node:assert/strict";
import { pinnedVersion } from "../../site/tools.ts";
import { commit, eol, must, pack, write, type Result } from "../lib.ts";

const PACKAGE = { name: "hooks-test", version: "1.0.0", private: true };

export const writePackage = (
  dir: string,
  extra: Record<string, unknown> = {},
): void =>
  write(dir, {
    "package.json": eol(JSON.stringify({ ...PACKAGE, ...extra }, null, 2)),
  });

export type Manager = "npm" | "pnpm" | "yarn" | "bun";

const ADD: Record<Manager, (packages: string) => string> = {
  npm: (packages) => `npm install --save-dev ${packages}`,
  pnpm: (packages) => `pnpm add --save-dev ${packages}`,
  yarn: (packages) => `yarn add --dev ${packages}`,
  bun: (packages) => `bun add --dev ${packages}`,
};

type InstallOptions = { tools: string[]; tarball: string; flags: string };

/**
 * Install the packed CLI and the given tools as devDependencies, like a user
 * would, each at the version pinned in site/tools.ts.
 */
export const install = (
  dir: string,
  manager: Manager,
  { tools = [], tarball = pack(), flags = "" }: Partial<InstallOptions> = {},
): void => {
  const target = manager === "yarn" ? `ts-only@file:${tarball}` : tarball;
  const pinned = tools.map((tool) => `${tool}@${pinnedVersion(tool)}`);
  must(dir, `${ADD[manager]([target, ...pinned].join(" "))} ${flags}`);
};

const headMessage = (dir: string): string =>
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
  const trigger = attempt ?? ((message: string) => commit(dir, message));
  const head = (expected: string): void => {
    if (!attempt) assert.equal(headMessage(dir), expected);
  };

  write(dir, { "src/index.ts": "export const a = 1;\n" });
  const typescript = trigger("add typescript");
  assert.equal(typescript.status, 0, typescript.output);
  head("add typescript");

  write(dir, { "legacy.js": "module.exports = 1;\n" });
  const javascript = trigger("add javascript");
  assert.notEqual(javascript.status, 0, javascript.output);
  assert.match(javascript.output, /JavaScript file/);
  head("add typescript");

  write(dir, { ".tsonlyignore": "legacy.js\n" });
  const ignored = trigger("ignore legacy");
  assert.equal(ignored.status, 0, ignored.output);
  head("ignore legacy");
};
