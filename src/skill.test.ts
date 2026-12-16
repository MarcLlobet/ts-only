import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  compareVersions,
  installMessage,
  installSkill,
  stamp,
  stampedVersion,
} from "./skill.ts";
import { packageVersion } from "./version.ts";

const packaged = fs.readFileSync("skills/ts-only/SKILL.md", "utf8");
const tmp = (): string =>
  fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-skill-"));
const installed = (dir: string): string =>
  fs.readFileSync(path.join(dir, "ts-only", "SKILL.md"), "utf8");
const handWritten = (dir: string, content: string): void => {
  fs.mkdirSync(path.join(dir, "ts-only"), { recursive: true });
  fs.writeFileSync(path.join(dir, "ts-only", "SKILL.md"), content);
};

test("the packaged skill has no version: the installer adds it", () => {
  // Whatever line endings this checkout has (CRLF on Windows), test both.
  const lf = packaged.replace(/\r\n/g, "\n");
  assert.equal(stampedVersion(lf), undefined);
  const stamped = stamp(lf, "2.3.0");
  assert.equal(stampedVersion(stamped), "2.3.0");
  assert.match(stamped, /^---\nname: ts-only\n/);
  assert.ok(stamped.endsWith(lf.slice(lf.indexOf("\n---", 4))));
});

test("stamps a CRLF skill and keeps its line endings", () => {
  const crlf = packaged.replace(/\r?\n/g, "\r\n");
  const stamped = stamp(crlf, "2.3.0");
  assert.equal(stampedVersion(stamped), "2.3.0");
  assert.match(stamped, /^---\r\nname: ts-only\r\n/);
  assert.doesNotMatch(stamped, /[^\r]\n/);
});

test("reads the version only from metadata in the frontmatter", () => {
  assert.equal(
    stampedVersion(`---
name: x
metadata:
  author: someone
  version: "1.2.3"
---
`),
    "1.2.3",
  );
  assert.equal(
    stampedVersion(`---
name: x
---
version: 9.9.9
`),
    undefined,
  );
});

test("compares versions by their numbers", () => {
  assert.ok(compareVersions("2.10.0", "2.9.1") > 0);
  assert.ok(compareVersions("2.1.0", "2.3.0") < 0);
  assert.equal(compareVersions("2.3.0", "2.3.0"), 0);
  assert.equal(compareVersions("2.3.0-beta.1", "2.3.0"), 0);
});

test("installs into a folder that is always called ts-only", () => {
  const dir = tmp();
  const result = installSkill(dir, { version: "2.3.0" });
  assert.deepEqual(result, { status: "installed", to: "2.3.0" });
  assert.equal(stampedVersion(installed(dir)), "2.3.0");
  assert.deepEqual(fs.readdirSync(dir), ["ts-only"]);
});

test("replaces an older copy, removing files the new one doesn't have", () => {
  const dir = tmp();
  installSkill(dir, { version: "2.1.0" });
  fs.writeFileSync(path.join(dir, "ts-only", "old-notes.md"), "stale");
  const result = installSkill(dir, { version: "2.3.0" });
  assert.deepEqual(result, { status: "updated", from: "2.1.0", to: "2.3.0" });
  assert.equal(stampedVersion(installed(dir)), "2.3.0");
  assert.ok(!fs.existsSync(path.join(dir, "ts-only", "old-notes.md")));
});

test("leaves the same version alone", () => {
  const dir = tmp();
  installSkill(dir, { version: "2.3.0" });
  handWritten(dir, [installed(dir), "A local note.", ""].join("\n"));
  const result = installSkill(dir, { version: "2.3.0", force: true });
  assert.deepEqual(result, { status: "current", to: "2.3.0" });
  assert.match(installed(dir), /A local note/);
});

test("doesn't downgrade a newer copy unless forced", () => {
  const dir = tmp();
  installSkill(dir, { version: "3.0.0" });
  assert.deepEqual(installSkill(dir, { version: "2.3.0" }), {
    status: "newer",
    from: "3.0.0",
    to: "2.3.0",
  });
  assert.equal(stampedVersion(installed(dir)), "3.0.0");
  assert.deepEqual(installSkill(dir, { version: "2.3.0", force: true }), {
    status: "replaced",
    from: "3.0.0",
    to: "2.3.0",
  });
  assert.equal(stampedVersion(installed(dir)), "2.3.0");
});

test("doesn't overwrite a skill without a version unless forced", () => {
  const dir = tmp();
  handWritten(dir, packaged);
  assert.deepEqual(installSkill(dir, { version: "2.3.0" }), {
    status: "unversioned",
    to: "2.3.0",
  });
  assert.equal(installed(dir), packaged);
  assert.deepEqual(installSkill(dir, { version: "2.3.0", force: true }), {
    status: "replaced",
    to: "2.3.0",
  });
  assert.equal(stampedVersion(installed(dir)), "2.3.0");
});

test("every outcome has a message that names the folder", () => {
  const dir = path.join(".claude", "skills");
  const outcomes = [
    { status: "installed", to: "2.3.0" },
    { status: "updated", from: "2.1.0", to: "2.3.0" },
    { status: "current", to: "2.3.0" },
    { status: "newer", from: "3.0.0", to: "2.3.0" },
    { status: "unversioned", to: "2.3.0" },
    { status: "replaced", to: "2.3.0" },
  ] as const;
  outcomes.forEach((outcome) =>
    assert.ok(
      installMessage(outcome, dir).includes(path.join(dir, "ts-only")),
      outcome.status,
    ),
  );
});

test("the CLI installs the skill with the package's version", () => {
  const dir = tmp();
  const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: "utf8" });
  spawnSync("git", ["init", "-q"], { cwd: dir });

  const install = run("--install-skill");
  assert.equal(install.status, 0, install.stderr);
  assert.match(install.stdout, /Installed the ts-only skill/);
  const file = path.join(dir, ".claude", "skills", "ts-only", "SKILL.md");
  assert.equal(stampedVersion(fs.readFileSync(file, "utf8")), packageVersion());
  assert.match(run("--install-skill").stdout, /already up to date/);

  // An older copy is replaced, and a plain check never mentions the skill.
  fs.writeFileSync(file, stamp(packaged, "0.0.1"));
  const check = run();
  assert.equal(check.status, 0, check.stderr);
  assert.equal(check.stderr, "");
  assert.match(run("--install-skill").stdout, /Updated the ts-only skill/);

  const custom = run("--install-skill", "--dir", "agents");
  assert.equal(custom.status, 0, custom.stderr);
  assert.ok(fs.existsSync(path.join(dir, "agents", "ts-only", "SKILL.md")));
  assert.equal(run("--install-skill", "--dir").status, 2);
});
