import assert from "node:assert/strict";
import { test } from "node:test";
import { report, unusedReason, type Paint, type Result } from "./report.ts";

const clean: Result = { files: [], unused: [], ignored: [], total: 3 };
const header = { version: "1.2.3", folder: "~/app" };

test("a passing check is one line when it is piped or in a hook", () => {
  assert.deepEqual(report(clean).lines, [
    "✓ No JavaScript files found (3 passed)",
  ]);
  assert.deepEqual(report({ ...clean, ignored: ["a.js"] }).lines, [
    "✓ No JavaScript files found (2 passed, 1 ignored)",
  ]);
});

test("checking no files passes, and says it checked none", () => {
  const empty = { ...clean, total: 0 };
  assert.deepEqual(report(empty), {
    ok: true,
    lines: ["✓ No JavaScript files found (0 passed)"],
  });
  const { ok, lines } = report(empty, { full: true });
  assert.equal(ok, true);
  assert.equal(lines.at(-1), " Files  0 passed (0)");
});

test("in a terminal, a passing check lists what is ignored", () => {
  const { ok, lines } = report(
    { ...clean, ignored: ["legacy.js", "scripts/deploy.cjs"], total: 42 },
    { header, milliseconds: 18, full: true },
  );
  assert.equal(ok, true);
  assert.deepEqual(lines, [
    "",
    "TS-ONLY v1.2.3  ~/app",
    "",
    "PASS No JavaScript files found",
    "",
    "Ignored by .tsonlyignore",
    "  ○ legacy.js",
    "  ○ scripts/deploy.cjs",
    "",
    " Files  40 passed | 2 ignored (42)",
    "  Time  18ms",
  ]);
});

test("a long list of ignored files is cut", () => {
  const ignored = Array.from({ length: 54 }, (_, index) => `${index}.js`);
  const { lines } = report({ ...clean, ignored, total: 54 }, { full: true });
  assert.equal(lines.filter((line) => line.startsWith("  ○")).length, 20);
  assert.ok(lines.includes("  … and 34 more"));
});

test("a failing check lists every file, and the advice once", () => {
  const { ok, lines } = report({
    ...clean,
    files: ["prova.js", "src/utils/format.jsx"],
    ignored: ["a.js"],
    total: 42,
  });
  assert.equal(ok, false);
  assert.deepEqual(lines, [
    "FAIL 2 JavaScript files found",
    "",
    "  ✗ prova.js → prova.ts",
    "  ✗ src/utils/format.jsx → format.tsx",
    "",
    "  Rename them, or add them to .tsonlyignore if they have to stay JavaScript.",
    "",
    " Files  2 failed | 39 passed | 1 ignored (42)",
  ]);
});

test("a config file adds what it needs, once", () => {
  const { lines } = report({
    ...clean,
    files: ["eslint.config.mjs", "vite.config.js"],
  });
  assert.equal(lines.filter((line) => /ESLint needs jiti/.test(line)).length, 1);
});

test("unused lines are listed with the reason, after the JavaScript files", () => {
  const { ok, lines } = report({
    ...clean,
    files: ["a.js"],
    unused: [
      { file: ".tsonlyignore", line: 3, pattern: "b.ts", reason: "already TypeScript" },
      { file: ".tsonlyignore", line: 12, pattern: "gone.js", reason: "matches no file" },
    ],
  });
  assert.equal(ok, false);
  assert.deepEqual(lines, [
    "FAIL 1 JavaScript file found",
    "",
    "  ✗ a.js → a.ts",
    "",
    "  Rename it, or add it to .tsonlyignore if it has to stay JavaScript.",
    "",
    "FAIL 2 unused lines in .tsonlyignore",
    "",
    "  ✗ .tsonlyignore:3   b.ts     already TypeScript",
    "  ✗ .tsonlyignore:12  gone.js  matches no file",
    "",
    "  Delete these lines from .tsonlyignore.",
    "",
    " Files  1 failed | 2 passed (3)",
    "Ignore  2 unused lines",
  ]);
});

test("colours only add to the text", () => {
  const mark: Paint = (style, text) => `<${style}>${text}</${style}>`;
  const result = {
    ...clean,
    files: ["src/a.js"],
    unused: [{ file: ".tsonlyignore", line: 1, pattern: "x", reason: "y" }],
  };
  const painted = report(result, { paint: mark }).lines;
  assert.ok(painted.includes("<fail>FAIL</fail> <red>1 JavaScript file found</red>"));
  assert.deepEqual(
    painted.map((line) => line.replace(/<\/?[a-z]+>/g, "")),
    report(result).lines,
  );
});

test("says why a line is unused", () => {
  const files = ["fitxerABC.ts", "src/new.mts", "view.tsx", "README.md", "old/x.ts", "[id].ts", "kept.js"];
  const reasons: Record<string, string> = {
    "fitxerABC.ts": "already TypeScript",
    "/fitxerABC.js": "migrated to fitxerABC.ts",
    "new.mjs": "migrated to new.mts",
    "/src/new.js": "matches no file",
    "/view.js": "migrated to view.tsx",
    "\\[id\\].js": "migrated to [id].ts",
    "README.md": "not JavaScript",
    "gone.js": "matches no file",
    old: "matches no JavaScript file",
    "old/": "matches no JavaScript file",
    "old/*.js": "matches no JavaScript file",
    "kept.js": "another line decides for this file",
  };
  Object.entries(reasons).forEach(([pattern, reason]) =>
    assert.equal(unusedReason(pattern, files), reason, pattern),
  );
});
