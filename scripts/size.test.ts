import assert from "node:assert/strict";
import { test } from "node:test";
import {
  badges,
  formatBytes,
  packageSize,
  sizeTable,
  type PackEntry,
} from "./size.ts";

const entry: PackEntry = {
  version: "1.2.3",
  size: 2500,
  unpackedSize: 9000,
  files: [
    { path: "package.json", size: 0 },
    { path: "skills/ts-only/SKILL.md", size: 0 },
    { path: "dist/cli.js", size: 0 },
  ],
};

const content: Record<string, string> = {
  "package.json": '{"name":"x"}',
  "skills/ts-only/SKILL.md": "skill ".repeat(500),
  "dist/cli.js": "console.log(1);\n".repeat(200),
};

const size = packageSize(entry, (file) => Buffer.from(content[file] ?? ""));

test("bytes are written the way npm writes them", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(999), "999 B");
  assert.equal(formatBytes(1000), "1.0 kB");
  assert.equal(formatBytes(12345), "12.3 kB");
});

test("every file is measured raw, gzipped and brotli-compressed, sorted by path", () => {
  assert.deepEqual(
    size.files.map(({ path }) => path),
    ["dist/cli.js", "package.json", "skills/ts-only/SKILL.md"],
  );
  const [cli] = size.files;
  assert.equal(cli?.bytes, 3200);
  assert.ok((cli?.gzip ?? 0) < 200, "repetitive code compresses well");
  assert.ok((cli?.brotli ?? 0) < (cli?.bytes ?? 0));
});

test("the table lists the totals and each file", () => {
  const table = sizeTable(size);
  assert.match(table, /Measured on \*\*ts-only 1\.2\.3\*\*/);
  assert.match(
    table,
    /downloads \*\*2\.5 kB\*\* and unpacks it to \*\*9\.0 kB\*\*/,
  );
  assert.match(table, /\| `dist\/cli\.js` \| 3\.2 kB \|/);
  assert.equal(
    table.split("\n").filter((line) => line.startsWith("| `")).length,
    3,
  );
});

test("the badges are shields endpoint JSON: the total, and one per part", () => {
  const all = badges(size);
  assert.deepEqual(Object.keys(all), ["total", "cli", "skill"]);
  assert.deepEqual(all["total"], {
    schemaVersion: 1,
    label: "package",
    message: "2.5 kB",
    color: "informational",
  });
  assert.equal(all["cli"]?.label, "CLI");
  assert.equal(
    all["cli"]?.message,
    formatBytes(
      size.files.find(({ path }) => path === "dist/cli.js")?.gzip ?? 0,
    ),
  );
});
