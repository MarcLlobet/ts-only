import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addToChangelog,
  parseLog,
  releasedChanges,
  releaseNotes,
} from "./release.ts";

const log = [
  "aaaaaaaaaa\x1fpatch: Fix excludes (#3)\x1f",
  "bbbbbbbbbb\x1fadd preview\x1f",
  "cccccccccc\x1fMinor: Add scope\x1f",
  "dddddddddd\x1fMerge pull request #5 from me/branch\x1fmajor: Drop Node 18\n",
].join("\x1e\n");

test("releaseNotes groups prefixed squash and merge commits", () => {
  assert.equal(
    releaseNotes(parseLog(log, "o/r")),
    [
      "### Breaking changes",
      "",
      "- Drop Node 18 ([#5](https://github.com/o/r/pull/5))",
      "",
      "### Features",
      "",
      "- Add scope ([ccccccc](https://github.com/o/r/commit/cccccccccc))",
      "",
      "### Fixes",
      "",
      "- Fix excludes ([#3](https://github.com/o/r/pull/3))",
      "",
    ].join("\n"),
  );
});

const skipped = [
  "aaaaaaaaaa\x1fskip: Update the docs (#7)\x1f",
  "bbbbbbbbbb\x1fMerge pull request #8 from me/docs\x1fskip: Website\n",
].join("\x1e\n");

test("skip: changes are listed, as the last section, but never decide a release", () => {
  assert.deepEqual(
    parseLog(skipped, "o/r").map(({ bump }) => bump),
    ["skip", "skip"],
  );
  assert.equal(
    releaseNotes(parseLog([log, skipped].join("\x1e\n"), "o/r"))
      .split("### ")
      .at(-1),
    [
      "Other changes",
      "",
      "- Update the docs ([#7](https://github.com/o/r/pull/7))",
      "- Website ([#8](https://github.com/o/r/pull/8))",
      "",
    ].join("\n"),
  );
});

test("a title is listed as a sentence, capitalized", () => {
  const [change] = parseLog("aaaaaaaaaa\x1fpatch: fix the thing (#7)\x1f", "o/r");
  assert.equal(change?.line, "- Fix the thing ([#7](https://github.com/o/r/pull/7))");
});

test("commits with no prefix are not listed", () => {
  assert.deepEqual(parseLog("aaaaaaaaaa\x1fTidy up\x1f", "o/r"), []);
});

test("addToChangelog puts the newest release first", () => {
  const first = addToChangelog("", "## v1.0.1", "- a\n");
  assert.equal(
    first,
    `# Changelog

## v1.0.1

- a
`,
  );
  assert.equal(
    addToChangelog(first, "## v1.1.0", "- b\n"),
    `# Changelog

## v1.1.0

- b

## v1.0.1

- a
`,
  );
});

test("a pull request merged into another one's branch is in the release that merges that one", () => {
  // main ← #41 (major), whose branch had #42 (minor) merged into it, and #42's had #43 (skip).
  const nested = [
    "1111111111\x1fMerge pull request #43 from me/integrations\x1fskip: One job per integration\n",
    "2222222222\x1fWork on a branch\x1f",
    "3333333333\x1fMerge pull request #42 from me/git-compat\x1fminor: Check git first\n",
    "4444444444\x1fMerge main into the branch\x1f",
    "5555555555\x1fMerge pull request #41 from me/split-init\x1fmajor: Subcommands\n",
    "6666666666\x1fpatch: Pushed straight to main\x1f",
  ].join("\x1e\n");
  const mainLine = new Set(["5555555555", "6666666666"]);
  assert.equal(
    releaseNotes(releasedChanges(nested, mainLine, "o/r")),
    [
      "### Breaking changes",
      "",
      "- Subcommands ([#41](https://github.com/o/r/pull/41))",
      "",
      "### Features",
      "",
      "- Check git first ([#42](https://github.com/o/r/pull/42))",
      "",
      "### Fixes",
      "",
      "- Pushed straight to main ([6666666](https://github.com/o/r/commit/6666666666))",
      "",
      "### Other changes",
      "",
      "- One job per integration ([#43](https://github.com/o/r/pull/43))",
      "",
    ].join("\n"),
  );
  // A prefixed commit inside a branch is the branch's business: only its pull request is listed.
  const inBranch = "7777777777\x1fpatch: A commit inside a branch\x1f";
  assert.deepEqual(releasedChanges(inBranch, new Set(), "o/r"), []);
});
