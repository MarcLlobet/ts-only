// The packed CLI on every Node.js line from the oldest that package.json
// supports ("engines") to the newest. Each version is fetched with npx (the
// `node` package on npm), so nothing has to be installed beforehand.
import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { dirty, makeRepo, must, pack, sh } from "../lib.ts";

const VERSIONS = [18, 20, 22, 24, 26];

const tarball = pack();

/** Run `command` with Node.js `version`, fetched by npx and cached after the first run. */
const node = (version: number, command: string): string =>
  `npx --yes --prefer-offline --package=node@${version} -- node ${command}`;

VERSIONS.forEach((version) => {
  describe(`Node.js ${version}`, () => {
    const dir = makeRepo(dirty);
    const cli = (args = ""): ReturnType<typeof sh> =>
      sh(dir, node(version, `node_modules/ts-only/dist/cli.js ${args}`));

    before(() => {
      must(dir, `npm install --silent --no-save ${tarball}`);
      must(dir, "git add -A");
    });

    test("runs on that version", () => {
      const { output } = must(dir, node(version, "--version"));
      assert.match(output.trim(), new RegExp(`^v${version}\\.`));
    });

    test("fails on a JavaScript file", () => {
      const { status, output } = cli();
      assert.equal(status, 1, output);
    });

    test("passes after --init", () => {
      const init = cli("--init");
      assert.equal(init.status, 0, init.output);
      const { status, output } = cli();
      assert.equal(status, 0, output);
    });

    test("reports a missing path as an error", () => {
      const { status, output } = cli("missing");
      assert.equal(status, 2, output);
    });
  });
});
