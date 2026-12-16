import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  addFile,
  annotations,
  ignoreFile,
  ignoreFileLines,
  initialRepo,
  javaScriptFiles,
  parseName,
  removeFile,
  removeIgnoreLine,
  renameToTypeScript,
  run,
  type Repo,
} from "./demo.ts";

// A git hook exports GIT_DIR and friends, which would point the repo below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

test("the demo starts with a JavaScript file that fails the check", () => {
  const { ok, lines } = run(initialRepo);
  assert.equal(ok, false);
  assert.match(lines.join("\n"), /1 JavaScript file found/);
  assert.match(lines.join("\n"), /✗ src\/legacy\.js → legacy\.ts/);
});

test("removing, renaming or ignoring the file makes the check pass", () => {
  const file = "src/legacy.js";
  assert.equal(run(removeFile(initialRepo, file)).ok, true);
  assert.equal(run(ignoreFile(initialRepo, file)).ok, true);

  const renamed = renameToTypeScript(initialRepo, file);
  assert.equal(run(renamed).ok, true);
  assert.ok(renamed.files.includes("src/legacy.ts"));
});

test("converting a file you ignored leaves an unused line, until you delete it", () => {
  const ignored = ignoreFile(initialRepo, "src/legacy.js");
  const converted = renameToTypeScript(ignored, "src/legacy.js");
  const { ok, lines } = run(converted);
  assert.equal(ok, false);
  assert.deepEqual(lines, [
    "FAIL 1 unused line in .tsonlyignore",
    "",
    "  ✗ .tsonlyignore:1  /src/legacy.js  migrated to legacy.ts",
    "",
    "  Delete this line from .tsonlyignore.",
    "",
    " Files  5 passed (5)",
    "Ignore  1 unused line",
  ]);
  assert.deepEqual(
    annotations(converted).map(({ title, file }) => [title, file]),
    [["Unused ignore line", ".tsonlyignore:1"]],
  );
  assert.equal(run(removeIgnoreLine(converted, "src/legacy.js")).ok, true);
});

test("adding a file breaks it again, and config files get their hint", () => {
  const repo = addFile(initialRepo, "./eslint.config.mjs");
  assert.deepEqual(javaScriptFiles(repo), [
    "eslint.config.mjs",
    "src/legacy.js",
  ]);
  assert.match(
    annotations(repo)
      .map(({ message }) => message)
      .join("\n"),
    /ESLint needs jiti/,
  );
});

test("rejects names that are not paths and ignores duplicates", () => {
  assert.equal(parseName("  "), undefined);
  assert.equal(parseName("my file.js"), undefined);
  assert.equal(parseName("../x.js"), undefined);
  assert.equal(parseName("/src/a.js"), "src/a.js");
  assert.equal(addFile(initialRepo, "src/legacy.js"), initialRepo);
});

test("the ignore file lists anchored paths", () => {
  assert.deepEqual(ignoreFileLines(ignoreFile(initialRepo, "src/legacy.js")), [
    "/src/legacy.js",
  ]);
});

const sayWhatTheCliSays = (repo: Repo): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-demo-"));
  repo.files.forEach((file) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), "");
  });
  if (repo.ignored.length) {
    fs.writeFileSync(
      path.join(dir, ".tsonlyignore"),
      [...ignoreFileLines(repo), ""].join("\n"),
    );
  }
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });

  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  const { stdout, stderr } = spawnSync("node", [cli], {
    cwd: dir,
    encoding: "utf8",
  });
  return (stderr || stdout).trimEnd();
};

test("the demo says exactly what the real CLI says", () => {
  const withConfig = addFile(initialRepo, "eslint.config.mjs");
  const ignoredThenConverted = renameToTypeScript(
    ignoreFile(withConfig, "src/legacy.js"),
    "src/legacy.js",
  );
  const clean = removeFile(initialRepo, "src/legacy.js");
  [withConfig, ignoredThenConverted, ignoreFile(initialRepo, "src/legacy.js"), clean].forEach((repo) =>
    assert.equal(sayWhatTheCliSays(repo), run(repo).lines.join("\n")),
  );
});
