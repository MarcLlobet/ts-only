// Runs the tests of src/ the way the compatibility jobs do: in a copy of the
// repository, with nothing installed. A test that needs a dependency fails
// here, on your machine, instead of in the Windows and git 2.0 jobs.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// A git hook exports GIT_DIR and friends, which would point git at this repository.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, env, encoding: "utf8" });

const root = process.cwd();
const copy = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-bare-"));

// What git tracks and what is new, but not node_modules or dist.
git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard")
  .split("\0")
  .filter((file) => file !== "" && fs.existsSync(path.join(root, file)))
  .forEach((file) => {
    fs.mkdirSync(path.dirname(path.join(copy, file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(copy, file));
  });
git(copy, "init", "-q");
git(copy, "add", "-A");

const { status } = spawnSync(
  process.execPath,
  ["--test", ...fs.globSync("src/*.test.ts", { cwd: copy })],
  { cwd: copy, env, stdio: "inherit" },
);
fs.rmSync(copy, { recursive: true, force: true });
process.exitCode = status ?? 1;
