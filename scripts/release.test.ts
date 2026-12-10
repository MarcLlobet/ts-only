import assert from "node:assert/strict";
import { test } from "node:test";
import { addToChangelog, parseLog, releaseNotes } from "./release.ts";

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
