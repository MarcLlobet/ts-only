// Installs the packed tarball into a throwaway project and runs the published
// CLI, so a broken build or a missing file in "files" fails before release.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const sh = (cwd: string, command: string, ...args: string[]) =>
  execFileSync(command, args, { cwd, encoding: "utf8" }).trim();

const root = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-smoke-"));
const [{ filename: tarball }] = JSON.parse(
  sh(root, "npm", "pack", "--json", "--pack-destination", tmp),
) as { filename: string }[];

const project = path.join(tmp, "project");
fs.mkdirSync(project);
sh(project, "git", "init", "-q");
sh(project, "npm", "init", "-y", "--silent");
sh(project, "npm", "install", "--silent", path.join(tmp, tarball));
fs.writeFileSync(path.join(project, "legacy.js"), "");
sh(project, "git", "add", "-A");

const cli = (...args: string[]) =>
  spawnSync(path.join(project, "node_modules/.bin/ts-only"), args, {
    cwd: project,
    encoding: "utf8",
  });

assert.equal(cli().status, 1, "finds legacy.js");
assert.match(cli().stderr, /legacy\.js: Rename it to legacy\.ts/);
assert.equal(cli("--ignore").status, 0, "--ignore succeeds");
assert.equal(cli().status, 0, "clean after --ignore");
assert.equal(cli("missing").status, 2, "missing path is an error");
console.log("✅ Packed CLI works");
